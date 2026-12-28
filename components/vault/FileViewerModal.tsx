import { Ionicons } from '@expo/vector-icons';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Platform, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { MODAL_ORIENTATIONS } from '@/lib/ui/modalOrientations';
import { useTranslation } from 'react-i18next';

/**
 * Shows a private file (a scanner report: photo or PDF) inside the app, under our own title. The address it loads is a short-lived signed
 * link, so it is never printed: a browser sheet would show it (and the server's name) in its address bar.
 * Android's WebView cannot draw a PDF, so there the file goes to the system browser instead.
 */
export function FileViewerModal({ url, title, onClose }: { url: string | null; title: string; onClose: () => void }) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const [loading, setLoading] = useState(true);

    React.useEffect(() => {
        if (url) setLoading(true);
    }, [url]);

    React.useEffect(() => {
        if (url && Platform.OS === 'android') {
            void openBrowserAsync(url, { presentationStyle: WebBrowserPresentationStyle.AUTOMATIC }).finally(onClose);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url]);

    if (Platform.OS === 'android') return null;

    return (
        <Modal visible={!!url} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose} supportedOrientations={MODAL_ORIENTATIONS}>
            <View style={{ flex: 1, backgroundColor: '#F6F8FC' }}>
                <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Text className="font-outfit-bold" style={{ flex: 1, fontSize: 18, color: '#0B1530' }} numberOfLines={1}>{title}</Text>
                    <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('a11y.close')} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }} testID="file-viewer-close">
                        <Ionicons name="close" size={20} color="#4A5470" />
                    </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                    {url ? <WebView source={{ uri: url }} onLoadEnd={() => setLoading(false)} style={{ flex: 1, backgroundColor: '#F6F8FC' }} startInLoadingState={false} /> : null}
                    {loading ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#0047AB" /></View> : null}
                </View>
            </View>
        </Modal>
    );
}
