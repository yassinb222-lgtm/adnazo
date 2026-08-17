/**
 * Chat Socket Client (Phase 14.7 Mobile)
 *
 * Real-time messaging via Socket.IO with auto-reconnect.
 */
import { API_CONFIG } from '../utils/constants';
import { loadAuthTokens } from '../services/storage';

type MessageHandler = (message: unknown) => void;
type TypingHandler = (data: { conversationId: number; userId: number; isTyping: boolean }) => void;
type ReadHandler = (data: { messageId: number; userId: number; readAt: string }) => void;

let socket: {
  on: (event: string, cb: (...args: unknown[]) => void) => void;
  emit: (event: string, data?: unknown, cb?: (res: unknown) => void) => void;
  connect: () => void;
  disconnect: () => void;
  connected: boolean;
} | null = null;

let reconnectAttempts = 0;
const MAX_RECONNECT = 10;
const handlers: {
  message: MessageHandler[];
  typing: TypingHandler[];
  read: ReadHandler[];
} = { message: [], typing: [], read: [] };

async function loadSocketIo(): Promise<typeof import('socket.io-client')> {
  try {
    return require('socket.io-client');
  } catch {
    return { io: () => createMockSocket() } as never;
  }
}

function createMockSocket() {
  const listeners: Record<string, Array<(...args: unknown[]) => void>> = {};
  return {
    connected: false,
    on(event: string, cb: (...args: unknown[]) => void) {
      (listeners[event] = listeners[event] || []).push(cb);
    },
    emit() {},
    connect() { this.connected = true; },
    disconnect() { this.connected = false; }
  };
}

export async function connectChatSocket(): Promise<void> {
  const tokens = await loadAuthTokens();
  const token = tokens?.accessToken || tokens?.jwt;
  if (!token) return;

  const { io } = await loadSocketIo();
  if (socket?.connected) return;

  const newSocket = io(API_CONFIG.BASE_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: MAX_RECONNECT,
    reconnectionDelay: 1000
  }) as NonNullable<typeof socket>;

  socket = newSocket;

  newSocket.on('connect', () => {
    reconnectAttempts = 0;
  });

  newSocket.on('disconnect', () => {
    reconnectAttempts++;
  });

  newSocket.on('newMessage', (msg: unknown) => {
    handlers.message.forEach((h) => h(msg));
  });

  newSocket.on('typing', (data: unknown) => {
    handlers.typing.forEach((h) => h(data as Parameters<TypingHandler>[0]));
  });

  newSocket.on('messageRead', (data: unknown) => {
    handlers.read.forEach((h) => h(data as Parameters<ReadHandler>[0]));
  });
}

export function disconnectChatSocket(): void {
  socket?.disconnect();
  socket = null;
}

export function joinConversation(conversationId: number): void {
  socket?.emit('joinConversation', conversationId);
}

export function leaveConversation(conversationId: number): void {
  socket?.emit('leaveConversation', conversationId);
}

export function sendSocketMessage(data: {
  conversationId?: number;
  receiverId?: number;
  content: string;
  messageType?: string;
}, callback?: (result: unknown) => void): void {
  socket?.emit('sendMessage', data, callback);
}

export function sendTyping(conversationId: number): void {
  socket?.emit('typing', { conversationId });
}

export function markReadSocket(messageId: number, conversationId: number): void {
  socket?.emit('markRead', { messageId, conversationId });
}

export function onNewMessage(handler: MessageHandler): () => void {
  handlers.message.push(handler);
  return () => {
    handlers.message = handlers.message.filter((h) => h !== handler);
  };
}

export function onTyping(handler: TypingHandler): () => void {
  handlers.typing.push(handler);
  return () => {
    handlers.typing = handlers.typing.filter((h) => h !== handler);
  };
}

export function onMessageRead(handler: ReadHandler): () => void {
  handlers.read.push(handler);
  return () => {
    handlers.read = handlers.read.filter((h) => h !== handler);
  };
}

export function isConnected(): boolean {
  return !!socket?.connected;
}

export function getReconnectAttempts(): number {
  return reconnectAttempts;
}

export function resetSocketState(): void {
  handlers.message = [];
  handlers.typing = [];
  handlers.read = [];
  reconnectAttempts = 0;
  socket = null;
}
