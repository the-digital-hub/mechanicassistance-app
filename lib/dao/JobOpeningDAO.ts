import { apiClient } from '../api/apiClient';
import { ApiError } from '../api/types';
import { JOBS_LIVE, type JobOpening } from '../jobs';
import { sampleOpenings } from '../jobs/sample';

export interface ApplyInput { message?: string }

/** Job board, technician side. Contract: docs/backend-job-board.md */
export class JobOpeningDAO {
    // Only used while JOBS_LIVE is off (development builds): nothing reaches the backend.
    private sample: JobOpening[] | null = null;
    private sampleAlerts = false;
    private samples(): JobOpening[] {
        if (!this.sample) this.sample = sampleOpenings();
        return this.sample;
    }
    // Development samples only: the real backend sends the name once the business answers the application, not on applying.
    private seen(o: JobOpening): JobOpening {
        return o.applied ? o : { ...o, employerName: null };
    }

    /** Open openings near the technician (the backend uses the last known position), not expired. */
    async list(): Promise<JobOpening[]> {
        if (!JOBS_LIVE) return this.samples().map((o) => this.seen(o));
        return apiClient.get<JobOpening[]>('/api/job-openings');
    }

    async get(id: string): Promise<JobOpening | null> {
        if (!JOBS_LIVE) {
            const found = this.samples().find((o) => o.id === id);
            return found ? this.seen(found) : null;
        }
        try {
            return await apiClient.get<JobOpening>(`/api/job-openings/${id}`);
        } catch (e) {
            if (e instanceof ApiError && e.statusCode === 404) return null;
            throw e;
        }
    }

    /**
     * Sends the application. The backend takes the technician's name, phone, email, specialties, certifications, area and
     * availability from the profile, and keeps a copy of what was shared. 409 when already applied.
     */
    async apply(id: string, input: ApplyInput): Promise<void> {
        if (!JOBS_LIVE) {
            this.samples().forEach((o) => { if (o.id === id) o.applied = true; });
            return;
        }
        await apiClient.post(`/api/job-openings/${id}/applications`, { ...input, consent: true });
    }

    /**
     * Takes the application back while the business has not answered it. The opening goes back to "not applied" and the
     * technician can apply again. Backend: `DELETE /api/job-openings/:id/applications/me` (MA-709).
     */
    async withdraw(id: string): Promise<void> {
        if (!JOBS_LIVE) {
            this.samples().forEach((o) => { if (o.id === id) o.applied = false; });
            return;
        }
        await apiClient.delete(`/api/job-openings/${id}/applications/me`);
    }

    /** Whether the technician wants an alert (push and dashboard card) for new openings near them. Off until they say so. */
    async getAlerts(): Promise<boolean> {
        if (!JOBS_LIVE) return this.sampleAlerts;
        const r = await apiClient.get<{ enabled: boolean }>('/api/job-alerts/me');
        return !!r?.enabled;
    }

    async setAlerts(enabled: boolean): Promise<boolean> {
        if (!JOBS_LIVE) { this.sampleAlerts = enabled; return enabled; }
        const r = await apiClient.put<{ enabled: boolean }>('/api/job-alerts/me', { enabled });
        return !!r?.enabled;
    }
}

export const jobOpeningDAO = new JobOpeningDAO();
