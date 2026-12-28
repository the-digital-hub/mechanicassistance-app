import { jobOpeningDAO } from '../../dao/JobOpeningDAO';

// JOBS_LIVE is on, so withdraw goes to the backend: the contract is `DELETE /api/job-openings/:id/applications/me`.
jest.mock('../../api/apiClient', () => ({ apiClient: { delete: jest.fn().mockResolvedValue({}) } }));
import { apiClient } from '../../api/apiClient';

describe('withdrawing an application', () => {
    it('calls the withdraw endpoint of that opening', async () => {
        await jobOpeningDAO.withdraw('job-1');
        expect(apiClient.delete).toHaveBeenCalledWith('/api/job-openings/job-1/applications/me');
    });
});
