import api from './api';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

function resolveWebSocketUrl() {
  if (import.meta.env.VITE_WS_BASE_URL) {
    return import.meta.env.VITE_WS_BASE_URL.replace(/\/+$/, '');
  }
  const base = API_BASE_URL.replace(/\/api\/?$/, '');
  const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  return `${wsBase}/ws/events/`;
}

class WebSocketManager {
  constructor() {
    this.socket = null;
    this.connectingPromise = null;
    this.shouldReconnect = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.status = 'disconnected';
    this.eventListeners = new Set();
    this.statusListeners = new Set();
  }

  getStatus() {
    return this.status;
  }

  setStatus(nextStatus) {
    if (this.status === nextStatus) return;
    this.status = nextStatus;
    this.statusListeners.forEach((cb) => {
      try {
        cb(nextStatus);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  subscribeStatus(cb) {
    this.statusListeners.add(cb);
    cb(this.status);
    return () => this.statusListeners.delete(cb);
  }

  subscribeEvents(cb) {
    this.eventListeners.add(cb);
    return () => this.eventListeners.delete(cb);
  }

  async connect() {
    this.shouldReconnect = true;

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    const token = localStorage.getItem('access_token');
    if (!token) {
      this.setStatus('disconnected');
      return;
    }

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    this.connectingPromise = (async () => {
      try {
        const { data } = await api.post('/auth/ws-ticket/');
        if (!this.shouldReconnect) {
          this.setStatus('disconnected');
          return;
        }

        const wsUrl = `${resolveWebSocketUrl()}?ticket=${encodeURIComponent(data.ticket)}`;
        const ws = new WebSocket(wsUrl);
        this.socket = ws;

        ws.onopen = () => {
          if (this.socket !== ws) {
            ws.close();
            return;
          }
          this.reconnectAttempts = 0;
          this.setStatus('connected');
          this.startHeartbeat();
        };

        ws.onmessage = (msg) => {
          try {
            const parsed = JSON.parse(msg.data);
            if (!parsed?.event || parsed.event === 'pong') return;
            this.eventListeners.forEach((cb) => {
              try {
                cb(parsed);
              } catch {
                // Ignore subscriber handler errors
              }
            });
          } catch {
            // Ignore malformed messages
          }
        };

        ws.onerror = () => {
          if (this.socket === ws) {
            this.setStatus('error');
          }
        };

        ws.onclose = (event) => {
          this.stopHeartbeat();
          if (this.socket === ws) {
            this.socket = null;
          }

          // 4001 = backend rejected authentication
          if (!this.shouldReconnect || event.code === 4001) {
            this.shouldReconnect = false;
            this.setStatus('disconnected');
            return;
          }

          this.scheduleReconnect();
        };
      } catch (err) {
        const status = err?.response?.status;
        if (status === 401 || status === 403 || !localStorage.getItem('access_token')) {
          this.shouldReconnect = false;
          this.setStatus('disconnected');
          return;
        }
        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  scheduleReconnect() {
    if (!this.shouldReconnect || this.reconnectTimer) return;
    const delayMs = Math.min(30000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect) {
        this.connect();
      }
    }, delayMs);
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ action: 'ping' }));
      }
    }, 25000);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  disconnect() {
    this.shouldReconnect = false;
    this.reconnectAttempts = 0;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      const ws = this.socket;
      this.socket = null;
      ws.close(1000, 'Client logout');
    }
    this.setStatus('disconnected');
  }
}

export const wsManager = new WebSocketManager();

