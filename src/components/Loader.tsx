"use client";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { introSeen, inView, isShort, restorePlace } from "@/lib/session";
import { rig, useStore } from "@/lib/store";

const DARK = "#120d0b", LIGHT = "#fdf2e3";

/** Paints a waving checkered flag that crosses the screen; p runs 0 to 1. */
function drawFlag(g: CanvasRenderingContext2D, W: number, H: number, p: number) {
  g.clearRect(0, 0, W, H);
  const lean = 0.36, cell = Math.max(W, H) / 8.5, rows = Math.ceil(H / cell) + 3;
  const amp = cell * 0.24, cols = Math.ceil((W * 1.45 + H * lean * 2) / cell), fw = cols * cell;
  const pad = H * lean + cell * 2, x0 = -fw - pad + (fw + W + pad * 2) * p, t = p * 9;
  const pt = (c: number, r: number): [number, number] => {
    const x = c * cell, y = (r - 1.5) * cell;
    return [x0 + x - (y - H / 2) * lean + Math.sin(y / cell * 0.9 + t * 1.3) * amp * 0.7, y + Math.sin(x / cell * 0.95 - t * 1.7 + r * 0.25) * amp];
  };
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const a = pt(c, r), b = pt(c + 1, r), d = pt(c + 1, r + 1), e = pt(c, r + 1);
    if (b[0] < -cell && d[0] < -cell) continue;
    if (a[0] > W + cell && e[0] > W + cell) continue;
    const fold = Math.cos(c * 0.95 - t * 1.7 + r * 0.25); // slope of the wave, used as cloth shading
    g.fillStyle = (c + r) % 2 ? DARK : LIGHT;
    g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...d); g.lineTo(...e); g.closePath(); g.fill();
    g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke();
    g.fillStyle = fold > 0 ? `rgba(75,46,42,${fold * 0.34})` : `rgba(255,255,255,${-fold * 0.1})`;
    g.fill();
  }
}

export function Loader() {
  const root = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), flag = useRef<HTMLCanvasElement>(null);
  const count = useRef<HTMLSpanElement>(null), finish = useRef<() => void>(() => {});
  const [lit, setLit] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { set } = useStore.getState();
    const reveal = () => {
      set({ revealed: true });
      gsap.to(rig, { entry: 0, duration: useStore.getState().reduced ? 0 : 1.35, ease: "power3.out" });
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set({ reduced: true }); introSeen();
      const tl = gsap.to(root.current, { opacity: 0, duration: 0.4, delay: 0.3, onStart: () => reveal(), onComplete: () => setDone(true) });
      return () => { tl.kill(); };
    }

    if (isShort()) {
      // A refresh: no countdown and no flag. The page is already in place behind the cover, which lifts once the 3D in view has been drawn.
      set({ short: true }); rig.entry = 0; setLit(5);
      let fade: gsap.core.Tween | undefined, gone = false; const t0 = performance.now(), fonts = { ok: false };
      void document.fonts.ready.then(() => { fonts.ok = true; });
      const look = () => {
        if (gone) return;
        const st = useStore.getState(), see = inView(), late = performance.now() - t0;
        if (late < 8000 && (!fonts.ok || late < 180 || (see.cups && !st.sceneReady) || (see.car && !st.garageReady && late < 2500))) { setTimeout(look, 40); return; }
        restorePlace(); set({ revealed: true });
        fade = gsap.to(root.current, { opacity: 0, duration: 0.28, delay: 0.05, ease: "power1.out", onComplete: () => setDone(true) });
      };
      look();
      return () => { gone = true; fade?.kill(); };
    }

    const cv = flag.current!, g = cv.getContext("2d")!, n = { v: 0 }, f = { p: 0 };
    let left = false, unsub = () => {};
    const size = () => { cv.width = innerWidth; cv.height = innerHeight; };
    size(); addEventListener("resize", size);

    const go = () => {
      if (left) return;
      left = true; introSeen(); unsub(); lights.kill();
      n.v = 63; if (count.current) count.current.textContent = "63";
      setLit(0); // lights out
      gsap.timeline({ delay: 0.12, onComplete: () => setDone(true) })
        .to(f, { p: 1, duration: 1.25, ease: "power1.inOut", onUpdate: () => drawFlag(g, cv.width, cv.height, f.p) })
        .call(() => { if (panel.current) panel.current.style.visibility = "hidden"; reveal(); }, undefined, 0.12 + 0.52);
    };
    /** Never drop the flag before the 3D scene has drawn behind it. */
    const whenReady = (cb: () => void) => {
      if (useStore.getState().sceneReady) return cb();
      unsub = useStore.subscribe((s) => { if (s.sceneReady) { unsub(); cb(); } });
    };
    finish.current = () => whenReady(go);

    const lights = gsap.timeline({ onComplete: () => whenReady(() => { hold = gsap.delayedCall(0.35, go); }) });
    let hold: gsap.core.Tween | undefined;
    for (let i = 1; i <= 5; i++) lights.call(setLit, [i], 0.15 + (i - 1) * 0.36);
    lights.to(n, { v: 63, duration: 1.55, ease: "none", onUpdate: () => { if (count.current) count.current.textContent = String(Math.round(n.v)).padStart(2, "0"); } }, 0.1);
    return () => { lights.kill(); hold?.kill(); unsub(); removeEventListener("resize", size); };
  }, []);

  if (done) return null;
  return (
    <div ref={root} className="fixed inset-0 z-50">
      <div ref={panel} className="absolute inset-0 overflow-hidden bg-night">
        {/* start gantry */}
        <div className="absolute inset-x-0 top-0 flex h-[62%] flex-col items-center justify-center" aria-hidden>
          <div className="absolute top-0 h-1/2 w-[min(74vw,46rem)] border-x-[6px] border-[#241a16]" />
          <div className="relative flex gap-[clamp(.4rem,1.2vw,1.1rem)] rounded-[clamp(.6rem,1vw,1rem)] bg-[#1d1512] p-[clamp(.5rem,1.2vw,1.1rem)]">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex flex-col gap-[clamp(.4rem,1vw,.9rem)] rounded-lg bg-[#0a0706] p-[clamp(.35rem,.9vw,.8rem)]">
                {[0, 1].map((k) => <span key={k} className="lamp block size-[clamp(2.5rem,8.5vw,7.5rem)] rounded-full" data-on={lit >= i} />)}
              </div>
            ))}
          </div>
        </div>
        <div className="intro-full absolute inset-x-[clamp(1.25rem,3vw,3rem)] bottom-[clamp(1.25rem,3vw,2.5rem)] flex items-end justify-between gap-6">
          <p className="max-w-[12ch] pb-[.4em] text-[clamp(1.1rem,1.7vw,1.6rem)] font-semibold leading-tight text-cream/85">The original vision, rebrewed!</p>
          <span ref={count} aria-hidden className="wide block text-[clamp(8rem,25vw,24rem)] leading-[.72] tabular-nums text-cream">00</span>
        </div>
      </div>
      <canvas ref={flag} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
      <button onClick={() => finish.current()} className="intro-full label absolute right-[clamp(1.25rem,3vw,3rem)] top-[clamp(1rem,2vw,1.75rem)] min-h-11 px-2 text-sm text-cream/80 hover:text-cream">Skip intro</button>
      <p className="sr-only" role="status">Loading PitStop 63</p>
    </div>
  );
}
