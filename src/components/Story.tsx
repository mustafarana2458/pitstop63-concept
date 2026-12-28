import type { ReactNode } from "react";
import { BRAKE, CHAPTERS, clamp01, FINISH, NIGHT, smooth, span, STORY } from "@/lib/lap";
import { DRINKS, LAST } from "@/lib/drinks";

/** Page colours after the hero. Each new one rises from the floor like liquid in a cup, between a and b. */
const FILLS = [
  { ...DRINKS[LAST], a: 0, b: 0 },
  { ...CHAPTERS[0], a: 5.32, b: 5.86 },
  { ...CHAPTERS[1], a: STORY + 0.16, b: STORY + 0.84 },
  { ...CHAPTERS[2], a: STORY + 1.14, b: STORY + 1.86 },
  { ...CHAPTERS[3], a: STORY + 2.12, b: STORY + 2.84 },
  { ...NIGHT, a: FINISH + 0.16, b: FINISH + 0.8 },
];

function Roll({ items }: { items: ReactNode[] }) {
  return <span data-chapter className="grid overflow-hidden pt-[.06em]">{items.map((x, i) => <span key={i} className="[grid-area:1/1]" style={{ visibility: "hidden", color: CHAPTERS[i].ink }}>{x}</span>)}</span>;
}

/** Sits behind the cup. */
export function StoryWords() {
  return (
    <div aria-hidden>
      <div className="absolute inset-x-[clamp(1.25rem,3vw,3rem)] top-[10svh] side:top-1/2 side:w-[54vw] side:-translate-y-1/2">
        <div className="story-word wide uppercase leading-[.95]"><Roll items={CHAPTERS.map((c) => c.word)} /></div>
        <div className="mt-4 hidden text-[clamp(1.25rem,1.9vw,2rem)] font-semibold leading-snug side:block"><Roll items={CHAPTERS.map((c) => c.line)} /></div>
      </div>
      <div className="absolute inset-x-[clamp(1.25rem,3vw,3rem)] bottom-[13svh] text-[1.35rem] font-semibold leading-snug side:hidden"><Roll items={CHAPTERS.map((c) => c.line)} /></div>
      <div data-brake className="story-brake wide invisible absolute inset-x-0 uppercase leading-[1.02] text-cream">
        <div>Brake for</div><div>the brew</div>
      </div>
    </div>
  );
}

/** Four stripes that fill as the cup does. */
export function StoryBars() {
  return (
    <div data-bars aria-hidden className="invisible absolute bottom-[clamp(1.5rem,3vw,3rem)] right-[clamp(1.25rem,3vw,3rem)] flex gap-2" style={{ color: "var(--ink-tr)" }}>
      {CHAPTERS.map((c) => <span key={c.word} className="relative block h-6 w-10 -skew-x-[37deg] overflow-hidden"><i className="absolute inset-0 bg-current opacity-30" /><i data-fill className="absolute inset-0 origin-left bg-current" /></span>)}
    </div>
  );
}

/** Returns a painter for everything in the page (not the 3D) after the hero. */
export function storyPainter(R: HTMLElement, mix: (a: string, b: string, t: number) => string) {
  const one = (q: string) => R.querySelector<HTMLElement>(q)!;
  const base = one("[data-base]"), rise = one("[data-rise]"), brake = one("[data-brake]"), bars = one("[data-bars]"), header = one("[data-header]"), address = one("[data-address]");
  const back = one("[data-hero-back]"), front = one("[data-hero-front]");
  const groups = [...R.querySelectorAll<HTMLElement>("[data-chapter]")].map((g) => [...g.children] as HTMLElement[]);
  const fills = [...bars.querySelectorAll<HTMLElement>("[data-fill]")];
  const show = (el: HTMLElement, on: boolean) => { el.style.visibility = on ? "visible" : "hidden"; };

  let idle = false;
  return (s: number, W: number, H: number) => {
    if (s <= LAST && idle) return; // costs nothing while the hero is on
    idle = s <= LAST;
    // Hero pieces drive off
    const out = span(s, 5.1, 5.5);
    back.style.transform = out ? `translate3d(0,${(-H * 0.5 * out).toFixed(1)}px,0)` : "";
    front.style.transform = out ? `translate3d(0,${(H * 0.46 * out).toFixed(1)}px,0)` : "";
    back.style.visibility = front.style.visibility = out >= 1 ? "hidden" : "";

    const story = s > LAST;
    if (story) {
      let k = 0;
      while (k < FILLS.length - 1 && s >= FILLS[k + 1].a) k++;
      const now = FILLS[k], was = FILLS[Math.max(0, k - 1)], e = k ? smooth((s - now.a) / (now.b - now.a)) : 1;
      base.style.backgroundColor = e >= 1 ? now.bg : was.bg;
      show(rise, e > 0 && e < 1);
      const tilt = W * 0.075, top = H * 1.2 + tilt; // the surface leans like a drink in a corner
      rise.style.willChange = e > 0 && e < 1 ? "transform" : "";
      rise.style.backgroundColor = now.bg;
      rise.style.transform = `translate3d(0,${(top - (top + tilt * 1.2) * e).toFixed(1)}px,0) skewY(-7deg)`;
      const t = clamp01((e - 0.8) / 0.12), ink = mix(was.ink, now.ink, t), stripe = (c: string) => (c === NIGHT.ink ? "#d98a4a" : "#4b2e2a");
      R.style.setProperty("--ink-tl", ink); R.style.setProperty("--ink-tr", ink);
      R.style.setProperty("--accent", mix(stripe(was.ink), stripe(now.ink), t));
    } else show(rise, false);

    const q = Math.min(4, Math.max(-1, s - STORY)), i = Math.floor(q);
    groups.forEach((g) => {
      const p = i + smooth((q - i - 0.16) / 0.68);
      g.forEach((el, n) => { const o = (n - p) * 2, on = story && Math.abs(o) < 0.999; show(el, on); if (on) el.style.transform = `translate3d(0,${(o * 106).toFixed(2)}%,0)`; });
    });
    show(bars, s > 5.5 && s < FINISH + 0.4);
    bars.style.opacity = (span(s, 5.5, 5.8) * (1 - span(s, FINISH + 0.1, FINISH + 0.4))).toFixed(2);
    fills.forEach((f, n) => { f.style.transform = `scaleX(${clamp01(s - STORY - n + 1).toFixed(3)})`; });

    const b = span(s, BRAKE - 1.1, BRAKE - 0.5);
    show(brake, b > 0 && s < BRAKE + 0.99);
    [...brake.children].forEach((el, n) => { (el as HTMLElement).style.transform = `translate3d(${((n ? 1 : -1) * (1 - b) * W * 0.9).toFixed(1)}px,0,0) skewX(${((1 - b) * -30).toFixed(1)}deg)`; });

    address.style.opacity = out ? (1 - out).toFixed(2) : ""; // the pours come down through this spot
    address.style.visibility = out >= 1 ? "hidden" : "";
    const gone = span(s, BRAKE + 0.05, BRAKE + 0.4); // clears the way for the menu heading
    header.style.opacity = gone ? (1 - gone).toFixed(2) : "";
    header.style.visibility = gone >= 1 ? "hidden" : "";
  };
}
