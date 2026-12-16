/** A locksmith request, from its list row (`assistanceType`) or its `type`: the locksmith provider's lists hold these and nothing else. */
export function isLocksmithRequest(r: { type?: string | null; assistanceType?: string | null } | null | undefined): boolean {
    return r?.assistanceType === 'locksmith' || r?.type === 'locksmith';
}
