import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from './apiClient.js';

export function useLiveUpdates(tripId, userId) {
  const cache = useQueryClient();
  useEffect(() => {
    if (!tripId && !userId) return;
    const controller = new AbortController();
    let timer;
    const path = tripId ? '/trips/' + tripId + '/changes' : '/notifications/changes';
    async function listen() {
      let delay = 100;
      try {
        if (document.hidden) delay = 5000;
        else {
          const response = await apiClient.get(path, { signal: controller.signal });
          if (response.status === 204) delay = 30000;
          if (response.data?.data?.updated && !controller.signal.aborted) {
            const keys = tripId ? [['trip-seats', tripId]] :
              [['my-notifications'], ['my-passes'], ['my-bookings'], ['my-tickets'], ['support']];
            keys.forEach(queryKey => cache.invalidateQueries({ queryKey }));
          }
        }
      } catch { delay = 15000; }
      if (!controller.signal.aborted) timer = setTimeout(listen, delay);
    }
    listen();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [tripId, userId, cache]);
}
