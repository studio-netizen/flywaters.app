import { useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';

// Set by the Feed once its first page of posts has arrived, so secondary
// requests (counters, suggestions, saved posts) wait until the feed is visible.
let ready = false;
const listeners = new Set<() => void>();

export function setFeedReady(value: boolean) {
  if (ready === value) return;
  ready = value;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useFeedReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready, () => false);
}

/** False only while the Feed page is open and still waiting for its first posts. */
export function useAfterFeedVisible(): boolean {
  const { pathname } = useLocation();
  const feedReady = useFeedReady();
  return pathname !== '/' || feedReady;
}
