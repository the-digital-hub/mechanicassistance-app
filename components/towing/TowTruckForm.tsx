import { VinScanner } from '@/components/on-site/screens-vin';
import { Chip } from '@/components/scheduled/ui';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { AV, AVCheckbox, AVField, AVRow, AVTextInput } from '@/components/vehicles/vehicleFormDesign';
import { VehicleFormSection } from '@/components/vehicles/VehicleFormSection';
import { VIN_LENGTH, VinCard } from '@/components/vehicles/VinCard';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import {
    EQUIPMENT_KEYS,
    EquipmentKey,
    NO_EQUIPMENT,
    TOW_MECHANISMS,
    TOW_TONNAGES,
    TRUCK_STATUSES,
    TowMechanism,
    TowTonnage,
    TowTruck,
    TowTruckInput,
    TruckEquipment,
    TruckStatus,
} from '@/lib/towing/trucks';
import { appAlert } from '@/lib/ui/appAlert';
import { FLOATING_FOOTER } from '@/lib/ui/floatingFooter';
import { TYPE } from '@/lib/ui/type';
import { decodeVin } from '@/lib/vehicle';
import { Ionicons } from '@expo/vector-icons';
import { useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardTypeOptions, Text, TouchableOpacity, View } from 'react-native';

interface Props {
    /** The truck being edited; omit to add a new one. */
    initialValue?: TowTruck;
    submitLabel: string;
    submitting?: boolean;
    onSubmit: (truck: TowTruckInput) => void | Promise<void>;
    header?: ReactNode;
    topInset?: number;
}

type SectionKey = 'info' | 'equipment' | 'accessories' | 'capacity' | 'chassis';

interface Values {
    vin: string;
    make: string;
    model: string;
    year: string;
    trim: string;
    unit: string;
    plate: string;
    plateState: string;
    color: string;
    status: TruckStatus;
    mileage: string;
    mechanisms: TowMechanism[];
    other: string;
    tonnage: TowTonnage | '';
    equipment: TruckEquipment;
    eqManufacturer: string;
    eqModel: string;
    serial: string;
    certified: string;
    flatbedPayload: string;
    wheelLift: string;
    winch: string;
    auxNotes: string;
    gvwr: string;
    bodyClass: string;
    fuel: string;
    driveType: string;
    transmission: string;
    cylinders: string;
    displacement: string;
    hp: string;
}
type TextKey = { [K in keyof Values]: Values[K] extends string ? K : never }[keyof Values];
type ErrorCode = 'required' | 'vinLength' | 'year' | 'plateState' | 'number' | 'mechanism' | 'tonnage';

/** Decoded VIN data with no field of its own; saved as it came. */
interface Hidden { manufacturer?: string | null; nhtsaVehicleType?: string | null; plantCountry?: string | null }

const str = (v?: string | number | null) => (v === undefined || v === null ? '' : String(v));
const num = (s: string) => (s.trim() === '' ? null : Number(s.trim().replace(',', '.')));

const NUMBER_RULES: Partial<Record<TextKey, { min: number; max: number; integer: boolean }>> = {
    mileage: { min: 0, max: 10_000_000, integer: true },
    certified: { min: 0, max: 500_000, integer: true },
    flatbedPayload: { min: 0, max: 500_000, integer: true },
    wheelLift: { min: 0, max: 500_000, integer: true },
    winch: { min: 0, max: 500_000, integer: true },
    cylinders: { min: 0, max: 24, integer: true },
    displacement: { min: 0, max: 30, integer: false },
    hp: { min: 0, max: 5000, integer: true },
};

const FIELD_SECTION: Partial<Record<TextKey | 'mechanisms' | 'tonnage', SectionKey>> = {
    year: 'info', plate: 'info', plateState: 'info', make: 'info', model: 'info', mileage: 'info',
    mechanisms: 'equipment', tonnage: 'equipment', other: 'equipment',
    certified: 'capacity', flatbedPayload: 'capacity', wheelLift: 'capacity', winch: 'capacity',
    cylinders: 'chassis', displacement: 'chassis', hp: 'chassis',
};

const toValues = (t?: TowTruck): Values => ({
    vin: str(t?.vin),
    make: str(t?.make),
    model: str(t?.model),
    year: str(t?.year),
    trim: str(t?.trim),
    unit: str(t?.unitNumber),
    plate: str(t?.plate),
    plateState: str(t?.plateState),
    color: str(t?.color),
    status: t?.status ?? 'active',
    mileage: str(t?.mileage),
    mechanisms: t?.mechanisms ?? [],
    other: str(t?.otherMechanismDescription),
    tonnage: t?.tonnage ?? '',
    equipment: { ...NO_EQUIPMENT, ...(t?.equipment ?? {}) },
    eqManufacturer: str(t?.equipmentDetails.manufacturer),
    eqModel: str(t?.equipmentDetails.model),
    serial: str(t?.equipmentDetails.serialNumber),
    certified: str(t?.equipmentDetails.certifiedEquipmentCapacityLbs),
    flatbedPayload: str(t?.equipmentDetails.flatbedPayloadCapacityLbs),
    wheelLift: str(t?.equipmentDetails.wheelLiftCapacityLbs),
    winch: str(t?.equipmentDetails.winchCapacityLbs),
    auxNotes: str(t?.equipmentDetails.auxiliaryEquipmentNotes),
    gvwr: str(t?.gvwr),
    bodyClass: str(t?.bodyClass),
    fuel: str(t?.fuelType),
    driveType: str(t?.driveType),
    transmission: str(t?.transmissionStyle),
    cylinders: str(t?.engineCylinders),
    displacement: str(t?.displacementL),
    hp: str(t?.engineHp),
});

const validate = (v: Values, saved: boolean): Partial<Record<TextKey | 'mechanisms' | 'tonnage', ErrorCode>> => {
    const errors: Partial<Record<TextKey | 'mechanisms' | 'tonnage', ErrorCode>> = {};
    const vin = v.vin.trim();
    if (!saved) {
        if (!vin) errors.vin = 'required';
        else if (vin.length !== VIN_LENGTH) errors.vin = 'vinLength';
    }
    if (!v.make.trim()) errors.make = 'required';
    if (!v.model.trim()) errors.model = 'required';
    const year = num(v.year);
    if (year === null || Number.isNaN(year) || !Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 2) errors.year = 'year';
    if (!v.plate.trim()) errors.plate = 'required';
    if (v.plateState.trim() && !/^[A-Za-z]{2}$/.test(v.plateState.trim())) errors.plateState = 'plateState';
    if (v.mechanisms.length === 0) errors.mechanisms = 'mechanism';
    if (v.mechanisms.includes('other_specialized') && !v.other.trim()) errors.other = 'required';
    if (!v.tonnage) errors.tonnage = 'tonnage';
    (Object.keys(NUMBER_RULES) as TextKey[]).forEach((key) => {
        const rule = NUMBER_RULES[key]!;
        const n = num(v[key]);
        if (n === null) return;
        if (Number.isNaN(n) || n < rule.min || n > rule.max || (rule.integer && !Number.isInteger(n))) errors[key] = 'number';
    });
    return errors;
};

const toInput = (v: Values, hidden: Hidden | null): TowTruckInput => {
    const money = (s: string) => num(s);
    return {
        vin: v.vin.trim().toUpperCase(),
        make: v.make.trim(),
        model: v.model.trim(),
        year: num(v.year),
        trim: v.trim.trim() || undefined,
        plate: v.plate.trim().toUpperCase(),
        plateState: v.plateState.trim().toUpperCase() || undefined,
        color: v.color.trim() || undefined,
        fuelType: v.fuel.trim() || undefined,
        mileage: num(v.mileage),
        unitNumber: v.unit.trim(),
        status: v.status,
        mechanisms: v.mechanisms,
        otherMechanismDescription: v.mechanisms.includes('other_specialized') ? v.other.trim() : undefined,
        tonnage: (v.tonnage || 'light') as TowTonnage,
        equipment: v.equipment,
        equipmentDetails: {
            manufacturer: v.eqManufacturer.trim() || undefined,
            model: v.eqModel.trim() || undefined,
            serialNumber: v.serial.trim() || undefined,
            certifiedEquipmentCapacityLbs: money(v.certified),
            flatbedPayloadCapacityLbs: money(v.flatbedPayload),
            wheelLiftCapacityLbs: money(v.wheelLift),
            winchCapacityLbs: money(v.winch),
            auxiliaryEquipmentNotes: v.auxNotes.trim() || undefined,
        },
        gvwr: v.gvwr.trim() || null,
        bodyClass: v.bodyClass.trim() || null,
        manufacturer: hidden?.manufacturer ?? null,
        nhtsaVehicleType: hidden?.nhtsaVehicleType ?? null,
        driveType: v.driveType.trim() || null,
        transmissionStyle: v.transmission.trim() || null,
        engineCylinders: num(v.cylinders),
        displacementL: num(v.displacement),
        engineHp: num(v.hp),
        plantCountry: hidden?.plantCountry ?? null,
    };
};

/**
 * The tow provider's truck form, laid out like the vehicle owner's "Add vehicle": the VIN card first (typed, scanned from its barcode, or
 * decoded by NHTSA to fill the chassis), then collapsible cards, then a fixed Save bar. What only a tow truck has (mechanisms, service class,
 * accessories, certified capacities) is the provider's to say: it is never taken from the VIN.
 */
export function TowTruckForm({ initialValue, submitLabel, submitting, onSubmit, header, topInset = 18 }: Props) {
    const { t } = useTranslation();
    const [values, setValues] = useState<Values>(() => toValues(initialValue));
    const [hidden, setHidden] = useState<Hidden | null>(
        initialValue ? { manufacturer: initialValue.manufacturer, nhtsaVehicleType: initialValue.nhtsaVehicleType, plantCountry: initialValue.plantCountry } : null,
    );
    const [decoded, setDecoded] = useState(false);
    const [errors, setErrors] = useState<Partial<Record<TextKey | 'mechanisms' | 'tonnage', ErrorCode>>>({});
    const [open, setOpen] = useState<Record<SectionKey, boolean>>({ info: true, equipment: false, accessories: false, capacity: false, chassis: false });
    const [searching, setSearching] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [cameraPermission, requestCameraPermission] = useCameraPermissions();
    const keyboardOpen = useKeyboardOpen();

    const saved = Boolean(initialValue?.id);
    // A saved truck's VIN, make and model identify it and cannot change (the server answers 409); a field it never had can still be filled in.
    const vinLocked = saved && Boolean(initialValue?.vin.trim());
    const makeLocked = saved && Boolean(initialValue?.make.trim());
    const modelLocked = saved && Boolean(initialValue?.model.trim());
    const vinReady = values.vin.trim().length === VIN_LENGTH || vinLocked;
    const canSave = vinReady && !submitting;

    const set = <K extends keyof Values>(key: K, value: Values[K]) => {
        setValues((prev) => ({ ...prev, [key]: value }));
        setErrors((prev) => (prev[key as TextKey] ? { ...prev, [key]: undefined } : prev));
    };
    const toggle = (key: SectionKey) => setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
    const sectionHasError = (key: SectionKey) => (Object.keys(errors) as (keyof typeof errors)[]).some((f) => errors[f] && FIELD_SECTION[f] === key);
    const errorText = (key: TextKey | 'mechanisms' | 'tonnage') => (errors[key] ? t(`trucks.form.errors.${errors[key]}`) : null);

    const openVinScanner = async () => {
        if (!cameraPermission?.granted) {
            const res = await requestCameraPermission();
            if (!res.granted) {
                appAlert(t('vehicles.form.design.scanVin'), t('appointments.onSite.vin.cameraBlocked'));
                return;
            }
        }
        setScanning(true);
    };

    const handleLookup = async () => {
        const vin = values.vin.trim();
        if (vin.length !== VIN_LENGTH) {
            appAlert(t('vehicles.invalidVinTitle'), t('vehicles.invalidVinMessage'));
            return;
        }
        setSearching(true);
        try {
            await decodeVin(
                vin,
                (make, decodedModel, d, result) => {
                    setValues((prev) => ({
                        ...prev,
                        make,
                        model: decodedModel === 'Select' ? '' : decodedModel,
                        year: str(d.year) || prev.year,
                        trim: d.trim ?? prev.trim,
                        bodyClass: d.bodyClass ?? prev.bodyClass,
                        fuel: d.fuelTypePrimary ?? prev.fuel,
                        driveType: d.driveType ?? prev.driveType,
                        transmission: d.transmissionStyle ?? prev.transmission,
                        cylinders: str(d.engineCylinders) || prev.cylinders,
                        displacement: str(d.displacementL) || prev.displacement,
                        hp: str(d.engineHp) || prev.hp,
                        gvwr: result.gvwr ?? prev.gvwr,
                    }));
                    setHidden({ manufacturer: d.manufacturer, nhtsaVehicleType: d.nhtsaVehicleType, plantCountry: d.plantCountry });
                    setDecoded(true);
                    setErrors((prev) => ({ ...prev, vin: undefined, year: undefined, make: undefined, model: undefined }));
                },
                (code) => appAlert(t('vehicles.vinNotFoundTitle'), t(`vehicles.form.vinError.${code}`)),
            );
        } finally {
            setSearching(false);
        }
    };

    const handleSubmit = () => {
        const found = validate(values, vinLocked);
        setErrors(found);
        const failed = Object.keys(found) as (keyof typeof found)[];
        if (failed.length > 0) {
            setOpen((prev) => {
                const next = { ...prev };
                failed.forEach((f) => { const s = FIELD_SECTION[f as TextKey]; if (s) next[s] = true; });
                return next;
            });
            appAlert(t('vehicles.form.fixErrorsTitle'), t('vehicles.form.fixErrorsMessage'));
            return;
        }
        void onSubmit(toInput(values, hidden));
    };

    const textField = (key: TextKey, label: string, o: { placeholder?: string; keyboardType?: KeyboardTypeOptions; maxLength?: number; upper?: boolean; mono?: boolean; multiline?: boolean; locked?: boolean } = {}) => (
        <AVField label={label} error={errorText(key)}>
            <AVTextInput
                value={values[key]}
                onChangeText={(v) => set(key, (o.upper ? v.toUpperCase() : v) as Values[typeof key])}
                placeholder={o.placeholder}
                keyboardType={o.keyboardType}
                maxLength={o.maxLength}
                multiline={o.multiline}
                numberOfLines={o.multiline ? 3 : undefined}
                mono={o.mono}
                editable={!o.locked}
                hasError={Boolean(errors[key])}
                style={o.locked ? { color: AV.muted } : undefined}
                autoCorrect={o.multiline === true}
                autoCapitalize={o.upper ? 'characters' : 'sentences'}
                testID={`truck-field-${key}`}
            />
        </AVField>
    );

    const toggleMechanism = (m: TowMechanism) => set('mechanisms', values.mechanisms.includes(m) ? values.mechanisms.filter((x) => x !== m) : [...values.mechanisms, m]);
    const toggleEquipment = (k: EquipmentKey) => set('equipment', { ...values.equipment, [k]: !values.equipment[k] });
    const optional = t('vehicles.form.design.optional');
    const identity = vinLocked ? [values.year, values.make, values.model].filter(Boolean).join(' ') : undefined;

    return (
        <View style={{ flex: 1, backgroundColor: AV.page }}>
            <KeyboardAwareScrollView
                style={{ flex: 1 }}
                topGap={96}
                contentContainerStyle={{ paddingHorizontal: 20, paddingTop: topInset, paddingBottom: 20, gap: 14 }}
                keyboardShouldPersistTaps="handled"
            >
                {header}

                <VinCard
                    value={values.vin}
                    onChange={(v) => { setHidden(null); setDecoded(false); set('vin', v); }}
                    onDecode={handleLookup}
                    decoding={searching}
                    decoded={decoded}
                    error={errorText('vin')}
                    locked={vinLocked}
                    identity={identity}
                    onScan={() => void openVinScanner()}
                />
                <VinScanner
                    visible={scanning}
                    onClose={() => setScanning(false)}
                    onVin={(vin) => { setScanning(false); setHidden(null); setDecoded(false); set('vin', vin); }}
                />
                {!vinReady ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: AV.blueSoft }} testID="truck-save-hint">
                        <Ionicons name="information-circle-outline" size={20} color={AV.blue} />
                        <Text className="flex-1 font-outfit-medium" style={{ ...TYPE.helper, color: AV.blueDark }}>{t('trucks.form.saveHint')}</Text>
                    </View>
                ) : null}

                <VehicleFormSection icon="car" title={t('trucks.form.sections.info')} subtitle={t('trucks.form.sections.infoSub')} done={decoded && !open.info} open={open.info} onToggle={() => toggle('info')} hasError={sectionHasError('info')}>
                    {makeLocked && modelLocked ? null : (
                        <AVRow>
                            {textField('make', t('trucks.form.make'), { placeholder: 'Ford', locked: makeLocked })}
                            {textField('model', t('trucks.form.model'), { placeholder: 'F-550', locked: modelLocked })}
                        </AVRow>
                    )}
                    <AVRow>
                        {textField('year', t('trucks.form.year'), { placeholder: '2023', keyboardType: 'number-pad', maxLength: 4 })}
                        {textField('trim', t('trucks.form.trim'), { placeholder: 'XL, XLT…' })}
                    </AVRow>
                    <AVRow flex={[1.4, 1]}>
                        {textField('plate', t('trucks.form.plate'), { placeholder: 'ABC-1234', upper: true })}
                        {textField('plateState', t('trucks.form.plateState'), { placeholder: 'FL', maxLength: 2, upper: true })}
                    </AVRow>
                    <AVRow>
                        {textField('unit', t('trucks.form.unit'), { placeholder: '01' })}
                        {textField('color', t('trucks.form.color'), { placeholder: 'White' })}
                    </AVRow>
                    <AVField label={t('trucks.form.status')}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            {TRUCK_STATUSES.map((s) => (
                                <Chip key={s} on={values.status === s} onPress={() => set('status', s)}>{t(`trucks.status.${s}`)}</Chip>
                            ))}
                        </View>
                    </AVField>
                    {textField('mileage', t('trucks.form.mileage'), { placeholder: '0', keyboardType: 'number-pad', maxLength: 8 })}
                </VehicleFormSection>

                <VehicleFormSection icon="gear" title={t('trucks.form.sections.equipment')} subtitle={t('trucks.form.sections.equipmentSub')} open={open.equipment} onToggle={() => toggle('equipment')} hasError={sectionHasError('equipment')}>
                    <AVField label={t('trucks.form.mechanisms')} error={errorText('mechanisms')}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} testID="truck-mechanisms">
                            {TOW_MECHANISMS.map((m) => (
                                <Chip key={m} on={values.mechanisms.includes(m)} onPress={() => toggleMechanism(m)}>{t(`trucks.mechanism.${m}`)}</Chip>
                            ))}
                        </View>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: AV.muted, marginTop: 8 }}>{t('trucks.form.mechanismsHelp')}</Text>
                    </AVField>
                    {values.mechanisms.includes('other_specialized') ? textField('other', t('trucks.form.other'), { placeholder: t('trucks.form.otherPlaceholder') }) : null}
                    <AVField label={t('trucks.form.tonnage')} error={errorText('tonnage')}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} testID="truck-tonnage">
                            {TOW_TONNAGES.map((s) => (
                                <Chip key={s} on={values.tonnage === s} onPress={() => set('tonnage', s)}>{t(`trucks.tonnage.${s}`)}</Chip>
                            ))}
                        </View>
                    </AVField>
                </VehicleFormSection>

                <VehicleFormSection icon="shield" title={t('trucks.form.sections.accessories')} subtitle={t('trucks.form.sections.accessoriesSub')} optionalLabel={optional} open={open.accessories} onToggle={() => toggle('accessories')} hasError={sectionHasError('accessories')}>
                    {EQUIPMENT_KEYS.map((k) => (
                        <AVCheckbox key={k} checked={values.equipment[k]} label={t(`trucks.equipment.${k}`)} onPress={() => toggleEquipment(k)} />
                    ))}
                </VehicleFormSection>

                <VehicleFormSection icon="note" title={t('trucks.form.sections.capacity')} subtitle={t('trucks.form.sections.capacitySub')} optionalLabel={optional} open={open.capacity} onToggle={() => toggle('capacity')} hasError={sectionHasError('capacity')}>
                    <AVRow>
                        {textField('eqManufacturer', t('trucks.form.eqManufacturer'), { placeholder: 'Jerr-Dan' })}
                        {textField('eqModel', t('trucks.form.eqModel'), { placeholder: 'SRR6-TWLP' })}
                    </AVRow>
                    {textField('serial', t('trucks.form.serial'), { upper: true, mono: true })}
                    <AVRow>
                        {textField('certified', t('trucks.form.certified'), { placeholder: '12000', keyboardType: 'number-pad', maxLength: 6 })}
                        {textField('flatbedPayload', t('trucks.form.flatbedPayload'), { placeholder: '8000', keyboardType: 'number-pad', maxLength: 6 })}
                    </AVRow>
                    <AVRow>
                        {textField('wheelLift', t('trucks.form.wheelLiftCap'), { placeholder: '6000', keyboardType: 'number-pad', maxLength: 6 })}
                        {textField('winch', t('trucks.form.winchCap'), { placeholder: '8000', keyboardType: 'number-pad', maxLength: 6 })}
                    </AVRow>
                    {textField('auxNotes', t('trucks.form.auxNotes'), { placeholder: t('trucks.form.auxNotesPlaceholder'), multiline: true })}
                </VehicleFormSection>

                <VehicleFormSection icon="tire" title={t('trucks.form.sections.chassis')} subtitle={t(decoded ? 'trucks.form.sections.chassisFromVin' : 'trucks.form.sections.chassisSub')} optionalLabel={optional} open={open.chassis} onToggle={() => toggle('chassis')} hasError={sectionHasError('chassis')}>
                    <AVRow>
                        {textField('gvwr', t('trucks.form.gvwr'), { placeholder: 'Class 5: 16,001-19,500 lb' })}
                        {textField('bodyClass', t('trucks.form.bodyClass'))}
                    </AVRow>
                    <AVRow>
                        {textField('fuel', t('trucks.form.fuel'), { placeholder: 'Diesel' })}
                        {textField('driveType', t('trucks.form.driveType'), { placeholder: '4x2, 4x4…' })}
                    </AVRow>
                    {textField('transmission', t('trucks.form.transmission'))}
                    <AVRow gap={8}>
                        {textField('cylinders', t('trucks.form.cylinders'), { placeholder: '8', keyboardType: 'number-pad', maxLength: 2 })}
                        {textField('displacement', t('trucks.form.displacement'), { placeholder: '6.7', keyboardType: 'decimal-pad', maxLength: 5 })}
                        {textField('hp', t('trucks.form.hp'), { placeholder: '330', keyboardType: 'number-pad', maxLength: 4 })}
                    </AVRow>
                </VehicleFormSection>
            </KeyboardAwareScrollView>

            {keyboardOpen ? null : (
                <View style={{ ...FLOATING_FOOTER, paddingTop: 12, paddingBottom: 12 }}>
                    <TouchableOpacity onPress={handleSubmit} disabled={!canSave} activeOpacity={0.8} testID="truck-save">
                        <LinearGradient
                            colors={vinReady ? [AV.blue, AV.blueDark] : [AV.disabled, AV.disabled]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{ borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', opacity: submitting ? 0.7 : 1 }}
                        >
                            {submitting ? <ActivityIndicator color="white" /> : <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#fff' }}>{submitLabel}</Text>}
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
}
