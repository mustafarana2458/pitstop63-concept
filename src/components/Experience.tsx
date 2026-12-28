"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { track, watchSettle } from "@/lib/scroller";
import { useStore } from "@/lib/store";
import { Footer } from "./Footer";
import { GarageSection } from "./GarageSection";
import { Hero } from "./Hero";
import { Loader } from "./Loader";
import { Menu } from "./Menu";
import { Visit } from "./Visit";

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
    <main className="[--h:max(100svh,34rem)]">
      <Hero scene={mobile === null ? null : <Scene mobile={mobile} />} />
      <Menu />
      <GarageSection />
      <Visit />
      <Footer />
      <Loader />
    </main>
  );
}
