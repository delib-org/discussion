import { describe, expect, it } from 'vitest';
import { getLegalDocument, PRIVACY_CONTACT_EMAIL } from '..';

describe('legal documents', () => {
	it('serves Hebrew in Hebrew and English for every other language', () => {
		expect(getLegalDocument('privacy', 'he').lang).toBe('he');
		expect(getLegalDocument('privacy', 'en').lang).toBe('en');
		expect(getLegalDocument('privacy', 'ar').lang).toBe('en');
		expect(getLegalDocument('deletion', 'he').doc.title).toContain('מחיקת');
	});

	it('Hebrew and English have the same sections', () => {
		for (const page of ['privacy', 'deletion', 'terms'] as const) {
			const he = getLegalDocument(page, 'he').doc;
			const en = getLegalDocument(page, 'en').doc;
			expect(he.sections).toHaveLength(en.sections.length);
		}
	});

	it('both documents give the contact email', () => {
		for (const page of ['privacy', 'deletion', 'terms'] as const) {
			for (const lang of ['he', 'en']) {
				expect(JSON.stringify(getLegalDocument(page, lang).doc)).toContain(PRIVACY_CONTACT_EMAIL);
			}
		}
	});
});
