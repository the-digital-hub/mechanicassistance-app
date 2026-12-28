import {
    NO_EQUIPMENT,
    TOW_DETAILS_MARKER,
    TowTruckInput,
    buildCreateDto,
    buildUpdateDto,
    derivePrimaryTowType,
    findDuplicate,
    isTowTruckRecord,
    mapVehicleRowToTruck,
    truckLine,
    withoutTrucks,
    type VehicleRow,
} from '../trucks';

const ORG = 'org-1';

const input = (over: Partial<TowTruckInput> = {}): TowTruckInput => ({
    vin: '1fdux5gt0pec12345',
    make: 'Ford',
    model: 'F-550',
    year: 2023,
    plate: 'abc1234',
    plateState: 'fl',
    unitNumber: '01',
    status: 'active',
    mechanisms: ['flatbed', 'wheel_lift'],
    tonnage: 'medium',
    equipment: { ...NO_EQUIPMENT, hasWinch: true },
    equipmentDetails: { manufacturer: 'Jerr-Dan', certifiedEquipmentCapacityLbs: 12000 },
    gvwr: 'Class 5',
    ...over,
});

/** What the server answers for a truck that was created with `buildCreateDto`. */
const rowFrom = (dto: Record<string, unknown>, over: Partial<VehicleRow> = {}): VehicleRow => ({ id: 'v1', ...(dto as VehicleRow), ...over });

describe('tow truck persistence', () => {
    it('builds the create DTO with the portal keys and only fields of the vehicle DTO', () => {
        const dto = buildCreateDto(input(), { userId: 'u1', organizationId: ORG });
        expect(dto).toMatchObject({ userId: 'u1', organizationId: ORG, make: 'Ford', model: 'F-550', year: 2023, plate: 'ABC1234', plateState: 'FL', vin: '1FDUX5GT0PEC12345', status: 'active' });
        const keys = (dto.customFields as { key: string; value: string }[]).map((f) => f.key);
        expect(keys).toEqual(expect.arrayContaining(['ma_towing_asset_kind', 'ma_towing_tow_type', 'ma_towing_tonnage', 'ma_towing_mechanisms', 'ma_towing_equipment', 'ma_towing_unit_number', 'ma_towing_equipment_details', 'ma_towing_gvwr']));
        expect((dto.details as string).startsWith(TOW_DETAILS_MARKER)).toBe(true);
        // Nothing the vehicle DTO does not know (the server refuses unknown fields).
        expect(dto).not.toHaveProperty('mechanisms');
        expect(dto).not.toHaveProperty('equipment');
    });

    it('leaves out empty optional fields instead of sending nulls', () => {
        const dto = buildCreateDto(input({ plateState: undefined, color: '', trim: undefined, mileage: null, bodyClass: null }), { userId: 'u1', organizationId: ORG });
        for (const key of ['plateState', 'color', 'trim', 'mileage', 'bodyClass']) expect(dto).not.toHaveProperty(key);
    });

    it('reads back what it wrote, from custom fields or from the compact copy in details', () => {
        const dto = buildCreateDto(input({ otherMechanismDescription: 'ignored without other_specialized' }), { userId: 'u1', organizationId: ORG });
        const full = mapVehicleRowToTruck(rowFrom(dto, { organizationId: ORG }), ORG)!;
        expect(full).toMatchObject({ id: 'v1', mechanisms: ['flatbed', 'wheel_lift'], tonnage: 'medium', unitNumber: '01', gvwr: 'Class 5' });
        expect(full.equipment.hasWinch).toBe(true);
        expect(full.equipmentDetails).toMatchObject({ manufacturer: 'Jerr-Dan', certifiedEquipmentCapacityLbs: 12000 });
        expect(full.otherMechanismDescription).toBeUndefined();
        // A read that leaves the custom fields out still gets the truck back.
        const compactOnly = mapVehicleRowToTruck(rowFrom(dto, { organizationId: ORG, customFields: null }), ORG)!;
        expect(compactOnly).toMatchObject({ mechanisms: ['flatbed', 'wheel_lift'], tonnage: 'medium', unitNumber: '01' });
        expect(compactOnly.equipment.hasWinch).toBe(true);
    });

    it('does not take a row of another organization or one that is not a tow truck', () => {
        const dto = buildCreateDto(input(), { userId: 'u1', organizationId: ORG });
        expect(mapVehicleRowToTruck(rowFrom(dto, { organizationId: 'other' }), ORG)).toBeNull();
        expect(mapVehicleRowToTruck({ id: 'c1', organizationId: ORG, make: 'Kia', model: 'Sportage', details: 'plain notes' }, ORG)).toBeNull();
    });

    it('keeps the other-equipment text only while that mechanism is picked', () => {
        const dto = buildCreateDto(input({ mechanisms: ['other_specialized'], otherMechanismDescription: 'Landoll' }), { userId: 'u1', organizationId: ORG });
        expect(mapVehicleRowToTruck(rowFrom(dto, { organizationId: ORG }), ORG)!.otherMechanismDescription).toBe('Landoll');
    });

    it('a PATCH sends make, model and VIN only where the saved truck has none (the server refuses changing them)', () => {
        const saved = { vin: '1FDUX5GT0PEC12345', make: 'Ford', model: 'F-550' };
        const dto = buildUpdateDto(input({ make: 'Other', model: 'Other', vin: 'XXXXXXXXXXXXXXXXX' }), { organizationId: ORG, existing: saved });
        for (const key of ['make', 'model', 'vin']) expect(dto).not.toHaveProperty(key);
        const fresh = buildUpdateDto(input(), { organizationId: ORG, existing: { vin: '', make: '', model: '' } });
        expect(fresh).toMatchObject({ make: 'Ford', model: 'F-550', vin: '1FDUX5GT0PEC12345' });
    });

    it('maps the server status and the primary class like the portal', () => {
        const dto = buildCreateDto(input(), { userId: 'u1', organizationId: ORG });
        expect(mapVehicleRowToTruck(rowFrom(dto, { organizationId: ORG, status: 'maintenance' }), ORG)!.status).toBe('maintenance');
        expect(mapVehicleRowToTruck(rowFrom(dto, { organizationId: ORG, status: 'unregistered' }), ORG)!.status).toBe('out_of_service');
        expect(derivePrimaryTowType(['wheel_lift', 'rotator'])).toBe('rotator');
        expect(derivePrimaryTowType(['integrated_wrecker'])).toBe('heavy_duty');
        expect(derivePrimaryTowType(['other_specialized'])).toBe('flatbed');
    });
});

describe('truck helpers', () => {
    const trucks = [{ id: 'a', vin: '1FDUX5GT0PEC12345', plate: 'ABC-1234' }, { id: 'b', vin: '', plate: 'XYZ9' }] as never[];

    it('finds a duplicate VIN or plate, ignoring spaces, dashes and case, and not the truck being edited', () => {
        expect(findDuplicate(trucks, { vin: '1fdux5gt0pec12345', plate: 'new' })).toBe('vin');
        expect(findDuplicate(trucks, { vin: '', plate: 'abc 1234' })).toBe('plate');
        expect(findDuplicate(trucks, { vin: '1FDUX5GT0PEC12345', plate: 'ABC-1234' }, 'a')).toBeNull();
        expect(findDuplicate(trucks, { vin: '', plate: '' })).toBeNull();
    });

    it('keeps tow trucks out of the owner\'s vehicle list', () => {
        const dto = buildCreateDto(input(), { userId: 'u1', organizationId: ORG });
        const car = { id: 'c1', details: 'my car' } as never;
        const truck = { id: 'v1', details: dto.details as string } as never;
        expect(isTowTruckRecord(truck)).toBe(true);
        expect(isTowTruckRecord({ customFields: [{ key: 'ma_towing_asset_kind', value: 'tow_truck' }] })).toBe(true);
        expect(withoutTrucks([car, truck])).toEqual([car]);
    });

    it('names a truck with the year first', () => {
        expect(truckLine({ year: 2023, make: 'Ford', model: 'F-550' })).toBe('2023 Ford F-550');
        expect(truckLine({ year: null, make: 'Ford', model: 'F-550' })).toBe('Ford F-550');
    });
});
