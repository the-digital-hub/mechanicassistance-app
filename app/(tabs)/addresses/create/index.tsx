import { AddressNameField, addressNamePayload, type AddressNameValue } from '@/components/addresses/AddressNameField';
import { AddressAutocomplete } from '@/components/ui/AddressAutocomplete';
import { Input } from '@/components/ui/Input';
import { useUser } from '@/context/UserContext';
import { addressDAO } from '@/lib/dao/AddressDAO';
import { US_STATES } from '@/lib/address';
import type { ParsedAddress } from '@/lib/places';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Bell } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { appAlert } from '@/lib/ui/appAlert';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';

export default function CreateAddressScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { user, refreshAddresses } = useUser();
    const [isLoading, setIsLoading] = useState(false);
    const [showStateModal, setShowStateModal] = useState(false);


    const [formData, setFormData] = useState<{
        street: string;
        apartment: string;
        city: string;
        state: string;
        zip: string;
        locationLat?: number;
        locationLng?: number;
    }>({
        street: '',
        apartment: '',
        city: '',
        state: 'FL',
        zip: ''
    });

    const [name, setName] = useState<AddressNameValue>({ type: null, label: '' });

    /** Fills the whole form from a Google Places suggestion. Fields stay editable. */
    const handleSelectAddress = (address: ParsedAddress) => {
        setFormData(prev => ({
            ...prev,
            street: address.street || prev.street,
            apartment: address.apartment || prev.apartment,
            city: address.city || prev.city,
            state: address.state || prev.state,
            zip: address.zip || prev.zip,
            locationLat: address.locationLat,
            locationLng: address.locationLng
        }));
    };

    /**
     * Typing over the street by hand invalidates the coordinates that came with
     * the suggestion, so drop them instead of saving a mismatched pair.
     */
    const handleStreetChange = (text: string) => {
        setFormData(prev => ({ ...prev, street: text, locationLat: undefined, locationLng: undefined }));
    };

    const handleCreate = async () => {
        if (!formData.street || !formData.city || !formData.zip) {
            appAlert(t('addressForm.requiredFields'));
            return;
        }

        setIsLoading(true);
        try {
            if (!user) return;
            // One row through the addresses API. Saving the whole list through
            // PATCH /users/:id recreated every row with new ids and left the
            // new one without a role.
            const role = user.role === 'user' || user.role === 'mechanic' ? user.role : undefined;
            await addressDAO.create({
                userId: user.id,
                ...addressNamePayload(name),
                role,
                street: formData.street,
                apartment: formData.apartment,
                city: formData.city,
                state: formData.state,
                zip: formData.zip,
                locationLat: formData.locationLat,
                locationLng: formData.locationLng
            });
            await refreshAddresses();
            router.back();
        } catch {
            appAlert(t('addressForm.saveFailedTitle'), t('addressForm.saveFailedMessage'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View className="flex-1 bg-white">
            <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 40 }}>
                {/* Section Badge */}
                <View style={{ marginTop: 8 }}>
                  <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                    <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">
                        {t('addressForm.newBadge')}
                    </Text>
                </View>
                </View>

                {/* Title */}
                <Text className="text-gray-900 font-outfit-medium text-3xl mb-3">{t('addressForm.addTitle')}</Text>

                {/* Subtitle */}
                <Text className="text-gray-500 font-outfit-regular text-base mb-8">
                    {t('addressForm.addSubtitle')}
                </Text>

                {/* Form Fields */}
                <View className="gap-4 mb-8">
                    <AddressNameField value={name} onChange={setName} />

                    <View>
                        <Text className="font-outfit-medium text-base mb-2 text-gray-900">{t('addressForm.street')} <Text className="text-[#CF6B6B]">*</Text></Text>
                        <AddressAutocomplete
                            value={formData.street}
                            onChangeText={handleStreetChange}
                            onSelect={handleSelectAddress}
                            containerClassName="bg-white border border-gray-300 rounded-2xl"
                            placeholder={t('addressForm.streetPlaceholder')}
                        />
                    </View>

                    <View>
                        <Text className="font-outfit-medium text-base mb-2 text-gray-900">{t('addressForm.apartment')}</Text>
                        <Input
                            value={formData.apartment}
                            onChangeText={(text) => setFormData({ ...formData, apartment: text })}
                            containerClassName="bg-white border border-gray-300 rounded-2xl"
                            placeholder={t('addressForm.optional')}
                        />
                    </View>

                    <View className="flex-row gap-4">
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base mb-2 text-gray-900">{t('addressForm.city')} <Text className="text-[#CF6B6B]">*</Text></Text>
                            <Input
                                value={formData.city}
                                onChangeText={(text) => setFormData({ ...formData, city: text })}
                                containerClassName="bg-white border border-gray-300 rounded-2xl"
                            />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-medium text-base mb-2 text-gray-900">{t('addressForm.state')}</Text>
                            <TouchableOpacity
                                onPress={() => setShowStateModal(true)}
                                className="bg-white border border-gray-300 rounded-2xl h-[52px] justify-center px-4"
                            >
                                <Text className={`font-outfit-medium text-[17px] ${formData.state ? 'text-gray-900' : 'text-[#6B7490]'}`}>
                                    {formData.state || 'FL'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View>
                        <Text className="font-outfit-medium text-base mb-2 text-gray-900">{t('addressForm.zip')} <Text className="text-[#CF6B6B]">*</Text></Text>
                        <Input
                            value={formData.zip}
                            onChangeText={(text) => {
                                const cleaned = text.replace(/\D/g, '').slice(0, 5);
                                setFormData({ ...formData, zip: cleaned });
                            }}
                            containerClassName="bg-white border border-gray-300 rounded-2xl"
                            keyboardType="number-pad"
                            maxLength={5}
                            placeholder="33139"
                        />
                    </View>
                </View>

                {/* Buttons Row */}
                <View className="flex-row gap-3 mb-10">
                    {/* The header's arrow already goes back */}
                    <TouchableOpacity
                        onPress={handleCreate}
                        activeOpacity={0.8}
                        disabled={isLoading}
                        style={{ flex: 1 }}
                    >
                        <LinearGradient
                            colors={['#2B66F8', '#081E72']}
                            start={{ x: 0, y: 1 }}
                            end={{ x: 1, y: 0 }}
                            style={{
                                borderRadius: 14,
                                paddingVertical: 16,
                                paddingHorizontal: 16,
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            {isLoading ? (
                                <ActivityIndicator color="white" />
                            ) : (
                                <Text className="text-white font-outfit-semibold text-lg text-center">{t('addressForm.create')}</Text>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            </KeyboardAwareScrollView>

            {/* State Modal */}
            {showStateModal && (
                <View className="absolute inset-0 bg-black/40 justify-end">
                    <View className="bg-white rounded-t-3xl max-h-[60%]">
                        <View className="p-4 border-b border-gray-200 flex-row justify-between items-center">
                            <Text className="text-xl font-outfit-bold text-gray-900">{t('addressForm.selectState')}</Text>
                            <TouchableOpacity onPress={() => setShowStateModal(false)}>
                                <Text className="text-blue-600 font-outfit-bold">{t('addressForm.done')}</Text>
                            </TouchableOpacity>
                        </View>
                        <ScrollView className="flex-1">
                            {US_STATES.map((state) => (
                                <TouchableOpacity
                                    key={state.code}
                                    className="px-6 py-4 border-b border-gray-100 flex-row items-center justify-between"
                                    onPress={() => {
                                        setFormData({ ...formData, state: state.code });
                                        setShowStateModal(false);
                                    }}
                                >
                                    <Text className={`font-outfit-medium ${formData.state === state.code ? 'text-blue-600' : 'text-gray-900'}`}>
                                        {state.name}
                                    </Text>
                                    {formData.state === state.code && (
                                        <View className="w-5 h-5 rounded-full bg-blue-600" />
                                    )}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>
                </View>
            )}

        </View>
    );
}
