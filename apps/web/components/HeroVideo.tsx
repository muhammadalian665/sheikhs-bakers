"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Home hero film: real footage of a chocolate layer cake being assembled
 * ("Woman putting the second layer of the cake", SHVETS production on
 * Pexels, Pexels License: free to use, no attribution required). Served
 * from /public so no third party is contacted.
 *
 * Plays muted on a loop; phones get the lighter 540p file. With reduced
 * motion it stays on the still frame. A pause button is always available
 * (WCAG 2.2.2: moving content longer than 5 s must be pausable).
 */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!still.matches) void v.play().catch(() => undefined);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, []);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  };

  return (
    <figure className="hero-video">
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="metadata"
        poster="/videos/cake-layering-poster.jpg"
        aria-label="A baker places a chocolate sponge layer onto a layer of cream on a cake stand"
      >
        <source src="/videos/cake-layering-540.mp4" type="video/mp4" media="(max-width: 700px)" />
        <source src="/videos/cake-layering-720.mp4" type="video/mp4" />
      </video>
      <button type="button" className="hero-video-toggle" onClick={toggle} aria-pressed={!playing}>
        {playing ? "Pause video" : "Play video"}
      </button>
    </figure>
  );
}
