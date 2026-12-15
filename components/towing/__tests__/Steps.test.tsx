import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PlacesStep, ReviewStep, TriageStep } from '../Steps';
import { emptyDraft, TRIAGE_KEYS, type TowingDraft } from '@/lib/towing/draft';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
jest.mock('@/components/ui/AddressAutocomplete', () => ({ AddressAutocomplete: () => null }));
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
        for (const key of TRIAGE_KEYS) expect(tree.getByText(`towing.triage.${key}.q *`)).toBeTruthy();
        fireEvent.press(tree.getAllByText('towing.yes')[0]);
        expect(patch).toHaveBeenCalledWith({ triage: expect.objectContaining({ canMove: true, keysAvailable: null }) });
    });

    it('shows the destination search only once "I know where" is chosen, and a note when it is decided on the scene', () => {
        const patch = jest.fn();
        const tree = render(<PlacesStep draft={emptyDraft()} patch={patch} addresses={[]} onPickSaved={noop} onUseCurrent={noop} onAddAddress={noop} busy={false} error={null} />);
        fireEvent.press(tree.getByText('towing.places.tbd'));
        expect(patch).toHaveBeenCalledWith({ destinationTBD: true, destination: null });
        const tbd = render(<PlacesStep draft={{ ...emptyDraft(), destinationTBD: true }} patch={patch} addresses={[]} onPickSaved={noop} onUseCurrent={noop} onAddAddress={noop} busy={false} error={null} />);
        expect(tbd.getAllByText('towing.places.tbdNote').length).toBe(1);
    });

    it('lists the answers in the review', () => {
        const triage = Object.fromEntries(TRIAGE_KEYS.map((k) => [k, k === 'canMove'])) as TowingDraft['triage'];
        const tree = render(<ReviewStep draft={{ ...emptyDraft(), vehicleName: '2020 Ford F-150', triage, destinationTBD: true }} photoCount={2} whenText="now" goTo={noop} />);
        expect(tree.getByText(/towing\.triage\.canMove\.short: towing\.yes/)).toBeTruthy();
        expect(tree.getByText('towing.review.destinationTbd')).toBeTruthy();
    });
});
