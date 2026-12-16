import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useVerification } from '@/context/VerificationContext';
import { useMembershipDue } from '@/hooks/useMembershipDue';
import type { UserData } from '@/lib/dao/interfaces';
import { mechanicDocumentsDAO } from '@/lib/dao/MechanicDocumentsDAO';
import { useLegalPending } from '@/hooks/useLegalPending';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { isProviderUser, isTowProvider } from '@/lib/roles/activeRole';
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
    /** The tow provider's setup is not complete (identity, business, base, insurance or terms). */
    towSetup: boolean;
    /** How each step of the tow setup stands, in order, so the profile can list them under its setup group. Empty while it is not fully read. */
    towSteps: Partial<Record<SetupStepKey, SetupRowState>>;
    /** Name of the provider's tow company, for the header of the profile; null while it is not known (or when it is not a tow provider). */
    towCompany: string | null;
}

/**
 * The pending things inside the profile menu, so the menu can say so on the group that holds them (a pill with how many) and on the row
 * itself. Read again each time the profile is reached, so what was just done is gone from here.
 */
export function useProfilePending(user: UserData | null | undefined): ProfilePending {
    // The tow mode of a technician's account has none of the technician's pending things.
    const isTechnician = user?.role === 'mechanic' && !isTowProvider(user);
    const role = user?.role;
    const { isApproved, hasLoaded } = useVerification();
    const membershipDue = useMembershipDue(user?.id, isProviderUser(user) ? 'mechanic' : user ? 'user' : undefined, !!user);
    const [hasDocuments, setHasDocuments] = useState<boolean | null>(null);
    const hasLegalPending = useLegalPending(user?.id, role);
    const isTow = isTowProvider(user);
    const [towSetup, setTowSetup] = useState(false);
    const [towSteps, setTowSteps] = useState<Partial<Record<SetupStepKey, SetupRowState>>>({});
    const [towCompany, setTowCompany] = useState<string | null>(null);
    useFocusEffect(
        useCallback(() => {
            const userId = user?.id;
            if (!isTow || !userId) return undefined;
            let active = true;
            towingProviderDAO.loadSnapshot(userId)
                .then(({ snapshot, failed }) => {
                    // A read that failed is not "nothing done": claim a pending setup only when everything was read.
                    if (!active || !snapshot) return;
                    const company = snapshot.organization?.name?.trim();
                    if (company) setTowCompany(company);
                    if (failed.length > 0) return;
                    const summary = summarize(snapshot);
                    const progress = setupProgress(snapshot, summary);
                    setTowSetup(!!progress && !progress.complete);
                    setTowSteps(setupRowStates(snapshot, summary));
                })
                .catch(() => undefined);
            return () => { active = false; };
        }, [isTow, user?.id]),
    );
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
        towSetup: isTow && towSetup,
        towSteps: isTow ? towSteps : {},
        towCompany: isTow ? towCompany : null,
    };
}
