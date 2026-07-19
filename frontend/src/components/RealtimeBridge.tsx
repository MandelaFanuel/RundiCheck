import React, { useEffect, useRef } from 'react';
import { getRealtimeWebSocketUrl } from '../services/api';

const REFRESH_EVENTS = new Set([
  'employee_registered',
  'employee_updated',
  'attendance_updated',
  'check_out',
  'warning_created',
  'warning_response',
  'chat_message',
  'leave_created',
  'leave_approved',
  'leave_rejected',
  'shift_updated',
  'shift_schedule_updated',
]);

const RealtimeBridge: React.FC = () => {
  const socketRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<number | null>(null);
  const attemptRef = useRef(0);

  useEffect(() => {
    let stopped = false;

    const clearRetry = () => {
      if (retryRef.current) {
        window.clearTimeout(retryRef.current);
        retryRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      clearRetry();
      const delay = Math.min(30000, 1000 * (2 ** attemptRef.current));
      attemptRef.current += 1;
      retryRef.current = window.setTimeout(connect, delay);
    };

    const connect = () => {
      const token = localStorage.getItem('token');
      if (stopped) return;
      if (!token) {
        scheduleReconnect();
        return;
      }

      const socket = new WebSocket(getRealtimeWebSocketUrl());
      socketRef.current = socket;
      (window as Window & { __rundicheckSocket?: WebSocket }).__rundicheckSocket = socket;

      socket.onopen = () => {
        attemptRef.current = 0;
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          window.dispatchEvent(new CustomEvent('rundicheck:realtime', { detail: data }));
          if (REFRESH_EVENTS.has(data.event_type)) {
            window.dispatchEvent(new CustomEvent('rundicheck:data-changed', { detail: data }));
          }
        } catch {
          return;
        }
      };

      socket.onclose = () => {
        if ((window as Window & { __rundicheckSocket?: WebSocket }).__rundicheckSocket === socket) {
          delete (window as Window & { __rundicheckSocket?: WebSocket }).__rundicheckSocket;
        }
        scheduleReconnect();
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      stopped = true;
      clearRetry();
      delete (window as Window & { __rundicheckSocket?: WebSocket }).__rundicheckSocket;
      socketRef.current?.close();
    };
  }, []);

  return null;
};

export default RealtimeBridge;
