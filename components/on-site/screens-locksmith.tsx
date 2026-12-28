import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { ApiError } from '@/lib/api/types';
import { PartsRequest, partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { EXTRA_SUGGESTIONS, ExtraItem, MAX_EXTRA_ITEMS, extrasBlocker, extrasOrder, extrasPayload, extrasTotal } from '@/lib/locksmith/extras';
import { TOW_EXTRA_SUGGESTIONS } from '@/lib/towing/extras';
import { TYPE } from '@/lib/ui/type';

import type { PartsOrder } from './screens-execution';
import { ActionBar, Body, Card, GhostButton, Intro, OS, PrimaryButton, Tip } from './ui';

const money = (n: number) => `$${n.toFixed(2)}`;

/** What the server said, in words: its detail when it gave one (a list of what is wrong with the body, a message), else the general message. */
function errorWords(e: ApiError): string {
    const raw = e.apiError;
    const detail = Array.isArray(raw) ? raw.map(String).join(', ') : typeof raw === 'string' ? raw : '';
    return (detail || e.apiMessage || '').slice(0, 160);
}

/** The height of the action bar (two stacked buttons) that floats over the bottom of the screen. */
const EXTRAS_BAR_ROOM = 190;

/**
 * "I can do it, and I'll add items": what a locksmith adds on site (a new key, a key programmed) with its price. The owner approves and pays it on
 * the platform through the same request as the technician's parts, with no store (`kind: 'extras'`). Approved, the visit goes on to the work.
 */
export function ScreenLocksmithExtras({ appointmentId, tow = false, onDone, onSkip }: {
    appointmentId: string;
    /** A tow provider adds extras the same way (a winch-out, waiting time): its own words and its own quick items. */
    tow?: boolean;
    /** The owner approved: the extras as an order the close-out knows. */
    onDone: (order: PartsOrder) => void;
    /** Go on without any extra. */
    onSkip: () => void;
}) {
    const { t } = useTranslation();
    const k = tow ? 'appointments.onSite.tow.extras' : 'appointments.onSite.locksmith.extras';
    const [items, setItems] = React.useState<ExtraItem[]>([]);
    const [request, setRequest] = React.useState<PartsRequest | null>(null);
    const [sending, setSending] = React.useState(false);
    // Why the server turned it down, in its words: a request it cannot take (no store, a price above the limit…) is told apart from a bad connection.
    const [error, setError] = React.useState<string | null>(null);
    const [touched, setTouched] = React.useState(false);

    const status = request?.kind === 'extras' ? request.status : null;
    const waiting = status === 'pending';
    const approved = status === 'approved';
    const declined = status === 'rejected';

    // A request already sent (the app was closed in the middle) comes back as it was left.
    const applied = React.useRef<string | null>(null);
    const apply = React.useCallback((r: PartsRequest | null) => {
        if (!r || r.kind !== 'extras') return;
        setRequest(r);
        if (applied.current !== r.id) {
            applied.current = r.id;
            setItems((cur) => (cur.length > 0 ? cur : r.parts.map((p, i) => ({ id: `back-${i}`, label: p.label, price: String(p.price) }))));
        }
    }, []);
    React.useEffect(() => {
        let alive = true;
        partsRequestDAO.getCurrent(appointmentId).then((r) => alive && apply(r)).catch(() => undefined);
        return () => { alive = false; };
    }, [appointmentId, apply]);
    // While the owner has not answered, ask again every few seconds.
    React.useEffect(() => {
        if (!waiting) return;
        let alive = true;
        const id = setInterval(() => { partsRequestDAO.getCurrent(appointmentId).then((r) => alive && apply(r)).catch(() => undefined); }, 5000);
        return () => { alive = false; clearInterval(id); };
    }, [waiting, appointmentId, apply]);

    // Changing the list while the owner has not answered withdraws what was sent.
    const edit = (next: (cur: ExtraItem[]) => ExtraItem[]) => {
        if (waiting && request) {
            void partsRequestDAO.cancel(appointmentId, request.id).catch(() => undefined);
            setRequest(null);
        }
        setError(null);
        setItems(next);
    };
    const addItem = (label = '') => {
        if (items.length >= MAX_EXTRA_ITEMS) return;
        edit((cur) => [...cur, { id: `i-${Date.now()}-${cur.length}`, label, price: '' }]);
    };
    const setLabel = (id: string, label: string) => edit((cur) => cur.map((it) => (it.id === id ? { ...it, label } : it)));
    const setPrice = (id: string, text: string) => edit((cur) => cur.map((it) => (it.id === id ? { ...it, price: text.replace(/[^0-9.]/g, '') } : it)));
    const removeItem = (id: string) => edit((cur) => cur.filter((it) => it.id !== id));

    const blocker = extrasBlocker(items);
    const total = extrasTotal(items);

    const send = async () => {
        setTouched(true);
        if (blocker || sending) return;
        setSending(true);
        setError(null);
        try {
            apply(await partsRequestDAO.create(appointmentId, { kind: 'extras', parts: extrasPayload(items), total }));
        } catch (e) {
            setError(e instanceof ApiError ? `${e.statusCode} · ${errorWords(e)}` : '');
        } finally {
            setSending(false);
        }
    };

    // Going on without extras: what was already sent and not answered is withdrawn first.
    const skip = () => {
        if (waiting && request) void partsRequestDAO.cancel(appointmentId, request.id).catch(() => undefined);
        onSkip();
    };

    const used = new Set(items.map((it) => it.label.trim().toLowerCase()));
    const suggestions = (tow ? TOW_EXTRA_SUGGESTIONS : EXTRA_SUGGESTIONS).map((id) => ({ id, label: t(`${k}.suggestions.${id}`) })).filter((sg) => !used.has(sg.label.toLowerCase()));

    return (
        <>
            {/* roomBelow: the two stacked buttons sit above the keyboard, so the item being typed must end up above them, not behind. */}
            <Body roomBelow={EXTRAS_BAR_ROOM}>
                <Intro eyebrow={t(`${k}.eyebrow`)} title={t(`${k}.title`)} subtitle={t(`${k}.subtitle`)} />

                {suggestions.length > 0 && !approved ? (
                    <View className="mx-4 mt-4" testID="extras-suggestions">
                        <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: OS.muted, marginBottom: 8 }}>{t(`${k}.quickAdd`)}</Text>
                        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                            {suggestions.map((sg) => (
                                <TouchableOpacity
                                    key={sg.id}
                                    onPress={() => addItem(sg.label)}
                                    activeOpacity={0.8}
                                    className="flex-row items-center"
                                    style={{ gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: 100, backgroundColor: OS.blueSoft }}
                                    testID={`extras-suggest-${sg.id}`}
                                >
                                    <Ionicons name="add" size={16} color={OS.blue} />
                                    <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: OS.blue }}>{sg.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                ) : null}

                <View className="mx-4 mt-4" style={{ gap: 10 }}>
                    {items.map((it, i) => (
                        <Card key={it.id}>
                            <View className="flex-row items-center" style={{ gap: 10, padding: 12 }}>
                                <View className="flex-1" style={{ minWidth: 0 }}>
                                    <TextInput
                                        value={it.label}
                                        onChangeText={(text) => setLabel(it.id, text)}
                                        editable={!approved}
                                        placeholder={t(`${k}.itemPh`)}
                                        placeholderTextColor={OS.mutedLight}
                                        accessibilityLabel={t(`${k}.itemLabel`, { n: i + 1 })}
                                        className="font-outfit-semibold"
                                        style={{ ...TYPE.option, color: OS.text, minHeight: 44 }}
                                        testID={`extras-label-${i}`}
                                    />
                                </View>
                                <View className="flex-row items-center" style={{ minHeight: 44, minWidth: 96, paddingHorizontal: 12, borderRadius: 12, backgroundColor: OS.page }}>
                                    <Text className="font-outfit-bold" style={{ ...TYPE.option, color: OS.muted }}>$</Text>
                                    <TextInput
                                        value={it.price}
                                        onChangeText={(text) => setPrice(it.id, text)}
                                        editable={!approved}
                                        keyboardType="decimal-pad"
                                        placeholder="0.00"
                                        placeholderTextColor={OS.mutedLight}
                                        accessibilityLabel={t(`${k}.priceLabel`, { item: it.label || t(`${k}.itemLabel`, { n: i + 1 }) })}
                                        className="font-outfit-bold flex-1"
                                        style={{ ...TYPE.option, color: OS.text, marginLeft: 4 }}
                                        testID={`extras-price-${i}`}
                                    />
                                </View>
                                {!approved ? (
                                    <TouchableOpacity
                                        onPress={() => removeItem(it.id)}
                                        accessibilityRole="button"
                                        accessibilityLabel={t(`${k}.remove`, { item: it.label || t(`${k}.itemLabel`, { n: i + 1 }) })}
                                        className="items-center justify-center"
                                        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: OS.borderSoft }}
                                        testID={`extras-remove-${i}`}
                                    >
                                        <Ionicons name="close" size={18} color={OS.muted} />
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </Card>
                    ))}

                    {!approved && items.length < MAX_EXTRA_ITEMS ? (
                        <TouchableOpacity
                            onPress={() => addItem()}
                            activeOpacity={0.8}
                            className="flex-row items-center justify-center"
                            style={{ gap: 8, minHeight: 52, borderRadius: 14, backgroundColor: '#E6EAF2' }}
                            testID="extras-add"
                        >
                            <Ionicons name="add-circle-outline" size={20} color="#4A5470" />
                            <Text className="font-outfit-bold" style={{ ...TYPE.option, color: '#4A5470' }}>{t(`${k}.addItem`)}</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                {items.length > 0 ? (
                    <View className="mx-4 mt-4 flex-row items-center justify-between" style={{ paddingHorizontal: 4 }} testID="extras-total">
                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: OS.muted }}>{t(`${k}.total`)}</Text>
                        <Text className="font-outfit-bold" style={{ fontSize: 22, color: OS.blueDark }}>{money(total)}</Text>
                    </View>
                ) : null}

                {touched && blocker ? <Tip tone="orange">{t(`${k}.${blocker}`)}</Tip> : null}
                {waiting ? <Tip>{t(`${k}.waitingSub`, { total: money(request?.total ?? total) })}</Tip> : null}
                {approved ? <Tip tone="green">{t(`${k}.approvedSub`, { total: money(request?.total ?? total) })}</Tip> : null}
                {declined ? <Tip tone="orange">{request?.reason ? t(`${k}.declinedWhy`, { reason: request.reason }) : t(`${k}.declinedSub`)}</Tip> : null}
                {error !== null ? <Tip tone="orange">{error ? `${t(`${k}.error`)} (${error})` : t(`${k}.error`)}</Tip> : null}
                {/* Room to scroll the last item above the buttons and the keyboard. */}
                <View style={{ height: EXTRAS_BAR_ROOM }} />
            </Body>

            <ActionBar stacked>
                {approved ? (
                    <PrimaryButton tone="green" label={t(`${k}.continue`)} onPress={() => onDone(extrasOrder((request?.parts ?? []).map((p) => ({ label: p.label, price: p.price }))))} testID="extras-continue" />
                ) : waiting ? (
                    <View className="flex-row items-center justify-center" style={{ gap: 10, minHeight: 56 }} testID="extras-waiting">
                        <ActivityIndicator color={OS.blue} />
                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: OS.blueDark }}>{t(`${k}.waiting`)}</Text>
                    </View>
                ) : (
                    <PrimaryButton label={sending ? t(`${k}.sending`) : t(`${k}.send`)} onPress={() => void send()} disabled={sending} testID="extras-send" />
                )}
                {!approved ? <GhostButton label={t(`${k}.skip`)} onPress={skip} testID="extras-skip" /> : null}
            </ActionBar>
        </>
    );
}
