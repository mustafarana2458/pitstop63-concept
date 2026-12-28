"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

/** Hidden help for finding faults on a real phone: open the site with ?debug=1. */
export const DEBUG = typeof window !== "undefined" && new URLSearchParams(location.search).get("debug") === "1";

const parts: Record<string, string> = {};
let box: HTMLPreElement | null = null;
function show(name: string, text: string) {
  parts[name] = text;
  if (!box) {
    box = document.createElement("pre"); box.id = "debug"; box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 64px);z-index:9999;margin:0;padding:8px 10px;max-width:calc(100vw - 16px);white-space:pre-wrap;font:11px/1.4 monospace;color:#fff;background:rgba(0,0,0,.72);pointer-events:none";
    document.body.append(box);
  }
  box.textContent = Object.values(parts).join("\n\n");
}

/** Reports on the canvas it is placed in. Only ever mounted when DEBUG is on. */
export function Debug({ name, tier, values }: { name: string; tier: number; values: () => string }) {
  const gl = useThree((s) => s.gl), s = useRef({ n: 0, fps: 0, last: 0, faults: [] as string[] });
  useEffect(() => {
    gl.debug.checkShaderErrors = true;
    const c = gl.domElement, note = (t: string) => () => { s.current.faults.push(t); }, lost = note("context lost"), back = note("context restored");
    c.addEventListener("webglcontextlost", lost); c.addEventListener("webglcontextrestored", back);
    return () => { c.removeEventListener("webglcontextlost", lost); c.removeEventListener("webglcontextrestored", back); };
  }, [gl]);
  useFrame(({ size }) => {
    const c = s.current, now = performance.now(); c.n++; if (now - c.last < 300) return;
    const g = gl.getContext(), e = g.getError(), info = g.getExtension("WEBGL_debug_renderer_info");
    c.fps = (c.n * 1000) / (now - c.last); c.last = now; c.n = 0;
    if (e) c.faults.push("0x" + e.toString(16));
    show(name, [`${name.toUpperCase()}  quality ${tier}  ${c.fps.toFixed(0)} fps  ${gl.domElement.width}x${gl.domElement.height} (${size.width}x${size.height})`,
      `GPU ${g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER)}`, values(), `WebGL errors: ${c.faults.length ? `${c.faults.length}, last ${c.faults.slice(-3).join(", ")}` : "none"}`].join("\n"));
  }, 2); // after the picture is drawn
  return null;
}
