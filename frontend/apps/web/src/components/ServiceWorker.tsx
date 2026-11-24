'use client';
import { useEffect } from 'react';

/** Registers the small service worker that keeps the app shell and saved lessons available offline (system design 24). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);
  return null;
}
