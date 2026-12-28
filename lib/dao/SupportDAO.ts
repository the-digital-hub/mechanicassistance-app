import { apiClient } from '../api/apiClient';
import { ApiError } from '../api/types';

export type ReportCategory = 'abusive' | 'review' | 'unsafe' | 'other';

export interface ReportPayload {
    category: ReportCategory;
    description: string;
    /** What the report is about (a conversation id, for instance), when it was started from there. */
    reference?: string;
}

/**
 * Reports of abusive messages, fake reviews or unsafe behaviour. `POST /api/support/reports` is requested from the backend (backlog BB): until it
 * is deployed the call answers 404/405 and the screen falls back to the email report.
 */
class SupportDAO {
    send(payload: ReportPayload): Promise<unknown> {
        return apiClient.post('/api/support/reports', payload);
    }

    /** True when the server does not have the endpoint yet (so the caller can use email instead of telling the person it failed). */
    isMissing(error: unknown): boolean {
        return error instanceof ApiError && [404, 405, 501].includes(error.statusCode);
    }
}

export const supportDAO = new SupportDAO();
