import { io, Socket } from 'socket.io-client';
import { WS_URL } from './api';

let socketInstance: Socket | null = null;
let lastToken: string | null = null;

export function getSocket(): Socket | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('datn_token');
  if (!token) return null;

  if (socketInstance && lastToken === token) {
    if (!socketInstance.connected) socketInstance.connect();
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
  }

  lastToken = token;
  socketInstance = io(WS_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    lastToken = null;
  }
}
