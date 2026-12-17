import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PlacesStep, ReviewStep, TriageStep } from '../Steps';
import { emptyDraft, TRIAGE_KEYS, type TowingDraft } from '@/lib/towing/draft';
import type { Address } from '@/lib/dao/interfaces';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
jest.mock('@/components/ui/AddressAutocomplete', () => ({ AddressAutocomplete: () => null }));
jest.mock('@/components/location/LocationMapPicker', () => ({ LocationMapPicker: () => null }));
jest.mock('@/components/scheduled/Steps', () => {
    const { Text } = require('react-native');
    return { ReviewRow: ({ value }: { value: string }) => <Text>{value}</Text> };
});
jest.mock('@/components/scheduled/picker', () => ({ PickReveal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/scheduled/DateTime', () => ({ DateField: () => null, SelectField: () => null }));

const noop = () => {};

describe('towing steps', () => {
    it('asks the seven questions and reports each answer without defaulting any', () => {
        const patch = jest.fn();
        const draft: TowingDraft = emptyDraft();
        const tree = render(<TriageStep draft={draft} patch={patch} photos={[]} onAddPhoto={noop} onRemovePhoto={noop} />);
        for (const key of TRIAGE_KEYS) expect(tree.getByText(`towing.triage.${key}.q`)).toBeTruthy();
        fireEvent.press(tree.getAllByText('towing.yes')[0]);
        expect(patch).toHaveBeenCalledWith({ triage: expect.objectContaining({ canMove: true, keysAvailable: null }) });
    });

    it('asks for the destination, with no "I do not know it yet" way out', () => {
        const tree = render(<PlacesStep draft={emptyDraft()} patch={jest.fn()} addresses={[]} />);
        expect(tree.queryByText('towing.places.tbd')).toBeNull();
        expect(tree.queryByText('towing.places.tbdNote')).toBeNull();
        expect(tree.queryByTestId('tow-destination-saved')).toBeNull();
        // A draft saved with the old answer shows the search again, not a "to be agreed" card.
        const old = render(<PlacesStep draft={{ ...emptyDraft(), destinationTBD: true }} patch={jest.fn()} addresses={[]} />);
        expect(old.queryByText('towing.places.tbd')).toBeNull();
    });

    it('offers the saved addresses as one-tap destinations, never the one the vehicle is picked up from', () => {
        const patch = jest.fn();
        const home = { id: 'h', type: 'home', street: '1 Main St', city: 'Miami', state: 'FL', zip: '33101', locationLat: 25.8, locationLng: -80.2 } as Address;
        const work = { id: 'w', type: 'work', street: '9 Biscayne Blvd', city: 'Miami', state: 'FL', zip: '33132', locationLat: 25.78, locationLng: -80.19 } as Address;
        const noCoords = { id: 'n', type: 'other', label: 'Cabin', street: '5 Pine Rd', city: 'Naples' } as Address;
        const pickup = { source: 'current' as const, line: '1 Main St, Miami', lat: 25.8, lng: -80.2, zip: '33101', city: 'Miami', state: 'FL' };
        const tree = render(<PlacesStep draft={{ ...emptyDraft(), pickup }} patch={patch} addresses={[home, work, noCoords]} />);
        expect(tree.getByTestId('tow-destination-saved')).toBeTruthy();
        // The home is where it is picked up, and the cabin has no coordinates to quote the miles from.
        expect(tree.queryByText('1 Main St, Miami')).toBeNull();
        expect(tree.queryByText('5 Pine Rd, Naples')).toBeNull();
        fireEvent.press(tree.getByText('9 Biscayne Blvd, Miami'));
        expect(patch).toHaveBeenCalledWith({ destination: expect.objectContaining({ source: 'saved', line: '9 Biscayne Blvd, Miami', lat: 25.78, lng: -80.19 }), destinationTBD: false });
    });

    it('lists the answers in the review', () => {
        const triage = Object.fromEntries(TRIAGE_KEYS.map((k) => [k, k === 'canMove'])) as TowingDraft['triage'];
        const tree = render(<ReviewStep draft={{ ...emptyDraft(), vehicleName: '2020 Ford F-150', triage, destination: { source: 'search', line: '9500 NW 41st St', lat: 25.8, lng: -80.3, zip: '33166', city: 'Doral', state: 'FL' } }} photoCount={2} whenText="now" goTo={noop} />);
        expect(tree.getByText(/towing\.triage\.canMove\.short: towing\.yes/)).toBeTruthy();
        expect(tree.getByText('9500 NW 41st St')).toBeTruthy();
        expect(tree.queryByText('towing.places.tbdNote')).toBeNull();
    });
});
