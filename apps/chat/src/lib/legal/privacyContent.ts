import { PRIVACY_CONTACT_EMAIL, type LegalDocument } from './types';

/**
 * Privacy policy text. Hebrew and English are maintained; other languages show
 * English (legal text is not machine-translated). Keep both in sync.
 */
export const privacyEn: LegalDocument = {
	title: 'Privacy Policy',
	intro:
		'WizCol Chat is a discussion app for communities, available on the web and as an app for Android and iOS. Your WizCol account is shared by all WizCol apps. This policy explains what we collect, why, who processes it and how you can delete it.',
	lastUpdatedLabel: 'Last updated',
	sections: [
		{
			heading: 'What we collect',
			paragraphs: [],
			items: [
				'Account details from Google sign-in: your name, email address and profile photo, and a user ID.',
				'What you write and do in the app: messages, answers, votes and evaluations, the groups and communities you join, and your notification settings.',
				'Device data for notifications: a push token for each browser or device where you turned notifications on, and whether it is web, Android or iOS.',
				'Preferences stored on your device: language and theme.',
				'Technical data: a session cookie that keeps you signed in, and error reports with technical details (browser, page, error) that help us fix bugs.',
			],
		},
		{
			heading: 'What we do not collect',
			paragraphs: [
				'We do not collect your location, contacts, photos or files, we do not sell your data, and we do not show ads.',
			],
		},
		{
			heading: 'How we use it',
			paragraphs: [],
			items: [
				'To run the discussions: show what you wrote, with your name and photo, to the other members of the discussion or group.',
				'To send the notifications you asked for, and to show the unread count.',
				'To create AI summaries and suggested revisions of a discussion when a member asks for them.',
				'To keep the service secure and to fix errors.',
			],
		},
		{
			heading: 'Who processes your data',
			paragraphs: [
				'Data is stored and processed by Google services on our behalf: Firebase (sign-in, database, hosting, cloud functions, push notifications) and Google Gemini (AI summaries; the text of the discussion is sent for this purpose only). Error reports are processed by Sentry. These providers process data only to provide their service to us.',
			],
		},
		{
			heading: 'Who can see what you write',
			paragraphs: [
				'Messages in a public discussion can be read by anyone with the link. Messages in a private discussion, group or community can be read by its members. Your name and photo are shown next to what you write.',
			],
		},
		{
			heading: 'How long we keep it',
			paragraphs: [
				'We keep your account and content while your account exists. When you delete your account, we delete your account, profile, push tokens, follows and notifications. What you wrote stays in the discussions so they still make sense, but your name, email and photo are removed and it is shown as "Deleted user". Error reports are kept for up to 90 days.',
			],
		},
		{
			heading: 'Deleting your account',
			paragraphs: [
				'You can delete your account in the app, or ask us by email. Details are on the account deletion page: /delete-account.',
			],
		},
		{
			heading: 'Your rights',
			paragraphs: [
				'You may ask to see, correct, export or delete your personal data, and you may withdraw consent to notifications at any time in the app or in your device settings.',
			],
		},
		{
			heading: 'Children',
			paragraphs: [
				'The app is not intended for children under 13. If a child under 13 has created an account, contact us and we will delete it.',
			],
		},
		{
			heading: 'Changes and contact',
			paragraphs: [
				'If we change this policy we will update the date on this page. For any question or request, write to ' +
					PRIVACY_CONTACT_EMAIL +
					'.',
			],
		},
	],
};

export const privacyHe: LegalDocument = {
	title: 'מדיניות פרטיות',
	intro:
		'WizCol Chat היא אפליקציית דיונים לקהילות, באתר ובאפליקציה לאנדרואיד ול-iOS. חשבון WizCol משותף לכל אפליקציות WizCol. המדיניות הזו מסבירה איזה מידע אנחנו אוספים, למה, מי מעבד אותו ואיך אפשר למחוק אותו.',
	lastUpdatedLabel: 'עודכן לאחרונה',
	sections: [
		{
			heading: 'איזה מידע אנחנו אוספים',
			paragraphs: [],
			items: [
				'פרטי חשבון מהכניסה עם גוגל: שם, כתובת מייל, תמונת פרופיל ומזהה משתמש.',
				'מה שאתם כותבים ועושים באפליקציה: הודעות, תשובות, הצבעות והערכות, הקבוצות והקהילות שהצטרפתם אליהן, והגדרות ההתראות.',
				'מידע על המכשיר לצורך התראות: מזהה פוש לכל דפדפן או מכשיר שבו הפעלתם התראות, והאם הוא ווב, אנדרואיד או iOS.',
				'העדפות שנשמרות במכשיר: שפה וערכת צבעים.',
				'מידע טכני: עוגיית התחברות שמשאירה אתכם מחוברים, ודיווחי שגיאות עם פרטים טכניים (דפדפן, דף, שגיאה) שעוזרים לנו לתקן תקלות.',
			],
		},
		{
			heading: 'מה אנחנו לא אוספים',
			paragraphs: [
				'אנחנו לא אוספים מיקום, אנשי קשר, תמונות או קבצים, לא מוכרים מידע ולא מציגים פרסומות.',
			],
		},
		{
			heading: 'איך אנחנו משתמשים במידע',
			paragraphs: [],
			items: [
				'כדי לנהל את הדיונים: להציג את מה שכתבתם, עם השם והתמונה שלכם, לשאר המשתתפים בדיון או בקבוצה.',
				'כדי לשלוח את ההתראות שביקשתם ולהציג את מספר ההתראות שלא נקראו.',
				'כדי ליצור סיכומים והצעות ניסוח בבינה מלאכותית, כשמשתתף מבקש אותם.',
				'כדי לשמור על אבטחת השירות ולתקן תקלות.',
			],
		},
		{
			heading: 'מי מעבד את המידע',
			paragraphs: [
				'המידע נשמר ומעובד בשמנו בשירותי גוגל: Firebase (התחברות, מסד נתונים, אחסון, פונקציות ענן והתראות) ו-Google Gemini (סיכומי בינה מלאכותית; טקסט הדיון נשלח רק לצורך זה). דיווחי שגיאות מעובדים ב-Sentry. הספקים האלה מעבדים את המידע רק כדי לתת לנו את השירות.',
			],
		},
		{
			heading: 'מי רואה את מה שאתם כותבים',
			paragraphs: [
				'הודעות בדיון ציבורי גלויות לכל מי שיש לו את הקישור. הודעות בדיון, קבוצה או קהילה פרטיים גלויות לחברים בהם. השם והתמונה שלכם מוצגים ליד מה שכתבתם.',
			],
		},
		{
			heading: 'כמה זמן אנחנו שומרים את המידע',
			paragraphs: [
				'אנחנו שומרים את החשבון והתוכן כל עוד החשבון קיים. כשמוחקים חשבון, אנחנו מוחקים את החשבון, הפרופיל, מזהי הפוש, המעקבים וההתראות. מה שכתבתם נשאר בדיונים כדי שיהיו מובנים, אבל השם, המייל והתמונה שלכם נמחקים, והוא מוצג תחת ״משתמש שנמחק״. דיווחי שגיאות נשמרים עד 90 יום.',
			],
		},
		{
			heading: 'מחיקת החשבון',
			paragraphs: [
				'אפשר למחוק את החשבון בתוך האפליקציה, או לבקש מאיתנו במייל. הפרטים בדף מחיקת החשבון: ‎/delete-account.',
			],
		},
		{
			heading: 'הזכויות שלכם',
			paragraphs: [
				'אפשר לבקש לראות, לתקן, לייצא או למחוק את המידע האישי שלכם, ואפשר להפסיק התראות בכל רגע באפליקציה או בהגדרות המכשיר.',
			],
		},
		{
			heading: 'ילדים',
			paragraphs: [
				'האפליקציה לא מיועדת לילדים מתחת לגיל 13. אם ילד מתחת לגיל 13 פתח חשבון, פנו אלינו ונמחק אותו.',
			],
		},
		{
			heading: 'שינויים ויצירת קשר',
			paragraphs: [
				'אם נשנה את המדיניות, נעדכן את התאריך בדף הזה. לכל שאלה או בקשה: ' + PRIVACY_CONTACT_EMAIL + '.',
			],
		},
	],
};
