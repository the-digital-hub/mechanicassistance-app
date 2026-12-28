import { render } from '@testing-library/react-native';
import React from 'react';

import { TrucksEmptyState } from '../TrucksEmptyState';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('TrucksEmptyState', () => {
    it('says what the screen is for and lists what to have at hand, one tip per item', () => {
        const { getByText, getByTestId } = render(<TrucksEmptyState />);
        expect(getByText('trucks.empty.title')).toBeTruthy();
        expect(getByText('trucks.empty.body')).toBeTruthy();
        expect(getByText('trucks.empty.tipsTitle')).toBeTruthy();
        for (const key of ['vin', 'mechanisms', 'capacities', 'plate']) {
            expect(getByTestId(`trucks-tip-${key}`)).toBeTruthy();
            expect(getByText(`trucks.empty.tips.${key}.title`)).toBeTruthy();
            expect(getByText(`trucks.empty.tips.${key}.body`)).toBeTruthy();
        }
    });
});
