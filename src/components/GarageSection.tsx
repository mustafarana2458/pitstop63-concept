"use client";
import dynamic from "next/dynamic";
import { END } from "@/lib/lap";
import { resting } from "@/lib/quiet";
import { scrolled } from "@/lib/scroller";
import { inView } from "@/lib/session";
import { rig, useStore } from "@/lib/store";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";

const Garage = dynamic(() => import("@/three/Garage"), { ssr: false });

/** If the car cannot load, the section stays a dark room with its heading. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: Error) { console.error("The car could not be shown:", e.message); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function GarageSection() {
  const root = useRef<HTMLElement>(null), [near, setNear] = useState(false), [live, setLive] = useState(false), [mobile, setMobile] = useState(false);
  useEffect(() => {
    setMobile(matchMedia("(max-width: 767px), (pointer: coarse) and (max-width: 1024px)").matches);
    // From the coffee story on, each pause in scrolling is used: first the files, then the 3D, which prepares itself in small slices.
    // Someone who never pauses still gets it as soon as the cup has landed, as before.
    let files = 0, mounted = false;
    const get = () => { if (files) return; files = 1; void import("@/three/Garage").then((m) => m.loadCar()).then(() => { files = 2; }, () => { files = 2; }); };
    const mount = () => { if (mounted) return; mounted = true; clearInterval(timer); removeEventListener("scroll", start); setNear(true); };
    const start = () => {
      const top = root.current!.getBoundingClientRect().top; if (scrolled() < END - 0.02 || top > innerHeight * 2.5) return;
      if (!useStore.getState().revealed && !inView().car) return; // after a refresh, what is on screen goes first
      get(); mount();
    };
    const timer = window.setInterval(() => { if (!useStore.getState().revealed || document.hidden || rig.s < 5.5 || !resting()) return; get(); if (files === 2) mount(); }, 150);
    addEventListener("scroll", start, { passive: true });
    // Drawn from just before it appears until it has left
    let seen = false;
    const vis = () => setLive(seen && !document.hidden), draw = new IntersectionObserver(([e]) => { seen = e.isIntersecting; vis(); }, { rootMargin: "5% 0px 60%" });
    draw.observe(root.current!); document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(timer); draw.disconnect(); removeEventListener("scroll", start); document.removeEventListener("visibilitychange", vis); };
  }, []);
  return (
    <section ref={root} id="garage" aria-labelledby="garage-title" className="relative h-[calc(var(--h)*3.2)] bg-[#050302]">
      <div className="sticky top-0 h-[var(--h)] overflow-hidden">
        <div className="absolute inset-0" aria-hidden>{near && <Safe><Garage section={root} live={live} mobile={mobile} /></Safe>}</div>
        <h2 id="garage-title" className="garage-title wide absolute inset-x-[clamp(1.25rem,3vw,3rem)] bottom-[clamp(2rem,6svh,4rem)] uppercase leading-[.86] text-cream">Cars &amp; <span className="inline-block">Coffee</span></h2>
      </div>
    </section>
  );
}
