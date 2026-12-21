import React from 'react';
import { useWindowDimensions, View } from 'react-native';

import { tabletColumnWidth } from '@/lib/layout/tablet';

/**
 * On a tablet the app fills the window up to a maximum width (see lib/layout/tablet.ts) and is centred beyond it, over a soft background.
 * On a phone, or in a narrow window of a tablet, it is the app as it always was.
 * Full-screen modals still cover the whole window.
 */
export function TabletFrame({ children }: { children: React.ReactNode }) {
    const { width } = useWindowDimensions();
    const column = tabletColumnWidth(width);
    if (column === null) return <>{children}</>;
    return (
        <View style={{ flex: 1, alignItems: 'center', backgroundColor: '#E9EEF8' }} testID="tablet-frame">
            <View style={{ flex: 1, width: column, overflow: 'hidden', backgroundColor: '#F6F8FC', borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#DCE5F5' }}>
                {children}
            </View>
        </View>
    );
}
