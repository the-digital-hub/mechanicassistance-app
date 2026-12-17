import { renderHook, waitFor } from '@testing-library/react-native';

import { useAppointmentCompany, useAppointmentMechanic } from '../useAppointmentMechanic';

const mockSummary = jest.fn();
jest.mock('@/lib/dao/AssistanceDAO', () => ({ assistanceDAO: { getOfferSummary: (...a: unknown[]) => mockSummary(...a) } }));

const mechanic = { id: 'm1', displayName: 'Juan Pablo A.', initials: 'JA', profileImage: null, avgRating: 5, ratingCount: 3, servicesCount: 10, aseCertified: false, idVerified: true };

describe('the company a provider works through', () => {
    beforeEach(() => jest.clearAllMocks());

    it('comes with the person from one read of the offer summary', async () => {
        mockSummary.mockResolvedValue({ mechanic, providerOrganization: { name: 'DM Towing LLC', tradeName: 'DM Towing' } });
        const { result } = renderHook(() => ({ person: useAppointmentMechanic('r-1', true), company: useAppointmentCompany('r-1', true) }));
        await waitFor(() => expect(result.current.company).toBe('DM Towing'));
        expect(result.current.person?.displayName).toBe('Juan Pablo A.');
        expect(mockSummary).toHaveBeenCalledTimes(1);
    });

    it('is null when the backend sends no company, and nothing is read while it is off', async () => {
        mockSummary.mockResolvedValue({ mechanic });
        const alone = renderHook(() => useAppointmentCompany('r-2', true));
        await waitFor(() => expect(mockSummary).toHaveBeenCalledWith('r-2'));
        expect(alone.result.current).toBeNull();
        const off = renderHook(() => useAppointmentCompany('r-3', false));
        expect(off.result.current).toBeNull();
        expect(mockSummary).not.toHaveBeenCalledWith('r-3');
    });
});
