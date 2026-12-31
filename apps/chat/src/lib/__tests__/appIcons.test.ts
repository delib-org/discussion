import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const apps = new URL('../../../../', import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, apps), 'utf8');
const manifest: {
	background_color: string;
	theme_color: string;
	icons: { src: string; sizes: string; purpose?: string }[];
} = JSON.parse(read('chat/static/manifest.webmanifest'));

describe('installed app branding', () => {
	it('keeps Android and the web app on the same launch colours and icon URLs', () => {
		const twa = JSON.parse(read('android/twa-manifest.json'));
		expect(JSON.parse(read('android/app/src/main/res/raw/web_app_manifest.json'))).toEqual(manifest);
		expect(twa.backgroundColor).toBe(manifest.background_color);
		expect(twa.themeColor).toBe(manifest.theme_color);
		expect(read('chat/src/app.html')).toContain(`name="theme-color" content="${manifest.theme_color}"`);
		expect(twa.iconUrl).not.toBe(twa.maskableIconUrl);

		for (const icon of manifest.icons.filter((icon) => icon.sizes === '512x512')) {
			const url = icon.purpose === 'maskable' ? twa.maskableIconUrl : twa.iconUrl;
			expect(url).toBe(new URL(icon.src, twa.webManifestUrl).href);
		}
	});

	it.each([192, 512])('ships distinct full and maskable %i px images', (size) => {
		const icons = manifest.icons.filter((icon) => icon.sizes === `${size}x${size}`);
		expect(icons.map((icon) => icon.purpose).sort()).toEqual(['any', 'maskable']);
		const images = icons.map(({ src }) => readFileSync(new URL('chat/static' + src, apps)));
		expect(images[0].equals(images[1])).toBe(false);
		for (const image of images) {
			expect(image.toString('ascii', 1, 4)).toBe('PNG');
			expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([size, size]);
		}
	});
});
