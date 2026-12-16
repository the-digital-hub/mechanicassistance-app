import { fireEvent, render } from '@testing-library/react-native';
import { KeyRound, Layers, Wrench } from 'lucide-react-native';
import React from 'react';

import { WalletRoleFilter } from '../WalletRoleFilter';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/components/dashboard/OwnerHomeBlocks', () => ({
    OwnerSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

const OPTIONS = [
    { id: 'locksmith', label: 'Locksmith', description: 'Locksmith jobs only', icon: KeyRound },
    { id: 'technician', label: 'Technician', description: 'Technician jobs only', icon: Wrench },
    { id: 'all', label: 'All roles', description: 'Every role together', icon: Layers },
] as const;

describe('the wallet filter by role', () => {
    it('shows only the role being looked at, not a row of every role', () => {
        const tree = render(<WalletRoleFilter options={[...OPTIONS]} value="locksmith" onChange={jest.fn()} title="Show earnings from" />);
        expect(tree.getByText('Locksmith')).toBeTruthy();
        expect(tree.queryByText('Technician')).toBeNull();
        expect(tree.queryByTestId('wallet-role-sheet')).toBeNull();
    });

    it('opens the choices on a tap and changes the role, closing after it', () => {
        const onChange = jest.fn();
        const tree = render(<WalletRoleFilter options={[...OPTIONS]} value="locksmith" onChange={onChange} title="Show earnings from" />);
        fireEvent.press(tree.getByTestId('wallet-role-filter'));
        expect(tree.getByTestId('wallet-role-sheet')).toBeTruthy();
        expect(tree.getByText('Technician jobs only')).toBeTruthy();
        fireEvent.press(tree.getByTestId('wallet-role-all'));
        expect(onChange).toHaveBeenCalledWith('all');
        expect(tree.queryByTestId('wallet-role-sheet')).toBeNull();
    });

    it('says which one is the chosen one', () => {
        const tree = render(<WalletRoleFilter options={[...OPTIONS]} value="technician" onChange={jest.fn()} title="Show earnings from" />);
        fireEvent.press(tree.getByTestId('wallet-role-filter'));
        expect(tree.getByTestId('wallet-role-technician').props.accessibilityState).toEqual({ selected: true });
        expect(tree.getByTestId('wallet-role-locksmith').props.accessibilityState).toEqual({ selected: false });
    });
});
