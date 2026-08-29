import { useEffect, useRef, useState } from 'react';

interface UseSSEOptions<T> {
  url: string | null;
  eventName?: string;
  onMessage?: (data: T) => void;
  onReconnect?: () => void;
  enabled?: boolean;
}

export function useSSE<T>({
  url,
  eventName,
  onMessage,
  onReconnect,
  enabled = true,
}: UseSSEOptions<T>) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<T | null>(null);
  const [error, setError] = useState<Event | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const onReconnectRef = useRef(onReconnect);
  const onMessageRef = useRef(onMessage);

  onReconnectRef.current = onReconnect;
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!enabled || !url) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
        setIsConnected(false);
      }
      return;
    }

    const sseUrl = url.startsWith('http') ? url : url;
    const es = new EventSource(sseUrl);
    eventSourceRef.current = es;

    es.onopen = () => {
      setIsConnected(true);
      setError(null);
      // Trigger full REST state resync upon connection/reconnection
      if (onReconnectRef.current) {
        onReconnectRef.current();
      }
    };

    const handleEvent = (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as T;
        setLastMessage(parsed);
        if (onMessageRef.current) {
          onMessageRef.current(parsed);
        }
      } catch (err) {
        console.error('Failed to parse SSE event data:', err);
      }
    };

    if (eventName) {
      es.addEventListener(eventName, handleEvent);
    } else {
      es.onmessage = handleEvent;
    }

    // Custom named events
    es.addEventListener('queue_update', handleEvent);
    es.addEventListener('patient_update', handleEvent);

    es.onerror = (err) => {
      setIsConnected(false);
      setError(err);
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
      setIsConnected(false);
    };
  }, [url, eventName, enabled]);

  return { isConnected, lastMessage, error };
}
