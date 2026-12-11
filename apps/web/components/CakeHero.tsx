import type { CSSProperties } from "react";

/**
 * Home hero: a cake assembled layer by layer in real CSS 3D (no WebGL or
 * library). Each layer is a cylinder made of narrow side panels plus a top
 * disc; layers drop onto the stand in turn, the cake sways gently, then the
 * layers lift away top-first and the build starts again. With reduced
 * motion the finished cake is shown, still.
 */

const FACES = 24;
const CYCLE = 14; // seconds for one full build
const FACE_ANGLE = 360 / FACES;

type Layer = {
  name: string;
  /** Height and radius in px. */
  h: number;
  r: number;
  side: string;
  top: string;
  drips?: string;
};

// Bottom to top. The stand sits at y = 0; each layer rests on the one below.
const LAYERS: Layer[] = [
  {
    name: "sponge",
    h: 46,
    r: 128,
    side: "linear-gradient(180deg, #6b3a24 0%, #5b3020 55%, #4a2618 100%)",
    top: "radial-gradient(circle at 40% 35%, #7a452c, #5b3020 70%)",
  },
  {
    name: "cream",
    h: 13,
    r: 126,
    side: "linear-gradient(180deg, #fff6dc, #f3dfa6)",
    top: "radial-gradient(circle at 40% 35%, #fffaf0, #f6e6b8 70%)",
  },
  {
    name: "sponge",
    h: 46,
    r: 128,
    side: "linear-gradient(180deg, #6b3a24 0%, #5b3020 55%, #4a2618 100%)",
    top: "radial-gradient(circle at 40% 35%, #7a452c, #5b3020 70%)",
  },
  {
    name: "cream",
    h: 13,
    r: 126,
    side: "linear-gradient(180deg, #fff6dc, #f3dfa6)",
    top: "radial-gradient(circle at 40% 35%, #fffaf0, #f6e6b8 70%)",
  },
  {
    name: "sponge",
    h: 46,
    r: 128,
    side: "linear-gradient(180deg, #6b3a24 0%, #5b3020 55%, #4a2618 100%)",
    top: "radial-gradient(circle at 40% 35%, #7a452c, #5b3020 70%)",
  },
  {
    name: "glaze",
    h: 18,
    r: 131,
    side: "linear-gradient(180deg, #d8435a, #c42d44 60%, #a12036)",
    top: "radial-gradient(circle at 38% 32%, #ef6a7e, #c42d44 55%, #a12036)",
    drips: "#b8263d",
  },
];

const STAND = { h: 12, r: 168 };

/** Where each layer's centre sits (negative = up). */
const positions = (() => {
  let top = -STAND.h / 2;
  return LAYERS.map((l) => {
    const y = top - l.h / 2;
    top -= l.h;
    return y;
  });
})();
const cakeTop = positions[positions.length - 1] - LAYERS[LAYERS.length - 1].h / 2;

/** Light from the front-left: darker panels turn away from it. */
function shade(i: number) {
  const angle = ((i * FACE_ANGLE + 25) * Math.PI) / 180;
  return Math.max(0, 0.42 * (1 - Math.cos(angle)) - 0.05).toFixed(3);
}

const pct = (seconds: number) => `${((seconds / CYCLE) * 100).toFixed(2)}%`;

/** One keyframes block per piece so all pieces share a single loop. */
function keyframes(name: string, y: number, dropAt: number, liftAt: number) {
  const land = dropAt + 0.55;
  const t = (dy: number, sy = 1) => `transform: translate3d(0, ${(y + dy).toFixed(1)}px, 0) scale3d(1, ${sy}, 1);`;
  return `@keyframes ${name} {
  0%, ${pct(dropAt)} { ${t(-420)} animation-timing-function: cubic-bezier(.55,0,.85,.35); }
  ${pct(land)} { ${t(3, 0.86)} animation-timing-function: ease-out; }
  ${pct(land + 0.14)} { ${t(-7, 1.04)} animation-timing-function: ease-in-out; }
  ${pct(land + 0.3)}, ${pct(liftAt)} { ${t(0)} animation-timing-function: cubic-bezier(.4,0,.9,.4); }
  ${pct(liftAt + 0.55)}, 100% { ${t(-440)} }
}`;
}

const BERRIES = Array.from({ length: 8 }, (_, i) => i);
const order = [...LAYERS.keys()];
const dropTimes = order.map((i) => 0.5 + i * 0.95);
const berriesDrop = dropTimes[dropTimes.length - 1] + 1.05;
const cherryDrop = berriesDrop + 0.8;
// Lift away top-first, starting after a pause on the finished cake
const liftStart = cherryDrop + 3.2;
const liftTime = (fromTop: number) => liftStart + fromTop * 0.16;
const pieces = LAYERS.length + 2;

const css = [
  ...LAYERS.map((_, i) => keyframes(`cake-layer-${i}`, positions[i], dropTimes[i], liftTime(pieces - 1 - i))),
  keyframes("cake-berries", cakeTop, berriesDrop, liftTime(1)),
  keyframes("cake-cherry", cakeTop, cherryDrop, liftTime(0)),
  ...LAYERS.map((_, i) => `.cake-piece-${i} { animation-name: cake-layer-${i}; transform: translate3d(0, ${positions[i]}px, 0); }`),
  `.cake-piece-berries { animation-name: cake-berries; transform: translate3d(0, ${cakeTop}px, 0); }`,
  `.cake-piece-cherry { animation-name: cake-cherry; transform: translate3d(0, ${cakeTop}px, 0); }`,
  `.cake-piece { animation-duration: ${CYCLE}s; }`,
].join("\n");

function Cylinder({ h, r, side, top, drips, className }: Layer & { className?: string }) {
  const width = 2 * r * Math.tan(Math.PI / FACES) + 1.5;
  return (
    <div className={`cake-cyl ${className ?? ""}`} style={{ "--h": `${h}px`, "--r": `${r}px`, "--w": `${width}px` } as CSSProperties}>
      {Array.from({ length: FACES }, (_, i) => (
        <span
          key={i}
          className={`cake-face${drips ? " drip" : ""}`}
          style={
            {
              "--i": i,
              "--shade": shade(i),
              "--drip": `${10 + ((i * 37) % 19)}px`,
              "--drip-x": `${20 + ((i * 53) % 50)}%`,
              backgroundImage: `linear-gradient(rgba(25,10,5,var(--shade)), rgba(25,10,5,var(--shade))), ${side}`,
              ...(drips ? { "--drip-color": drips } : {}),
            } as CSSProperties
          }
        />
      ))}
      <span className="cake-top" style={{ background: top }} />
    </div>
  );
}

export function CakeHero() {
  return (
    <div className="cake-stage" aria-hidden="true">
      <style>{css}</style>
      <div className="cake-glow" />
      {/* Before the scene so it lies under the stand, not on top of it */}
      <div className="cake-shadow" />
      <div className="cake-scene">
        <div className="cake-turntable">
          <Cylinder
            name="stand"
            h={STAND.h}
            r={STAND.r}
            side="linear-gradient(180deg, #fbf7f2, #e2d6cb)"
            top="radial-gradient(circle at 40% 35%, #ffffff, #efe6dd 70%)"
            className="cake-stand"
          />
          {LAYERS.map((layer, i) => (
            <div key={i} className={`cake-piece cake-piece-${i}`}>
              <Cylinder {...layer} />
            </div>
          ))}
          <div className="cake-piece cake-piece-berries">
            {BERRIES.map((i) => (
              <span
                key={i}
                className={`cake-berry${i % 2 ? " dollop" : ""}`}
                style={{ "--a": `${i * 45}deg` } as CSSProperties}
              />
            ))}
          </div>
          <div className="cake-piece cake-piece-cherry">
            <span className="cake-cherry">
              <span className="cake-stem" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
