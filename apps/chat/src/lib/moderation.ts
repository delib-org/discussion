/**
 * Report & block — shared types (client + server). Google Play's user-generated
 * content policy requires both in any app where people post to each other.
 *
 * TODO(shared-types): move `ReportReason` / `ChatReport` / the collection name
 * into @freedi/shared-types once the chat repo consumes it from npm.
 */
export const REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export function isReportReason(value: unknown): value is ReportReason {
	return typeof value === 'string' && (REPORT_REASONS as readonly string[]).includes(value);
}

/** Firestore collection holding reports, reviewed by the app's admins. */
export const CHAT_REPORTS_COLLECTION = 'chatReports';

/** Max length of the free-text note on a report. */
export const REPORT_NOTE_MAX = 500;

export interface ChatReport {
	reportId: string;
	reason: ReportReason;
	note: string;
	reporterId: string;
	statementId: string;
	parentId: string;
	reportedUserId: string;
	/** Snapshot of the text at report time, in case it is edited or deleted. */
	statementText: string;
	status: 'open' | 'resolved';
	createdAt: number;
}
