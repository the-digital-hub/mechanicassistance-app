import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useUser } from '@/context/UserContext';
import { US_STATES } from '@/lib/address';
import { mediaDAO } from '@/lib/dao/MediaDAO';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Camera, CheckCircle2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TouchableOpacity, View, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { appAlert } from '@/lib/ui/appAlert';
import { ProfilePhotoCamera } from '@/components/ui/ProfilePhotoCamera';
import { TYPE } from '@/lib/ui/type';
import { MODAL_ORIENTATIONS } from '@/lib/ui/modalOrientations';
import { SlideModal } from '@/components/ui/SlideModal';

export default function PersonalInfoScreen() {
    const tabInset = useTabBarInset();
    const router = useRouter();
    const { t } = useTranslation();
    const { user, isLoading, updateUser } = useUser();
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [showStateModal, setShowStateModal] = useState(false);
    const [localProfileUri, setLocalProfileUri] = useState<string | null>(null);
    const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);

    const scrollViewRef = useRef<ScrollView>(null);
    const streetContainerRef = useRef<View>(null);
    const apartmentContainerRef = useRef<View>(null);
    const cityContainerRef = useRef<View>(null);
    const zipContainerRef = useRef<View>(null);

    const scrollToField = (fieldRef: React.RefObject<View | null>) => {
        if (!fieldRef.current || !scrollViewRef.current) return;

        fieldRef.current.measureLayout(
            scrollViewRef.current as any,
            (_x, y) => scrollViewRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true }),
            () => { }
        );
    };
    const [formData, setFormData] = useState({
        name: user?.name || '',
        surname: user?.surname || '',
        email: user?.email || '',
        phone: formatPhoneNumber(user?.phone || ''),
        dob: user?.dob || '',
        profileImage: user?.profileImage,
        address: {
            street: user?.addresses?.[0]?.street || '',
            apartment: user?.addresses?.[0]?.apartment || '',
            city: user?.addresses?.[0]?.city || '',
            state: user?.addresses?.[0]?.state || '',
            zip: user?.addresses?.[0]?.zip || ''
        }
    });

    // Hydrate once, when the user record first arrives. Re-running on every
    // `user` change would wipe whatever is being typed — the photo now saves
    // immediately, so `user` updates while the form is still open.
    const hydratedRef = useRef(false);

    useEffect(() => {
        if (user && !hydratedRef.current) {
            hydratedRef.current = true;
            setFormData({
                name: user.name,
                surname: user.surname,
                email: user.email,
                phone: formatPhoneNumber(user.phone),
                dob: user.dob,
                profileImage: user.profileImage,
                address: {
                    street: user.addresses?.[0]?.street || '',
                    apartment: user.addresses?.[0]?.apartment || '',
                    city: user.addresses?.[0]?.city || '',
                    state: user.addresses?.[0]?.state || '',
                    zip: user.addresses?.[0]?.zip || ''
                }
            });
        }
    }, [user]);

    /** Tapping the photo asks where it comes from: the camera (in our own round-window camera) or the photo library. */
    const askPhotoSource = () => {
        if (isUploadingPhoto) return;
        appAlert(
            t('setup.basicInfo.photoSourceTitle'),
            undefined,
            [
                { text: t('setup.basicInfo.photoCamera'), icon: 'camera-outline', onPress: () => void pickImage('camera') },
                { text: t('setup.basicInfo.photoLibrary'), icon: 'images-outline', style: 'secondary', onPress: () => void pickImage('library') },
                { text: t('setup.basicInfo.photoCancel'), style: 'cancel' },
            ],
        );
    };

    const pickImage = async (source: 'camera' | 'library') => {
        if (source === 'camera') {
            const permission = await ImagePicker.requestCameraPermissionsAsync();
            if (!permission.granted) {
                appAlert(t('setup.basicInfo.cameraPermissionTitle'), t('setup.basicInfo.cameraPermissionMessage'));
                return;
            }
            setCameraOpen(true);
            return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
        });
        if (result.canceled) return;
        await acceptPhoto(result.assets[0].uri);
    };

    /** A photo taken or chosen: shown right away, uploaded and saved on the profile. */
    const acceptPhoto = async (localUri: string) => {
        setLocalProfileUri(localUri);
        setIsUploadingPhoto(true);
        try {
            const uploaded = await mediaDAO.uploadPhoto(localUri);
            // Persist right away — the photo should not wait for "Update profile".
            await updateUser({ profileImage: uploaded.url });
            setFormData((prev) => ({ ...prev, profileImage: uploaded.url }));
        } catch {
            appAlert(t('personalInfo.uploadFailedTitle'), t('personalInfo.uploadFailedMessage'));
            setLocalProfileUri(null);
        } finally {
            setIsUploadingPhoto(false);
        }
    };

    const handleUpdate = async () => {
        // The backend DTO only whitelists `addresses` (an array); sending the
        // singular `address` object gets the whole PATCH rejected with a 400,
        // which silently dropped every field on this screen — photo included.
        // Phone and email stay out too: users-service refuses contact changes
        // here (CONTACT_CHANGE_REQUIRES_VERIFICATION), and an account with no
        // phone sent `phone: ''`, which counted as a change and failed the save.
        // The phone has its own screen, which proves the number with a code.
        const { address, phone, email, ...rest } = formData;
        const hasAddress = !!(address.street || address.city);
        const [existingAddress, ...otherAddresses] = user?.addresses ?? [];
        // `id` is kept only to satisfy the Address type — the backend strips it
        // and recreates the rows.
        const editedAddress = {
            ...existingAddress,
            id: existingAddress?.id ?? '',
            type: existingAddress?.type ?? 'home',
            ...address,
        };

        const payloadToUpdate = {
            ...rest,
            // The backend replaces the whole set (deleteMany + create), so keep
            // the addresses this screen does not edit.
            ...(hasAddress && { addresses: [editedAddress, ...otherAddresses] }),
        };

        try {
            await updateUser(payloadToUpdate);
            setShowSuccessModal(true);
        } catch {
            appAlert(t('personalInfo.updateFailedTitle'), t('personalInfo.updateFailedMessage'));
        }
    };

    // The address fields this screen used to render were removed, so the Photon
    // search/parse helpers that fed them are gone too. The remaining address
    // entry points use <AddressAutocomplete> (Google Places) instead.

    function formatPhoneNumber(text: string) {
        if (!text) return '';
        const cleaned = text.replace(/\D/g, '');
        // If it starts with 1 (country code), remove it for local formatting
        const match = cleaned.match(/^(1|)?(\d{3})(\d{3})(\d{4})$/);
        if (match) {
            return `(${match[2]}) ${match[3]}-${match[4]}`;
        }
        return text;
    }

    useEffect(() => {
        if (!isLoading && !user) {
            router.replace('/onboarding' as any);
        }
    }, [isLoading, user]);

    if (isLoading || !user) {
        return (
            <View className="flex-1 bg-white" style={{ padding: 20 }}>
                <SkeletonCards count={3} />
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            behavior="padding"
            style={{ flex: 1 }}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
            <ScrollView
                ref={scrollViewRef}
                className="flex-1 px-[20px] pt-4"
                style={{ backgroundColor: '#F6F8FC' }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 40 + tabInset }}
            >
                {/* Section Badge */}
                <View style={{ marginTop: 18 }}>
                  <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                  <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                  <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">
                    {t('personalInfo.badge')}
                  </Text>
                </View>
                </View>

                {/* Title */}
                <Text className="text-gray-900 font-outfit-medium text-3xl mb-3">{t('personalInfo.title')}</Text>

                {/* Subtitle */}
                <Text className="text-gray-500 font-outfit-regular text-base mb-8">
                  {t('personalInfo.subtitle')}
                </Text>

                {/* Profile Image Section */}
                <View className="items-center mb-8">
                    <TouchableOpacity onPress={askPhotoSource} disabled={isUploadingPhoto} className="relative" testID="personal-info-avatar">
                        <View className="w-24 h-24 bg-gray-100 rounded-full justify-center items-center border border-gray-200 overflow-hidden">
                            {localProfileUri ? (
                                <Image source={{ uri: localProfileUri }} className="w-full h-full" />
                            ) : formData.profileImage ? (
                                <Image source={{ uri: formData.profileImage }} className="w-full h-full" />
                            ) : (
                                <Camera size={32} color="#D1D5DB" />
                            )}
                            {isUploadingPhoto && (
                                <View className="absolute inset-0 bg-black/40 items-center justify-center">
                                    <ActivityIndicator color="#fff" />
                                </View>
                            )}
                        </View>
                        {!isUploadingPhoto && (
                            <View className="absolute bottom-0 right-0 bg-blue-100 p-1.5 rounded-full border border-white">
                                <Text className="text-[13px]">✏️</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    <Text className="text-gray-500 font-outfit-regular mt-2 text-[15px]">{t('personalInfo.tapToChangePhoto')}</Text>
                    {!!user?.refCode && (
                        // Selectable, so a long press copies it to read out or paste to support.
                        <Text selectable className="text-[#6B7490] font-outfit-regular mt-3 text-[15px]" testID="personal-info-reference">
                            {t('personalInfo.reference')}: <Text className="font-outfit-semibold text-gray-600">{user.refCode}</Text>
                        </Text>
                    )}
                </View>

                <View className="gap-4 mb-8">
                    <View>
                        <Text className="font-outfit-medium mb-2 text-gray-900">{t('personalInfo.name')}</Text>
                        <Input
                            value={formData.name}
                            editable={false}
                            containerClassName="bg-gray-100 border border-gray-300 rounded-2xl text-gray-500"
                        />
                    </View>

                    <View>
                        <Text className="font-outfit-medium mb-2 text-gray-900">{t('personalInfo.surname')}</Text>
                        <Input
                            value={formData.surname}
                            editable={false}
                            containerClassName="bg-gray-100 border border-gray-300 rounded-2xl text-gray-500"
                        />
                    </View>

                    <View>
                        <Text className="font-outfit-medium mb-2 text-gray-900">{t('personalInfo.email')}</Text>
                        {/*
                          Read from `user`, not the form: the email changes on its own
                          screen. It is never typed here — it has to be proved with a code.
                        */}
                        <View className="flex-row items-center gap-3">
                            <View className="flex-1">
                                <Input
                                    value={user.email ?? ''}
                                    placeholder={t('emailChange.noEmail')}
                                    editable={false}
                                    containerClassName="bg-gray-100 border border-gray-300 rounded-2xl text-gray-500"
                                    keyboardType="email-address"
                                />
                            </View>
                            <TouchableOpacity
                                onPress={() => router.push('/email-change' as any)}
                                activeOpacity={0.8}
                                className="px-4 py-3 rounded-[14px]"
                                style={{ backgroundColor: '#E9F1FF' }}
                                testID="personal-info-email-action"
                            >
                                <Text className="font-outfit-semibold text-[#0047AB]">
                                    {user.email ? t('emailChange.fieldChange') : t('emailChange.fieldAdd')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View>
                        <Text className="font-outfit-medium mb-2 text-gray-900">{t('personalInfo.phoneNumber')}</Text>
                        {/*
                          Read from `user`, not the form: the form is hydrated once,
                          and the phone changes on its own screen. A phone is never
                          typed here — it has to be proved with a code.
                        */}
                        <View className="flex-row items-center gap-3">
                            <View className="flex-1">
                                <Input
                                    value={user.phone ? formatPhoneNumber(user.phone) : ''}
                                    placeholder={t('phoneChange.noPhone')}
                                    editable={false}
                                    containerClassName="bg-gray-100 border border-gray-300 rounded-2xl text-gray-500"
                                />
                            </View>
                            <TouchableOpacity
                                onPress={() => router.push('/phone-change' as any)}
                                activeOpacity={0.8}
                                className="px-4 py-3 rounded-[14px]"
                                style={{ backgroundColor: '#E9F1FF' }}
                                testID="personal-info-phone-action"
                            >
                                <Text className="font-outfit-semibold text-[#0047AB]">
                                    {user.phone ? t('phoneChange.fieldChange') : t('phoneChange.fieldAdd')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View>
                        <Text className="font-outfit-medium mb-2 text-gray-900">{t('personalInfo.dob')}</Text>
                        <Input
                            value={formData.dob}
                            onChangeText={(text) => setFormData({ ...formData, dob: text })}
                            containerClassName="bg-gray-100 border border-gray-300 rounded-2xl text-gray-500"
                            keyboardType="number-pad"
                            editable={false}
                        />
                    </View>
                </View>

                <TouchableOpacity
                    onPress={handleUpdate}
                    activeOpacity={0.8}
                    className="mb-10"
                >
                    <LinearGradient
                        colors={['#2B66F8', '#081E72']}
                        start={{ x: 0, y: 1 }}
                        end={{ x: 1, y: 0 }}
                        style={{
                            borderRadius: 14,
                            paddingVertical: 16,
                            paddingHorizontal: 16,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <Text className="text-white font-outfit-semibold text-lg text-center">{t('personalInfo.updateProfile')}</Text>
                    </LinearGradient>
                </TouchableOpacity>

                {/* State Selection Modal */}
                <SlideModal visible={showStateModal} onClose={() => setShowStateModal(false)} dim="rgba(0,0,0,0.5)">
                    <View>
                        <View className="bg-white rounded-t-3xl" style={{ height: Dimensions.get('window').height * 0.66 }}>
                            <View className="p-6 border-b border-gray-100 flex-row justify-between items-center">
                                <Text className="text-xl font-outfit-bold text-blue-900">{t('personalInfo.selectState')}</Text>
                                <TouchableOpacity onPress={() => setShowStateModal(false)}>
                                    <Text className="text-blue-600 font-outfit-bold">{t('personalInfo.done')}</Text>
                                </TouchableOpacity>
                            </View>
                            <FlatList
                                data={US_STATES}
                                keyExtractor={(item) => item.code}
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        className={`px-6 py-4 border-b border-gray-50 flex-row justify-between items-center ${formData.address.state === item.code ? 'bg-blue-50' : ''}`}
                                        onPress={() => {
                                            setFormData({ ...formData, address: { ...formData.address, state: item.code } });
                                            setShowStateModal(false);
                                        }}
                                    >
                                        <Text className={`text-base font-outfit-medium ${formData.address.state === item.code ? 'text-blue-900' : 'text-gray-800'}`}>
                                            {item.name}
                                        </Text>
                                        <Text className="text-base font-outfit-bold text-blue-600">{item.code}</Text>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>
                    </View>
                </SlideModal>

                <Modal supportedOrientations={MODAL_ORIENTATIONS}
                    visible={showSuccessModal}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setShowSuccessModal(false)}
                >
                    <View className="flex-1 bg-black/50 justify-center items-center px-6">
                        <View className="bg-white w-full rounded-2xl p-8 items-center">
                            <View className="w-20 h-20 bg-blue-50 rounded-full items-center justify-center mb-6">
                                <CheckCircle2 size={48} color="#0047AB" />
                            </View>
                            <Text className="text-xl font-outfit-bold text-blue-900 mb-2 text-center">
                                {t('personalInfo.success')}
                            </Text>
                            <Text className="text-gray-500 font-outfit-regular text-center mb-8">
                                {t('personalInfo.infoUpdated')}
                            </Text>
                            <TouchableOpacity
                                onPress={() => setShowSuccessModal(false)}
                                activeOpacity={0.8}
                                className="w-full"
                            >
                                <LinearGradient
                                    colors={['#2B66F8', '#081E72']}
                                    start={{ x: 0, y: 1 }}
                                    end={{ x: 1, y: 0 }}
                                    style={{
                                        borderRadius: 14,
                                        minHeight: 56,
                                        paddingHorizontal: 16,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                    }}
                                >
                                    <Text className="text-white font-outfit-bold text-center" style={TYPE.button}>{t('personalInfo.close')}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>
            </ScrollView>
            <ProfilePhotoCamera visible={cameraOpen} onClose={() => setCameraOpen(false)} onCaptured={(uri) => { setCameraOpen(false); void acceptPhoto(uri); }} />
        </KeyboardAvoidingView>
    );
}
