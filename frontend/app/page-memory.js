'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// Module-level memory: survives client-side navigation (e.g. the browser back button) but resets on a full reload.
const store = new Map();
const scrollStore = new Map();

export const peek = (key, fallback) => (store.has(key) ? store.get(key) : fallback);
export const remember = (key, value) => { store.set(key, value); };

// Like useState, but the value is restored from memory when the page is mounted again.
export function usePersistedState(key, initial) {
  const [value, setValue] = useState(() => (store.has(key) ? store.get(key) : typeof initial === 'function' ? initial() : initial));
  const keyRef = useRef(key);
  keyRef.current = key;
  const set = useCallback((next) => setValue((previous) => {
    const resolved = typeof next === 'function' ? next(previous) : next;
    store.set(keyRef.current, resolved);
    return resolved;
  }), []);
  return [value, set];
}

// Remembers the scroll position of this page and restores it once `ready` becomes true.
export function useScrollRestore(key, ready = true) {
  const restored = useRef(false);
  useEffect(() => {
    const path = window.location.pathname;
    // Ignore scroll events after navigation started (the new page resets scroll to the top).
    const save = () => { if (window.location.pathname === path) scrollStore.set(key, window.scrollY); };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key]);
  useEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    const y = scrollStore.get(key);
    if (y) requestAnimationFrame(() => window.scrollTo(0, y));
  }, [ready, key]);
}
