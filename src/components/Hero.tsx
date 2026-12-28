"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DRINKS, LAST } from "@/lib/drinks";
import { CHAPTERS, clamp01, END, FINISH, smooth } from "@/lib/lap";
import { goTo, nudge, scrolled, track } from "@/lib/scroller";
import { setIdle, whoosh } from "@/lib/sound";
import { rig, useStore } from "@/lib/store";
import { Logo } from "./Logo";
import { StoryBars, storyPainter, StoryWords } from "./Story";

gsap.registerPlugin(ScrollTrigger); // before any effect: a child effect runs ahead of its parent

/** Every price ends in 63, so only the digits in front of it ever change. */
const PREFIX = DRINKS.map((d) => String(d.price).slice(0, -2));
const RUNS = PREFIX.filter((p, i) => p !== PREFIX[i - 1]);
const RUN_OF = PREFIX.map((p) => RUNS.indexOf(p));

const mix = (a: string, b: string, t: number) =>
  `rgb(${[1, 3, 5].map((k) => { const x = parseInt(a.slice(k, k + 2), 16); return Math.round(x + (parseInt(b.slice(k, k + 2), 16) - x) * t); }).join(" ")})`;

/** One masked line holding all six texts, rolled like an odometer. */
function Roll({ items, className = "" }: { items: ReactNode[]; className?: string }) {
  return (
    <span className={`block overflow-hidden ${className}`}>
      <span data-intro className="grid">{items.map((x, i) => <span key={i} data-layer={i} className="[grid-area:1/1]">{x}</span>)}</span>
    </span>
  );
}

export function Hero({ scene }: { scene: ReactNode }) {
  const { index, revealed, reduced, short, sound, set } = useStore();
  const [hint, setHint] = useState(true);
  const outer = useRef<HTMLElement>(null), root = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null), sweep = useRef<HTMLDivElement>(null), prefix = useRef<HTMLDivElement>(null);

  /* Everything below is a pure function of one number, so it scrubs, reverses and survives any scroll speed. */
  useEffect(() => {
    const R = outer.current!, S = sweep.current!, B = base.current!, box = root.current!, layers = R.querySelectorAll("[data-fade]");
    const story = storyPainter(R, mix);
    if (location.search.includes("probe")) Object.assign(window, { __rig: rig }); // lets scripts/lap-test.mjs read the cup
    const rows = [...R.querySelectorAll<HTMLElement>("[data-roll-group]")].map((g) => [...g.querySelectorAll<HTMLElement>("[data-layer]")]);
    const runs = [...prefix.current!.querySelectorAll<HTMLElement>("[data-layer]")];
    const bars = [...R.querySelectorAll<HTMLElement>("[data-bar]")];
    let W = 0, H = 0, widths: number[] = [], last = -1;

    // travel 1: digits follow each other. travel 2: one text leaves completely before the next arrives.
    const roll = (layers: HTMLElement[], p: number, travel = 1) => layers.forEach((el, i) => {
      const o = (i - p) * travel, on = Math.abs(o) < 0.999;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate3d(0,${(o * 106).toFixed(2)}%,0)`;
    });

    const draw = (pos: number) => {
      const i = Math.min(LAST - 1, Math.floor(pos)), f = pos - i, a = DRINKS[i], b = DRINKS[i + 1];
      const e = smooth((f - 0.16) / 0.68); // a little dead zone either side of each drink

      // Page colour: the five stripes lead, the wide block paints behind them
      const max = Math.max(W, H), lean = H * 0.377, start = -max * 0.55 - lean, end = W + lean + 4, front = start + (end - start) * e;
      const moving = e > 0 && e < 1;
      B.style.backgroundColor = e >= 1 ? b.bg : a.bg;
      S.style.visibility = moving ? "visible" : "hidden";
      if (moving) { S.style.setProperty("--sweep", b.bg); S.style.transform = `translate3d(${(front - max * 1.9).toFixed(1)}px,0,0)`; }

      // Each piece of text changes ink as the colour passes under it
      const ink = (x: number, y: number) => clamp01((front + max * 0.27 + (0.5 - y) * 2 * lean - x * W) / (W * 0.16) + 0.5);
      const tl = ink(0.1, 0.05), tr = ink(0.8, 0.05), num = ink(0.7, 0.25), pre = ink(0.3, 0.25), br = ink(0.85, 0.9);
      for (const [k, t] of [["tl", tl], ["tr", tr], ["num", num], ["pre", pre], ["br", br]] as const) R.style.setProperty(`--ink-${k}`, mix(a.ink, b.ink, t));
      R.style.setProperty("--accent", mix(a.accent, b.accent, tl));

      rows.forEach((g, r) => { const lag = r * 0.04; roll(g, i + smooth((f - 0.16 - lag) / 0.6), 2); });
      const run = RUN_OF[i] + (RUN_OF[i + 1] - RUN_OF[i]) * e;
      roll(runs, run);
      const lo = Math.floor(run), w = widths[lo] + ((widths[lo + 1] ?? widths[lo]) - widths[lo]) * (run - lo);
      if (w) prefix.current!.style.width = `${w.toFixed(1)}px`;
      bars.forEach((el, k) => { const near = clamp01(1 - Math.abs(k - pos)); el.style.width = `${(0.62 + 2.78 * near).toFixed(3)}rem`; el.style.opacity = (0.45 + 0.55 * near).toFixed(2); });
    };

    const paint = (s: number) => { rig.pos = Math.min(LAST, s); draw(rig.pos); story(s, W, H); };

    const st = ScrollTrigger.create({ trigger: outer.current!, start: "top top", end: "bottom bottom" });
    const measure = () => {
      W = box.clientWidth; H = box.clientHeight;
      prefix.current!.style.width = "";
      widths = runs.map((el) => el.getBoundingClientRect().width);
      const name = R.querySelector<HTMLElement>("[data-roll-group]")!;
      rig.name = innerWidth >= 1440 && W >= H ? (name.getBoundingClientRect().top - name.closest(".sticky")!.getBoundingClientRect().top) / H : 0;
      track.top = st.start; track.step = H; last = -1;
    };
    ScrollTrigger.addEventListener("refresh", measure);
    const ro = new ResizeObserver(() => { ScrollTrigger.refresh(); measure(); });
    ro.observe(box); measure();
    void document.fonts.ready.then(measure);

    let fading: gsap.core.Tween | null = null;
    const tick = (_: number, ms: number) => {
      const now = scrolled(), goal = Math.min(END, Math.max(0, now)), st = useStore.getState();
      if (now * H > 12) setHint(false);
      if (st.reduced) { // no travel: fade out, swap, fade in. The tunnel is skipped.
        const rest = () => { const g = Math.min(END, Math.max(0, scrolled())); return g > END - 0.1 ? END : Math.min(FINISH, Math.round(g)); };
        if (rest() !== rig.s && !fading) fading = gsap.to(layers, { opacity: 0, duration: 0.18, onComplete: () => {
          rig.s = rest(); paint(rig.s); st.set({ index: rig.pos });
          gsap.to(layers, { opacity: 1, duration: 0.25 }); fading = null;
        } });
        if (last < 0) { paint(rig.s); last = rig.s; }
        return;
      }
      const dt = Math.min(ms, 64), d = goal - rig.s, before = rig.s;
      rig.s = Math.abs(d) < 0.0004 ? goal : rig.s + d * (1 - Math.exp(-dt / 55));
      rig.v += ((rig.s - before) / (dt / 1000) - rig.v) * (1 - Math.exp(-dt / 120));
      if (rig.s === last) return;
      last = rig.s; paint(rig.s);
      const n = Math.round(rig.pos);
      if (n !== st.index) { if (st.sound) whoosh(n > st.index ? 1 : -1); st.set({ index: n }); }
    };
    gsap.ticker.add(tick);
    return () => { gsap.ticker.remove(tick); fading?.kill(); ro.disconnect(); ScrollTrigger.removeEventListener("refresh", measure); st.kill(); };
  }, []);

  /* First reveal, once */
  useLayoutEffect(() => {
    const els = outer.current!.querySelectorAll("[data-intro]");
    if (!revealed) { gsap.set(els, { yPercent: 112 }); return; }
    if (reduced || short) { gsap.set(els, { yPercent: 0 }); return; }
    const tw = gsap.to(els, { yPercent: 0, duration: 0.8, stagger: 0.06, delay: 0.25, ease: "power4.out" });
    return () => { tw.kill(); };
  }, [revealed, reduced, short]);

  /* Keys move the scroll by whole drinks and chapters while the stage is pinned */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!useStore.getState().revealed || e.altKey || e.ctrlKey || e.metaKey) return;
      const p = scrolled(), onButton = (e.target as HTMLElement).closest?.("button,a");
      const dir = ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey && !onButton) ? 1
        : ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey && !onButton) ? -1 : 0;
      if (useStore.getState().panel || (e.target as HTMLElement).closest?.("dialog,aside")) return;
      const at = track.goal ?? p, side = e.key === "ArrowLeft" || e.key === "ArrowRight";
      if (!dir || p > END + 0.02 || (dir > 0 && p > END - 0.02) || p < -0.02) return;
      if (side && (p > LAST + 0.5 || at + dir > LAST + 0.5 || at + dir < -0.5)) { e.preventDefault(); return; } // left and right belong to the drinks
      if (at + dir < -0.5) return;
      e.preventDefault(); e.stopImmediatePropagation(); nudge(dir); // immediate: Lenis listens on window too
    };
    addEventListener("keydown", onKey, { capture: true });
    return () => removeEventListener("keydown", onKey, { capture: true });
  }, []);

  const pad = "px-[clamp(1.25rem,3vw,3rem)]";
  const tint = (v: string) => ({ color: `var(--ink-${v})` });

  /* Three pinned layers. The menu slides up between the first and the second, so it passes behind the cup. */
  const layer = "pointer-events-none absolute inset-0", pinned = "sticky top-0 h-[var(--h)] select-none";
  return (
    <section ref={outer} aria-label="Winter drinks and the coffee story" className="relative" style={{ height: `calc(var(--h) * ${END + 1})`, "--accent": DRINKS[0].accent, ...Object.fromEntries(["tl", "tr", "num", "pre", "br"].map((k) => [`--ink-${k}`, DRINKS[0].ink])) } as CSSProperties}>
      <h1 className="sr-only">PitStop 63, Cars &amp; Coffee, Lahore</h1>
      <p className="sr-only" aria-live="polite">{`${DRINKS[index].name.join(" ")}, Rs.${DRINKS[index].price}. Drink ${index + 1} of ${DRINKS.length}`}</p>
      <ol className="sr-only">{CHAPTERS.map((c) => <li key={c.word}>{c.word}: {c.line}</li>)}</ol>

      <div className={layer}>
        <div ref={root} data-stage className={`${pinned} z-0`}>
          {/* Taller than the stage on phones, so no gap opens when the address bar folds away */}
          <div className="absolute inset-x-0 top-0 h-[max(100lvh,34rem)] overflow-hidden">
            <div ref={base} data-base className="absolute inset-0 motion-reduce:transition-colors motion-reduce:duration-300" style={{ backgroundColor: DRINKS[0].bg }} />
            <div ref={sweep} className="sweep" aria-hidden><i /><i /><i /><i /><i /></div>
            <div data-rise aria-hidden className="invisible absolute -inset-x-[5%] top-0 h-[170%] origin-top" />
            <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_42%,rgb(255_240_215/.3),transparent_70%),linear-gradient(to_bottom,rgb(18_8_4/.2),transparent_30%,transparent_60%,rgb(18_8_4/.24))]" />
          </div>
          <div data-fade className="absolute inset-0 overflow-hidden">
            <div data-hero-back className="absolute inset-0">
          {/* The price is worn like a race number */}
          <div aria-hidden className="wide absolute inset-x-0 top-[9.5svh] flex justify-center text-[clamp(6.5rem,min(23.5vw,42svh),34rem)] leading-[.8] md:top-[12svh] md:grid md:grid-cols-2 md:gap-[min(21vw,42svh)]">
            <div className="flex justify-end" style={tint("pre")}>
              <div ref={prefix} className="flex justify-end overflow-hidden"><div data-intro className="grid shrink-0 justify-items-end">{RUNS.map((r, i) => <span key={r} data-layer={i} className="w-max [grid-area:1/1]">{r}</span>)}</div></div>
            </div>
            <div className="overflow-hidden" style={tint("num")}><span data-intro className="block">63</span></div>
          </div>
            </div>
            <StoryWords />
          </div>
        </div>
      </div>

      <div className={layer}><div data-fade className={`${pinned} z-10 overflow-hidden`} aria-hidden>{scene}</div></div>

      <div className={layer}>
        <div className={`${pinned} z-20 overflow-hidden`}>
          <div data-fade className="absolute inset-0">
            <div data-hero-front className="absolute inset-0">
          <div className={`pointer-events-auto absolute inset-x-0 bottom-0 grid gap-5 ${pad} pb-[clamp(1.25rem,3vw,2.5rem)] lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end`}>
            <div aria-hidden>
              <div className="wide whitespace-nowrap text-[7vw] uppercase leading-[.92] lg:text-[clamp(2rem,min(5vw,9svh),5.5rem)]">
                {[0, 1].map((l) => <div key={l} data-roll-group><Roll className="pt-[.04em]" items={DRINKS.map((d) => <span key={d.id} style={{ color: d.ink }}>{d.name[l]}</span>)} /></div>)}
              </div>
              <div data-roll-group className="mt-3"><Roll items={DRINKS.map((d) => <span key={d.id} className="tag label inline-block bg-cream px-6 py-1.5 text-lg text-roast">Rs.{d.price}</span>)} /></div>
            </div>

            <div style={tint("br")}>
              <p className="wide mb-4 hidden text-right text-[clamp(1.1rem,1.9vw,2rem)] uppercase leading-none lg:block">Brake for the brew</p>
              <div className="flex items-center justify-between gap-6 lg:justify-end">
                <div className="flex w-[13.2rem] items-stretch" role="group" aria-label="Choose a drink">
                  {DRINKS.map((x, i) => (
                    <button key={x.id} onClick={() => goTo(i)} aria-label={x.name.join(" ")} aria-current={i === index} className="grid h-11 place-items-center px-[7px]">
                      <span data-bar className="block h-6 -skew-x-[37deg] bg-current" style={{ width: i ? "0.62rem" : "3.4rem", opacity: i ? 0.45 : 1 }} />
                    </button>
                  ))}
                </div>
                <div className="flex">
                  {([[-1, "Previous drink", "M13 3L6 10l7 7"], [1, "Next drink", "M7 3l7 7-7 7"]] as const).map(([n, name, path]) => (
                    <button key={n} onClick={() => nudge(n)} disabled={index + n < 0 || index + n > LAST} aria-label={name} className="grid size-11 place-items-center transition-opacity disabled:opacity-30">
                      <svg viewBox="0 0 20 20" className="size-6" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden><path d={path} /></svg>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
            </div>
            <StoryBars />
          </div>
        <header data-header className={`pointer-events-auto absolute inset-x-0 top-0 flex items-center justify-between gap-4 ${pad} py-[clamp(1rem,2vw,1.75rem)]`}>
          <a href="https://www.instagram.com/pitstopcoffeee/" target="_blank" rel="noreferrer" aria-label="PitStop 63 on Instagram, @pitstopcoffeee" className="block py-2" style={tint("tl")}>
            <Logo variant="line" className="h-auto w-[clamp(9.5rem,16vw,15rem)]" stripe="var(--accent)" />
          </a>
          <p data-address className="ml-auto mr-6 hidden text-base font-semibold md:block min-[1440px]:text-lg min-[1536px]:text-[1.2rem]" style={tint("tr")}>182 CCA-1, DHA Phase 6, Lahore. Open 9 AM - 3 AM</p>
          <button aria-pressed={sound} onClick={() => { set({ sound: !sound }); setIdle(!sound); }} className="label flex min-h-11 items-center gap-2.5 text-sm min-[1440px]:text-base min-[1536px]:text-[1.08rem]" style={tint("tr")}>
            <span className="flex h-4 items-end gap-[3px]" aria-hidden>
              {[0.45, 1, 0.65, 0.85].map((h, i) => <i key={i} className="block w-[3px] origin-bottom -skew-x-[20deg] bg-current transition-transform duration-300" style={{ height: "100%", transform: `scaleY(${sound ? h : 0.18})` }} />)}
            </span>
            Sound {sound ? "on" : "off"}
          </button>
        </header>

        <div aria-hidden className={`label pointer-events-none absolute bottom-[6.6rem] right-[clamp(1.25rem,3vw,3rem)] flex items-center gap-2 text-sm transition-opacity duration-500 lg:bottom-[clamp(1.25rem,3vw,2.5rem)] lg:left-1/2 lg:right-auto lg:h-11 lg:-translate-x-1/2 ${hint && revealed ? "opacity-100" : "opacity-0"}`} style={tint("br")}>
          Scroll <svg viewBox="0 0 20 20" className="scroll-cue size-5" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M4 7l6 6 6-6" /></svg>
        </div>
        </div>
      </div>
    </section>
  );
}
