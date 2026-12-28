// Renders the white car for the Lake City card from the garage's own 3D model: public/car/white-{off,on}[-small].webp (lights off, lights on).
// Adds a temporary page, photographs it on a dev server, then removes the page. Usage: node scripts/render-white-car.mjs [url of a dev server that is already running]
import { chromium } from "playwright-core";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
const DIR = "src/app/render-car", PORT = 3066, given = process.argv[2], url = given ?? `http://localhost:${PORT}`;
mkdirSync(DIR, { recursive: true }); mkdirSync("shots/raw", { recursive: true });
writeFileSync(`${DIR}/page.tsx`, `"use client";
import dynamic from "next/dynamic";
export default dynamic(() => import("./View"), { ssr: false });
`);
writeFileSync(`${DIR}/View.tsx`, `"use client";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useMemo } from "react";
import * as THREE from "three";
import { HOOKS, L, lit, loadCar, paintCar, SEAT } from "@/three/Garage";
const on = new URLSearchParams(location.search).get("on") === "1" ? 1 : 0, car = loadCar();
L.tubes.value = [on, on, on, on, on]; L.lift.value = on * 0.3; L.strip.value = on;

/** White paint with a black hood. The front of this body is one piece, so the hood is drawn on it, by position. */
function twoTone(m: THREE.MeshStandardMaterial) {
  const w = lit(new THREE.MeshPhysicalMaterial({ color: "#f3e9d8", metalness: 0, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.1, aoMap: m.aoMap, aoMapIntensity: 0.8 }), 0.4, true, 0.02), base = w.onBeforeCompile;
  w.onBeforeCompile = (s, r) => { base.call(w, s, r);
    s.uniforms.toCar = toCar;
    s.vertexShader = s.vertexShader.replace("varying vec3 vW;", "varying vec3 vW, vC; uniform mat4 toCar;").replace("vW = (modelMatrix * vec4(transformed, 1.0)).xyz;", "vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vC = (toCar * vec4(vW, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("varying vec3 vW;", "varying vec3 vW, vC;").replace("#include <color_fragment>", \`#include <color_fragment>
      float half_ = mix(0.78, 0.5, smoothstep(1.2, 2.1, vC.z)), across = half_ - abs(vC.x), along = min(vC.z - 0.4, 2.13 - 0.22 * vC.x * vC.x - vC.z), inside = min(across, along);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008), smoothstep(-fwidth(inside), fwidth(inside), inside) * step(0.55, vC.y));\`);
  };
  w.customProgramCacheKey = () => "two-tone"; return w;
}
const toCar = { value: new THREE.Matrix4() };
const black = (o = {}) => lit(new THREE.MeshPhysicalMaterial({ color: "#0b0a0a", metalness: 0, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 0.4, side: THREE.DoubleSide, ...o }), 0.04, true, 0.03);

/** A big plain wing: a curved blade, two end plates and two uprights. */
function Wing() {
  const g = useMemo(() => {
    const blade = new THREE.Shape(); blade.moveTo(0.2, 0.0); blade.bezierCurveTo(0.12, 0.045, -0.06, 0.05, -0.2, 0.105); blade.lineTo(-0.2, 0.088); blade.bezierCurveTo(-0.06, 0.012, 0.1, -0.012, 0.2, 0.0);
    const b = new THREE.ExtrudeGeometry(blade, { depth: 1.86, bevelEnabled: false, curveSegments: 24 }); b.translate(0, 0, -0.93); b.rotateY(-Math.PI / 2); // front edge toward +z
    const plate = new THREE.Shape(); plate.moveTo(0.25, 0.05); plate.lineTo(-0.24, 0.16); plate.lineTo(-0.27, -0.12); plate.lineTo(0.12, -0.12); plate.closePath();
    const p = new THREE.ExtrudeGeometry(plate, { depth: 0.018, bevelEnabled: false }); p.rotateY(-Math.PI / 2);
    const leg = new THREE.Shape(); leg.moveTo(0.1, 0.02); leg.lineTo(-0.06, 0.05); leg.bezierCurveTo(-0.05, -0.12, 0.06, -0.24, 0.1, -0.42); leg.lineTo(0.3, -0.42); leg.bezierCurveTo(0.24, -0.24, 0.12, -0.12, 0.1, 0.02);
    const l = new THREE.ExtrudeGeometry(leg, { depth: 0.026, bevelEnabled: false }); l.rotateY(-Math.PI / 2);
    return { b, p, l, m: black() };
  }, []);
  return <group position={[0, 1.38, -1.72]} scale={[1, 1.15, 1.25]}><mesh geometry={g.b} material={g.m} />{[-0.93, 0.948].map((x) => <mesh key={x} geometry={g.p} material={g.m} position-x={x} />)}{[-0.45, 0.476].map((x) => <mesh key={x} geometry={g.l} material={g.m} position-x={x} />)}</group>;
}

function Car() {
  const { scene } = use(car), { camera } = useThree();
  const lamps = useMemo(() => paintCar(scene, { "Paint 1 Carmine": twoTone, "Paint 2 Carmine": (m) => black({ aoMap: m.aoMap }), Glass: () => black({ color: "#050404", roughness: 0.12, envMapIntensity: 0.3 }), Brake: () => lit(new THREE.MeshStandardMaterial({ color: "#d9a227", roughness: 0.35 }), 1, true) }), [scene]);
  useEffect(() => { scene.traverse((o) => o.layers.enableAll()); if (lamps.head) lamps.head.emissiveIntensity = on * 2.2; if (lamps.tail) lamps.tail.emissiveIntensity = 0.1; }, [scene, lamps]);
  useEffect(() => { const c = camera as THREE.PerspectiveCamera; c.position.set(0.1, 1.0, 9.5); c.lookAt(0.1, 0.42, 0); c.updateProjectionMatrix(); }, [camera]);
  useFrame(() => { scene.updateWorldMatrix(true, false); toCar.value.copy(scene.matrixWorld).invert(); });
  return <group rotation-z={-0.2} position={[0.06, 0.0, 0]}><group rotation-y={0.66}><group position={SEAT}><primitive object={scene} /><Wing /></group></group></group>;
}
/** Straight up from the four lifting points. */
function Cables() {
  const pts = useMemo(() => { const m = new THREE.Matrix4().makeTranslation(0.06, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.2)).multiply(new THREE.Matrix4().makeRotationY(0.66)).multiply(new THREE.Matrix4().makeTranslation(SEAT.x, SEAT.y, SEAT.z)); return HOOKS.map((p) => p.clone().applyMatrix4(m)); }, []);
  return pts.map((p, i) => <mesh key={i} position={[p.x, p.y + 2, p.z]}><cylinderGeometry args={[0.012, 0.012, 4, 10]} /><meshBasicMaterial color={on ? "#4b4239" : "#15110e"} toneMapped={false} /></mesh>);
}
/** Plaster wall washed by the strips, and the strips themselves, warm. */
function Back() {
  const wall = useMemo(() => new THREE.ShaderMaterial({ uniforms: { on: { value: on } }, vertexShader: "varying vec3 p; void main(){ p = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }",
    fragmentShader: \`varying vec3 p; uniform float on; float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898,78.233))) * 43758.5453); }
      float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ float top = smoothstep(-3.2, 2.6, p.y), c = .9 + .2 * n(p.xy * 1.3) * .6 + .06 * n(p.xy * 7.); float streak = 0.; for (int i = 0; i < 5; i++) { float x = p.x - (-3.6 + 1.8 * float(i)) * 1.25; streak += exp(-x * x * 1.6); }
        vec3 lit = vec3(.47, .365, .26) * (.24 + .78 * top * top + .2 * streak * top) * c, dark = vec3(.055, .042, .034) * (.6 + .6 * top) * c;
        gl_FragColor = vec4(mix(dark, lit, on) + (h(gl_FragCoord.xy) - .5) / 255., 1.); }\` }), []);
  const tube = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { on: { value: on } }, vertexShader: "varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: \`varying vec2 q; uniform float on; void main(){ vec2 d = abs(q) - vec2(.055, 2.5), w = fwidth(q); float a = (1. - smoothstep(-w.x, w.x, d.x)) * (1. - smoothstep(-w.y, w.y, d.y)), g = length(max(d, 0.)), halo = on * (.4 * exp(-g * 9.) + .16 * exp(-g * 3.5)) * smoothstep(.68, .3, g); gl_FragColor = vec4(mix(vec3(.13, .115, .1), vec3(1., .95, .82), on) * a + vec3(1., .74, .42) * halo * (1. - a), a); }\` }), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(1.5, 6.4).rotateX(Math.PI / 2), []);
  return <><mesh position-z={-3.4} material={wall}><planeGeometry args={[30, 16]} /></mesh>{[-3.6, -1.8, 0, 1.8, 3.6].map((x) => <mesh key={x} position={[x, 2.1, -0.4]} geometry={geo} material={tube} renderOrder={-1} />)}</>;
}
export default function View() {
  return <div style={{ position: "fixed", inset: 0, background: "#000" }}><Canvas dpr={2} camera={{ fov: 22, near: 0.5, far: 40 }} gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NoToneMapping }}>
    <Environment frames={1} resolution={256} environmentIntensity={on ? 0.34 : 0.035}>
      <color attach="background" args={["#2a211a"]} />
      <Lightformer form="rect" intensity={2.6} color="#ffe2bd" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[9, 5, 1]} />
      <Lightformer form="rect" intensity={3} color="#ffeeda" position={[1, 1.6, 7]} target={[0, 0, 0]} scale={[15, 1, 1]} />
      <Lightformer form="rect" intensity={0.5} color="#c99a6c" position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} />
    </Environment>
    <directionalLight position={[-3, 6, 3.4]} intensity={on ? 1.5 : 0.05} color="#ffe6c6" />
    <Back /><Suspense fallback={null}><Car /><Cables /></Suspense>
  </Canvas></div>;
}
`);
const dev = given ? null : spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", String(PORT)], { stdio: "ignore" });
let b;
try {
  for (let i = 0; ; i++) { try { if ((await fetch(`${url}/render-car`)).ok) break; } catch { /* not up yet */ } if (i > 60) throw new Error("no dev server"); await new Promise((r) => setTimeout(r, 500)); }
  b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] });
  await Promise.all([[0, "off"], [1, "on"]].map(async ([on, name]) => {
    const p = await b.newPage({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 }); p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 900)));
    await p.goto(`${url}/render-car?on=${on}`); await p.waitForTimeout(5000);
    await p.locator("canvas").screenshot({ path: `shots/raw/white-${name}.png`, style: "nextjs-portal{display:none}" });
    for (const [w, end] of [[1400, ""], [760, "-small"]]) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `shots/raw/white-${name}.png`, "-vf", `scale=${w}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", "82", `public/car/white-${name}${end}.webp`]);
  }));
} finally { await b?.close(); if (dev) spawn("taskkill", ["/PID", String(dev.pid), "/T", "/F"], { stdio: "ignore" }); rmSync(DIR, { recursive: true, force: true }); }
