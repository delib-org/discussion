/**
 * WizCol-Chat FCM background service worker.
 *
 * Lives at the origin root (`/firebase-messaging-sw.js`) — required by FCM.
 * A service worker cannot read Vite's `import.meta.env`, so the client passes
 * the Firebase config in the registration query string
 * (`/firebase-messaging-sw.js?apiKey=...&projectId=...&...`), which we parse
 * from `self.location.search`. The config values are public by design.
 */
/* global firebase */

const BADGE_RECHECK_MS = 3000;

/**
 * Same number as `src/lib/badge.ts`, for when nobody is looking at the app. A
 * focused window sets the number itself: only the page knows for sure which
 * group is on screen (`client.url` can still be the address it was opened with).
 */
async function updateBadge() {
	if (!('setAppBadge' in navigator)) return;
	try {
		const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
		if (windows.some((client) => client.focused)) return;
		const res = await fetch('/api/unread');
		// 401: signed out, so no messages are waiting for anyone here.
		if (!res.ok && res.status !== 401) return;
		const unread = res.ok ? (await res.json()).unread : 0;
		await (unread > 0 ? navigator.setAppBadge(unread) : navigator.clearAppBadge());
	} catch {
		// Offline: the next push or opening the app corrects the number.
	}
}

/**
 * Freedi's functions send a ready-made `notification` beside the data. Firebase
 * shows that one by itself and then calls `onBackgroundMessage`, so every message
 * came twice. Moved into the data, it is shown once, by us, in our own words.
 */
function onlyData(payload) {
	const { notification, ...rest } = payload;
	if (!notification) return payload;

	return { ...rest, data: { title: notification.title, body: notification.body, ...payload.data } };
}

const PLACE_TIMEOUT_MS = 3000;

/** The group (or the message replied to) and its screen; null when unknown or too slow. */
async function placeOf(parentId) {
	try {
		const res = await fetch(`/api/push-place?id=${encodeURIComponent(parentId)}`, {
			signal: AbortSignal.timeout(PLACE_TIMEOUT_MS),
		});

		return res.ok ? (await res.json()).place : null;
	} catch {
		return null;
	}
}

/**
 * Like any chat app: the group as the title, then who wrote and what. Freedi's
 * own title is "New statement from ...", with the message in quotes below it.
 */
async function wordsOf(data) {
	const quoted = /^"([\s\S]*)"$/.exec(data.body || '');
	if (!data.creatorName || !data.parentId || !quoted) return data;
	const place = await placeOf(data.parentId);
	if (!place) return { ...data, title: data.creatorName, body: quoted[1] };

	return { ...data, ...place, body: `${data.creatorName}: ${quoted[1]}` };
}

// Runs for every push, whoever sent it and whether or not the app is open. Must
// stay above `importScripts`: Firebase's own listener then reads the changed data.
self.addEventListener('push', (event) => {
	try {
		const payload = onlyData(event.data.json());
		Object.defineProperty(event, 'data', { value: { json: () => payload } });
	} catch {
		// Not a push of ours: leave it as it is.
	}
	event.waitUntil(
		(async () => {
			await updateBadge();
			// On the shared projects the push can arrive just before the message is counted.
			await new Promise((resolve) => setTimeout(resolve, BADGE_RECHECK_MS));
			await updateBadge();
		})(),
	);
});

importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js');

const params = new URL(self.location).searchParams;
const firebaseConfig = {
	apiKey: params.get('apiKey'),
	authDomain: params.get('authDomain'),
	projectId: params.get('projectId'),
	storageBucket: params.get('storageBucket'),
	messagingSenderId: params.get('messagingSenderId'),
	appId: params.get('appId'),
};

if (firebaseConfig.projectId && firebaseConfig.messagingSenderId) {
	firebase.initializeApp(firebaseConfig);
	const messaging = firebase.messaging();

	messaging.onBackgroundMessage(async (payload) => {
		const data = await wordsOf(payload.data || {});
		const title = data.title || 'WizCol-Chat';
		const url = data.url || (data.statementId ? `/q/${data.statementId}` : '/');

		const options = {
			body: data.body || '',
			icon: '/icons/wizcol-chat-192.png?v=discussion1',
			badge: '/icons/wizcol-chat-48.png?v=discussion1',
			tag: data.tag || data.statementId || 'wizcol-chat',
			// A newer message in the same group replaces the old notification; alert again.
			renotify: Boolean(data.tag),
			data: { ...data, url },
			dir: data.dir || 'auto',
		};

		return self.registration.showNotification(title, options);
	});
} else {
	console.warn('[firebase-messaging-sw] Missing Firebase config in query string; push disabled.');
}

self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url = (event.notification.data && event.notification.data.url) || '/';

	event.waitUntil(
		(async () => {
			const clientList = await self.clients.matchAll({
				type: 'window',
				includeUncontrolled: true,
			});
			for (const client of clientList) {
				if (client.url.includes(url) && 'focus' in client) {
					return client.focus();
				}
			}
			if (self.clients.openWindow) {
				return self.clients.openWindow(url);
			}
		})(),
	);
});
