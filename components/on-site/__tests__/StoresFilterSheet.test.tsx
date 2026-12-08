import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { DEFAULT_STORES_FILTER, StoresFilterSheet, storesFilterCount } from '../StoresFilterSheet';

jest.mock('@/components/ui/SlideModal', () => ({ SlideModal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('StoresFilterSheet', () => {
    it('starts on the list, closest first, all stores, with no filter counted', () => {
        expect(DEFAULT_STORES_FILTER).toEqual({ view: 'list', sort: 'closest', onlyOpen: false });
        expect(storesFilterCount(DEFAULT_STORES_FILTER)).toBe(0);
        expect(storesFilterCount({ view: 'map', sort: 'openFirst', onlyOpen: true })).toBe(2); // the view is not a filter
    });

    it('applies what was picked together, and clear goes back to the defaults', () => {
        const onApply = jest.fn();
        const tree = render(<StoresFilterSheet visible onClose={jest.fn()} value={DEFAULT_STORES_FILTER} onApply={onApply} />);
        fireEvent.press(tree.getByTestId('stores-view-map'));
        fireEvent.press(tree.getByTestId('stores-sort-open'));
        fireEvent.press(tree.getByTestId('stores-show-open'));
        fireEvent.press(tree.getByTestId('stores-filter-apply'));
        expect(onApply).toHaveBeenCalledWith({ view: 'map', sort: 'openFirst', onlyOpen: true });

        fireEvent.press(tree.getByTestId('stores-filter-clear'));
        fireEvent.press(tree.getByTestId('stores-filter-apply'));
        expect(onApply).toHaveBeenLastCalledWith(DEFAULT_STORES_FILTER);
    });
});
