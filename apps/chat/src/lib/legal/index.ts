import type { LegalDocument } from './types';
import { privacyEn, privacyHe } from './privacyContent';
import { deletionEn, deletionHe } from './deletionContent';

export { PRIVACY_CONTACT_EMAIL, LEGAL_LAST_UPDATED, type LegalDocument, type LegalSection } from './types';

export type LegalPage = 'privacy' | 'deletion';

const DOCS: Record<LegalPage, { en: LegalDocument; he: LegalDocument }> = {
	privacy: { en: privacyEn, he: privacyHe },
	deletion: { en: deletionEn, he: deletionHe },
};

/** Hebrew and English are maintained; every other language gets English. */
export function getLegalDocument(page: LegalPage, lang: string): { doc: LegalDocument; lang: 'he' | 'en' } {
	const pair = DOCS[page];

	return lang === 'he' ? { doc: pair.he, lang: 'he' } : { doc: pair.en, lang: 'en' };
}
