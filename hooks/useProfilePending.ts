import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useVerification } from '@/context/VerificationContext';
import { useMembershipDue } from '@/hooks/useMembershipDue';
import type { UserData } from '@/lib/dao/interfaces';
import { mechanicDocumentsDAO } from '@/lib/dao/MechanicDocumentsDAO';
import { useLegalPending } from '@/hooks/useLegalPending';
import { locksmithProviderDAO, towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { isLocksmithProvider, isProviderUser, isTowProvider } from '@/lib/roles/activeRole';
import { summarize } from '@/lib/towing/onboardingEngine';
import { setupProgress } from '@/lib/towing/setupProgress';
import { type SetupRowState, type SetupStepKey, setupRowStates } from '@/lib/towing/setupSteps';

/** What is still pending in the profile, by item (each is false while it is not known: nothing is claimed that is not sure). */
export interface ProfilePending {
    /** Identity check with Didit (technician). */
    identity: boolean;
    /** ASE certification not verified (technician). */
    ase: boolean;
    /** No legal documents uploaded yet (technician). */
    legal: boolean;
    /** The plan of the role is not paid (both roles). */
    membership: boolean;
    /** A legal text has a new version to accept. */
    privacy: boolean;
    /** The provider's setup is not complete (identity, business, base, insurance or terms): the tow provider's, or the locksmith's in its mode. */
    towSetup: boolean;
    /** How each step of that setup stands, in order, so the profile can list them under its setup group. Empty while it is not fully read. */
    towSteps: Partial<Record<SetupStepKey, SetupRowState>>;
    /** Name of the provider's company, for the header of the profile; null while it is not known (or when it is neither a tow provider nor a locksmith). */
    towCompany: string | null;
}

/**
 * The pending things inside the profile menu, so the menu can say so on the group that holds them (a pill with how many) and on the row
 * itself. Read again each time the profile is reached, so what was just done is gone from here.
 */
export function useProfilePending(user: UserData | null | undefined): ProfilePending {
    // The tow and locksmith modes of a technician's account have none of the technician's pending things.
    const isTechnician = user?.role === 'mechanic' && !isTowProvider(user) && !isLocksmithProvider(user);
    const role = user?.role;
    const { isApproved, hasLoaded } = useVerification();
    const membershipDue = useMembershipDue(user?.id, isProviderUser(user) ? 'mechanic' : user ? 'user' : undefined, !!user);
    const [hasDocuments, setHasDocuments] = useState<boolean | null>(null);
    const hasLegalPending = useLegalPending(user?.id, role);
    // Which provider's setup this is: each reads its own business, and what was read for one is never shown under the other.
    const vertical = isLocksmithProvider(user) ? 'locksmith' : isTowProvider(user) ? 'towing' : null;
    const [read, setRead] = useState<{ vertical: string; setup: boolean; steps: Partial<Record<SetupStepKey, SetupRowState>>; company: string | null } | null>(null);
    useFocusEffect(
        useCallback(() => {
            const userId = user?.id;
            if (!vertical || !userId) return undefined;
            let active = true;
            const dao = vertical === 'locksmith' ? locksmithProviderDAO : towingProviderDAO;
            dao.loadSnapshot(userId)
                .then(({ snapshot, failed }) => {
                    // A read that failed is not "nothing done": claim a pending setup only when everything was read.
                    if (!active || !snapshot) return;
                    const company = snapshot.organization?.name?.trim() || null;
                    const complete = failed.length === 0;
                    const summary = complete ? summarize(snapshot) : null;
                    const progress = summary ? setupProgress(snapshot, summary) : null;
                    setRead((prev) => {
                        const before = prev?.vertical === vertical ? prev : { vertical, setup: false, steps: {}, company: null };
                        if (!summary) return company ? { ...before, company } : before;
                        return { vertical, setup: !!progress && !progress.complete, steps: setupRowStates(snapshot, summary), company: company ?? before.company };
                    });
                })
                .catch(() => undefined);
            return () => { active = false; };
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [vertical, user?.id]),
    );
    const mine = vertical && read?.vertical === vertical ? read : null;
    useFocusEffect(
        useCallback(() => {
            if (!isTechnician) return undefined;
            let active = true;
            mechanicDocumentsDAO.list().then((l) => { if (active) setHasDocuments(l.length > 0); }).catch(() => undefined);
            return () => { active = false; };
        }, [isTechnician]),
    );
    return {
        identity: isTechnician && hasLoaded && !isApproved,
        ase: isTechnician && user?.mechanicDetails?.aseStatus !== 'verified',
        legal: isTechnician && hasDocuments === false,
        membership: !!membershipDue,
        privacy: hasLegalPending,
        towSetup: !!mine?.setup,
        towSteps: mine?.steps ?? {},
        towCompany: mine?.company ?? null,
    };
}
