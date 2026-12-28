"use client";
import { useEffect, useRef, useState } from "react";
import { statusAt } from "@/lib/hours";

const MAPS = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent("PitStop 63, 182 CCA-1, DHA Phase 6, Lahore, Pakistan")}`;

/** The start lights again: all red when closed, all green when open. */
function Status() {
  const [now, setNow] = useState<ReturnType<typeof statusAt> | null>(null);
  useEffect(() => {
    const tick = () => setNow((old) => { const s = statusAt(new Date()); return old && old.open === s.open && old.time === s.time ? old : s; });
    tick(); const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div data-status={now ? (now.open ? "open" : "closed") : "loading"} className="flex min-h-[4.5rem] flex-wrap items-center gap-x-6 gap-y-3">
      <span aria-hidden className="flex gap-2 rounded-xl bg-night p-2.5">{[0, 1, 2, 3, 4].map((i) => <i key={i} className="signal block size-6 rounded-full md:size-7" data-now={now ? (now.open ? "go" : "stop") : "off"} style={{ transitionDelay: `${i * 90}ms` }} />)}</span>
      {now && <p className="text-lg leading-snug md:text-xl"><strong className="wide block text-2xl uppercase md:text-3xl" role="status">{now.open ? "Open now" : "Closed now"}</strong>{now.next}. It is {now.time} in Lahore.</p>}
    </div>
  );
}

/** The second car, already hanging and waiting. Two pictures made from the garage's 3D model (scripts/render-white-car.mjs): its lights come on when you get there. */
function NextCar() {
  const box = useRef<HTMLDivElement>(null), [on, setOn] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOn(e.intersectionRatio >= 0.6), { threshold: 0.6 });
    io.observe(box.current!); return () => io.disconnect();
  }, []);
  const img = (name: string, more: object) => <img src={`/car/white-${name}.webp`} srcSet={`/car/white-${name}-small.webp 760w, /car/white-${name}.webp 1400w`} sizes="(min-width: 768px) 37vw, 92vw" width={1400} height={817} loading="lazy" decoding="async" {...more} />;
  return (
    <div ref={box} className="next-car relative aspect-[12/7] overflow-hidden bg-night" data-on={on}>
      {img("off", { alt: "", className: "absolute inset-0 size-full object-cover" })}
      {img("on", { alt: "White sports car with a black hood, black roof and large rear wing, hanging from cables under warm strip lights", className: "next-car-lit absolute inset-0 size-full object-cover" })}
    </div>
  );
}

export function Visit() {
  return (
    <section id="visit" aria-labelledby="visit-title" className="relative bg-taupe px-[clamp(1.25rem,3vw,3rem)] py-[clamp(3.5rem,9vw,8rem)] text-ink">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-7">
        <h2 id="visit-title" className="wide text-[clamp(1.55rem,4.4vw,4.2rem)] uppercase leading-[.95]">Pull in</h2>
        <Status />
      </div>
      <p className="visit-hours wide mt-[clamp(1.5rem,4vw,3.5rem)] whitespace-nowrap uppercase leading-[.84]"><span>9 AM</span> <span>- 3 AM</span></p>
      <div className="mt-[clamp(2rem,5vw,4.5rem)] grid gap-3 md:grid-cols-[1.6fr_1fr]">
        <div className="@container flex flex-col justify-between gap-9 bg-roast p-6 text-cream md:p-9">
          <address className="wide text-[clamp(1.75rem,3.5vw,3.4rem)] uppercase not-italic leading-[1.02]">182 CCA-1,<br />DHA Phase 6,<br />Lahore</address>
          <p className="wide text-[12.4cqi] uppercase leading-[.92] md:whitespace-nowrap md:text-[8.4cqi]"><span className="max-md:block">Open</span> <span className="whitespace-nowrap">9 AM - 3 AM</span></p>
          <a href={MAPS} target="_blank" rel="noreferrer" className="tag label inline-flex min-h-14 items-center self-start bg-cream px-9 text-lg text-roast transition-colors hover:bg-white">Get directions</a>
        </div>
        <div className="flex flex-col">
          <NextCar />
          <div className="soon flex flex-1 flex-col justify-end gap-2 p-6 md:p-9">
            <p className="label text-lg">Coming soon</p>
            <p className="wide text-[clamp(1.5rem,3.1vw,3rem)] uppercase leading-[1.02]">Lake City</p>
          </div>
        </div>
      </div>
    </section>
  );
}
