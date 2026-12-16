import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Linking } from 'react-native';

import { DetailsStep, ReviewStep, SituationStep } from '../Steps';
import { emptyDraft, type LocksmithDraft } from '@/lib/locksmith/draft';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
jest.mock('@/components/location/LocationMapPicker', () => ({ LocationMapPicker: () => null }));
jest.mock('@/components/scheduled/Steps', () => {
    const { Text } = require('react-native');
    return { ReviewRow: ({ value }: { value: string }) => <Text>{value}</Text> };
});

const noop = () => {};

describe('locksmith steps', () => {
    it('lists the seven situations and sets the safety answer to "no" for the ones without risk', () => {
        const patch = jest.fn();
        const tree = render(<SituationStep draft={emptyDraft()} patch={patch} />);
        for (const key of ['locked_inside', 'all_keys_lost', 'key_not_working', 'broken_stuck_key', 'door_trunk_stuck', 'copy_replacement', 'other']) {
            expect(tree.getByText(`locksmith.situation.options.${key}.title`)).toBeTruthy();
        }
        fireEvent.press(tree.getByText('locksmith.situation.options.all_keys_lost.title'));
        expect(patch).toHaveBeenCalledWith({ situation: 'all_keys_lost', lifeRisk: false });
        fireEvent.press(tree.getByText('locksmith.situation.options.locked_inside.title'));
        expect(patch).toHaveBeenLastCalledWith({ situation: 'locked_inside', lifeRisk: null });
    });

    it('asks who may be trapped only for a lockout, and offers the 911 call on a yes', async () => {
        const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
        const none = render(<SituationStep draft={{ ...emptyDraft(), situation: 'all_keys_lost', lifeRisk: false }} patch={noop} />);
        expect(none.queryByTestId('locksmith-safety')).toBeNull();

        const patch = jest.fn();
        const asked = render(<SituationStep draft={{ ...emptyDraft(), situation: 'locked_inside' }} patch={patch} />);
        expect(asked.getByTestId('locksmith-safety')).toBeTruthy();
        expect(asked.queryByTestId('locksmith-call-911')).toBeNull();
        fireEvent.press(asked.getByText('locksmith.yes'));
        expect(patch).toHaveBeenCalledWith({ lifeRisk: true });

        const risk = render(<SituationStep draft={{ ...emptyDraft(), situation: 'locked_inside', lifeRisk: true }} patch={noop} />);
        fireEvent.press(risk.getByTestId('locksmith-call-911'));
        expect(open).toHaveBeenCalledWith('tel:911');
        open.mockRestore();
    });

    it('asks to confirm the proof of ownership, and a document added is tagged apart from the photos of the lock', () => {
        const patch = jest.fn();
        const draft: LocksmithDraft = emptyDraft();
        const tree = render(<DetailsStep draft={draft} patch={patch} photos={[]} proof={null} onAddPhoto={noop} onRemovePhoto={noop} onAddProof={noop} onRemoveProof={noop} />);
        fireEvent.press(tree.getByTestId('locksmith-proof-confirm'));
        expect(patch).toHaveBeenCalledWith({ proofConfirmed: true });
        const added = render(<DetailsStep draft={{ ...draft, proofConfirmed: true }} patch={patch} photos={[]} proof={{ uri: 'file://registration.jpg', type: 'photo' }} onAddPhoto={noop} onRemovePhoto={noop} onAddProof={noop} onRemoveProof={noop} />);
        expect(added.getByText('locksmith.details.proofAdded')).toBeTruthy();
    });

    it('summarizes the request in the review, with the proof of ownership', () => {
        const draft: LocksmithDraft = { ...emptyDraft(), vehicleName: '2020 Honda Civic', situation: 'key_not_working', lifeRisk: false, proofConfirmed: true };
        const tree = render(<ReviewStep draft={draft} photoCount={2} hasProof whenText="now" goTo={noop} />);
        expect(tree.getByText('2020 Honda Civic')).toBeTruthy();
        expect(tree.getByText('locksmith.situation.options.key_not_working.title')).toBeTruthy();
        expect(tree.getByText('locksmith.review.proofWithPhoto')).toBeTruthy();
        expect(tree.getByText('locksmith.review.photoCount:{"count":2}')).toBeTruthy();
    });
});
