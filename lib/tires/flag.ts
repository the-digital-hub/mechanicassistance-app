/**
 * Tire Center stays off until the backend takes `assistanceType: 'tires'` and its offers
 * (MA-TIRECENTER-012, TC-BE-03 to 05). Build with `EXPO_PUBLIC_TIRE_CENTER=1` to turn it on.
 */
export const TIRE_CENTER_ENABLED = process.env.EXPO_PUBLIC_TIRE_CENTER === '1';
