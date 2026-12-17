import { FONT } from '@/lib/ui/fonts';
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUser } from "@/context/UserContext";
import { useMechanicStatus } from "@/context/MechanicStatusContext";
import { showTabRoot } from "@/lib/navigation/showTabRoot";
import { Tabs, useRouter, usePathname } from "expo-router";
import {
  Bell,
  Calendar,
  Circle,
  FileText,
  CircleGauge,
  User as UserIcon,
  Wrench,
} from "lucide-react-native";
import React, { useMemo, useState } from "react";
import { ColorValue, Image, Platform, Text, TouchableOpacity, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { HapticTab } from "@/components/haptic-tab";
import { HeaderBackButton } from "@/components/ui/HeaderBackButton";
import { RoundedHeaderBackground } from "@/components/ui/RoundedHeaderBackground";
import { RoundedTabBar } from "@/components/ui/RoundedTabBar";
import { createScrollIntent } from "@/lib/ui/tabBarVisibility";
import { FLOATING_TAB_BAR, HEADER_OVERLAP, PAGE_BG, PILL_HEIGHT } from "@/lib/ui/header";
import { NotificationBell } from "@/components/NotificationBell";
import { MechanicLocationBroadcaster } from "@/components/MechanicLocationBroadcaster";
import { LocationRevalidator } from "@/components/LocationRevalidator";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { goBackOr } from "@/lib/navigation/goBackOr";
import { useTranslation } from "react-i18next";
import { MechanicStatusSheet } from '@/components/profile/MechanicStatusSheet';
import { mechanicStatusChip, mechanicStatusColor } from '@/lib/mechanicStatusUi';
import { isLocksmithProvider, isProviderUser, isTowProvider } from '@/lib/roles/activeRole';
import { TOWING_OPERATION_ON } from '@/lib/towing/operation';
import { useLocksmithAvailability } from '@/lib/locksmith/useLocksmithAvailability';
import { useTowingAvailability } from '@/lib/towing/useTowingAvailability';
import { appAlert } from '@/lib/ui/appAlert';

/** The brand's isologo, where the technician has their availability badge: the vehicle owner's root screens. Tapping it goes to the dashboard. */
function BrandMark() {
  const router = useRouter();
  return (
    <TouchableOpacity
      onPress={() => router.navigate("/(tabs)/dashboard")}
      activeOpacity={0.7}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Mechanic Assistance"
      testID="header-brand-mark"
      // A little up: centered in the header it sat too close to its rounded bottom edge.
      style={{ marginLeft: 16, transform: [{ translateY: -4 }] }}
    >
      <Image
        source={require("@/assets/images/mechanic_assistance_isologo.png")}
        style={{ width: 36, height: 36 }}
        resizeMode="contain"
      />
    </TouchableOpacity>
  );
}

/** Top left of the root screens: the technician's, tow provider's or locksmith's availability badge, the owner's isologo. A back arrow replaces either. */
function MechanicStatusHeaderLeft() {
  const { user } = useUser();
  if (isTowProvider(user) && TOWING_OPERATION_ON) return <TowStatusBadge />;
  if (isLocksmithProvider(user)) return <LocksmithStatusBadge />;
  return user?.role === "mechanic" && !isTowProvider(user) && !isLocksmithProvider(user) ? <MechanicStatusBadge /> : <BrandMark />;
}

/** The tow provider's availability chip, the technician's own: the same look and the same sheet, but it changes the tow availability (MA-719). */
function TowStatusBadge() {
  const { t } = useTranslation();
  const { status, change } = useTowingAvailability();
  const [showModal, setShowModal] = useState(false);
  const styles = mechanicStatusChip(status);
  const options: Array<{ id: 'available' | 'busy' | 'offline'; label: string; description: string }> = [
    { id: 'available', label: t('profile.availability.available'), description: t('profile.availability.availableDesc') },
    { id: 'busy', label: t('profile.availability.busy'), description: t('profile.availability.busyDesc') },
    { id: 'offline', label: t('profile.availability.offline'), description: t('profile.availability.offlineDesc') },
  ];

  async function pick(id: 'available' | 'busy' | 'offline') {
    const failure = await change(id);
    if (failure) {
      const key = failure === 'role' ? 'errorRole' : failure === 'suspended' ? 'errorSuspended' : 'errorFailed';
      appAlert(t('towingDashboard.availability.errorTitle'), t(`towingDashboard.availability.${key}`));
    }
  }

  return (
    <>
      <TouchableOpacity
        onPress={() => setShowModal(true)}
        style={{ marginLeft: 16, flexShrink: 1, backgroundColor: styles.bgColor, borderWidth: 1, borderColor: '#E5E7EB' }}
        className="flex-row items-center gap-2 px-3 py-1.5 rounded-full"
        accessibilityRole="button"
        testID="tow-status-badge"
      >
        <Circle size={8} color={styles.dotColor} fill={styles.dotColor} />
        <Text style={{ color: styles.textColor, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="font-outfit-semibold text-[13px]">
          {t(`profile.availability.${status}`)}
        </Text>
      </TouchableOpacity>

      <MechanicStatusSheet
        visible={showModal}
        title={t('profile.modals.changeStatus')}
        current={status}
        options={options}
        onPick={(id) => { void pick(id); }}
        onClose={() => setShowModal(false)}
      />
    </>
  );
}

/** The locksmith provider's availability chip, the tow provider's own: the same look and sheet, but it changes the locksmith availability (MA-726). */
function LocksmithStatusBadge() {
  const { t } = useTranslation();
  const { status, change } = useLocksmithAvailability();
  const [showModal, setShowModal] = useState(false);
  const styles = mechanicStatusChip(status);
  const options: Array<{ id: 'available' | 'busy' | 'offline'; label: string; description: string }> = [
    { id: 'available', label: t('profile.availability.available'), description: t('profile.availability.availableDesc') },
    { id: 'busy', label: t('profile.availability.busy'), description: t('profile.availability.busyDesc') },
    { id: 'offline', label: t('profile.availability.offline'), description: t('profile.availability.offlineDesc') },
  ];

  async function pick(id: 'available' | 'busy' | 'offline') {
    const failure = await change(id);
    if (failure) {
      const key = failure === 'role' ? 'errorRole' : failure === 'suspended' ? 'errorSuspended' : 'errorFailed';
      appAlert(t('locksmithDashboard.availability.errorTitle'), t(`locksmithDashboard.availability.${key}`));
    }
  }

  return (
    <>
      <TouchableOpacity
        onPress={() => setShowModal(true)}
        style={{ marginLeft: 16, flexShrink: 1, backgroundColor: styles.bgColor, borderWidth: 1, borderColor: '#E5E7EB' }}
        className="flex-row items-center gap-2 px-3 py-1.5 rounded-full"
        accessibilityRole="button"
        testID="locksmith-status-badge"
      >
        <Circle size={8} color={styles.dotColor} fill={styles.dotColor} />
        <Text style={{ color: styles.textColor, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="font-outfit-semibold text-[13px]">
          {t(`profile.availability.${status}`)}
        </Text>
      </TouchableOpacity>

      <MechanicStatusSheet
        visible={showModal}
        title={t('profile.modals.changeStatus')}
        current={status}
        options={options}
        onPick={(id) => { void pick(id); }}
        onClose={() => setShowModal(false)}
      />
    </>
  );
}

function PersonalInfoHeaderLeft() {
  const router = useRouter();
  return <HeaderBackButton onPress={() => goBackOr(router, "/(tabs)")} />;
}

function PersonalInfoHeaderRight() {
  const router = useRouter();

  return (
    <TouchableOpacity
      onPress={() => router.push("/(tabs)/notifications")}
      style={{ marginRight: 16 }}
      className="justify-center items-center"
    >
      <NotificationBell />
    </TouchableOpacity>
  );
}

function AddressesHeaderLeft() {
  const router = useRouter();
  return <HeaderBackButton onPress={() => goBackOr(router, "/(tabs)")} />;
}

function MechanicStatusBadge() {
  const { t } = useTranslation();
  const { user } = useUser();
  const { mechanicStatus, setMechanicStatus } = useMechanicStatus();
  const [showModal, setShowModal] = useState(false);

  if (user?.role !== 'mechanic' || isTowProvider(user) || isLocksmithProvider(user)) {
    return null;
  }

  const getStatusStyles = () => mechanicStatusChip(mechanicStatus);

  const getStatusLabel = () => {
    if (mechanicStatus === 'available') return t('profile.availability.available');
    if (mechanicStatus === 'busy') return t('profile.availability.busy');
    return t('profile.availability.offline');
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

  const styles = getStatusStyles();

  return (
    <>
      <TouchableOpacity
        onPress={() => setShowModal(true)}
        style={{ marginLeft: 16, flexShrink: 1, backgroundColor: styles.bgColor, borderWidth: 1, borderColor: '#E5E7EB' }}
        className="flex-row items-center gap-2 px-3 py-1.5 rounded-full"
      >
        <Circle size={8} color={styles.dotColor} fill={styles.dotColor} />
        {/* One line on small screens too ("Desconectado" split in two): it shrinks a little instead. */}
        <Text style={{ color: styles.textColor, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className="font-outfit-semibold text-[13px]">
          {getStatusLabel()}
        </Text>
      </TouchableOpacity>

      <MechanicStatusSheet
        visible={showModal}
        title={t('profile.modals.changeStatus')}
        current={mechanicStatus === 'busy' || mechanicStatus === 'offline' ? mechanicStatus : 'available'}
        options={statusOptions}
        onPick={(id) => setMechanicStatus(id).catch(() => undefined)}
        onClose={() => setShowModal(false)}
      />
    </>
  );
}

export function NotificationHeaderRight() {
  const router = useRouter();

  return (
    <TouchableOpacity
      onPress={() => router.push("/(tabs)/notifications")}
      style={{ marginRight: 16 }}
      className="justify-center items-center"
    >
      <NotificationBell />
    </TouchableOpacity>
  );
}

function ProfileTabIcon({ color }: { color: ColorValue }) {
  const { user } = useUser();
  return (
    <View
      className="w-7 h-7 rounded-full bg-blue-50 justify-center items-center overflow-hidden"
      style={{ borderColor: color, borderWidth: 1 }}
    >
      {user?.profileImage ? (
        <Image source={{ uri: user.profileImage }} className="w-full h-full" />
      ) : (
        <UserIcon size={20} color={color} />
      )}
    </View>
  );
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useUser();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  // Android edge-to-edge: the system buttons / gesture bar are drawn over the bottom of the screen, so the tab bar grows by their height.
  const androidBottomInset = Platform.OS === "android" ? insets.bottom : 0;
  // The native header is transparent, so the page runs under its rounded lower edge; the page starts HEADER_OVERLAP above the header's bottom.
  const [headerHeight, setHeaderHeight] = useState(insets.top + (Platform.OS === "ios" ? 44 : 56));
  const sceneUnderHeader = { backgroundColor: PAGE_BG, paddingTop: Math.max(0, headerHeight - HEADER_OVERLAP) };
  const sceneNoHeader = { backgroundColor: PAGE_BG, paddingTop: 0 };

  const isRequestAssistanceRoot = pathname === "/request-assistance" || pathname === "/request-assistance/";
  // The mechanic's quote screens (build, review, sent...) draw their own wizard header.
  const isScheduledQuote = pathname.startsWith("/assist/scheduled-request");
  // Only the appointment detail itself (/appointments/<id>) borrows the tab
  // header's back button: check-in, review and cancel-reason draw their own.
  const hasOwnHeader = /^\/appointments\/(receipt|review|check-in)\//.test(pathname);
  const isAppointmentDetail =
    /^\/appointments\/[^/]+$/.test(pathname) && pathname !== "/appointments/cancel-reason";

  // A finger dragging over any screen tells whether the person scrolls down (the tab bar tucks away) or back up (it returns).
  const scrollIntent = useMemo(() => createScrollIntent(), []);

  return (
    <>
    <MechanicLocationBroadcaster />
    <LocationRevalidator />
    <View
      style={{ flex: 1 }}
      onTouchStart={(e) => scrollIntent.start(e.nativeEvent.pageX, e.nativeEvent.pageY, Number(e.nativeEvent.target) || undefined)}
      onTouchMove={(e) => scrollIntent.move(e.nativeEvent.pageX, e.nativeEvent.pageY)}
    >
    <Tabs
      // Back follows the order the user actually visited tabs in. The default
      // ("firstRoute") sends every cross-tab back to Dashboard.
      backBehavior="history"
      tabBar={(props) => <RoundedTabBar {...props} />}
      screenOptions={{
        tabBarActiveTintColor: "#0047AB",
        tabBarInactiveTintColor: "#8E8E93",
        // A floating pill, with room around it (see lib/ui/header.ts).
        tabBarStyle: {
          ...FLOATING_TAB_BAR,
          height: PILL_HEIGHT,
          paddingBottom: 0,
        },
        headerShown: true,
        headerTitleAlign: "center",
        headerTintColor: "#0047AB",
        // The header is a rounded surface drawn by headerBackground; the bar itself stays transparent so the corners show the page.
        headerStyle: { backgroundColor: "transparent" },
        headerShadowVisible: false,
        // The scene behind the header corners is the page colour, so the corners blend with the body.
        headerTransparent: true,
        sceneStyle: sceneUnderHeader,
        headerBackground: () => <RoundedHeaderBackground onHeight={setHeaderHeight} />,
        headerTitleStyle: {
          fontFamily: FONT.medium,
          fontSize: 18,
          color: "#1A1A1A",
        },
        headerLeft: () => <HeaderBackButton onPress={() => goBackOr(router, "/(tabs)/dashboard")} />,
        tabBarButton: HapticTab,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('tabs.dashboard'),
          tabBarIcon: ({ color }) => <CircleGauge size={24} color={color} />,
          headerLeft: () => <MechanicStatusHeaderLeft />,
          headerRight: () => <NotificationHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="assist"
        options={{
          // The tab of the people who do the work: the technician and the tow provider (whose role may still be the owner's while the tow mode is local).
          href: isProviderUser(user) ? undefined : null,
          headerShown: !isScheduledQuote,
          sceneStyle: isScheduledQuote ? sceneNoHeader : sceneUnderHeader,
          title: t('tabs.requests'),
          tabBarIcon: ({ color }) => <Wrench size={24} color={color} />,
          headerLeft: () => <MechanicStatusHeaderLeft />,
          headerRight: () => <NotificationHeaderRight />,
        }}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            showTabRoot(navigation, e, 'assist');
          },
        })}
      />
      <Tabs.Screen
        name="request-assistance"
        options={{
          // The people who do the work (technician, tow provider) do not request assistance.
          href: isProviderUser(user) ? null : undefined,
          title: t('tabs.requests'),
          tabBarIcon: ({ color }) => <Wrench size={24} color={color} />,
          headerShown: isRequestAssistanceRoot,
          sceneStyle: isRequestAssistanceRoot ? sceneUnderHeader : sceneNoHeader,
          headerLeft: () => <BrandMark />,
          headerRight: () => <NotificationHeaderRight />,
        }}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault();
            showTabRoot(navigation, e, 'request-assistance');
          },
        })}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: t('tabs.appointments'),
          // Receipt, review and check-in draw their own header (back + their name): no second one stacked above it.
          headerShown: !hasOwnHeader,
          sceneStyle: hasOwnHeader ? sceneNoHeader : sceneUnderHeader,
          tabBarIcon: ({ color }) => <Calendar size={24} color={color} />,
          headerTitleStyle: {
            fontFamily: FONT.medium,
            fontSize: 18,
            color: "#1A1A1A",
          },
          headerLeft: () =>
            isAppointmentDetail ? (
              <HeaderBackButton
                onPress={() => goBackOr(router, "/(tabs)/appointments")}
                testID="appointment-detail-back"
              />
            ) : (
              <MechanicStatusHeaderLeft />
            ),
          headerRight: () => <NotificationHeaderRight />,
        }}
        listeners={({ navigation }) => ({
          // Tapping the tab always shows the list, even when the stack was
          // entered straight on a detail from another tab or a notification.
          tabPress: (e) => {
            e.preventDefault();
            showTabRoot(navigation, e, 'appointments');
          },
        })}
      />
      {/* Screens in the navigator with no tab of their own: `tabBarItemStyle: { display: "none" }` takes their slot out of the bar. (`href: null` no longer
          works for this since Expo Router 58: a tab hidden that way redirects to the dashboard instead of opening. And a null `tabBarButton` leaves an
          empty slot that squeezes the real tabs to one side.) */}
      <Tabs.Screen
        name="notifications"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('tabs.notifications'),
          tabBarIcon: ({ color }) => <Bell size={24} color={color} />,
          headerLeft: () => <MechanicStatusHeaderLeft />,
          headerRight: () => <NotificationHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color }) => <ProfileTabIcon color={color} />,
          headerLeft: () => <MechanicStatusHeaderLeft />,
          headerRight: () => <NotificationHeaderRight />,
        }}
      />

      {/* Hidden Profile Routes */}
      <Tabs.Screen
        name="personal-info"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.personalInfo'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="availability"
        options={{
          tabBarItemStyle: { display: "none" },
          // The name the profile menu gives this section.
          title: t('profile.menu.schedule'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="phone-change"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.personalInfo'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="email-change"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.personalInfo'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="service-base"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.schedule'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="payment-cards"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.paymentCards'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="payment-activity"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('wallet.activity.title'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="ase"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.ase'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="certification-form"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.ase'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="other-certifications"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.otherCertifications'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="legal-documents"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.legalDocuments'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="payments"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.payments'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="trucks"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.trucks'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="promotions"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.promotions'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="jobs"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.jobs'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="job-detail"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('jobs.detailTitle'),
          headerLeft: () => <HeaderBackButton onPress={() => goBackOr(router, "/jobs")} />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="report"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('tabs.profile'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="help"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.help'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="privacy"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.privacy'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="membership"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.membership'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.settings'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
        }}
      />
      <Tabs.Screen
        name="vehicles"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.vehicles'),
          headerLeft: () => <HeaderBackButton onPress={() => goBackOr(router, "/(tabs)")} />,
        }}
      />
      <Tabs.Screen
        name="vehicle-vault"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('vault.header'),
          headerLeft: () => <HeaderBackButton onPress={() => goBackOr(router, "/(tabs)")} />,
        }}
      />
      <Tabs.Screen
        name="addresses"
        options={{
          tabBarItemStyle: { display: "none" },
          title: t('profile.menu.addresses'),
          headerLeft: () => <PersonalInfoHeaderLeft />,
          headerRight: () => <PersonalInfoHeaderRight />,
          tabBarStyle: { ...FLOATING_TAB_BAR, height: PILL_HEIGHT, paddingBottom: 0 },
        }}
      />

      {/* Hidden deep-nav routes — keep tab bar visible */}
      <Tabs.Screen name="chat" options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader }} />
      <Tabs.Screen
        name="video-lobby"
        options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader }}
      />
      {/* The tow provider's setup and dashboard, and the identity check they open: each draws its own header and keeps the tab bar under it. */}
      <Tabs.Screen name="towing-onboarding" options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader }} />
      <Tabs.Screen name="locksmith-onboarding" options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader }} />
      <Tabs.Screen name="towing-dashboard" options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader }} />
      <Tabs.Screen name="verify-identity" options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader }} />
      {/* The call is full screen: no tab bar under it (sideways it would take a third of the height). */}
      <Tabs.Screen
        name="video-call"
        options={{ tabBarItemStyle: { display: "none" }, headerShown: false, sceneStyle: sceneNoHeader, tabBarStyle: { display: "none" } }}
      />
    </Tabs>
    </View>
    </>
  );
}
