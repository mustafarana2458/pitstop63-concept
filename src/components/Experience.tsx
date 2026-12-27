"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { track, watchSettle } from "@/lib/scroller";
import { useStore } from "@/lib/store";
import { Hero } from "./Hero";
import { Loader } from "./Loader";
import { Logo } from "./Logo";

const Scene = dynamic(() => import("@/three/Scene"), { ssr: false });

/** Owns smooth scrolling and the intro. */
export function Experience() {
  const [mobile, setMobile] = useState<boolean | null>(null);
  const revealed = useStore((s) => s.revealed);

  useEffect(() => {
    setMobile(matchMedia("(max-width: 767px), (pointer: coarse) and (max-width: 1024px)").matches);
    history.scrollRestoration = "manual"; // always start on the grid
    window.scrollTo(0, 0);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = (track.lenis = new Lenis({ lerp: 0.11 }));
    lenis.stop(); // held until the flag drops
    const tick = (t: number) => lenis.raf(t * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const unwatch = watchSettle();
    return () => { unwatch(); gsap.ticker.remove(tick); lenis.destroy(); track.lenis = null; };
  }, []);
  useEffect(() => { if (revealed) track.lenis?.start(); }, [revealed]);

  return (
    <main>
      <Hero scene={mobile === null ? null : <Scene mobile={mobile} />} />
      {/* Temporary: gives the pin something to release into until the story section is approved. */}
      <section className="flex min-h-[70svh] flex-col justify-end gap-6 bg-night px-[clamp(1.25rem,3vw,3rem)] py-[clamp(1.5rem,3vw,3rem)]">
        <Logo className="h-auto w-[clamp(10rem,22vw,20rem)]" stripe="#b5a58e" />
        <p className="text-base text-cream/80">Unofficial concept by Mustafa Rana</p>
      </section>
      <Loader />
    </main>
  );
}
