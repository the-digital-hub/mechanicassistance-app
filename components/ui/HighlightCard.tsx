import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

export interface HighlightRow {
    label: string;
    value: string;
}

export interface HighlightCardProps {
    icon?: string;
    /** Colour of the glyph and of the second line. */
    color: string;
    /** Background of the card. */
    bg: string;
    /** Small caps title ("VIDEO CALL"). */
    label: string;
    /** One big fact (a day, a service). Ignored when `rows` is given. */
    value?: string;
    sub?: string;
    /** Several facts (service, vehicle, minutes, cost): each on its own line, label on the left, value on the right, in small type. */
    rows?: HighlightRow[];
    testID?: string;
}

/** The block under a dialog's title that says what the dialog is about: either one big fact or a tidy list of them. */
export function HighlightCard({ icon, color, bg, label, value, sub, rows, testID }: HighlightCardProps) {
    const glyph = (icon ?? 'calendar-outline') as React.ComponentProps<typeof Ionicons>['name'];
    const tile = (
        <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFFFFF' }}>
            <Ionicons name={glyph} size={24} color={color} />
        </View>
    );
    const eyebrow = (
        <Text className="font-outfit-semibold" style={{ fontSize: 13, lineHeight: 17, letterSpacing: 0.4, color: '#6B7490', textTransform: 'uppercase' }}>{label}</Text>
    );
    if (rows && rows.length > 0) {
        return (
            <View style={{ alignSelf: 'stretch', marginTop: 14, padding: 16, borderRadius: 16, backgroundColor: bg }} testID={testID}>
                <View className="flex-row items-center" style={{ gap: 12, marginBottom: 12 }}>
                    {tile}
                    <View className="flex-1">{eyebrow}</View>
                </View>
                {rows.map((r, i) => (
                    <View
                        key={`${r.label}-${i}`}
                        className="flex-row items-start justify-between"
                        style={{ gap: 16, paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: 'rgba(11,21,48,0.08)' }}
                    >
                        <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: '#6B7490' }}>{r.label}</Text>
                        <Text className="font-outfit-semibold flex-1" style={{ fontSize: 15, lineHeight: 20, color: '#0B1530', textAlign: 'right' }}>{r.value}</Text>
                    </View>
                ))}
            </View>
        );
    }
    return (
        <View className="flex-row items-center" style={{ alignSelf: 'stretch', marginTop: 14, gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: bg }} testID={testID}>
            {tile}
            <View className="flex-1">
                {eyebrow}
                <Text className="font-outfit-bold" style={{ fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: '#0B1530', marginTop: 2 }}>{value}</Text>
                {sub ? <Text className="font-outfit-bold" style={{ fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color }}>{sub}</Text> : null}
            </View>
        </View>
    );
}
