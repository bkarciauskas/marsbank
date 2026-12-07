"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const COPIED_RESET_MS = 2_000;

export function CopyCoordinates({
  branch,
  number,
}: {
  branch: string;
  number: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coordinates = `${branch} · ${number}`;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    const clipboard = navigator.clipboard;
    if (!clipboard?.writeText) return;
    try {
      await clipboard.writeText(coordinates);
    } catch {
      return;
    }
    setCopied(true);
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPIED_RESET_MS);
  }

  return (
    <button
      aria-label={
        copied
          ? `Copied account coordinates ${coordinates}`
          : `Copy account coordinates ${coordinates}`
      }
      className="desk-copy-coordinates"
      data-copied={copied ? "true" : undefined}
      onClick={() => void handleCopy()}
      type="button"
    >
      <span>{coordinates}</span>
      {copied ? (
        <span className="desk-copy-coordinates-status" role="status">
          <Check aria-hidden="true" /> Copied
        </span>
      ) : (
        <Copy aria-hidden="true" />
      )}
    </button>
  );
}
