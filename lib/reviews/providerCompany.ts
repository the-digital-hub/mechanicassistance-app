import type { AssistanceOfferSummary } from '@/lib/dao/interfaces';

/**
 * The name of the company a provider works through, to show next to the person: its trade name when it has one, else its legal name.
 * Null when the job did not go to a company, or the backend does not say (it is never made up from the person's own name).
 */
export function providerCompanyName(summary: Pick<AssistanceOfferSummary, 'providerOrganization'> | null | undefined): string | null {
    const org = summary?.providerOrganization;
    const name = (org?.tradeName ?? '').trim() || (org?.name ?? '').trim();
    return name || null;
}
