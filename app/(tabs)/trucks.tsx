import { TowTruckForm } from '@/components/towing/TowTruckForm';
import { TrucksEmptyState } from '@/components/towing/TrucksEmptyState';
import { VehicleIdsRow } from '@/components/scheduled/ui';
import { Button } from '@/components/ui/Button';
import { HeaderBackButton } from '@/components/ui/HeaderBackButton';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { VehicleFormHeader } from '@/components/vehicles/vehicleFormDesign';
import { useUser } from '@/context/UserContext';
import { ApiError } from '@/lib/api/types';
import { towTruckDAO } from '@/lib/dao/TowTruckDAO';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { VehicleTitle } from '@/components/ui/VehicleTitle';
import { TowTruck, TowTruckInput, findDuplicate, truckLine } from '@/lib/towing/trucks';
import { appAlert } from '@/lib/ui/appAlert';
import { TYPE } from '@/lib/ui/type';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router/react-navigation';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight } from 'lucide-react-native';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

/**
 * The tow provider's trucks, in the layout of the owner's "My vehicles": a card per truck, the VIN (typed or scanned) opening the form, and
 * what only a tow truck has (mechanisms, service class, accessories, capacities). Trucks are vehicles of the provider's organization, as in the
 * Towing portal, so a truck added here is there too.
 */
export default function TrucksScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useUser();
    const tabInset = useTabBarInset();
    const { snapshot, loading: loadingSetup } = useTowingOnboarding();
    const organizationId = snapshot?.organization?.id ?? null;

    const [trucks, setTrucks] = useState<TowTruck[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editing, setEditing] = useState<TowTruck | null>(null);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        if (!organizationId) { setTrucks([]); setLoading(false); return; }
        setLoading(true);
        setFailed(false);
        try {
            setTrucks(await towTruckDAO.list(organizationId));
        } catch (error) {
            console.error('Failed to load trucks', error);
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [organizationId]);

    useEffect(() => { if (!loadingSetup) void load(); }, [loadingSetup, load]);

    const closeForm = () => { setIsEditing(false); setEditing(null); };

    // Back closes an open form first, then leaves the screen like the other profile screens.
    const parentNavigation = useNavigation();
    useEffect(() => {
        parentNavigation.setOptions({
            headerLeft: () => (
                <HeaderBackButton
                    onPress={() => {
                        if (isEditing) closeForm();
                        else if (router.canGoBack()) router.back();
                        else router.navigate('/(tabs)');
                    }}
                />
            ),
        });
    }, [isEditing, parentNavigation, router]);

    const handleSave = async (input: TowTruckInput) => {
        if (!user?.id || !organizationId) return;
        const duplicate = findDuplicate(trucks, { vin: input.vin, plate: input.plate }, editing?.id);
        if (duplicate) {
            appAlert(t(`trucks.form.duplicate.${duplicate}Title`), t(`trucks.form.duplicate.${duplicate}Message`));
            return;
        }
        setSaving(true);
        try {
            if (editing?.id) await towTruckDAO.update(editing.id, input, { organizationId, existing: editing });
            else await towTruckDAO.create(input, { userId: user.id, organizationId });
            closeForm();
            void load();
        } catch (error) {
            console.error('Failed to save truck', error);
            // A 403 is the account lacking the permission to write a vehicle of its organization: say so plainly instead of "check the data".
            const forbidden = error instanceof ApiError && error.statusCode === 403;
            const conflict = error instanceof ApiError && error.statusCode === 409;
            appAlert(t('trucks.form.saveErrorTitle'), t(forbidden ? 'trucks.form.saveForbidden' : conflict ? 'trucks.form.saveConflict' : 'trucks.form.saveErrorMessage'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = (truck: TowTruck) => {
        appAlert(t('trucks.deleteTitle'), t('trucks.deleteMessage', { truck: truckLine(truck) }), [
            { text: t('trucks.cancel'), style: 'cancel' },
            {
                text: t('trucks.delete'),
                style: 'destructive',
                onPress: async () => {
                    try {
                        await towTruckDAO.remove(truck.id);
                        void load();
                    } catch (error) {
                        console.error('Failed to remove truck', error);
                        appAlert(t('trucks.deleteErrorTitle'), t('trucks.deleteErrorMessage'));
                    }
                },
            },
        ]);
    };

    if (loading || loadingSetup) {
        return (
            <View className="flex-1 bg-white" style={{ padding: 20 }}>
                <SkeletonCards count={3} />
            </View>
        );
    }

    if (isEditing) {
        return (
            <TowTruckForm
                topInset={32}
                key={editing?.id ?? 'new'}
                initialValue={editing ?? undefined}
                submitLabel={t('trucks.saveTruck')}
                submitting={saving}
                onSubmit={handleSave}
                header={<VehicleFormHeader badge={t('trucks.badge')} title={editing ? t('trucks.editTitle') : t('trucks.addTitle')} subtitle={t('trucks.addSubtitle')} />}
            />
        );
    }

    // Trucks belong to the tow business: without it there is nowhere to put one.
    if (!organizationId) {
        return (
            <View className="flex-1 px-[20px]" style={{ backgroundColor: '#F6F8FC', paddingTop: 24 }}>
                <View className="bg-white items-center" style={{ borderRadius: 24, padding: 28, borderWidth: 1, borderColor: '#E4EAF5' }} testID="trucks-needs-business">
                    <View className="items-center justify-center" style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: '#E9F1FF' }}>
                        <TowTruckIcon size={34} color="#1E56E3" />
                    </View>
                    <Text className="font-outfit-bold text-center" style={{ ...TYPE.cardTitle, fontSize: 20, lineHeight: 26, color: '#0B1530', marginTop: 20 }}>{t('trucks.needBusinessTitle')}</Text>
                    <Text className="font-outfit-regular text-center" style={{ fontSize: 15, lineHeight: 22, color: '#4A5470', marginTop: 8, maxWidth: 320 }}>{t('trucks.needBusinessBody')}</Text>
                    <View style={{ marginTop: 20, alignSelf: 'stretch' }}>
                        <Button onPress={() => router.push('/towing-onboarding/business' as never)}>{t('trucks.needBusinessButton')}</Button>
                    </View>
                </View>
            </View>
        );
    }

    return (
        <View className="flex-1 px-[20px] pt-4" style={{ backgroundColor: '#F6F8FC' }}>
            <View style={{ marginTop: 18 }}>
                <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                    <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t('trucks.listBadge')}</Text>
                </View>
            </View>
            <Text className="text-gray-900 font-outfit-medium text-3xl mb-3">{t('trucks.listTitle', { count: trucks.length })}</Text>
            <Text className="text-gray-500 font-outfit-regular text-base mb-6">{t('trucks.listSubtitle', { count: trucks.length })}</Text>

            <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
                {failed ? (
                    <View className="items-center justify-center pt-16" testID="trucks-load-error">
                        <Text className="text-slate-400 font-outfit-medium text-lg mb-4 text-center">{t('trucks.loadError')}</Text>
                        <Button onPress={() => void load()} className="bg-blue-700 rounded-2xl px-12">{t('trucks.retry')}</Button>
                    </View>
                ) : trucks.length === 0 ? (
                    <TrucksEmptyState />
                ) : (
                    trucks.map((truck) => (
                        <TouchableOpacity
                            key={truck.id}
                            onPress={() => { setEditing(truck); setIsEditing(true); }}
                            testID={`truck-card-${truck.id}`}
                            className="bg-white p-5 mb-4 flex-row items-center"
                            style={{ borderRadius: 20, backgroundColor: '#FFFFFF', shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 }}
                        >
                            <View className="flex-1" style={{ paddingRight: 40 }}>
                                <Text className="text-lg font-outfit-bold text-[#0F172A]"><VehicleTitle vehicle={truck} /></Text>
                                {truck.unitNumber ? <Text className="font-outfit-medium" style={{ fontSize: 14, color: '#4A5470', marginTop: 2 }}>{t('trucks.unit', { unit: truck.unitNumber })}</Text> : null}
                                <VehicleIdsRow plate={truck.plate} vin={truck.vin} plateLabel={t('requestAssistance.selectVehicle.plate')} mileage={truck.mileage} mileageLabel={t('vehicles.mileageBadge')} />
                                <View className="flex-row flex-wrap items-center" style={{ gap: 6, marginTop: 12 }}>
                                    {truck.mechanisms.map((m) => (
                                        <View key={m} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: '#EAF1FF' }}>
                                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: '#1E56E3' }}>{t(`trucks.mechanism.${m}`)}</Text>
                                        </View>
                                    ))}
                                    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: '#F1F5F9' }}>
                                        <Text className="font-outfit-bold" style={{ fontSize: 13, color: '#4A5470' }}>{t(`trucks.tonnage.${truck.tonnage}`)}</Text>
                                    </View>
                                    {truck.status !== 'active' ? (
                                        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: '#FEF3C7' }}>
                                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: '#B45309' }}>{t(`trucks.status.${truck.status}`)}</Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                            <TouchableOpacity onPress={() => handleDelete(truck)} hitSlop={10} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={t('trucks.delete')} className="items-center justify-center" style={{ position: 'absolute', top: 14, right: 14, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(11,21,48,0.07)' }}>
                                <Ionicons name="close" size={17} color="#4B5563" />
                            </TouchableOpacity>
                        </TouchableOpacity>
                    ))
                )}
            </ScrollView>

            <TouchableOpacity onPress={() => setIsEditing(true)} activeOpacity={0.8} testID="truck-add" style={{ marginBottom: 16 + tabInset }}>
                <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
                    <Text className="text-white font-outfit-bold text-center mr-2" style={{ fontSize: 18 }}>{t(trucks.length === 0 && !failed ? 'trucks.addFirst' : 'trucks.addTruck')}</Text>
                    <ChevronRight size={20} color="white" />
                </LinearGradient>
            </TouchableOpacity>
        </View>
    );
}
