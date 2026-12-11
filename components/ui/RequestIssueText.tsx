import React from 'react';
import { Text, type TextStyle } from 'react-native';
import { useRequestIssueLabel } from '@/lib/i18n/requestIssueLabel';

interface Props {
    requestId?: string;
    /** Shown while the issue names load, and when the request has none. */
    fallback?: string;
    className?: string;
    style?: TextStyle;
}

/** A request's issue names in the viewer's language (see `requestIssueLabel`). */
export function RequestIssueText({ requestId, fallback, className, style }: Props) {
    const label = useRequestIssueLabel(requestId);
    return <Text className={className} style={style}>{label || fallback}</Text>;
}
