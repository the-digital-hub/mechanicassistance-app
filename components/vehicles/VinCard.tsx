import { AV, AVIcon, MONO_FONT } from '@/components/vehicles/vehicleFormDesign';
import { TYPE } from '@/lib/ui/type';
import { FONT } from '@/lib/ui/fonts';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

export const VIN_LENGTH = 17;

interface VinCardProps {
    value: string;
    onChange: (vin: string) => void;
    onDecode: () => void;
    decoding: boolean;
    /** The last decode filled the form; cleared when the VIN changes. */
    decoded: boolean;
    error?: string | null;
    /** Editing a saved car: the VIN is shown but cannot be changed or decoded again. */
    locked?: boolean;
    /** Locked card: the vehicle's make and model, shown as its headline (they cannot change either). */
    identity?: string;
    /** Opens the camera to read the VIN barcode (door jamb, windshield). A quiet extra: typing stays the main way. */
    onScan?: () => void;
}

/**
 * The blue "Start with your VIN" card that opens the vehicle form: the VIN is
 * the one required field, and decoding it (NHTSA) fills most of the rest.
 */
export function VinCard({ value, onChange, onDecode, decoding, decoded, error, locked, identity, onScan }: VinCardProps) {
    const { t } = useTranslation();
    const ready = value.replace(/\s/g, '').length === VIN_LENGTH;
    const canDecode = ready && !decoding;
    // Ready: the app's green for an important action, never white. Not ready: a translucent tile, like a disabled control.
    const buttonInk = '#FFFFFF';

    // A saved vehicle's VIN cannot change: no explanation, no field, just the number the car is known by.
    if (locked) {
        return (
            <View style={{ borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#EAF1FF', gap: 2 }} testID="vin-locked">
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    {identity ? <Text className="font-outfit-bold flex-1" numberOfLines={1} style={{ fontSize: 20, letterSpacing: -0.3, color: AV.text }}>{identity}</Text> : <View className="flex-1" />}
                    <Ionicons name="lock-closed" size={16} color={AV.blue} />
                </View>
                {/* Same as the plate and VIN of the vehicle cards: the badge is the label, the number goes plain next to it. */}
                <View className="flex-row items-center" style={{ gap: 8, marginTop: 4 }}>
                    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: '#FFFFFF' }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1, color: AV.muted }}>VIN</Text>
                    </View>
                    <Text selectable numberOfLines={1} style={{ flexShrink: 1, fontFamily: MONO_FONT, fontSize: 13, letterSpacing: 0.3, color: AV.muted }}>{value}</Text>
                </View>
            </View>
        );
    }

    return (
        <LinearGradient
            colors={[AV.blue, AV.blueDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
                borderRadius: 20,
                paddingHorizontal: 20,
                paddingVertical: 22,
                shadowColor: AV.blue,
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.35,
                shadowRadius: 12,
                elevation: 6,
            }}
        >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.question, color: '#fff' }}>
                    {t('vehicles.form.design.vinTitle')}
                    <Text style={{ opacity: 0.8 }}>*</Text>
                </Text>
            </View>
            <Text
                className="font-outfit-regular"
                style={{ ...TYPE.helper, color: 'rgba(255,255,255,0.88)', marginTop: 8 }}
            >
                {t('vehicles.form.design.vinDescription')}
            </Text>

            {/* The field takes the whole row and Decode sits under it: side by side the 17 characters had no room. */}
            <View style={{ gap: 12, marginTop: 18 }}>
                <View style={{ justifyContent: 'center' }}>
                <TextInput
                    value={value}
                    onChangeText={v => onChange(v.toUpperCase())}
                    editable={!locked}
                    maxLength={VIN_LENGTH}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="done"
                    blurOnSubmit
                    // "Done" on the keyboard looks the VIN up when it is complete (the keyboard goes away with it).
                    onSubmitEditing={() => { if (canDecode) onDecode(); }}
                    placeholder={t('vehicles.form.design.vinPlaceholder')}
                    placeholderTextColor={AV.mutedLight}
                    style={{
                        height: 60,
                        borderRadius: 14,
                        paddingLeft: 16,
                        paddingRight: 64,
                        backgroundColor: locked ? 'rgba(255,255,255,0.85)' : '#fff',
                        borderWidth: 1,
                        borderColor: error ? '#FCA5A5' : 'transparent',
                        // Empty, it is a quiet hint in the app's own font; the big bold monospace is for the characters typed.
                        fontFamily: value ? MONO_FONT : FONT.regular,
                        fontSize: value ? 20 : 16,
                        letterSpacing: value ? 0.5 : 0,
                        fontWeight: value ? '700' : '400',
                        color: AV.text,
                    }}
                />
                {/* A small blue tag (green when complete): its own color and size, so it never reads as part of the VIN. */}
                <View pointerEvents="none" style={{ position: 'absolute', right: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: value.length === VIN_LENGTH ? '#D1FAE5' : AV.blueSoft }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: value.length === VIN_LENGTH ? '#047857' : AV.blue, fontVariant: ['tabular-nums'] }}>
                        {value.length}/{VIN_LENGTH}
                    </Text>
                </View>
                </View>
                {/* The camera, said in words: a translucent tile with a white outline, the barcode icon and what it does, above the lookup (not white: the card is blue). */}
                {onScan ? (
                    <TouchableOpacity
                        onPress={onScan}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={t('vehicles.form.design.scanVin')}
                        testID="vin-scan-icon"
                        style={{ height: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'transparent', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)' }}
                    >
                        <Ionicons name="barcode-outline" size={22} color="#FFFFFF" />
                        <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#FFFFFF' }}>{t('vehicles.form.design.scanVin')}</Text>
                    </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                    onPress={onDecode}
                    disabled={!canDecode}
                    activeOpacity={0.8}
                    accessibilityLabel={t('vehicles.form.decodeVin')}
                    style={{
                        height: 52,
                        paddingHorizontal: 16,
                        borderRadius: 14,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        backgroundColor: ready ? '#10B981' : 'rgba(255,255,255,0.28)',
                        opacity: 1,
                    }}
                >
                    <AVIcon name="search" color={buttonInk} />
                    <Text className="font-outfit-bold" style={{ ...TYPE.body, color: buttonInk }}>
                        {decoding ? t('vehicles.form.design.decoding') : t('vehicles.form.design.decode')}
                    </Text>
                </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginTop: 14 }}>
                <Text
                    className="font-outfit-regular"
                    style={{ flex: 1, ...TYPE.helper, color: error ? '#FECACA' : 'rgba(255,255,255,0.85)' }}
                >
                    {error ??
                        (locked
                            ? t('vehicles.form.design.identityLocked')
                            : decoded
                              ? t('vehicles.form.design.vinFound')
                              : t('vehicles.form.design.vinManual'))}
                </Text>
            </View>
        </LinearGradient>
    );
}
