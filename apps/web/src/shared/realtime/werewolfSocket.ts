import { io, type Socket } from 'socket.io-client';
import type { WerewolfRoomView } from '@pyneath/contracts';

export interface WerewolfSocketHandlers {
  onState: (view: WerewolfRoomView) => void;
  onStatusChange?: (connected: boolean) => void;
}

function resolveSocketBaseUrl(): string {
  const configured = (import.meta.env.VITE_REALTIME_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    return new URL(apiUrl).origin;
  }
  return typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8081';
}

export function connectWerewolfSocket(roomId: string, handlers: WerewolfSocketHandlers): () => void {
  const baseUrl = resolveSocketBaseUrl();
  const socket: Socket = io(`${baseUrl}/werewolf`, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });

  const join = () => {
    handlers.onStatusChange?.(true);
    socket.emit('room:join', { roomId });
  };

  socket.on('connect', join);
  socket.on('disconnect', () => handlers.onStatusChange?.(false));
  socket.on('connect_error', () => handlers.onStatusChange?.(false));
  socket.on('room:state', (view: WerewolfRoomView) => {
    if (view?.room?.id === roomId) {
      handlers.onState(view);
    }
  });

  return () => {
    socket.disconnect();
  };
}
