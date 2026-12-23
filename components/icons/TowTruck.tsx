import { createLucideIcon } from 'lucide-react-native';

/**
 * A tow truck (a wrecker): the cab on the right, the flat bed behind it and the boom with its hook over the bed. The icon set has no tow truck,
 * so it is drawn in the set's own style (24 grid, 2px round strokes) and takes the same props as every other icon (size, color, strokeWidth).
 */
export const TowTruckIcon = createLucideIcon('TowTruck', [
    ['path', { d: 'M5 18H3a1 1 0 0 1-1-1v-4h12', key: 'bed' }],
    ['path', { d: 'M14 18V8h4.5a1 1 0 0 1 .8.4l2.4 3.2a1 1 0 0 1 .3.6V17a1 1 0 0 1-1 1h-1', key: 'cab' }],
    ['path', { d: 'M9 18h6', key: 'chassis' }],
    ['circle', { cx: '7', cy: '18', r: '2', key: 'rear-wheel' }],
    ['circle', { cx: '17', cy: '18', r: '2', key: 'front-wheel' }],
    ['path', { d: 'M11 13 6 5', key: 'boom' }],
    ['path', { d: 'M6 5v4', key: 'cable' }],
    ['circle', { cx: '6', cy: '10', r: '1', key: 'hook' }],
]);
