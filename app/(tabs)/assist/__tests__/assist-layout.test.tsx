import { render } from '@testing-library/react-native';
import React from 'react';

import AssistLayout from '../_layout';

let mockUser: { role?: string; towMode?: boolean } | null = null;
const mockRedirect = jest.fn();
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: mockUser }) }));
jest.mock('expo-router', () => ({
    Redirect: (props: { href: string }) => {
        mockRedirect(props.href);
        return null;
    },
    Stack: () => null,
}));

beforeEach(() => mockRedirect.mockClear());

describe('Requests tab layout (provider screens)', () => {
    it('lets a technician in', () => {
        mockUser = { role: 'mechanic' };
        render(<AssistLayout />);
        expect(mockRedirect).not.toHaveBeenCalled();
    });

    it('lets a tow provider in even while the account role is still the owner\'s (local tow mode)', () => {
        mockUser = { role: 'user', towMode: true };
        render(<AssistLayout />);
        expect(mockRedirect).not.toHaveBeenCalled();
    });

    it('sends a customer home', () => {
        mockUser = { role: 'user' };
        render(<AssistLayout />);
        expect(mockRedirect).toHaveBeenCalledWith('/(tabs)/dashboard');
    });
});
