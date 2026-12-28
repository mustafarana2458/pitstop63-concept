"use client";
import dynamic from "next/dynamic";
import { END } from "@/lib/lap";
import { scrolled } from "@/lib/scroller";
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
    // Files download about a screen and a half ahead. The 3D starts only once the cup has landed, so it never disturbs the landing.
    const start = () => { if (scrolled() < END - 0.02 || root.current!.getBoundingClientRect().top > innerHeight * 2.5) return; removeEventListener("scroll", start); setNear(true); };
    const load = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; load.disconnect(); void import("@/three/Garage"); void fetch("/car/car.glb").catch(() => {}); }, { rootMargin: "150% 0px" });
    addEventListener("scroll", start, { passive: true });
    // Drawn from just before it appears until it has left
    let seen = false;
    const vis = () => setLive(seen && !document.hidden), draw = new IntersectionObserver(([e]) => { seen = e.isIntersecting; vis(); }, { rootMargin: "5% 0px 60%" });
    load.observe(root.current!); draw.observe(root.current!); document.addEventListener("visibilitychange", vis);
    return () => { load.disconnect(); draw.disconnect(); removeEventListener("scroll", start); document.removeEventListener("visibilitychange", vis); };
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
