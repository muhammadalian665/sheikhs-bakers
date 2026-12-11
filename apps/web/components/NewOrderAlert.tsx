"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const SOUND_KEY = "sb_board_sound";
const TITLE_PREFIX = /^\(\d+ new\) /;

/** Remembered on this device: staff switch sound on once per screen. */
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}
const soundPref = () => localStorage.getItem(SOUND_KEY) === "on";

/** A short two-note chime made in the browser (no audio file needed). */
function chime(ctx: AudioContext) {
  const now = ctx.currentTime;
  for (const [i, freq] of [880, 1320, 880, 1320].entries()) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const start = now + i * 0.22;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.21);
  }
}

/**
 * ST-04: alerts the kitchen when a new order arrives on the board: a chime
 * (once switched on), "(2 new)" in the tab title and a banner with the
 * order numbers. Orders already on the board when it opens don't alert.
 */
export function NewOrderAlert({ branchKey, placed }: { branchKey: string; placed: { id: number; orderNo: string }[] }) {
  const soundOn = useSyncExternalStore(subscribe, soundPref, () => false);
  const [fresh, setFresh] = useState<string[]>([]);
  const seen = useRef<{ branch: string; ids: Set<number> } | null>(null);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const ids = new Set(placed.map((o) => o.id));
    const before = seen.current;
    seen.current = { branch: branchKey, ids: before?.branch === branchKey ? new Set([...before.ids, ...ids]) : ids };
    if (!before || before.branch !== branchKey) return;

    const arrived = placed.filter((o) => !before.ids.has(o.id));
    if (arrived.length === 0) return;
    setFresh((list) => [...list, ...arrived.map((o) => o.orderNo)]);
    if (soundPref()) {
      audio.current ??= new AudioContext();
      void audio.current.resume().then(() => chime(audio.current!));
    }
  }, [branchKey, placed]);

  // Tab title shows the count until someone looks at the board
  useEffect(() => {
    const base = document.title.replace(TITLE_PREFIX, "");
    document.title = fresh.length ? `(${fresh.length} new) ${base}` : base;
  }, [fresh]);
  useEffect(() => () => void (document.title = document.title.replace(TITLE_PREFIX, "")), []);

  const toggleSound = () => {
    const next = !soundOn;
    localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    window.dispatchEvent(new StorageEvent("storage", { key: SOUND_KEY }));
    if (next) {
      // This click unlocks audio; play once so staff hear what it sounds like
      audio.current ??= new AudioContext();
      void audio.current.resume().then(() => chime(audio.current!));
    }
  };

  return (
    <div className="order-alert-bar">
      <button type="button" className={`button small ${soundOn ? "secondary" : ""}`} onClick={toggleSound} aria-pressed={soundOn}>
        {soundOn ? "Sound alerts on" : "Turn on sound alerts"}
      </button>
      {fresh.length > 0 && (
        <p className="new-order-banner" role="alert">
          <strong>
            {fresh.length === 1 ? "New order" : `${fresh.length} new orders`}:
          </strong>{" "}
          {fresh.join(", ")}
          <button type="button" className="link-button" onClick={() => setFresh([])}>
            Got it
          </button>
        </p>
      )}
    </div>
  );
}
