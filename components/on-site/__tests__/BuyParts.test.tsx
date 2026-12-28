import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PartsSummary, ScreenBuyParts, ScreenPartsRun, ScreenResolveIncident, workNoteSuggestions } from '../screens-execution';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('react-native-maps', () => ({ __esModule: true, default: 'MapView', Marker: 'Marker' }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
jest.mock('@/lib/dao/VehicleDAO', () => ({
    vehicleDAO: { decodeVin: async () => ({ found: true, trim: 'GT', displacementL: 5, engineCylinders: 8, engineHP: 460, driveType: 'RWD', transmissionStyle: 'Automatic' }) },
}));
jest.mock('@/lib/location/currentPosition', () => ({
    getCurrentPositionOrNull: async () => ({ coords: { latitude: 25.76, longitude: -80.19 } }),
}));
jest.mock('@/lib/parts', () => {
    const actual = jest.requireActual('@/lib/parts');
    return {
        ...actual,
        searchNearbyPartsStores: (...args: unknown[]) => { searched.push(args); return Promise.resolve([
            { id: 's1', name: 'AutoZone', address: '1 Main St', latitude: 25.77, longitude: -80.19, distanceMiles: 1.2, openNow: true, closesAt: '2026-12-07T23:00:00Z', phone: '(305) 555-0100' },
            ...((args[2] as string[]).includes('tires') ? [{ id: 't1', name: 'Tire Kingdom', kind: 'tires', address: '9 Wheel Rd', latitude: 25.78, longitude: -80.2, distanceMiles: 2.5, openNow: true }] : []),
        ]); },
    };
});

const searched: unknown[][] = [];

describe('ScreenBuyParts', () => {
    it('names the vehicle, suggests parts as you type, takes a price and part number, and lists the stores nearby', async () => {
        const tree = render(<ScreenBuyParts obdFilled={false} vehicle="Ford Mustang (2024)" vin="1FA6P8CF5H5100001" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={jest.fn()} />);
        expect(tree.getByText('2024 Ford Mustang')).toBeTruthy(); // year first, as everywhere in the app
        expect(tree.getByText('1FA6P8CF5H5100001')).toBeTruthy();
        expect(await tree.findByText('5L 8-cyl 460 hp')).toBeTruthy(); // one labelled row each, not one run-on line
        expect(tree.getByText('appointments.onSite.buyParts.spec.drive')).toBeTruthy();
        expect(tree.getByText('RWD')).toBeTruthy();

        // Typing "brake" lists this vehicle's brake parts, as an address field lists places.
        fireEvent.changeText(tree.getByPlaceholderText('appointments.onSite.buyParts.searchPh'), 'brake');
        expect(tree.getByText('Front brake pads')).toBeTruthy();
        fireEvent.press(tree.getByText('Front brake pads'));
        expect(tree.getByText('Front brake pads')).toBeTruthy(); // now on the list, no longer a suggestion

        fireEvent.changeText(tree.getByLabelText(/priceLabel/), '89.50');
        expect(tree.getByText(/\$89.5/)).toBeTruthy();
        fireEvent.changeText(tree.getByLabelText(/skuLabel/), 'BP-1234');
        expect(tree.getByDisplayValue('BP-1234')).toBeTruthy();

        // A part added by mistake can be taken off the list.
        fireEvent.press(tree.getByLabelText(/removePart/));
        expect(tree.queryByText('Front brake pads')).toBeNull();

        expect(searched).toHaveLength(0); // nothing is looked up until the button is pressed
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        expect(tree.getByText('AutoZone')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.buyParts.call')).toBeTruthy();
        expect(searched[0]).toEqual([25.8, -80.2, ['parts']]); // around the job address, not the technician's position
    });

    it('folds the stores into the chosen one, with a way to change it', async () => {
        const tree = render(<ScreenBuyParts obdFilled vehicle="Ford Mustang (2024)" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={jest.fn()} />);
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        expect(tree.queryByTestId('change-store')).toBeNull(); // no store starts picked: the list stays open
        expect(tree.getByRole('radio').props.accessibilityState.selected).toBe(false);
        fireEvent.press(tree.getByRole('radio')); // picking one is the technician's choice
        expect(tree.getByTestId('change-store')).toBeTruthy();
        expect(tree.queryByTestId('stores-filter')).toBeNull();
        fireEvent.press(tree.getByTestId('change-store'));
        expect(tree.getByTestId('stores-filter')).toBeTruthy(); // the list / map switch is the icon button next to the title
    });

    it('lets the technician pick one store per kind of shop (tire shop and parts store) and keeps both in the order', async () => {
        const onDone = jest.fn();
        const tree = render(<ScreenBuyParts obdFilled={false} vehicle="Ford Mustang (2024)" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={onDone} />);
        for (const label of ['Front brake pads', 'Tires']) {
            fireEvent.changeText(tree.getByPlaceholderText('appointments.onSite.buyParts.searchPh'), label === 'Tires' ? 'tire' : 'brake');
            fireEvent.press(tree.getByText(label === 'Tires' ? /Tire/ : label));
        }
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        const radios = tree.getAllByRole('radio');
        expect(radios).toHaveLength(2);
        fireEvent.press(radios[0]);
        expect(tree.queryByTestId('change-store')).toBeNull(); // the tire shop is still to pick: the list stays open
        fireEvent.press(tree.getAllByRole('radio')[1]);
        expect(tree.getByTestId('change-store')).toBeTruthy();
        expect(tree.getAllByRole('radio')).toHaveLength(2); // both chosen stores shown
    });

    it('closes the other stores of a kind once one is picked, and says what is left to choose', async () => {
        const tree = render(<ScreenBuyParts obdFilled={false} vehicle="Ford Mustang (2024)" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={jest.fn()} />);
        for (const q of ['brake', 'tire']) {
            fireEvent.changeText(tree.getByPlaceholderText('appointments.onSite.buyParts.searchPh'), q);
            fireEvent.press(tree.getByText(q === 'tire' ? /Tire/ : 'Front brake pads'));
        }
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        expect(tree.queryByTestId('stores-next-kind')).toBeNull();
        fireEvent.press(tree.getAllByRole('radio')[1]); // the tire shop
        expect(tree.getByTestId('stores-next-kind')).toBeTruthy(); // the parts store is still to pick
    });

    it('has no shop-is-open check: the owner approval is the only gate', async () => {
        const onDone = jest.fn();
        const tree = render(<ScreenBuyParts obdFilled vehicle="Ford Mustang (2024)" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={onDone} />);
        // No store chosen yet: nothing goes to the owner (no made-up store).
        expect(tree.getByText('appointments.onSite.buyParts.sendApproval')).toBeDisabled();
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        expect(tree.getByText('appointments.onSite.buyParts.sendApproval')).toBeDisabled(); // finding stores does not pick one
        fireEvent.press(tree.getByRole('radio')); // the technician chooses
        jest.useFakeTimers();
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.sendApproval'));
        expect(tree.getByTestId('parts-waiting')).toBeTruthy(); // a screen of its own, not a greyed-out button
        expect(tree.getByText('appointments.onSite.buyParts.waitingTitle')).toBeTruthy();
        // Editing the list takes the request back to the form.
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.waitingEdit'));
        expect(tree.queryByTestId('parts-waiting')).toBeNull();
        expect(tree.getByText('appointments.onSite.buyParts.sendApproval')).toBeTruthy();
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.sendApproval'));
        await act(async () => { jest.advanceTimersByTime(2100); });
        jest.useRealTimers();
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.confirm'));
        expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ store: expect.objectContaining({ name: 'AutoZone' }) }));
    });
});

describe('ScreenBuyParts price', () => {
    it('does not let the approval go out while a ticked part has no price', async () => {
        const tree = render(<ScreenBuyParts obdFilled={false} vehicle="Ford Mustang (2024)" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={jest.fn()} />);
        fireEvent.changeText(tree.getByPlaceholderText('appointments.onSite.buyParts.searchPh'), 'brake');
        fireEvent.press(tree.getByText('Front brake pads'));
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        fireEvent.press(tree.getByRole('radio'));
        expect(tree.getByTestId('price-required')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.buyParts.sendApproval')).toBeDisabled();
        fireEvent.changeText(tree.getByLabelText(/priceLabel/), '89.50');
        expect(tree.queryByTestId('price-required')).toBeNull();
        expect(tree.getByText('appointments.onSite.buyParts.sendApproval')).not.toBeDisabled();
    });
});

describe('ScreenBuyParts store search', () => {
    it('filters the stores as a name is typed and offers a Google search when nothing matches', async () => {
        const tree = render(<ScreenBuyParts obdFilled vehicle="Ford Mustang (2024)" jobLocation={{ lat: 25.8, lng: -80.2 }} onDone={jest.fn()} />);
        expect(tree.queryByTestId('store-search')).toBeNull(); // nothing to search before the stores are listed
        fireEvent.press(tree.getByText('appointments.onSite.buyParts.findStores'));
        await act(async () => {});
        fireEvent.changeText(tree.getByTestId('store-search'), 'auto');
        expect(tree.getByText('AutoZone')).toBeTruthy();
        fireEvent.changeText(tree.getByTestId('store-search'), 'zzz');
        expect(tree.queryByText('AutoZone')).toBeNull();
        expect(tree.getByText('appointments.onSite.buyParts.storeSearchGoogle')).toBeTruthy();
    });
});

describe('PartsSummary', () => {
    it('lists the parts with their price, the total and the store with Call and Directions', () => {
        const tree = render(
            <PartsSummary
                order={{
                    partsTotal: 209.5,
                    parts: [
                        { id: 'a', label: 'Front brake pads', price: 89.5, checked: true, sku: 'BP-1' },
                        { id: 'b', label: 'Battery', price: 120, checked: true },
                    ],
                    store: { name: 'Advance Auto Parts', address: '303 N University Dr', latitude: 26, longitude: -80.2, etaMinutes: 5, distanceMiles: 1.7, phone: '+19549816452' },
                }}
            />,
        );
        expect(tree.getByText('Front brake pads')).toBeTruthy();
        expect(tree.getByText('#BP-1')).toBeTruthy();
        expect(tree.getByText('$89.50')).toBeTruthy();
        expect(tree.getByText('$209.50')).toBeTruthy();
        expect(tree.getByText('Advance Auto Parts')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.buyParts.call')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.buyParts.directions')).toBeTruthy();
    });
});

describe('ScreenPartsRun', () => {
    it('says the technician is out for the parts, shows what to buy and where, and has one button to come back', () => {
        const onBack = jest.fn();
        const order = { partsTotal: 40, parts: [{ id: 'p1', label: 'Brake pads', price: 40, checked: true }], store: { name: 'AutoZone', address: '1 Main St', latitude: 25.7, longitude: -80.2, etaMinutes: 5, distanceMiles: 1 } };
        const tree = render(<ScreenPartsRun order={order} onChangeStore={jest.fn()} onBack={onBack} />);
        expect(tree.getByText('appointments.onSite.buyParts.run.title')).toBeTruthy();
        expect(tree.getByText('AutoZone')).toBeTruthy();
        fireEvent.press(tree.getByTestId('parts-run-back')); // "I'm back" does not start the timer yet
        expect(onBack).not.toHaveBeenCalled();
        expect(tree.getByText('appointments.onSite.buyParts.run.readyTitle')).toBeTruthy();
        fireEvent.press(tree.getByTestId('parts-run-start'));
        expect(onBack).toHaveBeenCalled();
    });
});

describe('ScreenResolveIncident timer', () => {
    it('starts at zero and does not jump when the server stamps its own start time a moment later', () => {
        const props = { issue: 'x', workNotes: '', onWorkNotesChange: jest.fn(), onResolved: jest.fn(), onNotResolved: jest.fn(), part: 'work' as const, onWorkDone: jest.fn(), onProofDone: jest.fn() };
        const tree = render(<ScreenResolveIncident {...props} workStartedAt={null} />);
        expect(tree.getByText(/00:0\d/)).toBeTruthy();
        // The server's clock is ten minutes ahead of the phone's: the count stays where it was.
        tree.rerender(<ScreenResolveIncident {...props} workStartedAt={new Date(Date.now() - 9.5 * 60000).toISOString()} />);
        expect(tree.getByText(/00:0\d/)).toBeTruthy();
    });

    it('counts from the server time when the screen opens on a repair already running', () => {
        const props = { issue: 'x', workNotes: '', onWorkNotesChange: jest.fn(), onResolved: jest.fn(), onNotResolved: jest.fn(), part: 'work' as const, onWorkDone: jest.fn(), onProofDone: jest.fn() };
        const tree = render(<ScreenResolveIncident {...props} workStartedAt={new Date(Date.now() - 125000).toISOString()} />);
        expect(tree.getByText(/02:0\d/)).toBeTruthy();
    });
});

describe('the written record of the work of a locksmith', () => {
    const props = { issue: 'Keys locked inside', workNotes: '', onWorkNotesChange: jest.fn(), onResolved: jest.fn(), onNotResolved: jest.fn(), part: 'proof' as const, onWorkDone: jest.fn(), onProofDone: jest.fn(), workStartedAt: null };
    // The written record is on the proof step of the checkout.
    it('suggests titles that fit a lock job, never brakes or an oil change', () => {
        const tree = render(<ScreenResolveIncident {...props} locksmith />);
        expect(tree.getByText('appointments.onSite.locksmith.resolve.chipSituation')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.locksmith.resolve.chipKeys')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.resolve.chipBrakes')).toBeNull();
        expect(tree.queryByText('appointments.onSite.resolve.chipOil')).toBeNull();
    });
    it('keeps the repair\'s own suggestions for a technician', () => {
        const tree = render(<ScreenResolveIncident {...props} issue="Squeaking brakes" />);
        expect(tree.getByText('appointments.onSite.resolve.chipBrakes')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.locksmith.resolve.chipSituation')).toBeNull();
    });
});

describe('the work screen of a locksmith job', () => {
    const props = { issue: 'Keys locked inside', workNotes: '', onWorkNotesChange: jest.fn(), onResolved: jest.fn(), onNotResolved: jest.fn(), part: 'work' as const, onWorkDone: jest.fn(), onProofDone: jest.fn(), workStartedAt: null };
    it('talks about the lock, not about a repair', () => {
        const tree = render(<ScreenResolveIncident {...props} locksmith />);
        expect(tree.getByText('appointments.onSite.locksmith.resolve.stepWorkTitle')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.locksmith.resolve.eyebrow')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.locksmith.resolve.issueLabel')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.locksmith.resolve.done')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.resolve.stepWorkTitle')).toBeNull();
        expect(tree.queryByText('appointments.onSite.resolve.eyebrow')).toBeNull();
    });
    it('asks how the job went in its own words', () => {
        const tree = render(<ScreenResolveIncident {...props} locksmith part="outcome" />);
        expect(tree.getByText('appointments.onSite.locksmith.resolve.outcomeTitle')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.locksmith.resolve.resolvedTitle')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.resolve.resolvedTitle')).toBeNull();
    });
    it('keeps the repair wording for a technician, and the tow wording for a tow', () => {
        expect(render(<ScreenResolveIncident {...props} />).getByText('appointments.onSite.resolve.stepWorkTitle')).toBeTruthy();
        expect(render(<ScreenResolveIncident {...props} tow />).getByText('appointments.onSite.tow.resolve.stepWorkTitle')).toBeTruthy();
    });
});

describe('workNoteSuggestions', () => {
    it('suggests the kind of work the job names, plus the parts bought, and Diagnosis when nothing is recognised', () => {
        expect(workNoteSuggestions('Squeaking brakes', ['Front brake pads']).map((s) => s.key)).toEqual(['chipBrakes', 'Front brake pads']);
        expect(workNoteSuggestions('A/C not cooling', []).map((s) => s.key)).toEqual(['chipAC']);
        expect(workNoteSuggestions('Strange noise', []).map((s) => s.key)).toEqual(['chipDiagnosis']);
    });
});

describe('ScreenResolveIncident work notes', () => {
    const props = { issue: 'x', workNotes: '', onWorkNotesChange: jest.fn(), onResolved: jest.fn(), onNotResolved: jest.fn(), part: 'proof' as const, workStartedAt: null, onWorkDone: jest.fn(), onProofDone: jest.fn() };

    it('suggests titles about the tow, with its own hint, when the job is a tow', () => {
        const tree = render(<ScreenResolveIncident {...props} tow />);
        expect(tree.getByText('appointments.onSite.tow.resolve.chipCondition')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.tow.resolve.chipBelongings')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.tow.resolve.notesHint')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.resolve.chipDiagnosis')).toBeNull();
    });

    it('keeps the repair suggestions and hint for everything else', () => {
        const tree = render(<ScreenResolveIncident {...props} />);
        expect(tree.getByText('appointments.onSite.resolve.chipDiagnosis')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.resolve.notesHint')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.tow.resolve.chipCondition')).toBeNull();
    });
});
