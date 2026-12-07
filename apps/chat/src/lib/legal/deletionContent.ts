import { PRIVACY_CONTACT_EMAIL, type LegalDocument } from './types';

/** Public "how to delete your account" page (Google Play requires a web link). */
export const deletionEn: LegalDocument = {
	title: 'Delete your WizCol Chat account',
	intro:
		'You can delete your account at any time. Your WizCol account is shared by all WizCol apps, so deleting it removes you from all of them.',
	lastUpdatedLabel: 'Last updated',
	sections: [
		{
			heading: 'In the app',
			paragraphs: [],
			items: [
				'Sign in, open Settings, then "Account & privacy".',
				'Tap "Delete my account" and confirm.',
			],
		},
		{
			heading: 'By email',
			paragraphs: [
				'If you cannot sign in, write to ' +
					PRIVACY_CONTACT_EMAIL +
					' from the email address of your account. We delete it within 30 days.',
			],
		},
		{
			heading: 'What is deleted',
			paragraphs: [],
			items: [
				'Your account and sign-in.',
				'Your profile: name, email and photo.',
				'Push tokens, follows, notifications and notification settings.',
			],
		},
		{
			heading: 'What is kept',
			paragraphs: [
				'Messages, answers and votes you wrote stay in the discussions so they still make sense to the other members. They no longer carry your name, email or photo and are shown as "Deleted user". Error reports are kept for up to 90 days.',
			],
		},
	],
};

export const deletionHe: LegalDocument = {
	title: 'מחיקת החשבון ב-WizCol Chat',
	intro:
		'אפשר למחוק את החשבון בכל זמן. חשבון WizCol משותף לכל אפליקציות WizCol, ולכן המחיקה מסירה אתכם מכולן.',
	lastUpdatedLabel: 'עודכן לאחרונה',
	sections: [
		{
			heading: 'בתוך האפליקציה',
			paragraphs: [],
			items: ['מתחברים, פותחים את ההגדרות ואז ״חשבון ופרטיות״.', 'לוחצים ״מחיקת החשבון שלי״ ומאשרים.'],
		},
		{
			heading: 'במייל',
			paragraphs: [
				'אם אי אפשר להתחבר, כתבו ל-' +
					PRIVACY_CONTACT_EMAIL +
					' מכתובת המייל של החשבון. נמחק אותו תוך 30 יום.',
			],
		},
		{
			heading: 'מה נמחק',
			paragraphs: [],
			items: [
				'החשבון וההתחברות.',
				'הפרופיל: שם, מייל ותמונה.',
				'מזהי פוש, מעקבים, התראות והגדרות התראות.',
			],
		},
		{
			heading: 'מה נשאר',
			paragraphs: [
				'הודעות, תשובות והצבעות שכתבתם נשארות בדיונים כדי שיהיו מובנים לשאר המשתתפים. הן כבר לא נושאות את השם, המייל או התמונה שלכם, ומוצגות תחת ״משתמש שנמחק״. דיווחי שגיאות נשמרים עד 90 יום.',
			],
		},
	],
};
