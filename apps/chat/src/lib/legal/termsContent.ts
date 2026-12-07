import { PRIVACY_CONTACT_EMAIL, type LegalDocument } from './types';

/** Terms of use and community rules (Google Play's user-generated content policy). */
export const termsEn: LegalDocument = {
	title: 'Terms of Use and Community Rules',
	intro:
		'By using WizCol Chat you agree to these terms. They exist so that discussions stay respectful and useful for everyone.',
	lastUpdatedLabel: 'Last updated',
	sections: [
		{
			heading: 'What is not allowed',
			paragraphs: [],
			items: [
				'Harassment, threats, bullying or hate against a person or a group.',
				'Sexual content, or content that exploits or endangers children.',
				'Violent or illegal content, or encouraging violence or self-harm.',
				'Spam, scams, impersonation, or sharing other people’s private information.',
				'Content that infringes someone else’s rights.',
			],
		},
		{
			heading: 'Reporting and blocking',
			paragraphs: [
				'Every message has a "⋯" menu where you can report it or block its author. Blocked people’s messages are hidden from you. We review reports and may remove content or suspend accounts that break these rules.',
			],
		},
		{
			heading: 'Your content',
			paragraphs: [
				'You are responsible for what you write. You keep the rights to it, and you allow us to store and show it to the members of the discussion. If you delete your account, your messages stay in the discussions as "Deleted user".',
			],
		},
		{
			heading: 'Age',
			paragraphs: ['You must be at least 13 years old to use the app.'],
		},
		{
			heading: 'The service',
			paragraphs: [
				'WizCol Chat is provided as is, without guarantees. AI summaries can be wrong; check what matters. We may change the service or these terms and will update the date on this page.',
			],
		},
		{
			heading: 'Contact',
			paragraphs: ['Questions or reports: ' + PRIVACY_CONTACT_EMAIL + '.'],
		},
	],
};

export const termsHe: LegalDocument = {
	title: 'תנאי שימוש וכללי קהילה',
	intro:
		'השימוש ב-WizCol Chat מותנה בתנאים האלה. הם קיימים כדי שהדיונים יישארו מכבדים ומועילים לכולם.',
	lastUpdatedLabel: 'עודכן לאחרונה',
	sections: [
		{
			heading: 'מה אסור',
			paragraphs: [],
			items: [
				'הטרדה, איומים, בריונות או שנאה כלפי אדם או קבוצה.',
				'תוכן מיני, או תוכן שמנצל ילדים או מסכן אותם.',
				'תוכן אלים או לא חוקי, או עידוד לאלימות או לפגיעה עצמית.',
				'ספאם, הונאות, התחזות, או פרסום מידע פרטי של אחרים.',
				'תוכן שפוגע בזכויות של מישהו אחר.',
			],
		},
		{
			heading: 'דיווח וחסימה',
			paragraphs: [
				'בכל הודעה יש תפריט ״⋯״ שבו אפשר לדווח עליה או לחסום את מי שכתב אותה. הודעות של מי שחסמתם מוסתרות מכם. אנחנו בודקים דיווחים, ועשויים להסיר תוכן או להשעות חשבונות שמפרים את הכללים.',
			],
		},
		{
			heading: 'התוכן שלכם',
			paragraphs: [
				'אתם אחראים למה שאתם כותבים. הזכויות בתוכן נשארות שלכם, ואתם מרשים לנו לשמור אותו ולהציג אותו למשתתפי הדיון. אם תמחקו את החשבון, ההודעות שלכם יישארו בדיונים תחת ״משתמש שנמחק״.',
			],
		},
		{
			heading: 'גיל',
			paragraphs: ['השימוש באפליקציה מגיל 13 ומעלה.'],
		},
		{
			heading: 'השירות',
			paragraphs: [
				'WizCol Chat ניתנת כמו שהיא, בלי התחייבות. סיכומי בינה מלאכותית עלולים לטעות, ולכן כדאי לבדוק את מה שחשוב. אנחנו עשויים לשנות את השירות או את התנאים, ונעדכן את התאריך בדף הזה.',
			],
		},
		{
			heading: 'יצירת קשר',
			paragraphs: ['שאלות או דיווחים: ' + PRIVACY_CONTACT_EMAIL + '.'],
		},
	],
};
