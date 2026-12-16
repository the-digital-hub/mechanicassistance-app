/**
 * A tow provider's truck, as the Towing portal keeps it today: a row of `/api/vehicles` that belongs to the provider's organization
 * (`organizationId`), with what only a tow truck has (mechanisms, service class, equipment, certified capacities) in `customFields`
 * (`ma_towing_*`) and a compact copy in `details` (`MA_TOWING_V1:`), so it survives a read that leaves the custom fields out.
 *
 * Same keys and same shape as the portal on purpose: a truck added here shows up there and the other way round.
 */
import type { Vehicle } from '@/lib/dao/interfaces';

export type TowMechanism = 'flatbed' | 'wheel_lift' | 'integrated_wrecker' | 'rotator' | 'other_specialized';
export type TowTonnage = 'light' | 'medium' | 'heavy';
/** What the server stores as `status` (the portal's in-service state lives only in the custom fields). */
export type TruckStatus = 'active' | 'maintenance' | 'out_of_service';

export const TOW_MECHANISMS: readonly TowMechanism[] = ['flatbed', 'wheel_lift', 'integrated_wrecker', 'rotator', 'other_specialized'];
export const TOW_TONNAGES: readonly TowTonnage[] = ['light', 'medium', 'heavy'];
export const TRUCK_STATUSES: readonly TruckStatus[] = ['active', 'maintenance', 'out_of_service'];

export interface TruckEquipment {
    hasWinch: boolean;
    hasAirCushions: boolean;
    hasSkates: boolean;
    hasSoftStraps: boolean;
    hasDollies: boolean;
    hasLowClearanceKit: boolean;
    hasEvSafetyKit: boolean;
}
export type EquipmentKey = keyof TruckEquipment;
export const EQUIPMENT_KEYS: readonly EquipmentKey[] = ['hasWinch', 'hasAirCushions', 'hasSkates', 'hasSoftStraps', 'hasDollies', 'hasLowClearanceKit', 'hasEvSafetyKit'];
export const NO_EQUIPMENT: TruckEquipment = { hasWinch: false, hasAirCushions: false, hasSkates: false, hasSoftStraps: false, hasDollies: false, hasLowClearanceKit: false, hasEvSafetyKit: false };

/** The towing body installed on the chassis. Never inferred from the VIN: NHTSA describes the chassis only. */
export interface TruckEquipmentDetails {
    manufacturer?: string;
    model?: string;
    serialNumber?: string;
    certifiedEquipmentCapacityLbs?: number | null;
    flatbedPayloadCapacityLbs?: number | null;
    wheelLiftCapacityLbs?: number | null;
    winchCapacityLbs?: number | null;
    auxiliaryEquipmentNotes?: string;
}

export interface TowTruck {
    id: string;
    vin: string;
    make: string;
    model: string;
    year: number | null;
    trim?: string;
    plate: string;
    plateState?: string;
    color?: string;
    fuelType?: string;
    mileage?: number | null;
    unitNumber: string;
    status: TruckStatus;
    mechanisms: TowMechanism[];
    otherMechanismDescription?: string;
    tonnage: TowTonnage;
    equipment: TruckEquipment;
    equipmentDetails: TruckEquipmentDetails;
    gvwr?: string | null;
    bodyClass?: string | null;
    manufacturer?: string | null;
    nhtsaVehicleType?: string | null;
    driveType?: string | null;
    transmissionStyle?: string | null;
    engineCylinders?: number | null;
    displacementL?: number | null;
    engineHp?: number | null;
    plantCountry?: string | null;
}

/** What the form hands over: a truck that has not been saved yet. */
export type TowTruckInput = Omit<TowTruck, 'id'>;

export const TOW_DETAILS_MARKER = 'MA_TOWING_V1:';
const PREFIX = 'ma_towing_';

interface CustomField { key: string; value: string }

/** A row of `/api/vehicles` as the API returns it (more fields than the app's `Vehicle`, the ones the truck needs among them). */
export interface VehicleRow {
    id?: string;
    organizationId?: string | null;
    organization_id?: string | null;
    branchId?: string | null;
    make?: string | null;
    model?: string | null;
    year?: number | null;
    vin?: string | null;
    plate?: string | null;
    plateState?: string | null;
    color?: string | null;
    trim?: string | null;
    fuelTypePrimary?: string | null;
    mileage?: number | null;
    status?: string | null;
    details?: string | null;
    bodyClass?: string | null;
    manufacturer?: string | null;
    nhtsaVehicleType?: string | null;
    driveType?: string | null;
    transmissionStyle?: string | null;
    engineCylinders?: number | null;
    displacementL?: number | null;
    engineHp?: number | null;
    plantCountry?: string | null;
    customFields?: { key?: string; value?: string }[] | null;
}

/** Whether a vehicle is a provider's truck: it must never show up as a car in the owner's flows. */
export function isTowTruckRecord(v: { details?: string | null; customFields?: { key?: string; value?: string }[] | null }): boolean {
    if (typeof v.details === 'string' && v.details.startsWith(TOW_DETAILS_MARKER)) return true;
    return (v.customFields ?? []).some((f) => f?.key === `${PREFIX}asset_kind` && f.value === 'tow_truck');
}

/** The primary class the portal still stores next to the mechanisms (a truck with several gets the heaviest-duty one). */
export function derivePrimaryTowType(mechanisms: readonly TowMechanism[]): string {
    if (mechanisms.includes('rotator')) return 'rotator';
    if (mechanisms.includes('integrated_wrecker')) return 'heavy_duty';
    if (mechanisms.includes('flatbed')) return 'flatbed';
    if (mechanisms.includes('wheel_lift')) return 'wheel_lift';
    return 'flatbed';
}

const trimmed = (s?: string | null) => (typeof s === 'string' ? s.trim() : '');

function towingMetadata(truck: TowTruckInput): { customFields: CustomField[]; details: string } {
    const mechanisms = truck.mechanisms.length > 0 ? truck.mechanisms : (['flatbed'] as TowMechanism[]);
    const towType = derivePrimaryTowType(mechanisms);
    const customFields: CustomField[] = [
        { key: `${PREFIX}asset_kind`, value: 'tow_truck' },
        { key: `${PREFIX}tow_type`, value: towType },
        { key: `${PREFIX}tonnage`, value: truck.tonnage },
        { key: `${PREFIX}status`, value: truck.status },
        { key: `${PREFIX}mechanisms`, value: JSON.stringify(mechanisms) },
        { key: `${PREFIX}equipment`, value: JSON.stringify(truck.equipment) },
    ];
    const unit = trimmed(truck.unitNumber);
    if (unit) customFields.push({ key: `${PREFIX}unit_number`, value: unit });
    const other = trimmed(truck.otherMechanismDescription);
    if (other && mechanisms.includes('other_specialized')) customFields.push({ key: `${PREFIX}other_mechanism`, value: other });
    const detailsEntries = Object.entries(truck.equipmentDetails).filter(([, v]) => v !== undefined && v !== null && v !== '');
    const equipmentDetails = Object.fromEntries(detailsEntries);
    if (detailsEntries.length > 0) customFields.push({ key: `${PREFIX}equipment_details`, value: JSON.stringify(equipmentDetails) });
    if (truck.gvwr) customFields.push({ key: `${PREFIX}gvwr`, value: String(truck.gvwr) });

    const compact: Record<string, unknown> = { k: 'tow_truck', tt: towType, tn: truck.tonnage, st: truck.status, m: mechanisms, eq: truck.equipment };
    if (unit) compact.u = unit;
    if (other && mechanisms.includes('other_specialized')) compact.om = other;
    if (detailsEntries.length > 0) compact.ed = equipmentDetails;
    if (truck.gvwr) compact.gvwr = String(truck.gvwr);
    return { customFields, details: `${TOW_DETAILS_MARKER}${JSON.stringify(compact)}` };
}

/** The chassis fields that only go when they have a value (the server refuses nulls it did not ask for). */
function chassisFields(truck: TowTruckInput): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const text = (key: string, v?: string | null) => { if (trimmed(v)) out[key] = trimmed(v); };
    const number = (key: string, v?: number | null) => { if (typeof v === 'number' && Number.isFinite(v)) out[key] = v; };
    text('plateState', truck.plateState?.toUpperCase());
    text('color', truck.color);
    text('trim', truck.trim);
    text('fuelTypePrimary', truck.fuelType);
    if (typeof truck.mileage === 'number' && Number.isFinite(truck.mileage) && truck.mileage >= 0) out.mileage = Math.round(truck.mileage);
    text('bodyClass', truck.bodyClass);
    text('manufacturer', truck.manufacturer);
    text('nhtsaVehicleType', truck.nhtsaVehicleType);
    text('driveType', truck.driveType);
    text('transmissionStyle', truck.transmissionStyle);
    number('engineCylinders', truck.engineCylinders);
    number('displacementL', truck.displacementL);
    number('engineHp', truck.engineHp);
    text('plantCountry', truck.plantCountry);
    return out;
}

/** `POST /api/vehicles` for a truck of the organization. Only fields of the vehicle DTO: the server refuses any other. */
export function buildCreateDto(truck: TowTruckInput, ctx: { userId: string; organizationId: string }): Record<string, unknown> {
    const { customFields, details } = towingMetadata(truck);
    const dto: Record<string, unknown> = {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        make: trimmed(truck.make),
        model: trimmed(truck.model),
        year: Number(truck.year),
        plate: trimmed(truck.plate).toUpperCase(),
        status: truck.status,
        details,
        customFields,
        ...chassisFields(truck),
    };
    const vin = trimmed(truck.vin).toUpperCase();
    if (vin) dto.vin = vin;
    return dto;
}

/**
 * `PATCH /api/vehicles/:id`. The VIN, make and model identify the truck and cannot change once set (the server answers 409), so they go only
 * where the saved truck has none.
 */
export function buildUpdateDto(truck: TowTruckInput, ctx: { organizationId: string; existing: Pick<TowTruck, 'vin' | 'make' | 'model'> }): Record<string, unknown> {
    const { customFields, details } = towingMetadata(truck);
    const dto: Record<string, unknown> = {
        organizationId: ctx.organizationId,
        year: Number(truck.year),
        plate: trimmed(truck.plate).toUpperCase(),
        status: truck.status,
        details,
        customFields,
        ...chassisFields(truck),
    };
    if (!trimmed(ctx.existing.make) && trimmed(truck.make)) dto.make = trimmed(truck.make);
    if (!trimmed(ctx.existing.model) && trimmed(truck.model)) dto.model = trimmed(truck.model);
    if (!trimmed(ctx.existing.vin) && trimmed(truck.vin)) dto.vin = trimmed(truck.vin).toUpperCase();
    return dto;
}

function parseJson(raw: string | undefined | null): unknown {
    if (!raw) return undefined;
    try { return JSON.parse(raw); } catch { return undefined; }
}

function parseCompact(details?: string | null): Record<string, unknown> | null {
    if (!details || !details.startsWith(TOW_DETAILS_MARKER)) return null;
    const parsed = parseJson(details.slice(TOW_DETAILS_MARKER.length));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
}

const isMechanism = (m: unknown): m is TowMechanism => TOW_MECHANISMS.includes(m as TowMechanism);

/** A truck of this organization from a row of `/api/vehicles`; null for a row that is not a tow truck or belongs to another organization. */
export function mapVehicleRowToTruck(row: VehicleRow, organizationId: string): TowTruck | null {
    if (!row?.id || !organizationId) return null;
    if ((row.organizationId ?? row.organization_id ?? null) !== organizationId) return null;
    if (!isTowTruckRecord(row)) return null;

    const cf = new Map<string, string>();
    for (const f of row.customFields ?? []) if (typeof f?.key === 'string' && typeof f.value === 'string') cf.set(f.key, f.value);
    const compact = parseCompact(row.details);

    const rawTonnage = cf.get(`${PREFIX}tonnage`) ?? (compact?.tn as string | undefined);
    const tonnage: TowTonnage = TOW_TONNAGES.includes(rawTonnage as TowTonnage) ? (rawTonnage as TowTonnage) : 'light';

    const parsedMech = cf.has(`${PREFIX}mechanisms`) ? parseJson(cf.get(`${PREFIX}mechanisms`)) : compact?.m;
    let mechanisms = Array.isArray(parsedMech) ? parsedMech.filter(isMechanism) : [];
    if (mechanisms.length === 0) {
        const legacy = cf.get(`${PREFIX}tow_type`) ?? (compact?.tt as string | undefined);
        mechanisms = [legacy === 'heavy_duty' ? 'integrated_wrecker' : isMechanism(legacy) ? legacy : 'flatbed'];
    }

    const parsedEq = (cf.has(`${PREFIX}equipment`) ? parseJson(cf.get(`${PREFIX}equipment`)) : compact?.eq) as Record<string, unknown> | undefined;
    const equipment: TruckEquipment = { ...NO_EQUIPMENT };
    if (parsedEq && typeof parsedEq === 'object') for (const key of EQUIPMENT_KEYS) equipment[key] = Boolean(parsedEq[key]);

    const rawDetails = cf.has(`${PREFIX}equipment_details`) ? parseJson(cf.get(`${PREFIX}equipment_details`)) : compact?.ed;
    const equipmentDetails: TruckEquipmentDetails = rawDetails && typeof rawDetails === 'object' ? (rawDetails as TruckEquipmentDetails) : {};

    const serverStatus = String(row.status ?? 'active').trim().toLowerCase();
    const status: TruckStatus = serverStatus === 'maintenance' ? 'maintenance' : serverStatus === 'out_of_service' || serverStatus === 'inactive' || serverStatus === 'unregistered' ? 'out_of_service' : 'active';

    const unitNumber = cf.get(`${PREFIX}unit_number`) || (typeof compact?.u === 'string' ? compact.u : '') || '';
    const other = cf.get(`${PREFIX}other_mechanism`) || (typeof compact?.om === 'string' ? compact.om : undefined);
    const gvwr = cf.get(`${PREFIX}gvwr`) || (typeof compact?.gvwr === 'string' ? compact.gvwr : null);

    return {
        id: row.id,
        vin: row.vin ?? '',
        make: row.make ?? '',
        model: row.model ?? '',
        year: typeof row.year === 'number' ? row.year : Number(row.year) || null,
        trim: row.trim ?? undefined,
        plate: row.plate ?? '',
        plateState: row.plateState ?? undefined,
        color: row.color ?? undefined,
        fuelType: row.fuelTypePrimary ?? undefined,
        mileage: typeof row.mileage === 'number' ? row.mileage : null,
        unitNumber,
        status,
        mechanisms,
        otherMechanismDescription: other,
        tonnage,
        equipment,
        equipmentDetails,
        gvwr,
        bodyClass: row.bodyClass ?? null,
        manufacturer: row.manufacturer ?? null,
        nhtsaVehicleType: row.nhtsaVehicleType ?? null,
        driveType: row.driveType ?? null,
        transmissionStyle: row.transmissionStyle ?? null,
        engineCylinders: row.engineCylinders ?? null,
        displacementL: row.displacementL ?? null,
        engineHp: row.engineHp ?? null,
        plantCountry: row.plantCountry ?? null,
    };
}

const cleanId = (s?: string | null) => (s ?? '').replace(/[\s-]/g, '').toUpperCase();

/** Same VIN or same plate as another truck of the organization (the one being edited does not count against itself). */
export function findDuplicate(trucks: readonly TowTruck[], input: { vin: string; plate: string }, exceptId?: string | null): 'vin' | 'plate' | null {
    const vin = cleanId(input.vin);
    const plate = cleanId(input.plate);
    for (const t of trucks) {
        if (exceptId && t.id === exceptId) continue;
        if (vin && cleanId(t.vin) === vin) return 'vin';
        if (plate && cleanId(t.plate) === plate) return 'plate';
    }
    return null;
}

/** One line for a truck: "2023 Ford F-550", the year first like every other vehicle name in the apps. */
export function truckLine(t: Pick<TowTruck, 'year' | 'make' | 'model'>): string {
    return [t.year ?? '', t.make, t.model].filter(Boolean).join(' ');
}

/** Whether a record of the owner's own vehicles list is really a provider's truck (to keep it out of the owner's flows). */
export function withoutTrucks<T extends Pick<Vehicle, 'details'>>(vehicles: readonly T[]): T[] {
    return vehicles.filter((v) => !isTowTruckRecord(v));
}
