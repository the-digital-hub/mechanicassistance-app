import { Dimensions } from 'react-native';

/** From this window width (points) the app draws its phone-sized column in the middle instead of stretching across the screen. */
export const TABLET_MIN_WIDTH = 700;
/** Width of that column: a large phone (the app is designed for 390 to 440), a little wider so it breathes. */
export const TABLET_COLUMN_WIDTH = 600;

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
