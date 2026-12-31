/**
 * WizCol-Chat for Mac and Windows: the live site in a window of its own.
 *
 * Closing the window keeps the app running and its icon in place. On a Mac the
 * window hides and the Dock icon stays. On Windows a hidden window has no
 * taskbar button, so there it is minimised. Quit really ends the app.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, session, shell } from 'electron';
import { isChat, isSafeOutside, SCHEME, signInAnswer } from './links.js';

const CHAT = (!app.isPackaged && process.env.WIZCOL_CHAT_URL) || 'https://freedi-test-chat.web.app';
const IS_MAC = process.platform === 'darwin';
const QUIT_FLAG = '--quit';
const SIGN_IN_TIMEOUT_MS = 10 * 60_000;
const LOAD_ABORTED = -3;

let win = null;
let quitting = false;

// ---- Window ----

const sizeFile = () => join(app.getPath('userData'), 'window.json');

function savedSize() {
	try {
		const { width, height } = JSON.parse(readFileSync(sizeFile(), 'utf8'));

		return { width: Number(width) || 1200, height: Number(height) || 800 };
	} catch {
		return { width: 1200, height: 800 };
	}
}

function saveSize() {
	try {
		writeFileSync(sizeFile(), JSON.stringify(win.getNormalBounds()));
	} catch {
		// The next start uses the usual size.
	}
}

function openOutside(address) {
	if (isSafeOutside(address)) void shell.openExternal(address);
}

function keepRunning(event) {
	saveSize();
	if (quitting) return;
	event.preventDefault();
	if (!IS_MAC) return win.minimize();
	if (!win.isFullScreen()) return win.hide();
	// Hiding a full-screen window leaves a black screen behind.
	win.once('leave-full-screen', () => win.hide());
	win.setFullScreen(false);
}

function createWindow() {
	win = new BrowserWindow({
		...savedSize(),
		minWidth: 360,
		minHeight: 480,
		backgroundColor: '#044458',
		autoHideMenuBar: true,
		webPreferences: {
			preload: join(import.meta.dirname, 'preload.cjs'),
			// New messages must be noticed while the window is closed.
			backgroundThrottling: false,
		},
	});
	win.on('close', keepRunning);
	win.on('closed', () => (win = null));
	// Windows shuts down: do not stand in its way.
	win.on('query-session-end', () => (quitting = true));

	const { webContents } = win;
	webContents.setWindowOpenHandler(({ url }) => {
		if (isChat(url, CHAT)) void webContents.loadURL(url);
		else openOutside(url);

		return { action: 'deny' };
	});
	const stayInChat = (event) => {
		if (!event.isMainFrame || isChat(event.url, CHAT)) return;
		event.preventDefault();
		openOutside(event.url);
	};
	webContents.on('will-navigate', stayInChat);
	webContents.on('will-redirect', stayInChat);
	webContents.on('did-fail-load', (_event, code, _text, address, isMainFrame) => {
		if (!isMainFrame || code === LOAD_ABORTED || !isChat(address, CHAT)) return;
		void win.loadFile(join(import.meta.dirname, 'offline.html'), { query: { address } });
	});
	webContents.on('render-process-gone', (_event, { reason }) => {
		if (reason !== 'clean-exit') webContents.reload();
	});
	webContents.on('context-menu', (_event, params) => showContextMenu(params));
	// `did-fail-load` shows what to do about a failure.
	webContents.loadURL(CHAT).catch(() => {});
}

function showWindow() {
	if (!win) return createWindow();
	if (win.isMinimized()) win.restore();
	win.show();
	win.focus();
}

// ---- Menus ----

function setMenu() {
	const view = ['reload', 'separator', 'resetZoom', 'zoomIn', 'zoomOut', 'separator', 'togglefullscreen'];
	if (!app.isPackaged) view.push('separator', 'toggleDevTools');
	Menu.setApplicationMenu(
		Menu.buildFromTemplate([
			IS_MAC ? { role: 'appMenu' } : { label: 'File', submenu: [{ role: 'quit', accelerator: 'Ctrl+Q' }] },
			{ role: 'editMenu' },
			{ label: 'View', submenu: view.map((item) => (item === 'separator' ? { type: item } : { role: item })) },
			{ role: 'windowMenu' },
		]),
	);
	// Closing only minimises on Windows, so a right click on the taskbar icon offers a way out.
	if (process.platform === 'win32') {
		app.setUserTasks([
			{
				program: process.execPath,
				arguments: QUIT_FLAG,
				iconPath: process.execPath,
				iconIndex: 0,
				title: 'Quit WizCol-Chat',
				description: 'Stop WizCol-Chat and its notifications',
			},
		]);
	}
}

/** Electron has no right-click menu of its own. */
function showContextMenu({ isEditable, selectionText, misspelledWord, dictionarySuggestions }) {
	const items = [];
	if (misspelledWord) {
		for (const word of dictionarySuggestions) {
			items.push({ label: word, click: () => win.webContents.replaceMisspelling(word) });
		}
		if (items.length > 0) items.push({ type: 'separator' });
	}
	if (isEditable) items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
	else if (selectionText.trim()) items.push({ role: 'copy' });
	if (items.length > 0) Menu.buildFromTemplate(items).popup({ window: win });
}

// ---- Sign-in, through the browser ----

let signingIn = null;

function signIn() {
	if (!signingIn) {
		const state = randomBytes(24).toString('base64url');
		const { promise, resolve } = Promise.withResolvers();
		const timer = setTimeout(() => finishSignIn(null), SIGN_IN_TIMEOUT_MS);
		signingIn = { state, promise, resolve, timer };
	}
	const page = new URL('/desktop-signin', CHAT);
	page.searchParams.set('state', signingIn.state);
	void shell.openExternal(page.href);

	return signingIn.promise;
}

function finishSignIn(idToken) {
	clearTimeout(signingIn.timer);
	signingIn.resolve(idToken);
	signingIn = null;
}

/** An address with our scheme. An answer we did not ask for could sign someone in to a stranger's account. */
function onAddress(address) {
	const answer = signInAnswer(address);
	if (answer && answer.state === signingIn?.state) finishSignIn(answer.idToken);
}

// ---- What the site asks for ----

/** Only the chat itself may ask, not another page or frame. */
const fromChat = (event) => event.senderFrame !== null && isChat(event.senderFrame.url, CHAT);

/** Kept until they are closed, or a click on one would be lost. */
const notices = new Set();

function notify({ title, body, path }) {
	const notice = new Notification({ title: String(title), body: String(body) });
	const forget = () => notices.delete(notice);
	notices.add(notice);
	notice.on('click', () => {
		forget();
		showWindow();
		if (path) win.webContents.send('open', String(path));
	});
	notice.on('close', forget);
	notice.on('failed', (_event, error) => {
		forget();
		console.error('Notification failed:', error);
	});
	notice.show();
}

/** A red dot, for the corner of the Windows taskbar button. */
function redDot() {
	const size = 16;
	const pixels = Buffer.alloc(size * size * 4);
	for (let i = 0; i < size * size; i++) {
		const x = (i % size) - 7.5;
		const y = Math.floor(i / size) - 7.5;
		if (x * x + y * y < 49) pixels.set([0x2b, 0x2b, 0xd9, 0xff], i * 4); // BGRA
	}

	return nativeImage.createFromBitmap(pixels, { width: size, height: size });
}

function showUnread(value) {
	const unread = Math.max(0, Math.floor(Number(value)) || 0);
	if (IS_MAC) app.dock.setBadge(unread > 0 ? String(unread) : '');
	else if (process.platform === 'win32') win?.setOverlayIcon(unread > 0 ? redDot() : null, unread > 0 ? `${unread} unread` : '');
}

function answerSite() {
	ipcMain.handle('sign-in', (event) => (fromChat(event) ? signIn() : null));
	ipcMain.on('notify', (event, notice) => fromChat(event) && notify(notice));
	ipcMain.on('unread', (event, unread) => fromChat(event) && showUnread(unread));

	// Copying an invite link is the only permission the chat needs.
	const allowed = (permission, address) => permission === 'clipboard-sanitized-write' && isChat(address, CHAT);
	session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) =>
		callback(allowed(permission, details.requestingUrl)),
	);
	session.defaultSession.setPermissionCheckHandler((_contents, permission, origin) => allowed(permission, origin));
}

// ---- Start ----

if (process.argv.includes(QUIT_FLAG)) {
	// The running app, if any, gets this flag through `second-instance`.
	app.requestSingleInstanceLock();
	app.quit();
} else if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.setAppUserModelId('com.wizcol.chat');
	if (app.isPackaged) app.setAsDefaultProtocolClient(SCHEME);
	app.on('second-instance', (_event, argv) => {
		if (argv.includes(QUIT_FLAG)) return app.quit();
		argv.forEach(onAddress);
		showWindow();
	});
	// On a Mac an address comes this way.
	app.on('open-url', (event, address) => {
		event.preventDefault();
		onAddress(address);
		if (app.isReady()) showWindow();
	});
	app.on('before-quit', () => (quitting = true));
	app.on('activate', showWindow);
	app.on('window-all-closed', () => app.quit());

	// Not `await`: Electron only gets ready once this file has finished.
	void app.whenReady().then(() => {
		setMenu();
		answerSite();
		createWindow();
	});
}
