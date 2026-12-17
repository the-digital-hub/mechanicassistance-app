import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { formatRequestNotes } from '@/lib/scheduled/provider';
import { DetailRow } from './DetailCard';

interface NoteLine {
    label?: string;
    value: string;
}

/** "Modality: Mobile / On-site" → label + value; a line with the days and hours is the availability; anything else stands alone. */
export function parseNoteLines(notes: string | null | undefined, availabilityLabel: string): NoteLine[] {
    return formatRequestNotes(notes)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
            const m = line.match(/^([A-Za-z][A-Za-z \/]{1,28}):\s*(.+)$/);
            if (m) return { label: m[1], value: m[2] };
            // The days and the hours on their own line each, so the hours never break in the middle ("5:00 / PM").
            if (/\d{1,2}:\d{2}|\d{4}/.test(line)) return { label: availabilityLabel, value: line.replace(/\s*·\s*/g, '\n') };
            return { value: line };
        });
}

/** The request's notes, one fact under the other: a small label over its value, with room between them. */
const SERVICES_LABEL = /^(required services|servicios requeridos)$/i;

/** The services the client asked for in a scheduled request: they travel inside the notes as "Required services: …". */
export function requiredServicesOf(notes: string | null | undefined): string {
    return parseNoteLines(notes, '').find((l) => l.label && SERVICES_LABEL.test(l.label))?.value ?? '';
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Each kind of note has its own icon: the days and hours, how the job is done, the time zone. */
function iconFor(label?: string): IconName {
    if (!label) return 'document-text-outline';
    if (/availab|disponib/i.test(label)) return 'calendar-outline';
    if (/modal/i.test(label)) return 'navigate-outline';
    if (/time ?zone|zona/i.test(label)) return 'globe-outline';
    return 'document-text-outline';
}

/**
 * The request's notes as rows of the card like any other (modality, time zone…), each with its icon: no "Notes" group around them.
 * Not repeated here: the requested services (they have their own row) and the availability window (once accepted the job has one
 * booked day and hour, shown in the status card). A note that is plain text keeps a "Notes" label; no notes at all draws nothing.
 */
export function NoteRows({ notes, last }: { notes: string | null | undefined; last?: boolean }) {
    const { t } = useTranslation();
    const availability = t('appointments.detail.info.notesAvailability');
    const lines = parseNoteLines(notes, availability).filter((l) => !(l.label && (SERVICES_LABEL.test(l.label) || l.label === availability)));
    return (
        <>
            {lines.map((l, i) => (
                <DetailRow
                    key={`${i}-${l.value}`}
                    icon={iconFor(l.label)}
                    label={l.label ?? t('appointments.detail.info.notes')}
                    value={l.value}
                    last={last && i === lines.length - 1}
                />
            ))}
        </>
    );
}
