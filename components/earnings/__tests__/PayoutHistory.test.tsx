import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PayoutHistory } from '../PayoutHistory';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string) => key }),
}));

describe('PayoutHistory', () => {
    it('explains how to set up the payout account, with the button, while there is no account ready and no payouts', () => {
        const onSetup = jest.fn();
        const tree = render(<PayoutHistory payouts={[]} account={{ ready: false, started: false }} onSetup={onSetup} />);
        expect(tree.getByText('payments.payouts.setupTitle')).toBeTruthy();
        expect(tree.getByText('payments.account.connect')).toBeTruthy();
        fireEvent.press(tree.getByTestId('payout-setup-button'));
        expect(onSetup).toHaveBeenCalled();
    });

    it('offers to finish the setup when it was started, and just says there are none once the account is ready', () => {
        const started = render(<PayoutHistory payouts={[]} account={{ ready: false, started: true }} onSetup={jest.fn()} />);
        expect(started.getByText('payments.account.continue')).toBeTruthy();
        const ready = render(<PayoutHistory payouts={[]} account={{ ready: true, started: true }} onSetup={jest.fn()} />);
        expect(ready.queryByTestId('payout-setup-empty')).toBeNull();
        expect(ready.getByText('payments.payouts.empty')).toBeTruthy();
    });
});
