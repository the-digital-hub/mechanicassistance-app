import { Calendar, CalendarClock, Car, Clock, DollarSign, MapPin, Send, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { refLabel } from '@/lib/refCode';
import { parseRequestNotes } from '@/lib/scheduled/provider';
import { countdownParts } from '@/components/scheduled/WaitingHub';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';
import { TYPE } from '@/lib/ui/type';
import { splitJobTitle } from '@/lib/ui/jobTitle';

const INK = { text: '#0B1530', muted: '#6B7490', faint: '#9CA3AF', blue: '#1E56E3', blueDark: '#0B2A8E', blueSoft: '#EAF1FF', line: '#EEF2FA' };

/** A thin separator with rounded ends, between the blocks of the card. */
function Divider() {
    return <View style={{ height: 2, borderRadius: 1, backgroundColor: INK.line }} />;
}

/** A line of the card: its icon in a small tile and the text next to it. */
function Row({ icon: Icon, children }: { icon: typeof Car; children: React.ReactNode }) {
    return (
        <View className="flex-row items-center" style={{ gap: 12 }}>
            <View className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: INK.blueSoft }}>
                <Icon size={16} color={INK.blue} />
            </View>
            <View className="flex-1" style={{ minWidth: 0 }}>{children}</View>
        </View>
    );
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * The time the customer has left to decide, the way the owner sees the quote window run: hours and minutes big, the seconds small and
 * ticking, with the label over it. One compact panel, not a row of boxes.
 */
function DecidesIn({ deadline }: { deadline: string }) {
    const { t } = useTranslation();
    const [now, setNow] = React.useState(() => Date.now());
    React.useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, []);
    const { h, m, s } = countdownParts(deadline, now);
    return (
        <View style={{ gap: 4, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#FFF7EC' }} accessibilityLabel={t('scheduledProvider.quoteCard.decidesIn', { left: `${h} h ${m} min` })}>
            <View className="flex-row items-center" style={{ gap: 8 }}>
                <Clock size={16} color="#8A5A12" />
                <Text className="font-outfit-semibold uppercase" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 0.6, color: '#8A5A12' }}>{t('scheduledProvider.quoteCard.decidesLabel')}</Text>
            </View>
            <View className="flex-row items-baseline" style={{ gap: 4 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 32, lineHeight: 38, letterSpacing: -0.8, color: '#B45309', fontVariant: ['tabular-nums'] }}>{pad2(h)}:{pad2(m)}</Text>
                <Text className="font-outfit-bold" style={{ fontSize: 18, color: '#B45309', fontVariant: ['tabular-nums'] }}>:{pad2(s)}</Text>
            </View>
        </View>
    );
}

/**
 * A scheduled request this technician already quoted, in "Your quotes": what it is, the vehicle, when it is wanted and where, the amount
 * sent in its own block and how long the customer still has to decide. One button: it opens the sent quote, where it can also be edited.
 */
export function QuoteWaitingCard({ request, onOpen, onDecline }: { request: AssistanceRequest; onOpen: (id: string) => void; onDecline?: (id: string) => void }) {
    const { t, i18n } = useTranslation();
    const issue = splitJobTitle(request.title).main || request.title;
    const price = request.myQuote?.price ? `$${Number(request.myQuote.price).toFixed(2)}` : null;
    const when = parseRequestNotes(request.notes, request.date);
    const area = request.zip || request.distance;
    // The day and hour the customer has to answer by: the same moment the countdown in the header runs to.
    const deadline = formatLocalDateTime(request.offersCloseAt, i18n.language);
    // When the quote was sent (nothing until the backend returns it).
    const sentAt = request.myQuote?.createdAt ? formatLocalDateTime(request.myQuote.createdAt, i18n.language) : null;
    return (
        <View
            className="bg-white"
            style={{ borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: INK.line, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 14, elevation: 2 }}
            testID={`quote-card-${request.id}`}
        >
            <View className="flex-row items-start" style={{ gap: 12 }}>
                <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: '#EDE9FE' }}>
                    <Calendar size={22} color="#7C3AED" />
                </View>
                <View className="flex-1" style={{ minWidth: 0 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: INK.muted }}>{t('requestAssistance.header.scheduled').toUpperCase()}</Text>
                    <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 21, color: INK.text }} numberOfLines={2}>{issue}</Text>
                </View>
            </View>

            {/* The time left for the customer to decide, in one line. */}
            {request.offersCloseAt ? <DecidesIn deadline={request.offersCloseAt} /> : null}

            <Divider />

            {/* The deadline comes first: it is what the technician is waiting on. A divider goes between the lines, none after the last. */}
            <View style={{ gap: 12 }}>
                {[
                    deadline ? (
                        <Row key="deadline" icon={CalendarClock}>
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, color: INK.muted }}>{t('scheduledProvider.quoteCard.deadline')}</Text>
                            <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 21, color: INK.text }}>{deadline}</Text>
                        </Row>
                    ) : null,
                    request.car ? (
                        <Row key="car" icon={Car}>
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, color: INK.muted }}>{t('scheduledProvider.quoteCard.vehicle')}</Text>
                            <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 21, color: INK.text }} numberOfLines={1}>{request.car}</Text>
                        </Row>
                    ) : null,
                    when.days || when.window ? (
                        <Row key="when" icon={Calendar}>
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, color: INK.muted }}>{t('scheduledProvider.quoteCard.when')}</Text>
                            {when.days ? <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 21, color: INK.text }}>{when.days}</Text> : null}
                            {when.window ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: INK.muted }}>{when.window}</Text> : null}
                        </Row>
                    ) : null,
                    area ? (
                        <Row key="area" icon={MapPin}>
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, color: INK.muted }}>{t('scheduledProvider.quoteCard.area')}</Text>
                            {request.zip ? <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 21, color: INK.text }} numberOfLines={1}>{t('scheduledProvider.quoteCard.zip', { zip: request.zip })}</Text> : null}
                            {request.distance ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: INK.muted }} numberOfLines={1}>{t('scheduledProvider.quoteCard.away', { distance: request.distance })}</Text> : null}
                        </Row>
                    ) : null,
                    sentAt ? (
                        <Row key="sent" icon={Send}>
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, color: INK.muted }}>{t('scheduledProvider.quoteCard.sentOn')}</Text>
                            <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 21, color: INK.text }}>{sentAt}</Text>
                        </Row>
                    ) : null,
                    price ? (
                        <Row key="price" icon={DollarSign}>
                            <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, color: INK.muted }}>{t('scheduledProvider.quoteCard.sent')}</Text>
                            <Text className="font-outfit-bold" style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: INK.blueDark }}>{price}</Text>
                        </Row>
                    ) : null,
                ]
                    .filter((row): row is React.JSX.Element => row !== null)
                    .map((row, i) => (
                        <React.Fragment key={row.key}>
                            {i > 0 ? <Divider /> : null}
                            {row}
                        </React.Fragment>
                    ))}
            </View>

            <Divider />

            <TouchableOpacity
                onPress={() => onOpen(request.id)}
                activeOpacity={0.85}
                accessibilityRole="button"
                className="items-center justify-center"
                style={{ minHeight: 56, borderRadius: 14, backgroundColor: INK.blue }}
                testID={`quote-open-${request.id}`}
            >
                <Text className="font-outfit-bold text-white" style={TYPE.button}>{t('scheduledProvider.quoteCard.open')}</Text>
            </TouchableOpacity>

            {/* The reference on the left, the quiet red "Cancel quote" on the right, in one line. */}
            <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
                <Text className="font-outfit-regular" style={{ fontSize: 12, lineHeight: 16, color: INK.faint }} selectable>{refLabel(request.refCode, request.id)}</Text>
                {onDecline ? (
                    <TouchableOpacity
                        onPress={() => onDecline(request.id)}
                        accessibilityRole="button"
                        hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }}
                        className="flex-row items-center"
                        style={{ gap: 6, paddingVertical: 6 }}
                        testID={`quote-decline-${request.id}`}
                    >
                        <X size={14} color="#DC2626" />
                        <Text className="font-outfit-semibold" style={{ fontSize: 14, color: '#DC2626' }}>{t('scheduledProvider.sent.cancelQuote')}</Text>
                    </TouchableOpacity>
                ) : null}
            </View>
        </View>
    );
}
