"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MENU } from "@/lib/menu";
import { track } from "@/lib/scroller";
import { useStore } from "@/lib/store";

/** The printed main menu as a plain panel. No 3D runs while it is open. */
export function FullMenu() {
  const open = useStore((s) => s.panel), set = useStore((s) => s.set), box = useRef<HTMLDialogElement>(null), tabs = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0), cat = MENU[at];
  useEffect(() => {
    if (open) { box.current!.showModal(); track.lenis?.stop(); } else if (box.current!.open) box.current!.close();
    return () => { if (open) track.lenis?.start(); };
  }, [open]);
  /* A short list cannot scroll, and the wheel would then move the page behind it. */
  useEffect(() => {
    const el = box.current!, wheel = (e: WheelEvent) => {
      const l = list.current!, inside = l.contains(e.target as Node), room = e.deltaY > 0 ? l.scrollHeight - l.clientHeight - l.scrollTop : l.scrollTop;
      if (!inside || room < 1) e.preventDefault();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const pick = (i: number) => { setAt(i); if (list.current) list.current.scrollTop = 0; };
  const onKey = (e: KeyboardEvent) => {
    const n = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: MENU.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault(); const i = (n + MENU.length) % MENU.length; pick(i);
    (tabs.current!.children[i] as HTMLElement).focus();
  };
  return (
    <dialog ref={box} data-menu data-lenis-prevent aria-labelledby="full-menu" onClose={() => set({ panel: false })} onClick={(e) => { if (e.target === box.current) set({ panel: false }); }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-[44rem] overscroll-contain bg-cream text-ink backdrop:bg-night/70">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-4 px-5 pt-5 md:px-9 md:pt-8">
          <h2 id="full-menu" className="wide text-[clamp(1.9rem,5vw,3rem)] uppercase leading-none">Full Menu</h2>
          <button onClick={() => set({ panel: false })} className="label min-h-11 px-2 text-base underline decoration-2 underline-offset-4">Close</button>
        </div>
        <div ref={tabs} role="tablist" aria-label="Menu categories" onKeyDown={onKey} className="mt-5 flex flex-wrap gap-2 px-5 md:px-9">
          {MENU.map((c, i) => (
            <button key={c.name} role="tab" id={`tab-${i}`} aria-selected={i === at} aria-controls="menu-items" tabIndex={i === at ? 0 : -1} onClick={() => pick(i)}
              className={`tag label min-h-11 px-5 text-[.95rem] transition-colors ${i === at ? "bg-roast text-cream" : "bg-taupe/40 hover:bg-taupe/70"}`}>{c.name}</button>
          ))}
        </div>
        <div ref={list} id="menu-items" role="tabpanel" aria-labelledby={`tab-${at}`} tabIndex={0} className="mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-9">
          <table className="w-full border-collapse text-lg">
            <thead><tr className="border-b-2 border-roast text-left align-bottom">
              <th scope="col" className="wide py-3 text-xl uppercase">{cat.name}</th>
              {cat.cols.map((c) => <th key={c} scope="col" className="w-24 whitespace-pre-line py-3 text-right text-sm font-semibold md:w-32">{c}</th>)}
            </tr></thead>
            <tbody>
              {cat.items.map(([name, ...prices]) => (
                <tr key={name} className="border-b border-roast/20">
                  <th scope="row" className="py-3 pr-3 text-left font-semibold">{name}</th>
                  {prices.map((p, i) => <td key={i} className="label py-3 text-right">{p ?? <span className="sr-only">Not listed</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-5 text-base text-ink/75">Prices in PKR, from the main menu.</p>
        </div>
      </div>
    </dialog>
  );
}
