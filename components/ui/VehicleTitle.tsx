import React from 'react';
import { Text } from 'react-native';

type VehicleLike = { year?: string | number | null; make?: string | null; model?: string | null };

const present = (x: unknown) => x !== undefined && x !== null && x !== '';

/** "HUMMER H2" and the year apart, skipping what is missing. */
export function vehicleParts(v: VehicleLike): { name: string; year: string } {
    return {
        name: [v.make, v.model].filter(present).join(' '),
        year: present(v.year) ? String(v.year) : '',
    };
}

/** Plain text for places that cannot nest a Text: "2008 HUMMER H2". */
export function vehicleLine(v: VehicleLike): string {
    const { name, year } = vehicleParts(v);
    return year ? (name ? `${year} ${name}` : year) : name;
}

/**
 * A vehicle's title the way it is said in the U.S.: the year in regular weight, then make and model in the title weight
 * ("2008 HUMMER H2"). Put it inside the Text that carries the title style.
 */
export function VehicleTitle({ vehicle }: { vehicle: VehicleLike }) {
    const { name, year } = vehicleParts(vehicle);
    return (
        <>
            {year ? <Text className="font-outfit-regular">{name ? `${year} ` : year}</Text> : null}
            {name}
        </>
    );
}
