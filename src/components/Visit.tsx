"use client";
import { useEffect, useState } from "react";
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

export function Visit() {
  return (
    <section id="visit" aria-labelledby="visit-title" className="relative bg-taupe px-[clamp(1.25rem,3vw,3rem)] py-[clamp(3.5rem,9vw,8rem)] text-ink">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-7">
        <h2 id="visit-title" className="wide text-[clamp(1.55rem,4.4vw,4.2rem)] uppercase leading-[.95]">Pull in</h2>
        <Status />
      </div>
      <p className="visit-hours wide mt-[clamp(1.5rem,4vw,3.5rem)] whitespace-nowrap uppercase leading-[.84]"><span>9 AM</span> <span>- 3 AM</span></p>
      <div className="mt-[clamp(2rem,5vw,4.5rem)] grid gap-3 md:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col justify-between gap-10 bg-roast p-6 text-cream md:p-9">
          <address className="wide text-[clamp(1.5rem,3.1vw,3rem)] uppercase not-italic leading-[1.02]">182 CCA-1,<br />DHA Phase 6,<br />Lahore</address>
          <a href={MAPS} target="_blank" rel="noreferrer" className="tag label inline-flex min-h-14 items-center self-start bg-cream px-9 text-lg text-roast transition-colors hover:bg-white">Get directions</a>
        </div>
        <div className="soon flex min-h-56 flex-col justify-between gap-10 p-6 md:p-9">
          <p className="label text-lg">Coming soon</p>
          <p className="wide text-[clamp(1.5rem,3.1vw,3rem)] uppercase leading-[1.02]">Lake City</p>
        </div>
      </div>
    </section>
  );
}
