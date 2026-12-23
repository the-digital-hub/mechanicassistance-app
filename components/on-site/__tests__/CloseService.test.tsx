import { render } from '@testing-library/react-native';
import React from 'react';

import { ScreenCloseService } from '../screens-checkout';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('@/context/AppointmentsContext', () => ({ useAppointments: () => ({ getAppointmentById: () => undefined }) }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));

describe('ScreenCloseService', () => {
    it('shows what the technician receives: the service plus the parts, in one total with the detail under it', () => {
        const tree = render(
            <ScreenCloseService
                variant="completed"
                partsCost={200}
                partsList={[{ label: 'Battery cable / terminal', sku: '234', price: 200 }]}
                redirectReason={null}
                serviceAmount="$149.00"
                checkedInAt={null}
                onClose={async () => undefined}
            />,
        );
        // Top card and the breakdown's total both say $349.00 (149 + 200).
        expect(tree.getAllByText('$349.00').length).toBeGreaterThanOrEqual(2);
        expect(tree.getByText('$149.00')).toBeTruthy(); // the service line
        expect(tree.getByText('Battery cable / terminal')).toBeTruthy();
        expect(tree.getByText('$200.00')).toBeTruthy();
        // Nothing claims the customer already paid.
        expect(tree.queryByText(/paid/i)).toBeNull();
    });
});
