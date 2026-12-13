import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeToEventChanges } from '../services/eventChanges.js';

const EVENT_REFRESH_INTERVAL_MS = 60_000;

export default function useEventRefresh() {
  const [refreshKey, setRefreshKey] = useState(0);
  const requestInFlight = useRef(false);
  const refreshPending = useRef(false);
  const scheduleRef = useRef(null);

  const refresh = useCallback(() => scheduleRef.current?.(), []);
  const startRequest = useCallback(() => {
    requestInFlight.current = true;
  }, []);
  const finishRequest = useCallback(() => {
    requestInFlight.current = false;
    if (refreshPending.current) {
      refreshPending.current = false;
      if (document.visibilityState !== 'hidden') {
        setRefreshKey((key) => key + 1);
      }
    }
  }, []);

  useEffect(() => {
    let timer;
    let interval;
    const schedule = () => {
      if (document.visibilityState === 'hidden') return;
      window.clearInterval(interval);
      interval = window.setInterval(schedule, EVENT_REFRESH_INTERVAL_MS);
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (document.visibilityState === 'hidden') return;
        if (requestInFlight.current) {
          refreshPending.current = true;
        } else {
          setRefreshKey((key) => key + 1);
        }
      }, 0);
    };
    scheduleRef.current = schedule;
    interval = window.setInterval(schedule, EVENT_REFRESH_INTERVAL_MS);
    const unsubscribe = subscribeToEventChanges(schedule);
    window.addEventListener('focus', schedule);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      scheduleRef.current = null;
      unsubscribe();
      window.removeEventListener('focus', schedule);
      document.removeEventListener('visibilitychange', schedule);
      window.clearInterval(interval);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  return { refreshKey, refresh, refreshPending, startRequest, finishRequest };
}
