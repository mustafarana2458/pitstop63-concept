"use client";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { DRINKS, LAST, type Drink } from "@/lib/drinks";
import { lines, useOrder } from "@/lib/order";
import { rig, useStore } from "@/lib/store";
import { FullMenu } from "./FullMenu";

const label = (d: Drink) => d.name.join(" ");
const src = (id: string) => `/menu/${id}.webp`;

/** Sends a copy of the cup from its card into the tray, then counts it. */
function flyToTray(id: string, from: Element) {
  const add = () => useOrder.getState().change(id, 1), tray = document.querySelector("[data-tray-cup]");
  if (!tray || useStore.getState().reduced) return add();
  const a = from.getBoundingClientRect(), b = tray.getBoundingClientRect(), h = Math.min(a.height * 1.14, innerHeight * 0.6), w = h * 0.75;
  const img = new Image(); img.src = src(id); img.alt = "";
  Object.assign(img.style, { position: "fixed", left: "0", top: "0", width: `${w}px`, height: `${h}px`, zIndex: "40", pointerEvents: "none", willChange: "transform" });
  document.body.append(img);
  const x0 = a.left + a.width / 2 - w / 2, y0 = a.bottom - h, x1 = b.left + b.width / 2 - w / 2, y1 = b.top + b.height / 2 - h / 2;
  gsap.timeline({ onComplete: () => { img.remove(); add(); gsap.fromTo(tray, { scale: 1.35, rotate: -8 }, { scale: 1, rotate: 0, duration: 0.5, ease: "back.out(3)" }); } })
    .set(img, { x: x0, y: y0 })
    .to(img, { x: x1, duration: 0.72, ease: "power1.in" }, 0)
    .to(img, { y: Math.min(y0, y1) - h * 0.22, rotate: -10, duration: 0.26, ease: "power2.out" }, 0)
    .to(img, { y: y1, rotate: 24, scale: 0.16, duration: 0.46, ease: "power2.in" }, 0.26);
}

function Card({ d, feature = false }: { d: Drink; feature?: boolean }) {
  const cup = useRef<HTMLDivElement>(null);
  return (
    <article data-card={d.id} className={`flex min-w-0 flex-col ${feature ? "col-span-2 h-[calc(var(--h)-10.5rem)] p-5 lg:col-span-1 lg:row-span-2 lg:h-auto lg:px-7 lg:py-[clamp(1rem,2.6svh,1.75rem)]" : "p-3 sm:p-4 xl:[@media(min-height:760px)]:p-5"}`} style={{ background: d.bg, color: d.ink }}>
      <p className="label text-sm">Winter Menu</p>
      <h3 className={`wide mt-1 uppercase leading-[.98] ${feature ? "max-w-[11em] text-[clamp(1.35rem,2.1vw,2.2rem)]" : "text-[clamp(.95rem,1.35vw,1.35rem)]"}`}>{label(d)}</h3>
      <div ref={cup} data-slot={feature || undefined} className={`relative min-h-0 flex-1 ${feature ? "my-3" : "my-2 min-h-[9.5rem] lg:my-1 lg:min-h-[5rem]"}`}>
        {/* The feature card stays empty: the live cup lands here. */}
        {!feature && <img src={src(d.id)} alt="" width={600} height={800} loading="lazy" decoding="async" className="absolute inset-x-0 top-0 h-[calc(100%+1.25rem)] w-full object-contain" />}
      </div>
      <div className="flex items-center justify-between gap-1">
        <span className={`tag label bg-cream py-1.5 text-roast ${feature ? "px-5 text-base" : "px-3 text-[.85rem] sm:px-5 sm:text-base"}`}>Rs.{d.price}</span>
        <button onClick={() => flyToTray(d.id, cup.current!)} aria-label={`Add ${label(d)} to the order`} className={`label min-h-11 bg-roast text-base text-cream outline-offset-2 transition-colors hover:bg-ink active:bg-night ${feature ? "px-4" : "px-2 sm:px-4"}`} style={d.bg === "#4b2e2a" ? { background: "#fdf2e3", color: "#2a1714" } : undefined}>Add</button>
      </div>
    </article>
  );
}

function Tray() {
  const { items, change } = useOrder(), [open, setOpen] = useState(false), list = lines(items);
  const count = list.reduce((n, l) => n + l.n, 0), total = list.reduce((n, l) => n + l.n * l.drink.price, 0);
  return (
    <aside aria-label="Pit Crew Order" className="sticky bottom-0 z-30 bg-roast text-cream">
      {open && (
        <div id="tray-list" data-lenis-prevent className="max-h-[55svh] overflow-y-auto overscroll-contain px-[clamp(1.25rem,3vw,3rem)] pt-4">
          {list.length === 0 && <p className="py-3 text-lg">The tray is empty. Add a drink from the menu.</p>}
          <ul>
            {list.map(({ drink: d, n }) => (
              <li key={d.id} className="flex items-center gap-3 border-b border-cream/20 py-2">
                <img src={src(d.id)} alt="" width={36} height={48} className="h-12 w-9 object-contain" />
                <span className="min-w-0 flex-1 text-base font-semibold leading-tight md:text-lg">{label(d)}</span>
                <button onClick={() => change(d.id, -1)} aria-label={`Remove one ${label(d)}`} className="grid size-11 place-items-center text-2xl">-</button>
                <span className="label w-5 text-center">{n}</span>
                <button onClick={() => change(d.id, 1)} aria-label={`Add one more ${label(d)}`} className="grid size-11 place-items-center text-2xl">+</button>
                <span className="label hidden w-24 text-right sm:block">Rs.{n * d.price}</span>
              </li>
            ))}
          </ul>
          <p className="py-3 text-base text-cream/80">This is a demo. Nothing is ordered or paid for here.</p>
        </div>
      )}
      <div className="flex h-[4.5rem] items-center gap-3 px-[clamp(1.25rem,3vw,3rem)] md:gap-5">
        <span className="relative grid h-12 w-10 shrink-0 place-items-center" data-tray-cup aria-hidden>
          <svg viewBox="0 0 24 30" className="h-10" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M3 6h18M5 6l2.4 21h9.2L19 6" /></svg>
          <span className="label absolute inset-x-0 top-[1.05rem] text-center text-sm">{count}</span>
        </span>
        <p className="wide min-w-0 flex-1 text-[clamp(.85rem,1.6vw,1.4rem)] uppercase leading-tight">Pit Crew Order</p>
        <p className="label text-lg md:text-2xl" aria-live="polite"><span className="sr-only">{count} in the tray, total </span>Rs.{total}</p>
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="tray-list" className="label min-h-11 bg-cream px-4 text-base text-roast">{open ? "Hide" : "View"}</button>
      </div>
    </aside>
  );
}

export function Menu() {
  const root = useRef<HTMLElement>(null), set = useStore((s) => s.set);
  /* Tells the 3D scene where the empty slot is, measured from the top of the menu. */
  useEffect(() => {
    const el = root.current!, slot = el.querySelector("[data-slot]")!;
    const measure = () => {
      const m = el.getBoundingClientRect(), r = slot.getBoundingClientRect();
      rig.slot = { x: r.left - m.left + r.width / 2, y: r.bottom - m.top - r.height * 0.05, h: Math.min(r.height * (innerWidth < 768 ? 0.86 : 0.76), r.width * 1.2) }; // room for the straw
    };
    const ro = new ResizeObserver(measure);
    ro.observe(slot); ro.observe(el); measure();
    void document.fonts.ready.then(measure);
    return () => ro.disconnect();
  }, []);

  return (
    <div id="menu" data-menu className="relative mt-[calc(var(--h)*-1)]">
    <section ref={root} aria-labelledby="menu-title" className="relative z-[5] bg-cream text-ink">
      <div aria-hidden className="checker absolute inset-x-0 bottom-full h-[clamp(1.5rem,3vw,2.75rem)]" />
      <div className="px-[clamp(1.25rem,3vw,3rem)] pb-[clamp(1.25rem,3vw,3rem)]">
        <div className="flex h-24 items-center justify-between gap-4 lg:h-[clamp(4.5rem,12svh,7rem)]">
          <h2 id="menu-title" className="wide text-[clamp(1.55rem,4.4vw,4.2rem)] uppercase leading-[.95]">Winter Menu</h2>
          <button onClick={() => set({ panel: true })} aria-haspopup="dialog" className="tag label min-h-11 shrink-0 bg-roast px-6 text-base text-cream transition-colors hover:bg-ink md:px-8 md:text-lg">Full Menu</button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:min-h-[calc(var(--h)-clamp(4.5rem,12svh,7rem)-6rem)] lg:grid-cols-[1.35fr_1fr_1fr_1fr] lg:grid-rows-2">
          <Card d={DRINKS[LAST]} feature />
          {DRINKS.slice(0, LAST).map((d) => <Card key={d.id} d={d} />)}
          <article data-card="toast" className="flex min-w-0 flex-col bg-taupe p-3 sm:p-4 xl:[@media(min-height:760px)]:p-5">
            <p className="label text-sm">Food</p>
            <h3 className="wide mt-1 text-[clamp(.95rem,1.35vw,1.35rem)] uppercase leading-[.98]">Lotus French Toast</h3>
            <div className="relative my-2 min-h-[9.5rem] flex-1 lg:my-1 lg:min-h-[5rem]"><img src={src("toast")} alt="" width={800} height={600} loading="lazy" decoding="async" className="absolute inset-0 size-full object-contain" /></div>
          </article>
        </div>
        <p className="pt-10 text-base">Unofficial concept by Mustafa Rana</p>
      </div>
    </section>
    {/* Outside the section, so an open tray sits above the live cup */}
    <Tray />
    <FullMenu />
    </div>
  );
}
