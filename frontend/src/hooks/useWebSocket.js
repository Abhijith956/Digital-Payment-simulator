import { useEffect, useRef } from 'react';
import { useWebSocketContext } from '../context/WebSocketContext';

export function useWebSocket(eventTypes, handler) {
  const { subscribe } = useWebSocketContext();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  const serializedKey = Array.isArray(eventTypes) ? eventTypes.join('|') : String(eventTypes);

  useEffect(() => {
    const types = serializedKey === '*' ? '*' : serializedKey.split('|').filter(Boolean);
    return subscribe(types, (evt) => {
      handlerRef.current?.(evt);
    });
  }, [serializedKey, subscribe]);
}

