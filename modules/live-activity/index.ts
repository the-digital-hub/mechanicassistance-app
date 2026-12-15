import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

type NativeEvents = { onPushToken: (event: { requestId: string; token: string }) => void };

interface LiveActivityNative {
    isEnabled(): boolean;
    start(requestId: string, counterpartName: string | null, labels: Record<string, string>, status: string, updatedAt: number): Promise<boolean>;
    update(requestId: string, status: string, updatedAt: number): Promise<boolean>;
    end(requestId: string): Promise<boolean>;
    activeRequestIds(): string[];
    addListener<K extends keyof NativeEvents>(event: K, listener: NativeEvents[K]): { remove(): void };
}

// Optional: Android has no Live Activities, and a dev client built before this module existed must not crash on start.
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<LiveActivityNative>('LiveActivity') : null;

/** Whether this phone can show a Live Activity right now (iOS, module built in, and not switched off in Settings). */
export function liveActivitySupported(): boolean {
    try {
        return !!native && native.isEnabled();
    } catch {
        return false;
    }
}

/** Starts the activity of a request, or updates it when it is already on the lock screen. Never throws. */
export async function startLiveActivity(args: {
    requestId: string;
    counterpartName?: string | null;
    labels: Record<string, string>;
    status: string;
    updatedAt: number;
}): Promise<boolean> {
    try {
        return (await native?.start(args.requestId, args.counterpartName ?? null, args.labels, args.status, args.updatedAt)) ?? false;
    } catch (err) {
        console.warn('[liveActivity] start failed:', (err as Error).message);
        return false;
    }
}

export async function updateLiveActivity(requestId: string, status: string, updatedAt: number): Promise<boolean> {
    try {
        return (await native?.update(requestId, status, updatedAt)) ?? false;
    } catch (err) {
        console.warn('[liveActivity] update failed:', (err as Error).message);
        return false;
    }
}

export async function endLiveActivity(requestId: string): Promise<boolean> {
    try {
        return (await native?.end(requestId)) ?? false;
    } catch (err) {
        console.warn('[liveActivity] end failed:', (err as Error).message);
        return false;
    }
}

/** Requests that have an activity on this phone. */
export function activeLiveActivityIds(): string[] {
    try {
        return native?.activeRequestIds() ?? [];
    } catch {
        return [];
    }
}

/** ActivityKit gave a (new) push token for a request's activity. Returns the unsubscribe function. */
export function onLiveActivityPushToken(listener: (event: { requestId: string; token: string }) => void): () => void {
    if (!native) return () => {};
    const sub = native.addListener('onPushToken', listener);
    return () => sub.remove();
}
