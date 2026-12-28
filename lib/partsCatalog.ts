/**
 * Predictive part names for the technician's "buy the parts" step, while there is no parts-catalogue provider.
 *
 * Typing "brake" lists the brake parts that exist on any vehicle ("Front brake pads", "Rear brake rotors"…),
 * the way an address field lists places. These are names, not SKUs: a part number needs a catalogue that
 * knows the vehicle (PartsTech, Nexpart…), so `CatalogPart` is where that provider plugs in later.
 */
export interface CatalogPart {
    id: string;
    en: string;
    es: string;
    /** Extra words that should find it, in either language. */
    keywords: string;
    /** Offered as "Front …" and "Rear …" when true. */
    axle?: boolean;
}

export interface PartSuggestion {
    id: string;
    label: string;
}

const P = (id: string, en: string, es: string, keywords = '', axle = false): CatalogPart => ({ id, en, es, keywords, axle });

export const CATALOG: CatalogPart[] = [
    // Brakes
    P('brake-pads', 'Brake pads', 'Pastillas de freno', 'pastilla frenos', true),
    P('brake-rotors', 'Brake rotors', 'Discos de freno', 'disc disco frenos', true),
    P('brake-calipers', 'Brake calipers', 'Calipers de freno', 'caliper pinza mordaza', true),
    P('brake-hose', 'Brake hose', 'Manguera de freno', 'line flexible', true),
    P('brake-fluid', 'Brake fluid', 'Líquido de frenos', 'liquido'),
    P('brake-master', 'Brake master cylinder', 'Cilindro maestro de freno', 'bomba'),
    P('brake-sensor', 'Brake wear sensor', 'Sensor de desgaste de freno', 'pad sensor'),
    P('parking-brake-cable', 'Parking brake cable', 'Cable del freno de mano', 'emergency handbrake estacionamiento'),
    // Tires & wheels
    P('tire', 'Tire', 'Neumático', 'tyre llanta goma cubierta'),
    P('wheel-bearing', 'Wheel bearing', 'Rodamiento de rueda', 'rulemán ruleman cojinete', true),
    P('wheel-hub', 'Wheel hub assembly', 'Maza de rueda', 'hub buje', true),
    P('lug-nuts', 'Lug nuts', 'Tuercas de rueda', 'tuerca bulón'),
    P('tpms', 'TPMS sensor', 'Sensor de presión de neumáticos', 'tire pressure'),
    // Suspension & steering
    P('shock', 'Shock absorber', 'Amortiguador', 'shocks', true),
    P('strut', 'Strut assembly', 'Conjunto de amortiguador (strut)', 'struts', true),
    P('coil-spring', 'Coil spring', 'Resorte helicoidal', 'espiral muelle', true),
    P('control-arm', 'Control arm', 'Brazo de control', 'brazo parrilla', true),
    P('ball-joint', 'Ball joint', 'Rótula', 'rotula', true),
    P('tie-rod', 'Tie rod end', 'Terminal de dirección', 'rotula direccion'),
    P('sway-link', 'Sway bar link', 'Bieleta de barra estabilizadora', 'stabilizer estabilizadora', true),
    P('sway-bushing', 'Sway bar bushing', 'Buje de barra estabilizadora', 'stabilizer goma', true),
    P('power-steering-pump', 'Power steering pump', 'Bomba de dirección', 'direccion hidraulica'),
    P('steering-rack', 'Steering rack', 'Cremallera de dirección', 'rack'),
    P('cv-axle', 'CV axle', 'Semieje (junta homocinética)', 'cv joint homocinetica palier', true),
    // Engine
    P('spark-plugs', 'Spark plugs', 'Bujías', 'bujia ignition encendido'),
    P('ignition-coil', 'Ignition coil', 'Bobina de encendido', 'bobina coil'),
    P('oil-filter', 'Oil filter', 'Filtro de aceite', 'filtro'),
    P('engine-oil', 'Engine oil', 'Aceite de motor', 'lubricante'),
    P('air-filter', 'Engine air filter', 'Filtro de aire del motor', 'filtro'),
    P('cabin-filter', 'Cabin air filter', 'Filtro de cabina (polen)', 'filtro habitaculo aire acondicionado'),
    P('fuel-filter', 'Fuel filter', 'Filtro de combustible', 'filtro nafta gasolina'),
    P('fuel-pump', 'Fuel pump', 'Bomba de combustible', 'nafta gasolina'),
    P('fuel-injector', 'Fuel injector', 'Inyector de combustible', 'inyector'),
    P('o2-sensor', 'Oxygen (O2) sensor', 'Sensor de oxígeno (O2)', 'lambda oxigeno'),
    P('maf-sensor', 'Mass airflow (MAF) sensor', 'Sensor de flujo de aire (MAF)', 'caudalimetro'),
    P('throttle-body', 'Throttle body', 'Cuerpo de aceleración', 'mariposa'),
    P('pcv-valve', 'PCV valve', 'Válvula PCV', 'valvula'),
    P('valve-cover-gasket', 'Valve cover gasket', 'Junta de tapa de válvulas', 'empaque tapa'),
    P('head-gasket', 'Head gasket', 'Junta de culata', 'empaque cabeza'),
    P('timing-belt', 'Timing belt', 'Correa de distribución', 'cadena banda'),
    P('timing-chain', 'Timing chain kit', 'Kit de cadena de distribución', 'cadena'),
    P('serpentine-belt', 'Serpentine belt', 'Correa serpentina', 'drive belt banda accesorios'),
    P('belt-tensioner', 'Belt tensioner', 'Tensor de correa', 'tensor'),
    P('idler-pulley', 'Idler pulley', 'Polea guía', 'polea'),
    P('engine-mount', 'Engine mount', 'Soporte de motor', 'taco base'),
    // Cooling
    P('radiator', 'Radiator', 'Radiador', 'enfriamiento cooling'),
    P('radiator-hose', 'Radiator hose', 'Manguera de radiador', 'coolant hose manguito'),
    P('thermostat', 'Thermostat', 'Termostato', 'cooling enfriamiento'),
    P('water-pump', 'Water pump', 'Bomba de agua', 'cooling enfriamiento'),
    P('coolant', 'Coolant / antifreeze', 'Refrigerante / anticongelante', 'cooling enfriamiento'),
    P('cooling-fan', 'Cooling fan', 'Electroventilador', 'radiator fan ventilador'),
    P('radiator-cap', 'Radiator cap', 'Tapa de radiador', 'cooling'),
    // Electrical & lighting
    P('battery', 'Battery', 'Batería', 'bateria acumulador'),
    P('alternator', 'Alternator', 'Alternador', 'charging'),
    P('starter', 'Starter motor', 'Motor de arranque', 'burro marcha'),
    P('battery-cable', 'Battery cable / terminal', 'Cable / borne de batería', 'terminal bateria'),
    P('fuse-relay', 'Fuse / relay', 'Fusible / relé', 'fuse relay rele'),
    P('headlight-bulb', 'Headlight bulb', 'Lámpara de faro', 'bombilla foco luz'),
    P('brake-light-bulb', 'Brake / tail light bulb', 'Lámpara de freno / trasera', 'bombilla foco luz stop'),
    P('turn-signal-bulb', 'Turn signal bulb', 'Lámpara de giro', 'bombilla foco luz intermitente'),
    P('headlight-assembly', 'Headlight assembly', 'Faro completo', 'luz'),
    // Exhaust
    P('catalytic', 'Catalytic converter', 'Catalizador', 'exhaust escape'),
    P('muffler', 'Muffler', 'Silenciador', 'exhaust escape'),
    P('exhaust-pipe', 'Exhaust pipe', 'Tubo de escape', 'exhaust'),
    P('exhaust-gasket', 'Exhaust gasket', 'Junta de escape', 'exhaust empaque'),
    // Drivetrain
    P('trans-fluid', 'Transmission fluid', 'Aceite de transmisión', 'atf caja'),
    P('trans-filter', 'Transmission filter', 'Filtro de transmisión', 'caja'),
    P('clutch-kit', 'Clutch kit', 'Kit de embrague', 'clutch'),
    P('flywheel', 'Flywheel', 'Volante de motor', 'volante'),
    P('driveshaft', 'Driveshaft', 'Cardán', 'propeller carden'),
    P('u-joint', 'U-joint', 'Cruceta', 'universal'),
    P('diff-fluid', 'Differential fluid', 'Aceite de diferencial', 'gear oil'),
    // A/C & heat
    P('ac-compressor', 'A/C compressor', 'Compresor de A/C', 'air conditioning aire acondicionado'),
    P('ac-condenser', 'A/C condenser', 'Condensador de A/C', 'air conditioning aire acondicionado'),
    P('refrigerant', 'A/C refrigerant', 'Gas refrigerante de A/C', 'freon r134a r1234yf'),
    P('blower-motor', 'Blower motor', 'Motor del ventilador interior', 'heater calefaccion'),
    P('heater-core', 'Heater core', 'Radiador de calefacción', 'calefaccion'),
    // Body & visibility
    P('wiper-blades', 'Wiper blades', 'Escobillas limpiaparabrisas', 'wiper limpiaparabrisas plumas'),
    P('rear-wiper', 'Rear wiper blade', 'Escobilla trasera', 'wiper limpiaparabrisas'),
    P('wiper-motor', 'Wiper motor', 'Motor de limpiaparabrisas', 'wiper'),
    P('washer-pump', 'Washer pump', 'Bomba de lavaparabrisas', 'wiper'),
    P('side-mirror', 'Side mirror', 'Espejo retrovisor', 'retrovisor mirror'),
];

const normalize = (text: string): string =>
    text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const AXLES = [
    { id: 'front', en: 'Front', es: 'delantero', words: ['front', 'delantero', 'delantera', 'frontal'] },
    { id: 'rear', en: 'Rear', es: 'trasero', words: ['rear', 'trasero', 'trasera', 'back'] },
] as const;

/**
 * Part names matching what is typed, best first. Every typed word has to appear in the part's
 * names or keywords (either language, accents ignored); names that start with the text rank first.
 * Parts that differ by axle come as separate "Front …" / "Rear …" entries, and typing one
 * of those words keeps only that axle.
 */
export function suggestParts(query: string, language: string, limit = 8): PartSuggestion[] {
    const q = normalize(query);
    if (!q) return [];
    const es = language.startsWith('es');
    const words = q.split(' ');
    const axleWanted = AXLES.find((a) => a.words.some((w) => words.includes(w)));
    const rest = words.filter((w) => !AXLES.some((a) => a.words.includes(w as never)));

    const scored: { s: PartSuggestion; rank: number }[] = [];
    for (const part of CATALOG) {
        const hay = normalize(`${part.en} ${part.es} ${part.keywords}`);
        if (!rest.every((w) => hay.includes(w))) continue;
        const name = normalize(es ? part.es : part.en);
        const startsWith = rest.length > 0 && name.startsWith(rest.join(' '));
        const wordStart = rest.length > 0 && name.split(' ').some((w) => w.startsWith(rest[0]));
        const rank = startsWith ? 0 : wordStart ? 1 : 2;
        const label = es ? part.es : part.en;
        if (part.axle) {
            for (const a of AXLES) {
                if (axleWanted && axleWanted.id !== a.id) continue;
                scored.push({ s: { id: `${part.id}-${a.id}`, label: es ? `${label} (eje ${a.es})` : `${a.en} ${label.charAt(0).toLowerCase()}${label.slice(1)}` }, rank });
            }
        } else if (!axleWanted) {
            scored.push({ s: { id: part.id, label }, rank });
        }
    }
    return scored.sort((a, b) => a.rank - b.rank).slice(0, limit).map((x) => x.s);
}
