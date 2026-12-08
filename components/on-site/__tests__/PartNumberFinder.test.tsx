import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { PartCandidate } from "@/lib/dao/PartsSearchDAO";
import { PartNumberRow } from '../PartNumberFinder';

const PartNumberFinder = (props: { vin: string | null; part: string; onUse: (c: PartCandidate) => void }) => (
    <PartNumberRow {...props} sku="" price={null} onSkuChange={jest.fn()} onPriceChange={jest.fn()} />
);

const search = jest.fn();
jest.mock('@/lib/dao/PartsSearchDAO', () => ({
    partsLookupAvailable: true,
    partsSearchDAO: { search: (...args: unknown[]) => search(...args) },
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const candidate = { partNumber: 'BC1Z-2001-A', brand: 'Motorcraft', title: 'Front pads', price: 89.5, seller: 'Shop', url: null, fitment: 'confirmed', source: 'ebay' };

describe('PartNumberFinder', () => {
    beforeEach(() => search.mockReset());

    it('shows nothing without a VIN', () => {
        const tree = render(<PartNumberFinder vin={null} part="Front brake pads" onUse={jest.fn()} />);
        expect(tree.queryByTestId('find-sku')).toBeNull();
    });

    it('lists the candidates and fills nothing until one is used', async () => {
        search.mockResolvedValue({ candidates: [candidate] });
        const onUse = jest.fn();
        const tree = render(<PartNumberFinder vin="1FA6P8CF5H5100001" part="Front brake pads" onUse={onUse} />);
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('sku-candidate-0')).toBeTruthy());
        expect(search).toHaveBeenCalledWith({ vin: '1FA6P8CF5H5100001', part: 'Front brake pads' });
        expect(onUse).not.toHaveBeenCalled();
        fireEvent.press(tree.getByTestId('sku-use-0'));
        expect(onUse).toHaveBeenCalledWith(candidate);
        // The list closes once one is used.
        expect(tree.queryByTestId('sku-candidate-0')).toBeNull();
    });

    it('says so when nothing is found, and when the search fails', async () => {
        search.mockResolvedValueOnce({ candidates: [] });
        const tree = render(<PartNumberFinder vin="1FA6P8CF5H5100001" part="Muffler" onUse={jest.fn()} />);
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('find-sku-empty')).toBeTruthy());
        search.mockRejectedValueOnce(new Error('down'));
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('find-sku-error')).toBeTruthy());
    });
});
