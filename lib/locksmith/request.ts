import type { AssistanceRequest, LocksmithDetails, LocksmithSituation } from '@/lib/dao/interfaces';

/** A locksmith request, from its list row (`assistanceType`) or its `type`: the locksmith provider's lists hold these and nothing else. */
export function isLocksmithRequest(r: { type?: string | null; assistanceType?: string | null } | null | undefined): boolean {
    return r?.assistanceType === 'locksmith' || r?.type === 'locksmith';
}

/** The `locksmithDetails` of a request as an object: some responses carry it as a JSON string. Null when it is missing or unreadable. */
export function locksmithDetailsOf(r: Pick<AssistanceRequest, 'locksmithDetails'> | null | undefined): LocksmithDetails | null {
    const raw = r?.locksmithDetails;
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(raw) as Partial<LocksmithDetails> | null;
        return parsed && typeof parsed === 'object' && typeof parsed.situation === 'string' ? { situation: parsed.situation as LocksmithSituation, lifeRiskDetected: Boolean(parsed.lifeRiskDetected) } : null;
    } catch {
        return null;
    }
}
