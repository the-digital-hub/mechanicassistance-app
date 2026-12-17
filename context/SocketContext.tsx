import { useUser } from '@/context/UserContext';
import { getFreshAccessToken } from '@/lib/api/apiClient';
import { ConfigService } from '@/lib/config/ConfigService';
import { chatDAO } from '@/lib/dao/ChatDAO';
import type { ChatMessageDTO } from '@/lib/dao/interfaces';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { io, Socket } from 'socket.io-client';

export interface ChatMessage {
    id: string;
    text: string;
    senderId: string;
    timestamp: string;
    conversationId: string;
    /** Stored messages (chat-service) carry these; the legacy relay does not. */
    kind?: 'text' | 'image';
    mediaUrl?: string | null;
    clientMessageId?: string;
    /** Only on this device's own message while it is being sent, or after it failed. */
    status?: 'sending' | 'failed';
}

/** A stored message (chat-service, REST or socket) in the shape the chat screen renders. */
export function toChatMessage(m: ChatMessageDTO): ChatMessage {
    return {
        id: m.id,
        text: m.text ?? '',
        senderId: m.senderId,
        timestamp: m.createdAt,
        conversationId: m.conversationId,
        kind: m.kind,
        mediaUrl: m.mediaUrl,
        clientMessageId: m.clientMessageId,
    };
}

/** Merges by id or clientMessageId (a pending message is replaced by its stored copy), oldest first. */
function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
    const out = [...existing];
    for (const msg of incoming) {
        const i = out.findIndex(
            (m) => m.id === msg.id || (!!msg.clientMessageId && m.clientMessageId === msg.clientMessageId),
        );
        if (i >= 0) out[i] = msg;
        else out.push(msg);
    }
    return out.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

interface SocketContextType {
    socket: Socket | null;
    isConnected: boolean;
    lastMessage: any;
    sendMessage: (type: string, payload: any) => void;
    chatHistory: Record<string, ChatMessage[]>;
    clearChatHistory: (conversationId: string) => void;
    /** Adds or replaces messages of one conversation (history pages, sent messages). */
    mergeChatMessages: (conversationId: string, messages: ChatMessage[]) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

// socket.io-client wants an http(s) origin; map ws/wss to http/https.
function toIoUrl(wsUrl: string): string {
    return wsUrl.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
}

// Server-driven domain events the app reacts to (besides chat).
// obd_update: the codes of an on-site visit's OBD scanner report were read.
// offer_created: a provider quoted (or updated a quote) on the owner's request: only ids, the offers are read again.
// owner_review_submitted: the vehicle owner reviewed the mechanic (close-out screen).
// `video_call_update` carries the close-out stages and "extended" (the owner
// bought more time): without it the other phone's timer only moves on reload.
const SERVER_EVENTS = ['assistance_update', 'appointment_update', 'video_room_ready', 'video_call_update', 'new_request', 'verification_update', 'mechanic_status', 'towing_status', 'obd_update', 'owner_review_submitted', 'parts_request_update', 'offer_created'];

export function SocketProvider({ children }: { children: ReactNode }) {
    const { user } = useUser();
    const [socket, setSocket] = useState<Socket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [lastMessage, setLastMessage] = useState<any>(null);
    const [chatHistory, setChatHistory] = useState<Record<string, ChatMessage[]>>({});

    const currentSocket = useRef<Socket | null>(null);

    const clearChatHistory = (conversationId: string) => {
        setChatHistory(prev => {
            const next = { ...prev };
            delete next[conversationId];
            return next;
        });
    };

    const mergeChatMessages = useCallback((conversationId: string, messages: ChatMessage[]) => {
        setChatHistory(prev => ({
            ...prev,
            [conversationId]: mergeMessages(prev[conversationId] || [], messages),
        }));
    }, []);

    const sendMessage = (type: string, payload: any) => {
        const s = currentSocket.current;
        if (!s || !s.connected) return;
        s.emit(type, payload);

        // If it's a chat message, also store it locally in history (optimistic).
        if (type === 'chat_message' && payload.conversationId) {
            const myMsg: ChatMessage = {
                id: Date.now().toString(),
                text: payload.text,
                senderId: payload.senderId,
                timestamp: new Date().toISOString(),
                conversationId: payload.conversationId,
            };
            setChatHistory(prev => ({
                ...prev,
                [payload.conversationId]: [...(prev[payload.conversationId] || []), myMsg],
            }));
        }
    };

    // Initial connection logic & listeners
    useEffect(() => {
        if (!user?.id) return;

        // Reconnect if config changes while we are authenticated
        const handleConfigChange = () => {
            console.log('[Socket] Config changed, reconnecting...');
            connect();
        };
        ConfigService.addListener(handleConfigChange);

        // Mark offline/online as the app backgrounds/foregrounds
        const handleAppState = (nextState: AppStateStatus) => {
            const s = currentSocket.current;
            if (!s) return;
            if (nextState === 'background' || nextState === 'inactive') {
                s.emit('unregister');
            } else if (nextState === 'active') {
                // No payload: the gateway re-joins the rooms of the identity it
                // verified at handshake time.
                s.emit('register');
                // Broadcasts sent while backgrounded are never replayed, so
                // tell consumers to refetch (e.g. the mechanic's request feed).
                setLastMessage({ type: 'app_resumed', ts: Date.now() });
            }
        };
        const appStateSub = AppState.addEventListener('change', handleAppState);

        ConfigService.init().then(() => connect());

        return () => {
            ConfigService.removeListener(handleConfigChange);
            appStateSub.remove();
            const s = currentSocket.current;
            if (s) {
                s.emit('unregister');
                s.removeAllListeners();
                s.disconnect();
            }
        };
        // The role is a dependency so switching it reconnects: the gateway
        // picks the socket's rooms from the token presented at handshake, and
        // the switch revoked the old one.
    }, [user?.id, user?.role]);

    const connect = () => {
        const url = toIoUrl(ConfigService.getWsUrl());

        // Tear down any prior socket before creating a new one.
        if (currentSocket.current) {
            currentSocket.current.removeAllListeners();
            currentSocket.current.disconnect();
        }

        const s = io(url, {
            transports: ['websocket'],
            reconnection: true,
            reconnectionDelay: 2000,
            // A function, not a value: socket.io-client re-evaluates it on every
            // connection attempt, so a reconnect after the app was backgrounded
            // presents a fresh token instead of the 30-minute one it held when
            // it first connected. The gateway derives the room from this token
            // and ignores anything we claim in a message body.
            auth: (cb: (data: { token?: string }) => void) => {
                getFreshAccessToken()
                    .then((token) => cb({ token: token ?? undefined }))
                    .catch(() => cb({}));
            },
        });
        currentSocket.current = s;
        setSocket(s);

        s.on('connect', () => {
            console.log('[Socket] Connected');
            setIsConnected(true);
            // Surface a connect tick so consumers can refetch anything missed
            // while the socket was down (events are ephemeral, not replayed).
            setLastMessage({ type: 'socket_connect', ts: Date.now() });
        });

        s.on('disconnect', () => {
            console.log('[Socket] Disconnected');
            setIsConnected(false);
        });

        s.on('connect_error', (err: Error) => {
            // Reconnection is left on: `auth` is re-evaluated per attempt, so a
            // rejection caused by an expired token clears itself once the
            // refresh lands. A genuinely dead session stops retrying when
            // apiClient sees its own 401 and tears the provider down.
            console.warn('[Socket] connect_error:', err?.message);
        });

        // The gateway says so explicitly before closing an unauthenticated
        // socket. Nothing to do but log it — retrying with a fresh token is
        // already what the next attempt does.
        s.on('unauthorized', (payload: any) => {
            console.warn('[Socket] unauthorized:', payload?.message);
        });

        // Chat relay — the emitted arg is the flat message body.
        s.on('chat_message', (payload: any) => {
            setLastMessage({ type: 'chat_message', payload });
            const conversationId = payload?.conversationId;
            if (conversationId) {
                const newMsg: ChatMessage = {
                    id: Date.now().toString(),
                    text: payload.text,
                    senderId: payload.senderId,
                    timestamp: payload.timestamp || new Date().toISOString(),
                    conversationId,
                };
                setChatHistory(prev => ({
                    ...prev,
                    [conversationId]: [...(prev[conversationId] || []), newMsg],
                }));
            }
        });

        // A stored chat message from the other side (chat-service → ma:events).
        s.on('chat_message_created', (payload: any) => {
            setLastMessage({ type: 'chat_message_created', payload });
            const dto = payload?.message as ChatMessageDTO | undefined;
            if (dto?.id && dto.conversationId) {
                mergeChatMessages(dto.conversationId, [toChatMessage(chatDAO.normalize(dto))]);
            }
        });

        // Server-driven domain events.
        SERVER_EVENTS.forEach((evt) => {
            s.on(evt, (payload: any) => {
                setLastMessage({ type: evt, payload });
                if (evt === 'assistance_update' && (payload?.status === 'cancelled' || payload?.status === 'canceled')) {
                    const reqId = payload.requestId || payload.id;
                    if (reqId) clearChatHistory(reqId);
                }
            });
        });
    };

    return (
        <SocketContext.Provider value={{ socket, isConnected, lastMessage, sendMessage, chatHistory, clearChatHistory, mergeChatMessages }}>
            {children}
        </SocketContext.Provider>
    );
}

export function useSocket() {
    const context = useContext(SocketContext);
    if (context === undefined) {
        throw new Error('useSocket must be used within a SocketProvider');
    }
    return context;
}
