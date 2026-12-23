/**
 * The 13 scheduled Tire Center services of phase 1 (MA-TIRECENTER-012C §2). The codes are the
 * contract shared with the web portals; the names live in the locales (`tires.catalog.<code>`).
 */
export type TireCategory = 'sales' | 'repair' | 'maintenance';

export interface TireService {
    code: string;
    category: TireCategory;
    /** Asks about damage and safety. */
    triage: boolean;
    /** Sells a tire: asks new/used and brand. */
    supply: boolean;
    /** Same shape as the scheduled catalog, so the Repair Shop rules (`modesFor`) apply. */
    availableModes: ('home' | 'shop')[];
}

const BOTH: TireService['availableModes'] = ['home', 'shop'];
const service = (code: string, category: TireCategory, triage = false, supply = false, availableModes = BOTH): TireService =>
    ({ code, category, triage, supply, availableModes });

export const TIRE_SERVICES: readonly TireService[] = [
    service('new_tire_sale', 'sales', false, true),
    service('used_tire_sale', 'sales', false, true),
    service('tire_replacement', 'repair', true, true),
    service('puncture_repair', 'repair', true),
    service('tire_repair', 'repair', true),
    service('spare_installation', 'repair', true),
    service('tire_rotation', 'maintenance'),
    service('wheel_balancing', 'maintenance'),
    service('wheel_alignment', 'maintenance', false, false, ['shop']),
    service('tpms_service', 'maintenance'),
    service('valve_replacement', 'maintenance'),
    service('tire_inspection', 'maintenance'),
    service('other_tire_service', 'maintenance'),
];

export const TIRE_CATEGORIES: readonly TireCategory[] = ['sales', 'repair', 'maintenance'];

export const WHEELS = ['front_left', 'front_right', 'rear_left', 'rear_right'] as const;
export type Wheel = (typeof WHEELS)[number];

export const tireServices = (codes: string[]) => TIRE_SERVICES.filter((s) => codes.includes(s.code));
export const needsTriage = (codes: string[]) => tireServices(codes).some((s) => s.triage);
export const needsSupply = (codes: string[]) => tireServices(codes).some((s) => s.supply);
/** Wheels matter when a tire is sold or damaged; a rotation or an alignment is for the whole car. */
export const needsWheels = (codes: string[]) => needsSupply(codes) || needsTriage(codes);
