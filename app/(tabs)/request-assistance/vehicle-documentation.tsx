import { HeaderBell } from '@/components/HeaderBell';
import { FONT } from '@/lib/ui/fonts';
import { Footer } from '@/components/scheduled/ui';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import { ROUNDED_HEADER } from '@/lib/ui/header';
import { RequestSteps, stepEyebrow } from '@/components/ui/RequestSteps';
import { TYPE } from '@/lib/ui/type';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { PendingAttachment } from '@/lib/media/attachments';
import { appAlert } from '@/lib/ui/appAlert';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';

const MAX_PHOTOS = 3;
/** Mirrors MAX_UPLOAD_BYTES.video in media-service — the upload 413s past this. */
const MAX_VIDEO_MB = 250;

type PhotoSlot = { uri: string; note: string };
type VideoSlot = { uri: string; note: string };

export default function VehicleDocumentationScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const params = useLocalSearchParams();
    const { type } = params;

    const [video, setVideo] = useState<VideoSlot | null>(null);
    const [photos, setPhotos] = useState<PhotoSlot[]>([]);
    const [note, setNote] = useState('');
    const voc = 'requestAssistance.vehicleDocumentation';


    const getTitle = () => {
        switch (type) {
            case 'immediate': return t('requestAssistance.header.immediate');
            case 'scheduled': return t('requestAssistance.header.scheduled');
            case 'videocall': return t('requestAssistance.header.videoCall');
            case 'witness': return t('requestAssistance.header.accident');
            default: return t('requestAssistance.header.default');
        }
    };

    /** Camera needs an explicit grant; the library picker does not on modern OS versions. */
    const ensureCamera = async (): Promise<boolean> => {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
            appAlert(
                t('requestAssistance.vehicleDocumentation.cameraPermissionTitle'),
                t('requestAssistance.vehicleDocumentation.cameraPermissionMessage')
            );
            return false;
        }
        return true;
    };

    /** The picker is started from the source dialog's button, so a rejection would otherwise vanish and the button would seem dead. */
    const pickerFailed = (error: unknown) => {
        console.warn('[vehicle-documentation] picker failed', error);
        appAlert(
            t('requestAssistance.vehicleDocumentation.pickerErrorTitle'),
            t('requestAssistance.vehicleDocumentation.pickerErrorMessage')
        );
    };

    const pickVideo = async (source: 'camera' | 'library') => {
        if (source === 'camera' && !(await ensureCamera())) return;

        let result: ImagePicker.ImagePickerResult;
        try {
            result = source === 'camera'
                ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: 60, quality: 0.5 })
                : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 0.5 });
        } catch (error) {
            pickerFailed(error);
            return;
        }

        if (result.canceled) return;

        const asset = result.assets[0];
        // The picker reports the size for videos; reject here rather than let the
        // user wait through an upload the media service answers with a 413.
        if (asset.fileSize && asset.fileSize > MAX_VIDEO_MB * 1024 * 1024) {
            appAlert(
                t('requestAssistance.vehicleDocumentation.videoTooLargeTitle'),
                t('requestAssistance.vehicleDocumentation.videoTooLargeMessage', { max: MAX_VIDEO_MB })
            );
            return;
        }

        setVideo({ uri: asset.uri, note: video?.note ?? '' });
    };

    const pickPhoto = async (source: 'camera' | 'library') => {
        if (photos.length >= MAX_PHOTOS) {
            appAlert(
                t('requestAssistance.vehicleDocumentation.photoLimitTitle'),
                t('requestAssistance.vehicleDocumentation.photoLimitMessage', { max: MAX_PHOTOS })
            );
            return;
        }
        if (source === 'camera' && !(await ensureCamera())) return;

        let result: ImagePicker.ImagePickerResult;
        try {
            result = source === 'camera'
                ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.5 })
                : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.5 });
        } catch (error) {
            pickerFailed(error);
            return;
        }

        if (result.canceled) return;
        setPhotos([...photos, { uri: result.assets[0].uri, note: '' }]);
    };

    const askSource = (onPick: (source: 'camera' | 'library') => void) => {
        appAlert(
            t('requestAssistance.vehicleDocumentation.sourceTitle'),
            undefined,
            [
                { text: t('requestAssistance.vehicleDocumentation.sourceCamera'), onPress: () => onPick('camera') },
                { text: t('requestAssistance.vehicleDocumentation.sourceLibrary'), onPress: () => onPick('library') },
                { text: t('requestAssistance.vehicleDocumentation.cancel'), style: 'cancel' },
            ]
        );
    };

    const hasMedia = !!video || photos.length > 0;

    /** From the library, the person says first whether it is a photo or a video. */
    const askLibrary = () => {
        appAlert(
            t(`${voc}.fromLibrary`),
            undefined,
            [
                { text: t(`${voc}.libraryPhoto`), onPress: () => pickPhoto('library') },
                { text: t(`${voc}.libraryVideo`), onPress: () => pickVideo('library') },
                { text: t(`${voc}.cancel`), style: 'cancel' },
            ]
        );
    };

    const addChip = (text: string) => setNote((prev) => (prev.trim() ? `${prev.trim()}, ${text.toLowerCase()}` : text));

    const TILE = 96;
    /** A picture (or the video) already added: small, with an X to take it off. */
    const tile = (key: string, uri: string | null, onRemove: () => void, testID: string) => (
        <View key={key} className="items-center justify-center" style={{ width: TILE, height: TILE, borderRadius: 16, backgroundColor: '#0B1530', overflow: 'hidden' }} testID={testID}>
            {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <Ionicons name="play-circle-outline" size={40} color="rgba(255,255,255,0.88)" />}
            <TouchableOpacity onPress={onRemove} hitSlop={8} accessibilityRole="button" accessibilityLabel={t(`${voc}.remove`)} className="items-center justify-center" style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(11,21,48,0.65)' }} testID={`${testID}-remove`}>
                <Ionicons name="close" size={15} color="#FFFFFF" />
            </TouchableOpacity>
        </View>
    );
    /** The tile that adds one more. */
    const addTile = (icon: 'camera-outline' | 'videocam-outline', label: string, onPress: () => void, testID: string) => (
        <TouchableOpacity key={testID} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" className="items-center justify-center" style={{ width: TILE, height: TILE, borderRadius: 16, backgroundColor: '#EAF1FF', borderWidth: 1.5, borderColor: '#CFDDFB', borderStyle: 'dashed', gap: 4 }} testID={testID}>
            <Ionicons name={icon} size={24} color="#1E56E3" />
            <Text className="font-outfit-semibold" style={{ fontSize: 13, color: '#1E56E3' }}>+ {label}</Text>
        </TouchableOpacity>
    );

    const handleContinue = () => {
        // The single note goes on the first thing attached: the backend keeps one note per attachment.
        const trimmed = note.trim();
        const attachments: PendingAttachment[] = [
            ...(video ? [{ uri: video.uri, type: 'video' as const, note: '' }] : []),
            ...photos.map((photo) => ({ uri: photo.uri, type: 'photo' as const, note: '' })),
        ];
        if (attachments.length > 0) attachments[0].note = trimmed;

        router.push({
            pathname: '/request-assistance/location-map',
            params: {
                ...params,
                attachments: JSON.stringify(attachments),
            },
        });
    };

    return (
        <View className="flex-1" style={{ backgroundColor: '#F4F6FC' }}>
            {/* Custom Header */}
            <View className="px-[20px] pt-20 pb-2 flex-row items-center justify-between" style={[ROUNDED_HEADER, { paddingTop: 63 }]}>
                <TouchableOpacity onPress={() => router.back()}>
                    <View className="rounded-full justify-center items-center" style={{ width: 30, height: 30, backgroundColor: '#FFFFFF', shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 }}>
                        <ChevronLeft size={16} color="#0047AB" />
                    </View>
                </TouchableOpacity>
                <Text style={{ fontFamily: FONT.medium, fontSize: 18, color: '#1A1A1A', flex: 1, textAlign: 'center' }}>
                    {getTitle()}
                </Text>
                <HeaderBell />
            </View>
            <KeyboardAwareScrollView className="flex-1 px-[20px] pt-4" contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
                    <RequestSteps type={params.type} step="photos" flush />
                <View className="flex-row items-center justify-between" style={{ marginBottom: 16 }}>
                    <View className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                        <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                        <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">
                            {stepEyebrow(t, params.type, 'photos')}
                        </Text>
                    </View>
                </View>

                {/* One column in the middle: on a tablet the buttons would otherwise stretch edge to edge. */}
                <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}>
                    <Text className="text-gray-900 font-outfit-medium text-3xl mb-3">{t(`${voc}.heroTitle`)}</Text>
                    <Text className="text-gray-500 font-outfit-regular text-base mb-6">{t(hasMedia ? `${voc}.moreSubtitle` : `${voc}.heroSubtitle`)}</Text>

                    {!hasMedia ? (
                        <View style={{ gap: 12 }}>
                            <View className="items-center justify-center self-center" style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: '#EAF1FF', marginBottom: 8 }}>
                                <Ionicons name="camera-outline" size={44} color="#1E56E3" />
                            </View>
                            <TouchableOpacity onPress={() => pickPhoto('camera')} activeOpacity={0.85} accessibilityRole="button" className="flex-row items-center justify-center" style={{ gap: 10, minHeight: 56, borderRadius: BUTTON_RADIUS, backgroundColor: '#1E56E3' }} testID="doc-add-photo">
                                <Ionicons name="camera-outline" size={22} color="#FFFFFF" />
                                <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#FFFFFF' }}>{t(`${voc}.takePhoto`)}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => pickVideo('camera')} activeOpacity={0.85} accessibilityRole="button" className="flex-row items-center justify-center" style={{ gap: 10, minHeight: 56, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2' }} testID="doc-add-video">
                                <Ionicons name="videocam-outline" size={22} color="#4A5470" />
                                <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#4A5470' }}>{t(`${voc}.recordVideo`)}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => askLibrary()} hitSlop={8} accessibilityRole="button" className="self-center" style={{ paddingVertical: 10 }} testID="doc-library">
                                <Text className="font-outfit-semibold" style={{ fontSize: 15, color: '#1E56E3' }}>{t(`${voc}.fromLibrary`)}</Text>
                            </TouchableOpacity>
                            {/* The secondary button of the app, smaller: soft slate, filled, never a bare link. */}
                            <TouchableOpacity onPress={handleContinue} activeOpacity={0.85} accessibilityRole="button" className="self-center items-center justify-center" style={{ minHeight: 44, paddingHorizontal: 28, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', marginTop: 4 }} testID="doc-skip">
                                <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#4A5470' }}>{t(`${voc}.skip`)}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={{ gap: 20 }}>
                            {/* What was added, as small pictures with an X; the tiles that add more sit next to them. */}
                            <View className="flex-row flex-wrap" style={{ gap: 12 }}>
                                {video ? tile('video', null, () => setVideo(null), 'doc-video') : null}
                                {photos.map((photo, index) => tile(`photo-${index}`, photo.uri, () => setPhotos(photos.filter((_, i) => i !== index)), `doc-photo-${index}`))}
                                {photos.length < MAX_PHOTOS ? addTile('camera-outline', t(`${voc}.tilePhoto`), () => askSource(pickPhoto), 'doc-add-photo') : null}
                                {!video ? addTile('videocam-outline', t(`${voc}.tileVideo`), () => askSource(pickVideo), 'doc-add-video') : null}
                            </View>

                            {/* One optional line for all of it, with the usual reasons to tap, instead of a field under every picture. */}
                            <View style={{ gap: 10 }}>
                                <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530' }}>{t(`${voc}.noteLabel`)}</Text>
                                <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                                    {(['chipNoise', 'chipLeak', 'chipWarning', 'chipWontStart'] as const).map((k) => (
                                        <TouchableOpacity key={k} onPress={() => addChip(t(`${voc}.${k}`))} activeOpacity={0.8} accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#EAF1FF' }}>
                                            <Text className="font-outfit-semibold" style={{ fontSize: 14, color: '#1E56E3' }}>{t(`${voc}.${k}`)}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TextInput
                                    multiline
                                    value={note}
                                    onChangeText={setNote}
                                    placeholder={t(`${voc}.notePlaceholder`)}
                                    placeholderTextColor="#9AA4BC"
                                    className="font-outfit-regular"
                                    style={{ minHeight: 72, borderRadius: 14, borderWidth: 1.5, borderColor: '#D5DCEB', backgroundColor: '#F8FAFE', paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top', ...TYPE.body }}
                                    testID="doc-note"
                                />
                            </View>
                        </View>
                    )}
                </View>
            </KeyboardAwareScrollView>

            {hasMedia ? <Footer label={t('requestAssistance.continue')} onPress={handleContinue} /> : null}
        </View>
    );
}
