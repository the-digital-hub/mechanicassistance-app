import { RoleChoice } from "@/components/auth/RoleChoice";
import { GradientLayout } from "@/components/ui/GradientLayout";
import { useUser } from "@/context/UserContext";
import { ApiError } from "@/lib/api/types";
import { userDAO } from "@/lib/dao/UserDAO";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from 'react-native';
import { appAlert } from '@/lib/ui/appAlert';
import { alertOpenWork, alertRoleSwitchBlocked } from '@/lib/roles/roleSwitchMessages';
import type { ActiveRole } from '@/lib/roles/activeRole';
import { isLocksmithProvider, isTowProvider } from '@/lib/roles/activeRole';
import { TOWING_FLAGS } from '@/lib/config/towingOnboardingFlags';
import { TOWING_OPERATION_ON } from '@/lib/towing/operation';

/**
 * Roles the app can actually run as. Towing is offered once the tow operation is on: while the server does not take it as an active role
 * (`ROLE_SWITCH` off) it runs as a local mode of the account (`towMode`). The locksmith runs as a local mode too (`locksmithMode`); it is
 * listed here and kept only when the account holds the role.
 */
const activatable = (): ActiveRole[] => (TOWING_FLAGS.ROLE_SWITCH || TOWING_OPERATION_ON ? ["user", "mechanic", "towing_manager", "locksmith_manager"] : ["user", "mechanic", "locksmith_manager"]);

/**
 * Shown right after the credentials are accepted, only when the account holds
 * more than one role: pick where to go and enter that role directly. Same data
 * as the profile's "Switch role", without the switch UI. With a single role it
 * just forwards to the dashboard, so every sign-in path can land here.
 */
export default function ChooseRoleScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { user, isLoading, switchRole, logout, updateUser } = useUser();
  const [busy, setBusy] = useState<ActiveRole | null>(null);

  // The sign-in response does not always carry every role (the full profile is merged in
  // the background), so read them here before deciding whether there is anything to ask.
  const [loadedRoles, setLoadedRoles] = useState<string[] | null>(null);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    userDAO
      .getById(userId)
      .then((fresh) => alive && setLoadedRoles(fresh?.roles ?? []))
      .catch(() => alive && setLoadedRoles([]));
    return () => {
      alive = false;
    };
  }, [userId]);

  const held = useMemo(() => {
    const roles = new Set<string>([...(user?.roles ?? []), ...(loadedRoles ?? [])]);
    if (user) roles.add(user.role);
    return activatable().filter((r) => roles.has(r));
  }, [user, loadedRoles]);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/onboarding");
    } else if (loadedRoles !== null && held.length < 2) {
      router.replace("/(tabs)/dashboard");
    }
  }, [isLoading, user, loadedRoles, held.length, router]);

  const enter = async (role: ActiveRole) => {
    if (busy || !user) return;
    setBusy(role);
    try {
      // Already the active role: nothing to switch, just go in.
      let openWork: Awaited<ReturnType<typeof switchRole>> | undefined;
      if (role === "locksmith_manager") {
        await updateUser({ locksmithMode: true, towMode: false }, false);
      } else if (role === "towing_manager" && !TOWING_FLAGS.ROLE_SWITCH) {
        await updateUser({ towMode: true, locksmithMode: false }, false);
      } else if (role !== "towing_manager" && (user.towMode || user.locksmithMode) && role === user.role) {
        await updateUser({ towMode: false, locksmithMode: false }, false);
      } else if (role !== user.role || user.towMode || user.locksmithMode) {
        openWork = await switchRole(role);
      }
      router.replace("/(tabs)/dashboard");
      alertOpenWork(openWork, t, i18n.language);
    } catch (err) {
      const status = err instanceof ApiError ? err.statusCode : null;
      const name = t(`profile.switchRole.roles.${role}.label`);
      if (status === 409) {
        alertRoleSwitchBlocked(err, t, router);
      } else if (status === 403) {
        appAlert(t("profile.switchRole.notHeldTitle"), t("profile.switchRole.notHeldMessage", { role: name }));
      } else {
        appAlert(t("profile.switchRole.failedTitle"), t("profile.switchRole.failedMessage"));
      }
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    try {
      await logout();
    } finally {
      router.replace("/onboarding");
    }
  };

  if (isLoading || !user || loadedRoles === null || held.length < 2) {
    return (
      <GradientLayout>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color="#FFFFFF" />
        </View>
      </GradientLayout>
    );
  }

  return <RoleChoice roles={held} lastUsed={isLocksmithProvider(user) ? "locksmith_manager" : isTowProvider(user) ? "towing_manager" : user.role} busy={busy} onPick={enter} onSignOut={signOut} />;
}
