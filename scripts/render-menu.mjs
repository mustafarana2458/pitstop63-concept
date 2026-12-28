// Renders the menu card pictures from the site's own 3D models into public/menu/*.webp.
// Adds a temporary page, photographs it on a dev server, then removes the page. Usage: node scripts/render-menu.mjs [ids, separated by commas] [url of a dev server that is already running]
import { chromium } from "playwright-core";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
const DIR = "src/app/render", PORT = 3066, given = process.argv[3], url = given ?? `http://localhost:${PORT}`;
mkdirSync(DIR, { recursive: true }); mkdirSync("public/menu", { recursive: true }); mkdirSync("shots/raw", { recursive: true });
writeFileSync(`${DIR}/page.tsx`, `"use client";
import dynamic from "next/dynamic";
export default dynamic(() => import("./View"), { ssr: false });
`);
writeFileSync(`${DIR}/View.tsx`, `"use client";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DRINKS } from "@/lib/drinks";
import { Cup } from "@/three/Cup";
import { Lights } from "@/three/Scene";
import * as geo from "@/three/geometry";
import { biscuitTextures, hash, noise, shadowTexture } from "@/three/textures";
const id = new URLSearchParams(location.search).get("id")!, toast = id === "toast";
function Aim() { const { camera } = useThree(); useEffect(() => { const c = camera as THREE.PerspectiveCamera; c.position.set(0, toast ? 4.6 : 1.95, 11.2); c.zoom = toast ? 2.05 : 1.55; c.lookAt(0, toast ? 0.98 : 1.42, 0); c.updateProjectionMatrix(); }, [camera]); return null; }
function crumbTexture() {
  const n = 256, cv = document.createElement("canvas"); cv.width = cv.height = n; const g = cv.getContext("2d")!, img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0, v = noise(x * 0.035, y * 0.035, 1) * 0.6 + noise(x * 0.11, y * 0.11, 4) * 0.4, k = 0.72 + v * 0.42 + (hash(x, y, 3) - 0.5) * 0.1; img.data.set([228 * k, 216 * k, 200 * k, 255], i * 4); }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function Toast() {
  const a = useMemo(() => {
    const cream = geo.whippedCream(1); cream.translate(0, -geo.HOT.h, 0);
    const slab = new RoundedBoxGeometry(2.05, 0.42, 1.7, 10, 0.16), p = slab.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (noise(p.getX(i) * 3 + 4, 2, p.getZ(i) * 3) - 0.5) * 0.07);
    slab.computeVertexNormals();
    // Even crumb on every face, toasted on top and pale through the cut sides
    const uv = slab.attributes.uv, nn = slab.attributes.normal, col: number[] = [], c = new THREE.Color(), pale = new THREE.Color("#f3cf94"), crust = new THREE.Color("#b8692c");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), flat = Math.abs(nn.getY(i));
      if (flat > 0.6) uv.setXY(i, x * 0.42, z * 0.42); else uv.setXY(i, (x - z) * 0.42, y * 0.42);
      c.copy(pale).lerp(crust, Math.min(1, Math.max(flat, (Math.abs(y) / 0.2) ** 3))); col.push(c.r, c.g, c.b);
    }
    slab.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const pool = new THREE.SphereGeometry(1, 48, 20), pp = pool.attributes.position;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i), w = 0.8 + 0.34 * noise(Math.atan2(z, x) * 1.6 + 9, 3, 1); pp.setXYZ(i, x * w, pp.getY(i) * 0.05, z * w); }
    pool.computeVertexNormals();
    return { cream, slab, pool, map: crumbTexture(), b: biscuitTextures(), biscuit: geo.biscuit(1), nuts: [1, 2, 3].map((k) => geo.nutShard(3 + k * 1.37, "#c9813f", "#96521f")) };
  }, []);
  const bread = <meshStandardMaterial vertexColors map={a.map} bumpMap={a.map} bumpScale={2} roughness={0.8} />;
  const sauce = <meshPhysicalMaterial color="#a8530f" roughness={0.12} clearcoat={1} />;
  const drips = [[-0.62, 0.8, 0.2, 0.1], [-0.36, 0.81, 0.34, 0.085], [0.12, 0.81, 0.16, 0.12], [0.5, 0.8, 0.28, 0.09]];
  return <group rotation-y={-0.42}>
    <mesh geometry={a.slab} position={[0, 0.2, 0]}>{bread}</mesh>
    <mesh geometry={a.pool} position={[0.03, 0.41, 0.03]} scale={[1.02, 1, 0.86]}>{sauce}</mesh>
    <mesh geometry={a.slab} position={[0.05, 0.62, -0.03]} rotation-y={0.13}>{bread}</mesh>
    <mesh geometry={a.pool} position={[0.04, 0.83, 0]} scale={[0.98, 1.2, 0.84]}>{sauce}</mesh>
    {drips.map(([x, z, l, w], i) => <mesh key={i} position={[x + 0.08, 0.76 - l / 2, z + 0.0]} scale={[1, 1, 0.42]}><capsuleGeometry args={[w, l, 8, 18]} />{sauce}</mesh>)}
    <mesh geometry={a.cream} position={[0, 0.88, 0]} scale={[0.92, 0.95, 0.82]}><meshStandardMaterial color="#fdf4e6" roughness={0.4} side={THREE.DoubleSide} /></mesh>
    <mesh geometry={a.biscuit} position={[-0.3, 1.36, -0.05]} rotation={[-0.3, 0.42, 0.5]} scale={1.15}><meshStandardMaterial map={a.b.map} bumpMap={a.b.bump} bumpScale={5} roughness={0.8} side={THREE.DoubleSide} /></mesh>
    {Array.from({ length: 34 }, (_, i) => { const x = (hash(i, 1, 7) - 0.5) * 1.66, z = (hash(i, 2, 7) - 0.5) * 1.3; return Math.hypot(x / 0.75, z / 0.66) < 1 ? null : <mesh key={i} geometry={a.nuts[i % 3]} position={[x + 0.05, 0.865, z]} rotation={[i, i * 2, 0]} scale={0.03 + hash(i, 3, 7) * 0.035}><meshStandardMaterial vertexColors roughness={0.6} /></mesh>; })}
  </group>;
}
export default function View() {
  const shadow = useMemo(() => shadowTexture(), []);
  return <div style={{ position: "fixed", inset: 0 }}><style>{"html,body{background:transparent!important}"}</style>
    <Canvas dpr={2} camera={{ fov: 27, near: 1, far: 40 }} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}>
      <Aim /><Lights resolution={256} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.012} scale={toast ? [3.5, 2.9, 1] : 2.35}><planeGeometry /><meshBasicMaterial map={shadow} transparent depthWrite={false} /></mesh>
      <Suspense fallback={null}>{toast ? <Toast /> : <Cup drink={DRINKS.find((d) => d.id === id)!} q={1} />}</Suspense>
    </Canvas></div>;
}
`);
const dev = given ? null : spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", String(PORT)], { stdio: "ignore" });
let b;
try {
  for (let i = 0; ; i++) { try { await fetch(`${url}/render?id=toast`); break; } catch { if (i > 60) throw new Error("dev server did not start"); await new Promise((r) => setTimeout(r, 500)); } }
  b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
  const ids = process.argv[2] ? process.argv[2].split(",") : ["sea-salt-vanilla-latte", "cold-foam-americano", "peanut-butter-hot-chocolate", "biscoff-hot-chocolate", "pistachio-white-chocolate", "salted-caramel-latte", "toast"];
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message));
  for (const id of ids) {
    await p.setViewportSize(id === "toast" ? { width: 800, height: 600 } : { width: 600, height: 800 });
    await p.goto(`${url}/render?id=${id}`); await p.waitForTimeout(3200);
    await p.screenshot({ path: `shots/raw/${id}.png`, omitBackground: true });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `shots/raw/${id}.png`, "-c:v", "libwebp", "-quality", "84", `public/menu/${id}.webp`]);
  }
} finally { await b?.close(); if (dev) spawn("taskkill", ["/PID", String(dev.pid), "/T", "/F"], { stdio: "ignore" }); rmSync(DIR, { recursive: true, force: true }); }
