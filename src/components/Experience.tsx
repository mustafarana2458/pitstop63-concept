"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { track, watchSettle } from "@/lib/scroller";
import { inView, isShort, restorePlace, savePlace } from "@/lib/session";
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
  const [mobile, setMobile] = useState<boolean | null>(null), [held, setHeld] = useState(false);
  const revealed = useStore((s) => s.revealed);

  useEffect(() => {
    setMobile(matchMedia("(max-width: 767px), (pointer: coarse) and (max-width: 1024px)").matches);
    history.scrollRestoration = "manual"; // a first visit starts on the grid, a refresh goes back to where it was
    addEventListener("pagehide", savePlace);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { restorePlace(); return () => removeEventListener("pagehide", savePlace); }
    const lenis = (track.lenis = new Lenis({ lerp: 0.11 }));
    lenis.stop(); // held until the flag drops
    restorePlace();
    const tick = (t: number) => lenis.raf(t * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const unwatch = watchSettle();
    return () => { removeEventListener("pagehide", savePlace); unwatch(); gsap.ticker.remove(tick); lenis.destroy(); track.lenis = null; };
  }, []);
  // Refreshed inside the garage: the car is prepared first, the cups after it
  useEffect(() => {
    if (!isShort() || !inView().car) return;
    setHeld(true);
    return useStore.subscribe((s) => { if (s.garageReady && s.revealed) setHeld(false); });
  }, []);
  useEffect(() => { if (revealed) track.lenis?.start(); }, [revealed]);

  return (
    <main className="[--h:max(100svh,34rem)]">
      <Hero scene={mobile === null || held ? null : <Scene mobile={mobile} />} />
      <Menu />
      <GarageSection />
      <Visit />
      <Footer />
      <Loader />
    </main>
  );
}
