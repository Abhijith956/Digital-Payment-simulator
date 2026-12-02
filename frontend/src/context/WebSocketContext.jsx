import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { wsManager } from '../services/websocket';

const WebSocketContext = createContext(null);

export function WebSocketProvider({ children }) {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState(wsManager.getStatus());
  const [lastEvent, setLastEvent] = useState(null);

  useEffect(() => {
    const unsubStatus = wsManager.subscribeStatus(setStatus);
    const unsubEvents = wsManager.subscribeEvents((evt) => {
      setLastEvent(evt);
    });
    return () => {
      unsubStatus();
      unsubEvents();
    };
  }, []);

  useEffect(() => {
    if (loading) return;

    if (user) {
      wsManager.connect();
    } else {
      wsManager.disconnect();
    }
  }, [user, loading]);

  const subscribe = useCallback((eventTypes, handler) => {
    const allowed = Array.isArray(eventTypes)
      ? new Set(eventTypes)
      : eventTypes === '*'
      ? null
      : new Set([eventTypes]);

    return wsManager.subscribeEvents((evt) => {
      if (!allowed || allowed.has(evt.event)) {
        handler(evt);
      }
    });
  }, []);

  return (
    <WebSocketContext.Provider value={{ status, lastEvent, subscribe }}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocketContext() {
  const ctx = useContext(WebSocketContext);
  if (!ctx) {
    throw new Error('useWebSocketContext must be used inside WebSocketProvider');
  }
  return ctx;
}

