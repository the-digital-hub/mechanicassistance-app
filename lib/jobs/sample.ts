import type { JobOpening } from './index';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Openings shown in development builds while the backend is not live (JOBS_LIVE off). Never reached in production. */
export function sampleOpenings(): JobOpening[] {
    const day = 86400000;
    const now = Date.now();
    return [
        {
            id: 'sample-1', employerName: 'Coral Springs Toyota', employerType: 'dealership', title: 'General service technician',
            description: 'Cover the service department on busy weekends: oil changes, brakes, inspections and light diagnostics. Tools provided for the lift bays.',
            city: 'Coral Springs', state: 'FL', latitude: 26.2712, longitude: -80.2706, distanceMiles: 6.4, payAmount: 38, payUnit: 'hour', schedule: 'Sat–Sun, 8am–4pm', days: ['sat', 'sun'], startsOn: ymd(new Date(now + 4 * day)), startTime: '08:00', endTime: '16:00',
            specialty: 'Brakes & maintenance', certifications: ['ASE A5 — Brakes', 'ASE A4 — Suspension & Steering'], positions: 2, experienceYears: 3, additionalRequirements: 'Own hand tools, valid driver license, bilingual preferred.', applyBy: ymd(new Date(now + 3 * day)), publishedAt: new Date(now - day).toISOString(), expiresAt: new Date(now + 20 * day).toISOString(),
        },
        {
            id: 'sample-2', employerName: 'Pembroke Auto Repair', employerType: 'repair_shop', title: 'Diagnostic technician (one day)',
            description: 'A tech is out sick: we need someone to take the diagnostic jobs of one day. Scan tool and lift available.',
            city: 'Pembroke Pines', state: 'FL', latitude: 25.9987, longitude: -80.3290, distanceMiles: 1.8, payAmount: 320, payUnit: 'day', schedule: '08:00 AM – 05:00 PM', startsOn: ymd(new Date(now + day)), endsOn: ymd(new Date(now + day)),
            specialty: 'Engine diagnostics', certifications: null, positions: 1, experienceYears: null, applyBy: ymd(new Date(now)), publishedAt: new Date(now - 2 * day).toISOString(), expiresAt: new Date(now + 5 * day).toISOString(),
        },
        {
            id: 'sample-3', employerName: 'Miramar Collision Center', employerType: 'body_shop', title: 'Body repair technician',
            description: 'Collision repair: panel work, dent removal and prep for paint. Experience with frame machines is a plus.',
            city: 'Miramar', state: 'FL', latitude: 25.9860, longitude: -80.2323, distanceMiles: null, payAmount: 26, payUnit: 'hour', schedule: 'Mon–Fri, 6am–2pm', days: ['mon', 'tue', 'wed', 'thu', 'fri'], startsOn: ymd(new Date(now + 7 * day)), endsOn: ymd(new Date(now + 21 * day)), startTime: '06:00', endTime: '14:00',
            specialty: 'Collision repair', certifications: ['ASE Master Automotive Technician'], positions: 3, experienceYears: 5, applyBy: ymd(new Date(now + 10 * day)), publishedAt: new Date(now - 3 * day).toISOString(), expiresAt: new Date(now + 12 * day).toISOString(),
        },
    ];
}
