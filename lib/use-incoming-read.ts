"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { LastReadPostedOn } from "./notifications";

const storagePrefix = "marsbank-incoming-read:";
const changeEvent = "marsbank-incoming-read";

export function incomingReadKey(residentEmail: string): string {
  return `${storagePrefix}${residentEmail.trim().toLowerCase()}`;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function useIncomingRead(
  residentEmail: string,
): [LastReadPostedOn, (next: LastReadPostedOn) => void] {
  const key = incomingReadKey(residentEmail);
  const readThrough = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key),
    () => null,
  );
  const setLastReadPostedOn = useCallback(
    (next: LastReadPostedOn) => {
      if (next === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, next);
      window.dispatchEvent(new Event(changeEvent));
    },
    [key],
  );
  return [readThrough, setLastReadPostedOn];
}
