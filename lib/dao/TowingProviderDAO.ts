import { apiClient, refreshSession } from '../api/apiClient';
import { ApiError } from '../api/types';
import type { OnboardingSnapshot, OrganizationSnapshot } from '../towing/onboardingEngine';
import { connectDAO } from './ConnectDAO';
import { legalDAO } from './LegalDAO';
import { verificationDAO } from './VerificationDAO';
import type { RoleChangeResult } from './interfaces';
import { saveTokens } from '../auth/session';

/**
 * The tow provider's side of the account: enrolling as `towing_manager`, the business ("organization" of type `towing`), its
 * operating base, the insurance policy's data, and the single read that tells where the provider stands.
 *
 * Contracts are those of the 2-dic handoff (MA-TOWING-003/004), checked against the 15-dic changes: `towing_driver` is gone
 * (MA-714), tax documents are Stripe's (MA-GLOBAL-TAX-DOCUMENTATION-001) and nothing sent here is a file. Never sent from the
 * app: `insuranceVerified` (staff decides), `channel` or `role` on the identity session.
 */

type Obj = Record<string, unknown>;

const asArray = (value: unknown): Obj[] => {
    if (Array.isArray(value)) return value as Obj[];
    if (value && typeof value === 'object') {
        const wrapped = value as { items?: unknown; data?: unknown; results?: unknown };
        for (const inner of [wrapped.items, wrapped.data, wrapped.results]) if (Array.isArray(inner)) return inner as Obj[];
    }
    return [];
};
const str = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

export interface BusinessInput {
    name: string;
    legalName?: string;
    dba?: string;
    taxId?: string;
    fiscalAddress?: string;
    contactPersonName?: string;
    contactPersonPhone?: string;
}

export interface InsuranceInput {
    insuredName: string;
    carrierName: string;
    policyNumber: string;
    effectiveDate: string;
    expirationDate: string;
    coverageOccurrenceLimit?: number;
    garagekeepersLimit?: number;
}

/** Why a read came back empty, so the screen can tell "none yet" from "could not load". */
export interface SnapshotResult {
    snapshot: OnboardingSnapshot;
    /** Names of the reads that failed (the rest is trustworthy). Empty when everything answered. */
    failed: string[];
}

/** What tells a provider's business apart: its server role and the `type` of its organization. */
export interface ProviderKind {
    role: 'towing_manager' | 'locksmith_manager';
    organizationType: 'towing' | 'locksmith';
}

export class ProviderOnboardingDAO {
    constructor(private readonly kind: ProviderKind = { role: 'towing_manager', organizationType: 'towing' }) {}

    /**
     * Makes the signed-in account a provider of this kind. Nothing is created with it (no business): that is the next step. The server
     * returns a fresh session because permissions travel in the token; it replaces the stored one.
     */
    async enroll(): Promise<RoleChangeResult> {
        const result = await apiClient.post<RoleChangeResult>(`/api/roles/self/${this.kind.role}`, {});
        if (result?.session) {
            await saveTokens({ accessToken: result.session.accessToken, refreshToken: result.session.refreshToken });
        }
        return result;
    }

    /** The provider's towing business, or null. A business of another type (fleet) is never shown. */
    async getOrganization(userId: string): Promise<OrganizationSnapshot | null> {
        const memberships = asArray(await apiClient.get<unknown>('/api/organization-memberships', { userId }));
        for (const membership of memberships) {
            const orgId = str(membership.organizationId) ?? str(membership.orgId);
            if (!orgId) continue;
            const org = await apiClient.get<Obj>(`/api/organizations/${orgId}`);
            if (org && org.type === this.kind.organizationType) {
                return {
                    id: String(org.id ?? orgId),
                    name: str(org.name) ?? '',
                    type: this.kind.organizationType,
                    onboardingCompletedAt: str(org.onboardingCompletedAt),
                    membershipRole: str(membership.role) ?? str(org.membershipRole),
                    legalName: str(org.legalName),
                    contactName: str(org.contactPersonName) ?? str(org.contactName),
                    contactPhone: str(org.contactPersonPhone) ?? str(org.contactPhone),
                };
            }
        }
        return null;
    }

    createOrganization(input: BusinessInput): Promise<Obj> {
        return apiClient.post<Obj>('/api/organizations', { type: this.kind.organizationType, ...input });
    }

    updateOrganization(id: string, input: Partial<BusinessInput>): Promise<Obj> {
        return apiClient.patch<Obj>(`/api/organizations/${id}`, input);
    }

    /** Sends the enrollment to review. The server decides what it still needs; a 4xx says it. */
    completeOnboarding(id: string): Promise<Obj> {
        return apiClient.post<Obj>(`/api/organizations/${id}/onboarding-complete`, {});
    }

    /**
     * The operating base. `address` is the written address; coordinates are not sent until the backend accepts them. The contract asks for the
     * business it belongs to (`organizationId`): without it the server answers 400.
     */
    createBranch(input: { organizationId: string; name: string; address: string; contactPhone?: string }): Promise<Obj> {
        return apiClient.post<Obj>('/api/organization-branches', input);
    }

    /** Changes the operating base (`PATCH /api/organization-branches/:id`): only what is sent changes. */
    updateBranch(id: string, input: { name?: string; address?: string; contactPhone?: string }): Promise<Obj> {
        return apiClient.patch<Obj>(`/api/organization-branches/${id}`, input);
    }

    /**
     * Insurance data only: no file leaves the phone while `PRIVATE_DOC_UPLOAD` is off.
     * The permission to save the account's own policy (`insurance.write.own`, MA-729) travels in the token, so an account that enrolled before it
     * existed gets a 403 until the session is renewed: one renewal, one more try. A second 403 is a real refusal.
     */
    async saveInsurance(input: InsuranceInput): Promise<Obj> {
        try {
            return await apiClient.post<Obj>('/api/insurance-policies', input);
        } catch (e) {
            if (!(e instanceof ApiError) || e.statusCode !== 403 || !(await refreshSession())) throw e;
            return apiClient.post<Obj>('/api/insurance-policies', input);
        }
    }

    /**
     * Everything the compliance centre needs, in parallel. A read that fails (network, 403) leaves that part empty and is
     * named in `failed`: the screen must not claim "nothing done" for what it could not read.
     */
    async loadSnapshot(userId: string): Promise<SnapshotResult> {
        const failed: string[] = [];
        const settle = async <T>(name: string, run: () => Promise<T>, fallback: T): Promise<T> => {
            try {
                return await run();
            } catch {
                failed.push(name);
                return fallback;
            }
        };

        const [kyc, organization, insurance, documents, legal, connect] = await Promise.all([
            settle('identity', () => verificationDAO.getStatus(), null),
            settle('business', () => this.getOrganization(userId), null),
            settle('insurance', async () => asArray(await apiClient.get<unknown>('/api/insurance-policies')), [] as Obj[]),
            settle('documents', async () => asArray(await apiClient.get<unknown>('/api/mechanic-documents')), [] as Obj[]),
            settle('legal', () => legalDAO.policies(), null),
            settle('payout', () => connectDAO.status(), null),
        ]);

        const orgId = organization?.id ?? null;
        const [branches, members] = orgId
            ? await Promise.all([
                settle('base', async () => asArray(await apiClient.get<unknown>('/api/organization-branches', { organizationId: orgId })), [] as Obj[]),
                settle('team', async () => asArray(await apiClient.get<unknown>(`/api/organizations/${orgId}/members`)), [] as Obj[]),
            ])
            : [[] as Obj[], [] as Obj[]];

        const kycStatus = (kyc as { status?: string } | null)?.status ?? 'Not Started';
        const kycObj = kyc as { identityVerified?: boolean; requiresReverification?: boolean; declineReason?: string | null; verifiedAt?: string | null } | null;

        return {
            failed,
            snapshot: {
                userId,
                kyc: {
                    status: kycStatus,
                    identityVerified: kycObj?.identityVerified === true || kycStatus === 'Approved',
                    requiresReverification: kycObj?.requiresReverification,
                    declineReason: kycObj?.declineReason ?? null,
                    verifiedAt: kycObj?.verifiedAt ?? null,
                },
                organization,
                branchCount: branches.length,
                branches: branches.map((b) => ({
                    id: String(b.id ?? ''),
                    name: str(b.name) ?? '',
                    address: str(b.address) ?? str(b.addressLine) ?? str(b.fullAddress),
                    phone: str(b.contactPhone) ?? str(b.phone),
                })),
                membersCount: members.length,
                insurancePolicies: insurance.map((p) => ({
                    id: String(p.id ?? ''),
                    carrierName: str(p.carrierName) ?? '',
                    policyNumber: str(p.policyNumber) ?? '',
                    expirationDate: str(p.expirationDate),
                    insuranceVerified: p.insuranceVerified === true,
                    declineReason: str(p.declineReason),
                })),
                registeredDocuments: documents.map((d) => ({
                    id: String(d.id ?? ''),
                    type: str(d.type) ?? '',
                    status: d.status === 'approved' || d.status === 'declined' ? (d.status as 'approved' | 'declined') : 'pending',
                })),
                legalPolicies: {
                    available: !!legal,
                    itemCount: legal?.policies.length ?? 0,
                    hasPending: legal?.hasPending ?? false,
                },
                connect: connect
                    ? {
                        connected: connect.connected,
                        detailsSubmitted: connect.detailsSubmitted,
                        payoutsEnabled: connect.payoutsEnabled,
                        canReceiveTransfers: connect.canReceiveTransfers,
                    }
                    : null,
            },
        };
    }
}

/** Kept under its old name: every tow screen and the tests use it. */
export class TowingProviderDAO extends ProviderOnboardingDAO {}

export const towingProviderDAO = new ProviderOnboardingDAO({ role: 'towing_manager', organizationType: 'towing' });
/** The locksmith's own setup (MA-726): the role `locksmith_manager` and an organization of type `locksmith`, as the locksmith portal reads it. */
export const locksmithProviderDAO = new ProviderOnboardingDAO({ role: 'locksmith_manager', organizationType: 'locksmith' });
