"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";
import { track } from "@/lib/scroller";
import { Logo } from "./Logo";

gsap.registerPlugin(ScrollTrigger);

export function Footer() {
  const root = useRef<HTMLElement>(null), mark = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The wordmark drives over the line and stops as the page ends
    const tw = gsap.fromTo(mark.current, { xPercent: -104, skewX: -16 }, { xPercent: 0, skewX: 0, ease: "power2.out", scrollTrigger: { trigger: root.current, start: "top 85%", end: "bottom bottom", scrub: 0.5 } });
    return () => { tw.scrollTrigger?.kill(); tw.kill(); };
  }, []);
  const restart = () => {
    track.goal = null;
    if (track.lenis) track.lenis.scrollTo(0, { duration: 3.2, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) }); // the lap, rewound
    else window.scrollTo(0, 0);
  };
  return (
    <footer ref={root} id="end" className="relative overflow-hidden bg-night text-cream">
      <div className="relative py-[clamp(4rem,11vw,10rem)]">
        <div aria-hidden className="finish absolute inset-y-0 left-[58%]" />
        <div ref={mark} className="footer-mark relative px-[3vw]"><Logo variant="line" className="h-auto w-full" stripe="#c4482a" /></div>
      </div>
      <div className="relative grid gap-8 px-[clamp(1.25rem,3vw,3rem)] pb-8 pt-[clamp(1.5rem,4vw,3.5rem)] md:grid-cols-[1fr_auto] md:items-end">
        <p className="wide max-w-[13em] text-[clamp(1.5rem,3.1vw,3rem)] uppercase leading-[1.02]">The original vision, rebrewed!</p>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <a href="https://www.instagram.com/pitstopcoffeee/" target="_blank" rel="noreferrer" className="label inline-flex min-h-12 items-center text-lg underline decoration-2 underline-offset-[6px] hover:decoration-4">@pitstopcoffeee</a>
          <button onClick={restart} className="tag label min-h-14 bg-cream px-8 text-lg text-roast transition-colors hover:bg-white">Back to the start</button>
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-x-8 gap-y-2 px-[clamp(1.25rem,3vw,3rem)] pb-8 text-base text-cream/75">
        <p>Unofficial concept by Mustafa Rana</p>
        <p>Car: <a className="underline underline-offset-2" href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noreferrer">Car Concept</a> by Eric Chadwick, Darmstadt Graphics Group, <a className="underline underline-offset-2" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, modified</p>
      </div>
    </footer>
  );
}
