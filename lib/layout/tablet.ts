import { Dimensions } from 'react-native';

/** From this window width (points) the app is capped at TABLET_COLUMN_WIDTH and centred; narrower windows (Split View, Slide Over) get the phone layout. */
export const TABLET_MIN_WIDTH = 700;
/** Widest the app gets on a tablet: it fills an iPad held upright and stays centred (not stretched) on a wider window, like a landscape iPad Pro. */
export const TABLET_COLUMN_WIDTH = 1100;

/**
 * The width of the centred column for a window this wide, or null when the window is phone-sized and the app fills it. It follows the
 * WINDOW, not the device: an iPad in Split View or Slide Over, or a resized window, gets the phone layout when it is narrow.
 */
export function tabletColumnWidth(windowWidth: number): number | null {
    return windowWidth >= TABLET_MIN_WIDTH ? Math.min(TABLET_COLUMN_WIDTH, windowWidth) : null;
}

/** Whether the screen itself (not the current window) is a tablet's: its short side is 600 points or more. */
export function isTabletScreen(): boolean {
    const { width, height } = Dimensions.get('screen');
    return Math.min(width, height) >= 600;
}
