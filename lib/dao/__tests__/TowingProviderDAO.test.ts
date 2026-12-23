const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockSaveTokens = jest.fn();
const mockKyc = jest.fn();
const mockLegal = jest.fn();
const mockConnect = jest.fn();

const mockRefresh = jest.fn();
jest.mock('../../api/apiClient', () => ({ refreshSession: (...a: unknown[]) => mockRefresh(...a), apiClient: { get: (...a: unknown[]) => mockGet(...a), post: (...a: unknown[]) => mockPost(...a), patch: (...a: unknown[]) => mockPatch(...a) } }));
jest.mock('../../auth/session', () => ({ saveTokens: (...a: unknown[]) => mockSaveTokens(...a) }));
jest.mock('../VerificationDAO', () => ({ verificationDAO: { getStatus: () => mockKyc() } }));
jest.mock('../LegalDAO', () => ({ legalDAO: { policies: () => mockLegal() } }));
jest.mock('../ConnectDAO', () => ({ connectDAO: { status: () => mockConnect() } }));

import { ApiError } from '../../api/types';
import { TowingProviderDAO, locksmithProviderDAO } from '../TowingProviderDAO';

const dao = new TowingProviderDAO();

/** Routes `apiClient.get` by path, so each test says only what differs. */
function serve(routes: Record<string, unknown>) {
    mockGet.mockImplementation(async (path: string) => {
        if (!(path in routes)) throw new Error(`unexpected GET ${path}`);
        const value = routes[path];
        if (value instanceof Error) throw value;
        return value;
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    mockKyc.mockResolvedValue({ status: 'Approved', identityVerified: true });
    mockLegal.mockResolvedValue({ policies: [{ id: 'p1' }], pending: [], hasPending: false });
    mockConnect.mockResolvedValue({ connected: false, detailsSubmitted: false, payoutsEnabled: false, canReceiveTransfers: false, requirementsDue: [] });
});

describe('enroll', () => {
    it('asks for the tow role with an empty body and keeps the fresh session', async () => {
        mockPost.mockResolvedValue({ userId: 'u1', roles: ['user', 'towing_manager'], session: { accessToken: 'a2', refreshToken: 'r2', expiresIn: 900 } });
        await dao.enroll();
        expect(mockPost).toHaveBeenCalledWith('/api/roles/self/towing_manager', {});
        expect(mockSaveTokens).toHaveBeenCalledWith({ accessToken: 'a2', refreshToken: 'r2' });
    });

    it('keeps the stored session when the server sends none', async () => {
        mockPost.mockResolvedValue({ userId: 'u1', roles: ['user', 'towing_manager'], session: null });
        await dao.enroll();
        expect(mockSaveTokens).not.toHaveBeenCalled();
    });
});

describe('getOrganization', () => {
    it('returns the towing business and skips one of another type', async () => {
        serve({
            '/api/organization-memberships': [{ organizationId: 'f1', role: 'org_admin' }, { organizationId: 't1', role: 'org_admin' }],
            '/api/organizations/f1': { id: 'f1', name: 'Fleet Co', type: 'fleet' },
            '/api/organizations/t1': { id: 't1', name: 'Tow Co', type: 'towing', onboardingCompletedAt: null },
        });
        const org = await dao.getOrganization('u1');
        expect(org).toMatchObject({ id: 't1', name: 'Tow Co', type: 'towing', onboardingCompletedAt: null, membershipRole: 'org_admin' });
    });

    it('is null when the only business is not a towing one', async () => {
        serve({ '/api/organization-memberships': [{ organizationId: 'f1' }], '/api/organizations/f1': { id: 'f1', name: 'Fleet Co', type: 'fleet' } });
        expect(await dao.getOrganization('u1')).toBeNull();
    });
});

describe('writes', () => {
    it('creates the business as type towing and only with the fields it was given', async () => {
        mockPost.mockResolvedValue({ id: 't1' });
        await dao.createOrganization({ name: 'Tow Co' });
        expect(mockPost).toHaveBeenCalledWith('/api/organizations', { type: 'towing', name: 'Tow Co' });
    });

    it('sends the insurance data and never the verified flag', async () => {
        mockPost.mockResolvedValue({ id: 'i1' });
        await dao.saveInsurance({ insuredName: 'Tow Co', carrierName: 'Acme', policyNumber: 'P-1', effectiveDate: '2026-01-01', expirationDate: '2027-01-01' });
        const [path, body] = mockPost.mock.calls[0];
        expect(path).toBe('/api/insurance-policies');
        expect(body).not.toHaveProperty('insuranceVerified');
    });

    describe('saveInsurance with a token from before the permission (MA-729)', () => {
        const policy = { insuredName: 'Lock Co', carrierName: 'Acme', policyNumber: 'P-1', effectiveDate: '2026-01-01', expirationDate: '2027-01-01' };

        it('renews the session on a 403 and tries once more', async () => {
            mockPost.mockRejectedValueOnce(new ApiError(403, 'Forbidden', null)).mockResolvedValueOnce({ id: 'i1' });
            mockRefresh.mockResolvedValue(true);
            await expect(dao.saveInsurance(policy)).resolves.toEqual({ id: 'i1' });
            expect(mockRefresh).toHaveBeenCalledTimes(1);
            expect(mockPost).toHaveBeenCalledTimes(2);
        });

        it('gives the 403 back when the renewal is not possible, and when the second try is refused too', async () => {
            mockPost.mockRejectedValue(new ApiError(403, 'Forbidden', null));
            mockRefresh.mockResolvedValueOnce(false);
            await expect(dao.saveInsurance(policy)).rejects.toMatchObject({ statusCode: 403 });
            expect(mockPost).toHaveBeenCalledTimes(1);
            mockPost.mockClear();
            mockRefresh.mockResolvedValueOnce(true);
            await expect(dao.saveInsurance(policy)).rejects.toMatchObject({ statusCode: 403 });
            expect(mockPost).toHaveBeenCalledTimes(2);
        });

        it('does not renew anything for another error', async () => {
            mockPost.mockRejectedValue(new ApiError(422, 'Invalid', null));
            await expect(dao.saveInsurance(policy)).rejects.toMatchObject({ statusCode: 422 });
            expect(mockRefresh).not.toHaveBeenCalled();
        });
    });

    it('sends the enrollment to review through the organization', async () => {
        mockPost.mockResolvedValue({});
        await dao.completeOnboarding('t1');
        expect(mockPost).toHaveBeenCalledWith('/api/organizations/t1/onboarding-complete', {});
    });
});

describe('loadSnapshot', () => {
    const everything = {
        '/api/organization-memberships': [{ organizationId: 't1', role: 'org_admin' }],
        '/api/organizations/t1': { id: 't1', name: 'Tow Co', type: 'towing', onboardingCompletedAt: null, legalName: 'Tow Co LLC', contactPersonName: 'Ana', contactPersonPhone: '+13055550100' },
        '/api/insurance-policies': [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: '2027-01-01', insuranceVerified: true }],
        '/api/mechanic-documents': [{ id: 'd1', type: 'LIABILITY_INSURANCE', status: 'approved' }],
        '/api/organization-branches': [{ id: 'b1', name: 'Doral yard', address: '1 Main St, Doral, FL', contactPhone: '+13055550111' }],
        '/api/organizations/t1/members': [{ id: 'm1' }, { id: 'm2' }],
    };

    it('puts every read into one snapshot', async () => {
        serve(everything);
        const { snapshot, failed } = await dao.loadSnapshot('u1');
        expect(failed).toEqual([]);
        expect(snapshot.userId).toBe('u1');
        expect(snapshot.kyc.identityVerified).toBe(true);
        expect(snapshot.organization?.id).toBe('t1');
        expect(snapshot.branchCount).toBe(1);
        expect(snapshot.organization).toMatchObject({ legalName: 'Tow Co LLC', contactName: 'Ana', contactPhone: '+13055550100' });
        expect(snapshot.branches).toEqual([{ id: 'b1', name: 'Doral yard', address: '1 Main St, Doral, FL', phone: '+13055550111' }]);
        expect(snapshot.membersCount).toBe(2);
        expect(snapshot.insurancePolicies[0]).toMatchObject({ carrierName: 'Acme', insuranceVerified: true });
        expect(snapshot.registeredDocuments[0]).toMatchObject({ type: 'LIABILITY_INSURANCE', status: 'approved' });
        expect(snapshot.legalPolicies).toEqual({ available: true, itemCount: 1, hasPending: false });
        expect(snapshot.connect?.canReceiveTransfers).toBe(false);
    });

    it('reads no branches or members while there is no business', async () => {
        serve({ ...everything, '/api/organization-memberships': [] });
        const { snapshot } = await dao.loadSnapshot('u1');
        expect(snapshot.organization).toBeNull();
        expect(snapshot.branchCount).toBe(0);
        expect(mockGet).not.toHaveBeenCalledWith('/api/organization-branches', expect.anything());
    });

    it('names a read that failed and does not pretend it came back empty and fine', async () => {
        serve({ ...everything, '/api/insurance-policies': new Error('403') });
        const { snapshot, failed } = await dao.loadSnapshot('u1');
        expect(failed).toEqual(['insurance']);
        expect(snapshot.insurancePolicies).toEqual([]);
        // the rest still answers
        expect(snapshot.organization?.id).toBe('t1');
    });

    it('treats the terms as unavailable when they cannot be read, so they never block the provider', async () => {
        serve(everything);
        mockLegal.mockRejectedValue(new Error('down'));
        const { snapshot, failed } = await dao.loadSnapshot('u1');
        expect(failed).toContain('legal');
        expect(snapshot.legalPolicies.available).toBe(false);
    });

    it('a identity that was never started reads as not verified', async () => {
        serve(everything);
        mockKyc.mockResolvedValue(null);
        const { snapshot } = await dao.loadSnapshot('u1');
        expect(snapshot.kyc).toMatchObject({ status: 'Not Started', identityVerified: false });
    });
});

describe('the locksmith provider (MA-726)', () => {
    it('enrolls with its own role and keeps the fresh session', async () => {
        mockPost.mockResolvedValue({ userId: 'u1', roles: ['user', 'locksmith_manager'], session: { accessToken: 'a3', refreshToken: 'r3', expiresIn: 900 } });
        await locksmithProviderDAO.enroll();
        expect(mockPost).toHaveBeenCalledWith('/api/roles/self/locksmith_manager', {});
        expect(mockSaveTokens).toHaveBeenCalledWith({ accessToken: 'a3', refreshToken: 'r3' });
    });

    it('creates its business as an organization of type locksmith', async () => {
        mockPost.mockResolvedValue({ id: 'l1' });
        await locksmithProviderDAO.createOrganization({ name: 'Key Co' });
        expect(mockPost).toHaveBeenCalledWith('/api/organizations', { type: 'locksmith', name: 'Key Co' });
    });

    it('reads only its own kind of business: a towing one is not its business, and the other way round', async () => {
        serve({
            '/api/organization-memberships': [{ organizationId: 't1', role: 'org_admin' }, { organizationId: 'l1', role: 'org_admin' }],
            '/api/organizations/t1': { id: 't1', name: 'Tow Co', type: 'towing' },
            '/api/organizations/l1': { id: 'l1', name: 'Key Co', type: 'locksmith' },
        });
        expect(await locksmithProviderDAO.getOrganization('u1')).toMatchObject({ id: 'l1', name: 'Key Co', type: 'locksmith' });
        expect(await dao.getOrganization('u1')).toMatchObject({ id: 't1', type: 'towing' });
    });

    it('is null for a towing business alone', async () => {
        serve({ '/api/organization-memberships': [{ organizationId: 't1' }], '/api/organizations/t1': { id: 't1', name: 'Tow Co', type: 'towing' } });
        expect(await locksmithProviderDAO.getOrganization('u1')).toBeNull();
    });
});
