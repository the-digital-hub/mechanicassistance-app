import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { PartCandidate } from "@/lib/dao/PartsSearchDAO";
import { PartNumberRow } from '../PartNumberFinder';

const PartNumberFinder = (props: { vin: string | null; part: string; onUse: (c: PartCandidate) => void }) => (
    <PartNumberRow {...props} sku="" price={null} onSkuChange={jest.fn()} onPriceChange={jest.fn()} />
);

const mockSearch = jest.fn();
jest.mock('@/lib/dao/PartsSearchDAO', () => ({
    partsLookupAvailable: true,
    partsSearchDAO: { search: (...args: unknown[]) => mockSearch(...args) },
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const candidate = { partNumber: 'BC1Z-2001-A', brand: 'Motorcraft', title: 'Front pads', price: 89.5, seller: 'Shop', url: null, fitment: 'confirmed', source: 'ebay' };

describe('PartNumberFinder', () => {
    beforeEach(() => mockSearch.mockReset());

    it('shows nothing without a VIN', () => {
        const tree = render(<PartNumberFinder vin={null} part="Front brake pads" onUse={jest.fn()} />);
        expect(tree.queryByTestId('find-sku')).toBeNull();
    });

    it('lists the candidates and fills nothing until one is used', async () => {
        mockSearch.mockResolvedValue({ candidates: [candidate] });
        const onUse = jest.fn();
        const tree = render(<PartNumberFinder vin="1FA6P8CF5H5100001" part="Front brake pads" onUse={onUse} />);
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('sku-candidate-0')).toBeTruthy());
        expect(mockSearch).toHaveBeenCalledWith({ vin: '1FA6P8CF5H5100001', part: 'Front brake pads' });
        expect(onUse).not.toHaveBeenCalled();
        fireEvent.press(tree.getByTestId('sku-use-0'));
        expect(onUse).toHaveBeenCalledWith(candidate);
        // The list closes once one is used.
        expect(tree.queryByTestId('sku-candidate-0')).toBeNull();
    });

    it('says so when nothing is found, and when the search fails', async () => {
        mockSearch.mockResolvedValueOnce({ candidates: [] });
        const tree = render(<PartNumberFinder vin="1FA6P8CF5H5100001" part="Muffler" onUse={jest.fn()} />);
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('find-sku-empty')).toBeTruthy());
        mockSearch.mockRejectedValueOnce(new Error('down'));
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('find-sku-error')).toBeTruthy());
    });

    it('turns the magnifier off once a candidate is used, and on again when the number is edited by hand', async () => {
        mockSearch.mockResolvedValue({ candidates: [candidate] });
        const Controlled = () => {
            const [sku, setSku] = React.useState('');
            return <PartNumberRow vin="1FA6P8CF5H5100001" part="Front brake pads" sku={sku} price={null} onSkuChange={setSku} onPriceChange={jest.fn()} onUse={(c) => setSku(c.partNumber ?? '')} />;
        };
        const tree = render(<Controlled />);
        fireEvent.press(tree.getByTestId('find-sku'));
        await waitFor(() => expect(tree.getByTestId('sku-use-0')).toBeTruthy());
        fireEvent.press(tree.getByTestId('sku-use-0'));
        expect(tree.getByTestId('find-sku').props.accessibilityState?.disabled).toBe(true);
        fireEvent.changeText(tree.getByLabelText(/skuLabel/), 'OTHER-1');
        expect(tree.getByTestId('find-sku').props.accessibilityState?.disabled).toBeFalsy();
    });

    it('shows the price with cents once the field is left', () => {
        const Controlled = () => {
            const [price, setPrice] = React.useState<number | null>(null);
            return <PartNumberRow vin={null} part="Battery" sku="" price={price} onSkuChange={jest.fn()} onPriceChange={(v) => setPrice(v === '' ? null : Number(v))} onUse={jest.fn()} />;
        };
        const tree = render(<Controlled />);
        const input = tree.getByLabelText(/priceLabel/);
        fireEvent(input, 'focus');
        fireEvent.changeText(input, '89.5');
        expect(tree.getByDisplayValue('89.5')).toBeTruthy(); // while typing it is left alone
        fireEvent(input, 'blur');
        expect(tree.getByDisplayValue('89.50')).toBeTruthy();
        fireEvent(input, 'focus');
        fireEvent.changeText(input, '120');
        fireEvent(input, 'blur');
        expect(tree.getByDisplayValue('120.00')).toBeTruthy();
    });
});
