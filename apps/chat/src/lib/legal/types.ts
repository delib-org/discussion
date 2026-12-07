/** A legal page (privacy policy, account deletion) in one language. */
export interface LegalSection {
	heading: string;
	paragraphs: string[];
	items?: string[];
}

export interface LegalDocument {
	title: string;
	intro: string;
	sections: LegalSection[];
	lastUpdatedLabel: string;
}

/**
 * Who answers privacy questions and deletion requests. Shown publicly and
 * required by Google Play / the App Store. MUST be set before release.
 */
export const PRIVACY_CONTACT_EMAIL = 'privacy@wizcol.com';

/** Bump when the text changes (ms timestamp; shown as a date). */
export const LEGAL_LAST_UPDATED = Date.UTC(2026, 11, 7);
