import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { FONT } from '@/lib/ui/fonts';
import { isActivatable, SwitchRoleSheet } from '@/components/profile/SwitchRoleSheet';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { AseStatusBadge } from '@/components/ui/AseStatusBadge';
import { useNewPayment } from '@/hooks/useNewPayment';
import { JOBS_ENABLED } from '@/lib/jobs';
import { useJobOpenings } from '@/lib/jobs/hooks';
import { VerificationBadge } from '@/components/ui/VerificationBadge';
import { useUser } from '@/context/UserContext';
import { useAppointments } from '@/context/AppointmentsContext';
import { useMechanicStatus } from '@/context/MechanicStatusContext';
import { useProfilePending } from '@/hooks/useProfilePending';
import { Stars } from '@/components/offer/OfferSections';
import { ReviewsSheet } from '@/components/profile/ReviewsSheet';
import { useProfileReviews } from '@/hooks/useProfileReviews';
import { ratingsFromAppointments } from '@/lib/reviews/fromAppointments';
import { ApiError } from '@/lib/api/types';
import { appointmentDAO } from '@/lib/dao/AppointmentDAO';
import type { MechanicStats } from '@/lib/dao/interfaces';
import type { AddableRole, AppRole } from '@/lib/dao/interfaces';
import { addressDAO } from '@/lib/dao/AddressDAO';
import { mediaDAO } from '@/lib/dao/MediaDAO';
import { vehicleDAO } from '@/lib/dao/VehicleDAO';
import { setAppLanguage } from '@/lib/i18n';
import { startAddRoleFromProfile } from '@/lib/setup-add-role';
import { installedVersionLabel } from '@/lib/appVersion';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { RotatingChevron } from '@/components/ui/RotatingChevron';
import { ArrowLeftRight, Award, Globe, BadgeCheck, BadgePercent, Briefcase, BriefcaseBusiness, Camera, Car, Check, ChevronLeft, ChevronRight, Circle, Clock, CreditCard, Crown, FileText, HelpCircle, Lock, LogOut, MapPin, Settings, User, Wallet, ShieldCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { appAlert } from '@/lib/ui/appAlert';
import { alertOpenWork, alertRoleSwitchBlocked } from '@/lib/roles/roleSwitchMessages';
import { MechanicStatusSheet } from '@/components/profile/MechanicStatusSheet';
import { TYPE } from '@/lib/ui/type';
import { mechanicStatusColor } from '@/lib/mechanicStatusUi';

/** The dropdowns' motion, the same as the issue pickers: soft and short. */
const MENU_GLIDE = LinearTransition.duration(220);

export default function ProfileScreen() {
  const tabInset = useTabBarInset();
  const router = useRouter();
  const { user, isLoading, updateUser, logout, switchRole } = useUser();
  const { mechanicStatus, setMechanicStatus, isUpdatingStatus } = useMechanicStatus();
  const pending = useProfilePending(user);
  const newPayment = useNewPayment(user?.id, user?.role === 'mechanic');
  // The job board (technician only): its row says how many openings are new.
  const jobBoard = useJobOpenings(JOBS_ENABLED && user?.role === 'mechanic');
  const { t, i18n } = useTranslation();

  // Technician menu groups that are currently open (Account, Professional profile).
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [localProfileUri, setLocalProfileUri] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showRoleSheet, setShowRoleSheet] = useState(false);
  const [isSwitchingRole, setIsSwitchingRole] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The rating under the name; a failed load simply shows nothing.
  const isTechnician = user?.role === 'mechanic';
  const [ratingStats, setRatingStats] = useState<MechanicStats | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!isTechnician) return;
      appointmentDAO.getMyStats().then(setRatingStats).catch(() => undefined);
    }, [isTechnician]),
  );
  // How many addresses/vehicles the user has, so the menu speaks in singular when there is one.
  const [counts, setCounts] = useState<{ addresses: number | null; vehicles: number | null }>({ addresses: null, vehicles: null });
  const userId = user?.id;
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      addressDAO.getByUser(userId).then((l) => setCounts((c) => ({ ...c, addresses: l.length }))).catch(() => undefined);
      if (!isTechnician) vehicleDAO.getByUser(userId).then((l) => setCounts((c) => ({ ...c, vehicles: l.length }))).catch(() => undefined);
    }, [userId, isTechnician]),
  );
  // A vehicle owner has no stats endpoint: their rating is what technicians gave them
  // on each job (`clientRating`), averaged over the appointments already loaded.
  const { appointments } = useAppointments();
  const ownerRating = useMemo<MechanicStats | null>(() => {
    if (isTechnician) return null;
    const given = appointments
      .map((a) => Number(a.clientRating))
      .filter((r) => Number.isFinite(r) && r > 0);
    const avg = given.length ? Math.round((given.reduce((sum, r) => sum + r, 0) / given.length) * 10) / 10 : null;
    return { avgRating: avg, ratingCount: given.length, completedCount: 0 };
  }, [appointments, isTechnician]);
  const profileRating = isTechnician ? ratingStats : ownerRating;
  // Tapping the stars opens the ratings behind them, with dates and comments.
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const profileReviews = useProfileReviews(reviewsOpen, ratingsFromAppointments(appointments, isTechnician));

  const currentRole: AppRole = user?.role === 'mechanic' ? 'mechanic' : 'user';
  const roleName = (role: AddableRole) => t(`profile.switchRole.roles.${role}.label`);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (result.canceled) return;
    const localUri = result.assets[0].uri;
    setLocalProfileUri(localUri);
    setIsUploadingPhoto(true);
    try {
      const uploaded = await mediaDAO.uploadPhoto(localUri);
      await updateUser({ profileImage: uploaded.url });
    } catch {
      appAlert(t('profile.modals.uploadFailedTitle'), t('profile.modals.uploadFailedMessage'));
      setLocalProfileUri(null);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  useEffect(() => {
    // (Not while logging out: handleLogout navigates by itself, and two replaces at once left the screen on the spinner.)
    if (!isLoading && !user && !isLoggingOut) {
      // Back to the entry route, which decides: resume a registration left half-way, or onboarding.
      router.replace('/entry');
    }
  }, [isLoading, user, isLoggingOut, router]);

  const changeStatus = async (status: 'available' | 'busy' | 'offline') => {
    if (status === mechanicStatus || isUpdatingStatus) return;

    try {
      await setMechanicStatus(status);
    } catch {
      appAlert(t('profile.availabilityFailedTitle'), t('profile.availabilityFailedMessage'));
    }
  };

  // The app's own alert (like every other confirmation): the icon tile, the question, a main button and the way out.
  const askLogout = () => {
    appAlert(
      t('profile.modals.logoutTitle'),
      undefined,
      [
        { text: t('profile.menu.logout'), onPress: () => { void handleLogout(); } },
        { text: t('common.cancel'), style: 'cancel' },
      ],
      { tone: 'info', icon: 'log-out-outline' },
    );
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      // The alert is a native modal: navigating while it is still closing can be swallowed on iOS, so the navigation waits for it to be gone.
      setTimeout(() => router.replace('/onboarding'), 450);
      // Stays "logging out" a moment so the guard below does not navigate on top of this replace; if this screen is somehow still here
      // afterwards, the guard takes over as the way out.
      setTimeout(() => setIsLoggingOut(false), 2500);
    }
  };

  // A held role is switched to; one the account lacks opens its sign-up, on
  // this same session (lib/setup-add-role.ts).
  const handlePickRole = async (role: AddableRole, isHeld: boolean) => {
    if (isSwitchingRole || !user) return;
    setShowRoleSheet(false);
    setIsSwitchingRole(true);
    try {
      // Towing enrolls with its own endpoint (no wizard): the account gets the role and lands on the compliance centre.
      if (role === 'towing_manager' && !isHeld) {
        const enrolled = await towingProviderDAO.enroll();
        await updateUser({ roles: enrolled.roles, permissions: enrolled.permissions }, false);
        router.push('/towing-onboarding' as any);
        return;
      }
      // A held tow role that cannot be run yet goes to its centre instead of switching.
      if (role === 'towing_manager' && isHeld && !isActivatable(role)) {
        router.push('/towing-onboarding' as any);
        return;
      }
      if (!isHeld) {
        router.push((await startAddRoleFromProfile(user, role)) as any);
        return;
      }
      const openWork = await switchRole(role as AppRole);
      setToast(t('profile.switchRole.toastSwitched', { role: roleName(role) }));
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 2400);
      router.replace('/(tabs)/dashboard');
      alertOpenWork(openWork, t, i18n.language);
    } catch (err) {
      const status = err instanceof ApiError ? err.statusCode : null;
      if (!isHeld) {
        appAlert(t('profile.switchRole.failedTitle'), t('profile.switchRole.startFailed'));
      } else if (status === 409) {
        alertRoleSwitchBlocked(err, t, router);
      } else if (status === 403) {
        appAlert(
          t('profile.switchRole.notHeldTitle'),
          t('profile.switchRole.notHeldMessage', { role: roleName(role) }),
        );
      } else {
        appAlert(t('profile.switchRole.failedTitle'), t('profile.switchRole.failedMessage'));
      }
    } finally {
      setIsSwitchingRole(false);
    }
  };

  const getStatusColor = mechanicStatusColor;

  const statusOptions: Array<{ id: 'available' | 'busy' | 'offline', label: string, description: string }> = [
    {
      id: 'available',
      label: t('profile.availability.available'),
      description: t('profile.availability.availableDesc')
    },
    {
      id: 'busy',
      label: t('profile.availability.busy'),
      description: t('profile.availability.busyDesc')
    },
    {
      id: 'offline',
      label: t('profile.availability.offline'),
      description: t('profile.availability.offlineDesc')
    },
  ];

  return (
    <View className="flex-1 px-[20px] pt-4" style={{ backgroundColor: '#F6F8FC' }}>
      {isLoading || !user ? (
        <View className="flex-1">
          <SkeletonCards count={3} />
        </View>
      ) : (
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabInset }}>
        {/* Section Badge */}
        <View className="flex-row items-center justify-between" style={{ marginTop: 18, marginBottom: 16 }}>
          <View className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF' }}>
            <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
            <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">
              {t('profile.badge')}
            </Text>
          </View>
        </View>

        {/* Title */}
        <Text className="text-gray-900 font-outfit-bold mb-3" style={TYPE.screenTitle}>{t('profile.title')}</Text>

        {/* Subtitle */}
        <Text className="text-gray-500 font-outfit-regular text-base mb-8">
          {t('profile.subtitle')}
        </Text>

        {/* User Info Card: avatar on the left, name, rating and badges on the right */}
        <View className="bg-white rounded-3xl mb-8 flex-row items-center" style={{ padding: 16, gap: 16, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 }}>
          {/* Avatar Circle with Initials or Image */}
          <View className="rounded-full justify-center items-center overflow-hidden" style={{ width: 80, height: 80, backgroundColor: '#0047AB', shadowColor: '#0047AB', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 }}>
            {localProfileUri ? (
              <Image source={{ uri: localProfileUri }} className="w-full h-full" />
            ) : user.profileImage ? (
              <Image source={{ uri: user.profileImage }} className="w-full h-full" />
            ) : (
              <Text className="text-3xl font-outfit-bold text-white">
                {user.name && user.surname ? (user.name[0] + user.surname[0]).toUpperCase() : 'U'}
              </Text>
            )}
            {isUploadingPhoto && (
              <View className="absolute inset-0 bg-black/40 items-center justify-center">
                <ActivityIndicator color="#fff" />
              </View>
            )}
          </View>

          <View style={{ flex: 1, gap: 6 }}>
            {/* Name */}
            <Text className="font-outfit-bold" style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.3, color: '#0B1530' }} numberOfLines={2}>
              {user.name} {user.surname}
            </Text>

            {/* Rating: the technician's own stats, or what technicians gave the owner */}
            {profileRating && (
              <TouchableOpacity
                onPress={() => setReviewsOpen(true)}
                disabled={!(profileRating.ratingCount > 0)}
                activeOpacity={0.7}
                accessibilityRole="button"
                testID="profile-rating"
                className="flex-row items-center self-start" style={{ gap: 6 }}>
                {profileRating.avgRating != null && Number.isFinite(Number(profileRating.avgRating)) ? (
                  <>
                    <Stars rating={Number(profileRating.avgRating)} size={15} />
                    <Text className="font-outfit-semibold" style={{ fontSize: 14, color: '#0B1530' }}>
                      {t('appointments.list.card.ratingValue', { rating: Number(profileRating.avgRating).toFixed(1), count: profileRating.ratingCount })}
                    </Text>
                  </>
                ) : (
                  <Text className="font-outfit-medium" style={{ fontSize: 14, color: '#6B7490' }}>{t('appointments.list.card.noRatings')}</Text>
                )}
                {profileRating.ratingCount > 0 ? <ChevronRight size={18} color="#0047AB" /> : null}
              </TouchableOpacity>
            )}

            {/* Role + identity verification badges. Wraps: a mechanic can show three pills (role, identity, ASE). */}
            <View className="flex-row flex-wrap items-center" style={{ gap: 6 }}>
              <View className="px-3 py-1.5 rounded-full" style={{ backgroundColor: '#E9F1FF' }}>
                <Text className="text-blue-600 font-outfit-semibold capitalize" style={{ fontSize: 13 }}>
                  {user.role === 'mechanic' ? t('profile.roleMechanic') : t('profile.roleOwner')}
                </Text>
              </View>
              <VerificationBadge />
              <AseStatusBadge />
            </View>
          </View>
        </View>

        {/* Language: one slim row, with both languages written out in full and the one in use filled. */}
        <View className="bg-white rounded-2xl mb-6 flex-row items-center justify-between" style={{ paddingVertical: 10, paddingLeft: 14, paddingRight: 10, gap: 10, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 }} testID="profile-language-card">
          <View className="flex-row items-center" style={{ gap: 10 }}>
            <Globe size={20} color="#1E56E3" />
            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#0B1530' }}>{t('settingsMenu.language')}</Text>
          </View>
          <View className="flex-row" style={{ padding: 3, gap: 3, borderRadius: 12, backgroundColor: '#EEF2FA' }}>
            {([{ code: 'en', label: 'English' }, { code: 'es', label: 'Español' }] as const).map(({ code, label }) => {
              const on = (i18n.language?.startsWith('es') ? 'es' : 'en') === code;
              return (
                <TouchableOpacity
                  key={code}
                  onPress={() => setAppLanguage(code)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  className="items-center justify-center"
                  style={{ minHeight: 36, minWidth: 80, paddingHorizontal: 10, borderRadius: 9, backgroundColor: on ? '#1E56E3' : 'transparent' }}
                  testID={`profile-lang-${code}`}
                >
                  <Text style={{ fontFamily: on ? FONT.bold : FONT.medium, fontSize: 14, color: on ? '#FFFFFF' : '#4A5470' }}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Status Block - Only for Mechanics */}
        {user?.role === 'mechanic' && (
          <View className="bg-white rounded-3xl p-6 mb-8" style={{
            shadowColor: '#0E2F8A',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 4,
            elevation: 3,
          }}>
            {/* Header with Title */}
            <Text style={{ fontFamily: FONT.semibold, fontSize: 18, color: '#111827' }} className="mb-4">
              {t('profile.availability.heading')}
            </Text>

            {/* Status Options */}
            <View className="flex-row gap-2 mb-4">
              {statusOptions.map((option) => {
                const optionStyles = (() => {
                  switch (option.id) {
                    case 'available':
                      return { bgColor: '#ECFDF5', borderColor: '#D1FAE5', textColor: '#111827' };
                    case 'busy':
                      return { bgColor: '#FEF3C7', borderColor: '#FCD34D', textColor: '#111827' };
                    case 'offline':
                      return { bgColor: '#F3F4F6', borderColor: '#D1D5DB', textColor: '#6B7280' };
                    default:
                      return { bgColor: '#F3F4F6', borderColor: '#D1D5DB', textColor: '#6B7280' };
                  }
                })();

                return (
                  <TouchableOpacity
                    key={option.id}
                    onPress={() => changeStatus(option.id)}
                    disabled={isUpdatingStatus}
                    className="flex-1 rounded-[14px] items-center justify-center"
                    style={{
                      minHeight: 52,
                      paddingHorizontal: 4,
                      backgroundColor: mechanicStatus === option.id ? optionStyles.bgColor : '#F9FAFB',
                      borderColor: mechanicStatus === option.id ? optionStyles.borderColor : '#E5E7EB',
                      borderWidth: 1,
                    }}
                    testID={`profile-status-${option.id}`}
                  >
                    {/* The dot sits in the corner: the whole width of the button is for the word. All three share one size, the one the longest ("Desconectado") fits in, so none looks different. */}
                    <View style={{ position: 'absolute', top: 7, right: 7 }}>
                      <Circle size={8} color={getStatusColor(option.id)} fill={getStatusColor(option.id)} />
                    </View>
                    <Text numberOfLines={1} allowFontScaling={false} style={{ color: mechanicStatus === option.id ? optionStyles.textColor : '#9CA3AF', fontFamily: FONT.semibold, fontSize: 13 }}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Description */}
            <Text style={{ color: '#4B5563', fontFamily: FONT.regular, fontSize: 15, lineHeight: 20 }}>
              {mechanicStatus === 'available'
                ? t('profile.availability.descAvailable')
                : mechanicStatus === 'busy'
                ? t('profile.availability.descBusy')
                : t('profile.availability.descOffline')}
            </Text>
          </View>
        )}

        {/* Menu Items Card */}
        {(() => {
          type MenuItem = {
            key: string;
            icon: typeof User;
            label: string;
            route?: string;
            value?: string;
            action?: () => void;
            busy?: boolean;
            color?: string;
            /** A group: tapping it opens/closes these, shown with the same row design. */
            children?: MenuItem[];
            /** Something to do inside this row: a small amber label ("Verify", "Missing", "Pay"); its group counts them. */
            badge?: string;
          };
          const switchRole: MenuItem = {
            key: 'switchRole',
            icon: ArrowLeftRight,
            label: t('profile.switchRole.menu'),
            action: () => setShowRoleSheet(true),
            busy: isSwitchingRole,
          };
          const logout: MenuItem = { key: 'logout', icon: LogOut, label: t('profile.menu.logout'), action: askLogout, color: '#CF6B6B' };
          const technicianMenu: MenuItem[] = [
            {
              key: 'account',
              icon: User,
              label: t('profile.groups.account'),
              children: [
                { key: 'personalInfo', icon: User, label: t('profile.menu.personalInfo'), route: '/personal-info' },
                { key: 'savedAddresses', icon: MapPin, label: t(counts.addresses === 1 ? 'profile.menu.savedAddressesOne' : 'profile.menu.savedAddresses'), route: '/(tabs)/addresses' },
                { key: 'membership', icon: Crown, label: t('profile.menu.membership'), route: '/membership', badge: pending.membership ? t('profile.pending.pay') : undefined },
                { key: 'privacy', icon: Lock, label: t('profile.menu.privacy'), route: '/privacy', badge: pending.privacy ? t('profile.pending.update') : undefined },
              ],
            },
            {
              key: 'professional',
              icon: Briefcase,
              label: t('profile.groups.professional'),
              children: [
                { key: 'schedule', icon: Clock, label: t('profile.menu.schedule'), route: '/availability' },
                { key: 'ase', icon: Award, label: t('profile.menu.ase'), route: '/ase', badge: pending.ase ? t('profile.pending.verify') : undefined },
                { key: 'otherCerts', icon: BadgeCheck, label: t('profile.menu.otherCertifications'), route: '/other-certifications' },
                { key: 'legal', icon: FileText, label: t('profile.menu.legalDocuments'), route: '/legal-documents', badge: pending.legal ? t('profile.pending.missing') : undefined },
                // Last of the group: the identity check only has a row while it is pending, and it is where the Didit verification starts.
                ...(pending.identity ? [{ key: 'identity', icon: ShieldCheck, label: t('profile.menu.identity'), route: '/verify-identity', badge: t('profile.pending.verify') }] : []),
              ],
            },
            ...(JOBS_ENABLED ? [{ key: 'jobs', icon: BriefcaseBusiness, label: t('profile.menu.jobs'), route: '/jobs', badge: jobBoard.newCount > 0 ? t('profile.pending.new') : undefined }] : []),
            { key: 'wallet', icon: CreditCard, label: t('profile.menu.wallet'), route: '/payments', badge: newPayment ? t('profile.pending.new') : undefined },
            { key: 'promotions', icon: BadgePercent, label: t('profile.menu.promotions'), route: '/promotions' },
            { key: 'help', icon: HelpCircle, label: t('profile.menu.help'), route: '/help' },
            { key: 'settings', icon: Settings, label: t('profile.menu.settings'), route: '/settings' },
            switchRole,
            logout,
          ];
          // Same shape as the technician's: an Account group, then direct links.
          const ownerMenu: MenuItem[] = [
            {
              key: 'account',
              icon: User,
              label: t('profile.groups.account'),
              children: [
                { key: 'personalInfo', icon: User, label: t('profile.menu.personalInfo'), route: '/personal-info' },
                { key: 'addresses', icon: MapPin, label: t(counts.addresses === 1 ? 'profile.menu.addressesOne' : 'profile.menu.addresses'), route: '/(tabs)/addresses' },
                { key: 'vehicles', icon: Car, label: t(counts.vehicles === 1 ? 'profile.menu.vehiclesOne' : 'profile.menu.vehicles'), route: '/vehicles' },
                { key: 'membership', icon: Crown, label: t('profile.menu.membership'), route: '/membership', badge: pending.membership ? t('profile.pending.pay') : undefined },
                { key: 'privacy', icon: Lock, label: t('profile.menu.privacy'), route: '/privacy', badge: pending.privacy ? t('profile.pending.update') : undefined },
              ],
            },
            { key: 'paymentCards', icon: Wallet, label: t('profile.menu.paymentCards'), route: '/payment-cards' },
            { key: 'help', icon: HelpCircle, label: t('profile.menu.help'), route: '/help' },
            { key: 'settings', icon: Settings, label: t('profile.menu.settings'), route: '/settings' },
            switchRole,
            logout,
          ];
          const isTechnicianMenu = user.role === 'mechanic';
          const menuItems = isTechnicianMenu ? technicianMenu : ownerMenu;

          const renderRow = (item: MenuItem, opts: { last: boolean; nested?: boolean }) => {
            const isGroup = !!item.children;
            const open = !!openGroups[item.key];
            // A group says how many things inside it are pending (even closed); a row says which one it is.
            const pendingCount = item.children ? item.children.filter((c) => !!c.badge).length : 0;
            const pendingLabel = pendingCount > 0 ? t('profile.pending.count', { count: pendingCount }) : item.badge;
            return (
              <TouchableOpacity
                key={item.key}
                className="flex-row items-center px-[20px] py-4"
                style={{
                  borderBottomWidth: opts.last && !(isGroup && open) ? 0 : 1,
                  borderBottomColor: '#F3F4F6',
                  ...(opts.nested ? { backgroundColor: '#F9FAFB', paddingLeft: 40 } : null),
                }}
                onPress={isGroup
                  ? () => setOpenGroups((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                  : item.action ? item.action : () => {
                    if (item.route) router.push(item.route as any);
                  }}
                accessibilityState={isGroup ? { expanded: open } : undefined}
              >
                <View className={`w-12 h-12 rounded-full ${item.color ? 'bg-[#FBEDED]' : 'bg-blue-50'} justify-center items-center mr-4`}>
                  <item.icon size={24} color={item.color || '#0047AB'} />
                </View>
                <Text className={`flex-1 font-outfit-semibold text-lg ${item.color ? 'text-[#CF6B6B]' : 'text-gray-900'}`}>
                  {item.label}
                </Text>
                {pendingLabel ? (
                  <View className="flex-row items-center px-2.5 py-1 rounded-full mr-2" style={{ backgroundColor: '#FEF3C7', gap: 6 }} testID={`profile-pending-${item.key}`}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#F59E0B' }} />
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: '#B45309' }} numberOfLines={1}>{pendingLabel}</Text>
                  </View>
                ) : null}
                {item.value ? (
                  <Text className="font-outfit-bold mr-2" style={{ fontSize: 13, color: '#1E56E3' }} numberOfLines={1}>{item.value}</Text>
                ) : null}
                {item.busy ? (
                  <ActivityIndicator color="#0047AB" />
                ) : isGroup ? (
                  // Groups point right (closed) and turn down while open, in blue; links to a screen show the same arrow, pale.
                  <RotatingChevron open={open} />
                ) : item.route && !item.color ? (
                  // A link that opens a screen: the same arrow, quieter than a dropdown's blue one.
                  <ChevronRight size={24} color="#B4BFD8" />
                ) : null}
              </TouchableOpacity>
            );
          };

          return (
        <Animated.View layout={MENU_GLIDE} className="mb-6" style={{ shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 }}>
          <Animated.View layout={MENU_GLIDE} className="bg-white rounded-3xl overflow-hidden">
            {menuItems.map((item, index) => {
              const last = index === menuItems.length - 1;
              if (!item.children) return <Animated.View key={item.key} layout={MENU_GLIDE}>{renderRow(item, { last })}</Animated.View>;
              const open = !!openGroups[item.key];
              return (
                <Animated.View key={item.key} layout={MENU_GLIDE}>
                  {renderRow(item, { last })}
                  {/* What a group holds fades in as it opens while the rows below glide down (and the other way round on closing). */}
                  {open ? (
                    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} layout={MENU_GLIDE}>
                      {item.children.map((child, ci) =>
                        renderRow(child, { last: last && ci === item.children!.length - 1, nested: true }))}
                    </Animated.View>
                  ) : null}
                </Animated.View>
              );
            })}
          </Animated.View>
        </Animated.View>
          );
        })()}

        {/* Installed version, small, at the very bottom */}
        <Animated.Text layout={MENU_GLIDE} className="font-outfit-regular" style={{ fontSize: 13, color: '#B4BBC9', marginTop: -12, marginBottom: 12, textAlign: 'center', letterSpacing: 0.3 }} testID="profile-app-version">
          {installedVersionLabel()}
        </Animated.Text>

      <ReviewsSheet
        visible={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
        isTechnician={isTechnician}
        // The server's own average and count once they are known; the profile's until then.
        average={profileReviews.average ?? (profileRating?.avgRating != null && Number.isFinite(Number(profileRating.avgRating)) ? Number(profileRating.avgRating) : null)}
        count={profileReviews.count ?? profileRating?.ratingCount ?? 0}
        items={profileReviews.items}
        loading={profileReviews.loading}
        failed={profileReviews.failed}
        failedStatus={profileReviews.failedStatus}
        partial={profileReviews.partial}
        hasMore={profileReviews.hasMore}
        onLoadMore={profileReviews.loadMore}
      />

      {/* While the session is closing (the alert is already gone): the screen waits under a veil instead of looking frozen. */}
      {isLoggingOut ? (
        <View pointerEvents="auto" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(246,248,252,0.75)' }} testID="logging-out">
          <ActivityIndicator size="large" color="#0047AB" />
        </View>
      ) : null}

      <SwitchRoleSheet
        visible={showRoleSheet}
        current={currentRole}
        held={user.roles ?? [currentRole]}
        onClose={() => setShowRoleSheet(false)}
        onPick={handlePickRole}
      />

      {/* Status sheet */}
      <MechanicStatusSheet
        visible={showStatusModal}
        title={t('profile.modals.changeStatus')}
        current={mechanicStatus === 'busy' || mechanicStatus === 'offline' ? mechanicStatus : 'available'}
        options={statusOptions}
        onPick={(id) => void changeStatus(id)}
        onClose={() => setShowStatusModal(false)}
      />
      </ScrollView>
      )}
      {toast && (
        <View
          className="absolute flex-row items-center px-3.5 py-3 rounded-2xl"
          style={{ left: 16, right: 16, bottom: 24, gap: 10, backgroundColor: '#0B1530', shadowColor: '#0B1530', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 }}
        >
          <View className="w-[22px] h-[22px] rounded-full items-center justify-center" style={{ backgroundColor: '#10B981' }}>
            <Check size={12} color="#fff" strokeWidth={3} />
          </View>
          <Text className="flex-1 font-outfit-semibold text-sm text-white">{toast}</Text>
        </View>
      )}
    </View>
  );
}
