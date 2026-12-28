import { providerCompanyName } from '../providerCompany';

describe('the company a provider works through', () => {
    it('is the trade name when there is one, else the legal name', () => {
        expect(providerCompanyName({ providerOrganization: { name: 'DM Towing LLC', tradeName: 'DM Towing' } })).toBe('DM Towing');
        expect(providerCompanyName({ providerOrganization: { name: 'DM Towing LLC' } })).toBe('DM Towing LLC');
        expect(providerCompanyName({ providerOrganization: { name: '  DM Towing LLC  ', tradeName: '   ' } })).toBe('DM Towing LLC');
    });

    it('is nothing when the backend does not say (never made up from the person)', () => {
        expect(providerCompanyName(null)).toBeNull();
        expect(providerCompanyName(undefined)).toBeNull();
        expect(providerCompanyName({})).toBeNull();
        expect(providerCompanyName({ providerOrganization: null })).toBeNull();
        expect(providerCompanyName({ providerOrganization: { name: null, tradeName: '' } })).toBeNull();
    });
});
