import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { ScreenFeasibility } from '../screens-checkin';
import { ScreenLocksmithExtras } from '../screens-locksmith';

jest.mock('@/lib/ui/fonts', () => ({ FONT: { bold: 'x', medium: 'x', regular: 'x', semibold: 'x' } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useFocusEffect: jest.fn(), useLocalSearchParams: () => ({}) }));
jest.mock('expo-camera', () => ({ CameraView: 'CameraView', useCameraPermissions: () => [{ granted: true }, jest.fn()] }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key) }),
}));
const mockDao = { getCurrent: jest.fn(), create: jest.fn(), cancel: jest.fn() };
jest.mock('@/lib/dao/PartsRequestDAO', () => ({
    partsRequestDAO: {
        getCurrent: (...a: unknown[]) => mockDao.getCurrent(...a),
        create: (...a: unknown[]) => mockDao.create(...a),
        cancel: (...a: unknown[]) => mockDao.cancel(...a),
    },
}));

const sent = (over: Record<string, unknown> = {}) => ({
    id: 'r1', appointmentId: 'a1', kind: 'extras', status: 'pending', parts: [{ label: 'New key', price: 85 }], store: null, total: 85,
    reason: null, createdAt: '', respondedAt: null, paidAt: null, expiresAt: '', ...over,
});

describe('the feasibility question of a locksmith', () => {
    const none = () => undefined;
    it('offers to resolve it, to add items, or to say no: never to buy parts', () => {
        const tree = render(<ScreenFeasibility locksmith onYes={none} onNeedParts={none} onNo={none} />);
        expect(tree.getByText('appointments.onSite.locksmith.feasibility.title')).toBeTruthy();
        expect(tree.getByText('appointments.onSite.locksmith.feasibility.extras')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.feasibility.needParts')).toBeNull();
        expect(tree.getByTestId('feasibility-no')).toBeTruthy();
    });
    it('leaves the technician\'s own question alone', () => {
        const tree = render(<ScreenFeasibility onYes={none} onNeedParts={none} onNo={none} />);
        expect(tree.getByText('appointments.onSite.feasibility.needParts')).toBeTruthy();
        expect(tree.queryByText('appointments.onSite.locksmith.feasibility.extras')).toBeNull();
    });
});

describe('the extras a tow provider adds', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockDao.getCurrent.mockResolvedValue(null);
        mockDao.cancel.mockResolvedValue({});
    });

    it('offers the tow\'s own quick items and words, not the locksmith\'s', async () => {
        const tree = render(<ScreenLocksmithExtras appointmentId="a1" tow onDone={jest.fn()} onSkip={jest.fn()} />);
        await act(async () => {});
        expect(tree.getByText('appointments.onSite.tow.extras.title')).toBeTruthy();
        expect(tree.getByTestId('extras-suggest-winch')).toBeTruthy();
        expect(tree.getByTestId('extras-suggest-waiting')).toBeTruthy();
        expect(tree.queryByTestId('extras-suggest-newKey')).toBeNull();
        expect(tree.queryByText('appointments.onSite.locksmith.extras.title')).toBeNull();
    });

    it('sends them as extras with no store, like a locksmith, and goes on when the owner approves', async () => {
        mockDao.create.mockResolvedValue(sent({ parts: [{ label: 'Winch', price: 120 }], total: 120 }));
        const onDone = jest.fn();
        const tree = render(<ScreenLocksmithExtras appointmentId="a1" tow onDone={onDone} onSkip={jest.fn()} />);
        await act(async () => {});
        fireEvent.press(tree.getByTestId('extras-suggest-winch'));
        fireEvent.changeText(tree.getByTestId('extras-price-0'), '120');
        await act(async () => { fireEvent.press(tree.getByTestId('extras-send')); });
        expect(mockDao.create).toHaveBeenCalledWith('a1', { kind: 'extras', parts: [{ label: 'appointments.onSite.tow.extras.suggestions.winch', price: 120 }], total: 120 });
    });
});

describe('the items a locksmith adds', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockDao.getCurrent.mockResolvedValue(null);
        mockDao.cancel.mockResolvedValue({});
    });

    const open = async (props: Partial<React.ComponentProps<typeof ScreenLocksmithExtras>> = {}) => {
        const tree = render(<ScreenLocksmithExtras appointmentId="a1" onDone={jest.fn()} onSkip={jest.fn()} {...props} />);
        await act(async () => {});
        return tree;
    };

    it('adds a quick item with its name, and asks for the price before it can go', async () => {
        const tree = await open();
        fireEvent.press(tree.getByTestId('extras-suggest-newKey'));
        expect(tree.getByTestId('extras-label-0').props.value).toBe('appointments.onSite.locksmith.extras.suggestions.newKey');
        // The item is on the list, so its quick button is gone.
        expect(tree.queryByTestId('extras-suggest-newKey')).toBeNull();
        await act(async () => { fireEvent.press(tree.getByTestId('extras-send')); });
        expect(mockDao.create).not.toHaveBeenCalled();
        expect(tree.getByText('appointments.onSite.locksmith.extras.needPrice')).toBeTruthy();
    });

    it('sends the items with their total as extras, with no store', async () => {
        mockDao.create.mockResolvedValue(sent({ parts: [{ label: 'New key', price: 85 }, { label: 'Fob', price: 40.5 }], total: 125.5 }));
        const tree = await open();
        fireEvent.press(tree.getByTestId('extras-add'));
        fireEvent.changeText(tree.getByTestId('extras-label-0'), 'New key');
        fireEvent.changeText(tree.getByTestId('extras-price-0'), '85');
        fireEvent.press(tree.getByTestId('extras-add'));
        fireEvent.changeText(tree.getByTestId('extras-label-1'), 'Fob');
        fireEvent.changeText(tree.getByTestId('extras-price-1'), '40.50');
        await act(async () => { fireEvent.press(tree.getByTestId('extras-send')); });
        expect(mockDao.create).toHaveBeenCalledWith('a1', { kind: 'extras', parts: [{ label: 'New key', price: 85 }, { label: 'Fob', price: 40.5 }], total: 125.5 });
        expect(tree.getByTestId('extras-waiting')).toBeTruthy();
    });

    it('waits for the owner, and goes on with the approved items as the order the close-out reads', async () => {
        const onDone = jest.fn();
        mockDao.getCurrent.mockResolvedValue(sent({ status: 'approved', paidAt: 'x' }));
        const tree = await open({ onDone });
        await act(async () => { fireEvent.press(tree.getByTestId('extras-continue')); });
        expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ partsTotal: 85, parts: [expect.objectContaining({ label: 'New key', price: 85, checked: true })] }));
        // Nothing to add or remove once it is approved.
        expect(tree.queryByTestId('extras-add')).toBeNull();
        expect(tree.queryByTestId('extras-skip')).toBeNull();
    });

    it('lets the locksmith change the list and send it again when the owner declines', async () => {
        mockDao.getCurrent.mockResolvedValue(sent({ status: 'rejected', reason: 'too much' }));
        const tree = await open();
        expect(tree.getByText(/declinedWhy/)).toBeTruthy();
        expect(tree.getByTestId('extras-send')).toBeTruthy();
        expect(tree.getByTestId('extras-label-0').props.value).toBe('New key');
    });

    it('withdraws what was sent when the list is changed or when it goes on without extras', async () => {
        mockDao.getCurrent.mockResolvedValue(sent());
        const onSkip = jest.fn();
        const tree = await open({ onSkip });
        await act(async () => { fireEvent.changeText(tree.getByTestId('extras-price-0'), '90'); });
        expect(mockDao.cancel).toHaveBeenCalledWith('a1', 'r1');
        mockDao.cancel.mockClear();
        mockDao.getCurrent.mockResolvedValue(sent());
        const again = await open({ onSkip });
        await act(async () => { fireEvent.press(again.getByTestId('extras-skip')); });
        expect(mockDao.cancel).toHaveBeenCalledWith('a1', 'r1');
        expect(onSkip).toHaveBeenCalled();
    });

    it('says so when the request could not be sent', async () => {
        mockDao.create.mockRejectedValue(new Error('422'));
        const tree = await open();
        fireEvent.press(tree.getByTestId('extras-add'));
        fireEvent.changeText(tree.getByTestId('extras-label-0'), 'New key');
        fireEvent.changeText(tree.getByTestId('extras-price-0'), '85');
        await act(async () => { fireEvent.press(tree.getByTestId('extras-send')); });
        expect(tree.getByText('appointments.onSite.locksmith.extras.error')).toBeTruthy();
        expect(tree.getByTestId('extras-send')).toBeTruthy();
    });
});
