import { io, type Socket } from 'socket.io-client';
import type { ChessSessionView } from '@pyneath/contracts';

export interface MasteryUpdatedEvent {
  accountId: string;
  activeMastery: Record<string, number>;
}

export interface ChessSocketClient {
  joinSession: (sessionId: string) => Promise<{ ok: boolean; error?: string }>;
  onSessionUpdated: (handler: (session: ChessSessionView) => void) => () => void;
  onMasteryUpdated: (handler: (payload: MasteryUpdatedEvent) => void) => () => void;
  disconnect: () => void;
}

function resolveSocketBaseUrl(): string {
  const explicit = import.meta.env.VITE_API_URL as string | undefined;
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/api\/v1\/?$/, '');
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
}

export function createChessSocket(): ChessSocketClient {
  const baseUrl = resolveSocketBaseUrl();
  const socket: Socket = io(`${baseUrl}/chess`, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: true,
  });

  return {
    joinSession(sessionId: string) {
      return new Promise(resolve => {
        socket.emit('session:join', { sessionId }, (ack?: { ok: boolean; error?: string }) => {
          resolve(ack ?? { ok: false, error: 'NO_ACK' });
        });
      });
    },
    onSessionUpdated(handler) {
      socket.on('session:updated', handler);
      return () => {
        socket.off('session:updated', handler);
      };
    },
    onMasteryUpdated(handler) {
      socket.on('mastery:updated', handler);
      return () => {
        socket.off('mastery:updated', handler);
      };
    },
    disconnect() {
      socket.disconnect();
    },
  };
}
