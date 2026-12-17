import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { TowingQuoteForm } from '../TowingQuoteForm';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const base = { price: '', onPrice: jest.fn(), eta: null as number | null, onEta: jest.fn(), canSend: false, busy: false, onSend: jest.fn(), onDecline: jest.fn(), declining: false, own: false };

beforeEach(() => jest.clearAllMocks());

describe('TowingQuoteForm', () => {
    it('offers the arrival choices and reports the one picked', () => {
        const tree = render(<TowingQuoteForm {...base} />);
        for (const label of ['15 min', '30 min', '45 min', '1 h', '1 h 30 min', '2 h']) expect(tree.getByText(label)).toBeTruthy();
        fireEvent.press(tree.getByText('45 min'));
        expect(base.onEta).toHaveBeenCalledWith(45);
    });

    it('reports what is typed as the price', () => {
        const tree = render(<TowingQuoteForm {...base} />);
        fireEvent.changeText(tree.getByTestId('towing-quote-price'), '180');
        expect(base.onPrice).toHaveBeenCalledWith('180');
    });

    it('does not send until the price and the arrival are there', () => {
        const tree = render(<TowingQuoteForm {...base} />);
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        expect(base.onSend).not.toHaveBeenCalled();
    });

    it('sends when it can, and lets the provider pass on the request', () => {
        const tree = render(<TowingQuoteForm {...base} price="180" eta={45} canSend />);
        fireEvent.press(tree.getByTestId('towing-quote-send'));
        expect(base.onSend).toHaveBeenCalledTimes(1);
        fireEvent.press(tree.getByTestId('towing-quote-decline'));
        expect(base.onDecline).toHaveBeenCalledTimes(1);
    });

    it('offers no note while the server does not accept it', () => {
        const tree = render(<TowingQuoteForm {...base} />);
        expect(tree.queryByTestId('towing-quote-note')).toBeNull();
    });

    it('offers a note, with its counter, once it is on, and reports what is typed', () => {
        const onNote = jest.fn();
        const tree = render(<TowingQuoteForm {...base} noteEnabled note="Includes the key" onNote={onNote} />);
        fireEvent.changeText(tree.getByTestId('towing-quote-note'), 'Includes the programmed key');
        expect(onNote).toHaveBeenCalledWith('Includes the programmed key');
        expect(tree.getByText('16/280')).toBeTruthy();
    });

    it('does not let the provider quote their own request', () => {
        const tree = render(<TowingQuoteForm {...base} own />);
        expect(tree.getByTestId('towing-quote-own')).toBeTruthy();
        expect(tree.queryByTestId('towing-quote-send')).toBeNull();
    });
});
