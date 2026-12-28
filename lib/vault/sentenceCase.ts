/** Words that stay in capitals when a title that arrived shouting is brought down. */
const ACRONYMS = new Set(['ABS', 'GPS', 'LED', 'OBD', 'OBD2', 'VIN', 'TPMS', 'USB', 'SRS', 'ECU', 'HVAC', 'AC', 'DVD', 'LP', 'CNG', 'EV', 'RPM', 'PCM', 'TCM', 'ESC', 'LKA', 'ACC', 'ADAS']);

/**
 * NHTSA recall components and some imported records come in capitals ("ELECTRICAL SYSTEM:WIRING"). Said that way they shout: this
 * brings them to a sentence ("Electrical system: wiring"). Text that already has lowercase letters is the author's own and is left alone.
 */
export function sentenceCase(text: string | null | undefined): string {
    if (!text) return '';
    if (/[a-z]/.test(text) || !/[A-Z]/.test(text)) return text;
    const lowered = text
        // Codes with digits ("26V547000", "OBD2") are identifiers: they keep their capitals. Words come down, acronyms stay up.
        .replace(/[A-Z0-9]+/g, (w) => (/\d/.test(w) || ACRONYMS.has(w) ? w : w.toLowerCase()))
        // Back-to-back parts of NHTSA's names ("A:B") read better with a space after the colon.
        .replace(/:(?=\S)/g, ': ');
    return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}
