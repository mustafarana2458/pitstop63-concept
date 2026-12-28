"use client";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { DRINKS, LAST } from "@/lib/drinks";
import { BRAKE, END, FINISH, span } from "@/lib/lap";
import { resting } from "@/lib/quiet";
import { rig, useStore } from "@/lib/store";
import { Cup, LapCup } from "./Cup";
import { Debug, DEBUG } from "./Debug";
import { Tunnel } from "./Tunnel";
import { bean } from "./geometry";
import { hash, shadowTexture, softBean } from "./textures";

const R = 6; // radius of the corner the cups drive around
const pointer = { x: 0, y: 0 };

/** Signed distance from the front slot, wrapped to -3..3. */
const wrap = (d: number) => ((((d + 3) % 6) + 6) % 6) - 3;

const lerp = THREE.MathUtils.lerp, TAU = Math.PI * 2;
const view = (w: number, h: number) => (w / h < 0.8 ? { z: 13.4, look: 0.98 } : { z: 11.2, look: 0.84 });

/**
 * On large screens the line-up grows until its kerb nearly meets the drink name, as long as the straw stays on screen.
 * It is a plain zoom and shift of the picture, and it has gone again before the last cup starts its lap, so nothing jumps.
 */
const STRAW = 0.022, KERB = 0.703; // top and bottom of the line-up in the unscaled picture
function frame(lap: number) {
  if (!rig.name) return { zoom: 1, shift: 0 };
  const floor = Math.max(KERB, rig.name - 0.022), wide = innerWidth / innerHeight, full = Math.min(wide > 1.7 ? 0.6 * wide : 1.08, 1.12, Math.max(1, (floor - 0.012) / (KERB - STRAW))), on = 1 - span(lap, LAST, LAST + 0.75);
  const zoom = 1 + (full - 1) * on, sit = (0.5 + (KERB - 0.5) * full) - floor; // where the kerb would be, against where it should be
  return { zoom, shift: sit * on };
}

/** Where the cup must stand, in 3D, to fill the slot in its menu card. Solved with the camera at rest. */
function useLanding() {
  const cam = useMemo(() => new THREE.PerspectiveCamera(), []), ray = useMemo(() => new THREE.Vector3(), []), memo = useRef({ key: "", x: 0, y: 0, k: 1 });
  return (w: number, h: number) => {
    const { x, y, h: tall } = rig.slot, key = [x, y, tall, w, h].join();
    if (key === memo.current.key || !tall) return memo.current;
    const v = view(w, h);
    cam.fov = 27; cam.aspect = w / h; cam.position.set(0, 1.95, v.z); cam.lookAt(0, v.look, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const at = (px: number, py: number) => { ray.set((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(cam).sub(cam.position); return ray.multiplyScalar(-cam.position.z / ray.z).add(cam.position); };
    const foot = at(x, y).clone(), head = at(x, y - tall);
    return (memo.current = { key, x: foot.x, y: foot.y, k: (head.y - foot.y) / 2.5 });
  };
}

function Lineup({ q, mobile, shortStraw }: { q: number; mobile: boolean; shortStraw: boolean }) {
  const { size, camera } = useThree(), landing = useLanding(), foot = useMemo(() => new THREE.Vector3(), []);
  const ground = useMemo(() => new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }), []);
  const slots = useRef<(THREE.Group | null)[]>([]);
  const lean = useRef({ v: 0, x: 0, last: rig.pos - rig.entry });
  const shadow = useMemo(() => new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }), []);
  const gap = mobile ? 0.325 : 0.395;

  useFrame(({ clock }, dt) => {
    const s = Math.min(dt, 1 / 30), L = lean.current, { reduced } = useStore.getState(), pos = rig.pos - rig.entry;
    // Cups lean against acceleration and rock back when they brake.
    const vel = (pos - L.last) / Math.max(s, 1e-3);
    L.last = pos;
    const goal = reduced ? 0 : THREE.MathUtils.clamp(vel * 0.06, -0.17, 0.17);
    L.v += ((goal - L.x) * 130 - L.v * 11) * s;
    L.x = THREE.MathUtils.clamp(L.x + L.v * s, -0.21, 0.21); // a lean, never a topple

    const t = clock.elapsedTime, lap = rig.s, away = span(lap, 5.1, 5.7);
    slots.current.forEach((g, i) => {
      if (!g) return;
      const o = wrap(i - pos), a = o * gap, near = Math.max(0, 1 - Math.abs(o));
      g.visible = Math.abs(o) < 2.7 && (i === LAST || away < 1);
      if (!g.visible) return;
      g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R - R);
      const cup = g.children[1];
      const k = (0.8 + 0.28 * near) * THREE.MathUtils.smoothstep(2.7 - Math.abs(o), 0, 0.35);
      cup.scale.setScalar(k);
      const idle = reduced ? 0 : Math.sin(t * 0.7) * 0.16 * near;
      cup.rotation.set(0, a * 0.5 - o * 1.1 * (1 - near) * 0.35 + idle + pointer.x * 0.22 * near, L.x);
      cup.position.y = reduced ? 0 : Math.abs(L.x) * 0.12;
      g.children[0].scale.setScalar(k * 2.35);
      if (i === LAST && lap <= LAST) { ground.opacity = 1; cup.rotation.x = 0; }
      if (lap <= LAST) return;
      if (i !== LAST) { g.position.x += Math.sign(o) * away * 6; return; }

      // From here the last cup leaves the line-up. Every value starts at its hero value and is a function of scroll.
      const side = size.width >= 768 && size.width >= size.height, half = Math.tan((13.5 * Math.PI) / 180) * view(size.width, size.height).z * (size.width / size.height);
      const go = span(lap, 5.15, 5.85), back = span(lap, FINISH + 0.12, FINISH + 0.85), air = span(lap, FINISH + 0.3, FINISH + 1) * (1 - span(lap, BRAKE - 0.7, BRAKE)), land = span(lap, BRAKE, END);
      const spin = span(lap, 5.12, 5.95) + span(lap, FINISH - 0.95, FINISH - 0.1), rush = reduced ? 0 : air * Math.min(1, Math.abs(rig.v) / 2.5);
      const nose = span(lap, BRAKE - 0.75, BRAKE - 0.4) * (1 - span(lap, BRAKE - 0.4, BRAKE)); // dips forward as it brakes
      const to = landing(size.width, size.height), big = side ? 1.2 : 1.08;
      let x = side ? half * 0.47 * go * (1 - back) : 0, y = air * 0.34 + rush * Math.sin(t * 37) * 0.012, scale = lerp(lerp(k, big, go), 0.98, back);
      x = lerp(x + rush * Math.sin(t * 29) * 0.014, to.x, land); y = lerp(y, to.y, land) + Math.sin(land * Math.PI) * 0.12; scale = lerp(scale, to.k, land);
      g.position.set(x, y, 0);
      cup.scale.setScalar(scale);
      cup.rotation.x = -0.3 * air + 0.2 * nose; cup.rotation.y += Math.atan2(-x, 11.2) + spin * TAU + rush * Math.sin(t * 9) * 0.06;
      foot.copy(g.position).project(camera); rig.cup = { x: ((foot.x + 1) / 2) * size.width, y: ((1 - foot.y) / 2) * size.height, k: scale };
      g.children[0].scale.setScalar(scale * 2.35);
      ground.opacity = 1 - span(lap, FINISH + 0.2, FINISH + 0.6) * (1 - span(lap, BRAKE + 0.55, END));
    });
  });

  return DRINKS.map((d, i) => (
    <group key={d.id} ref={(g) => { slots.current[i] = g; }}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.012} material={i === LAST ? ground : shadow} renderOrder={1}><planeGeometry /></mesh>
      <group>{i === LAST ? <LapCup q={q} shortStraw={shortStraw} /> : <Cup drink={d} q={q} shortStraw={shortStraw} />}</group>
    </group>
  ));
}

/** The corner itself: a kerb and a painted line that turn with the carousel. */
function Track({ mobile }: { mobile: boolean }) {
  const gap = mobile ? 0.325 : 0.395;
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { spin: { value: 0 }, fade: { value: 1 } },
    vertexShader: "varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `
      varying vec2 p; uniform float spin, fade;
      float band(float x, float a, float b){ float w = fwidth(x); return smoothstep(a-w,a+w,x) * (1.-smoothstep(b-w,b+w,x)); }
      void main(){
        float r = length(p), a = atan(p.x, -p.y);
        float k = (a + spin) * 18.;
        float s = sin(k * 3.14159), w = fwidth(k) * 3.14159;
        float chk = smoothstep(-w, w, s);
        float kerb = band(r, ${(R + 1.02).toFixed(2)}, ${(R + 1.36).toFixed(2)});
        float line = band(r, ${(R - 1.3).toFixed(2)}, ${(R - 1.24).toFixed(2)});
        vec3 col = mix(vec3(.075,.022,.018), vec3(.98,.9,.78), chk);
        float road = (1.-smoothstep(${(R - 2.6).toFixed(1)}, ${(R + 1.02).toFixed(2)}, abs(r))) ;
        float alpha = kerb * .96 + line * .5;
        float edge = 1. - smoothstep(.56, .82, abs(a));
        vec3 c = mix(vec3(.05,.018,.012), mix(vec3(.98,.9,.78), col, kerb), clamp(alpha,0.,1.));
        float base = band(r, ${(R - 2.2).toFixed(1)}, ${(R + 1.02).toFixed(2)}) * .2 * smoothstep(${(R - 2.2).toFixed(1)}, ${(R + 0.9).toFixed(1)}, r);
        gl_FragColor = vec4(c, max(alpha, base) * edge * fade);
        #include <colorspace_fragment>
      }`,
  }), []);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => { mat.uniforms.spin.value = (rig.pos - rig.entry) * gap; const f = (mat.uniforms.fade.value = 1 - span(rig.s, 5.1, 5.6)); mesh.current!.visible = f > 0; });
  return <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[0, 0, -R]} material={mat}><ringGeometry args={[R - 2.2, R + 1.4, 96, 1]} /></mesh>;
}

/**
 * Loose beans. Sharp ones stay behind the whole line-up, so they can never cross a logo;
 * a few pre-blurred ones sit further back for depth.
 */
function Beans({ count, blurred, q }: { count: number; blurred: number; q: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), soft = useRef<THREE.Group>(null), root = useRef<THREE.Group>(null);
  const g = useMemo(() => bean(q), [q]), tex = useMemo(() => softBean(), []), o = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => Array.from({ length: count + blurred }, (_, i) => {
    const r = (k: number) => hash(i, k, 85), far = i >= count;
    return { x: ((i * 0.618) % 1) * 14, y: far ? 1.2 + r(1) * 2 : 1.4 + r(1) * 1.8, z: far ? -6.4 - r(3) : -4.4 - r(3) * 1.2, s: far ? 0.5 + r(4) * 0.5 : 0.13 + r(4) * 0.09, w: 0.3 + r(5) * 0.6, p: r(6) * 9, par: far ? 0.55 : 1 };
  }), [count, blurred]);

  useFrame(({ clock }) => {
    const t = useStore.getState().reduced ? 0 : clock.elapsedTime, gone = span(rig.s, 5.1, 5.6), pos = rig.pos - rig.entry + gone * 1.5;
    root.current!.visible = gone < 1;
    if (gone >= 1) return;
    seeds.forEach((b, i) => {
      const x = ((((b.x - pos * 2.2 * b.par) % 14) + 14) % 14) - 7, y = b.y + Math.sin(t * b.w + b.p) * 0.14;
      if (i < count) {
        o.position.set(x, y, b.z); o.rotation.set(t * b.w * 0.5 + b.p, t * b.w * 0.4 + b.p * 2, b.p + pos * b.w); o.scale.setScalar(b.s * (1 - gone));
        o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix);
      } else {
        const m = soft.current!.children[i - count] as THREE.Mesh;
        m.position.set(x, y, b.z); m.rotation.z = b.p + t * b.w * 0.15; m.scale.setScalar(b.s * (1 - gone));
      }
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={root}>
      <instancedMesh ref={ref} args={[g, undefined, count]} frustumCulled={false}><meshStandardMaterial color="#4a2413" roughness={0.36} /></instancedMesh>
      <group ref={soft}>{Array.from({ length: blurred }, (_, i) => <mesh key={i} renderOrder={-1}><planeGeometry /><meshBasicMaterial map={tex} transparent opacity={0.6} depthWrite={false} toneMapped={false} /></mesh>)}</group>
    </group>
  );
}

/** Watches real frame times once the intro is over, and steps quality down only if they are too long. Changing the canvas size costs a frame or more, so it waits for a pause in scrolling. */
export function Governor({ tier, onChange }: { tier: number; onChange: (step: 1 | -1) => void }) {
  const s = useRef({ n: 0, sum: 0, bad: 0, good: 0, wait: 90, retried: false, next: 0 as 0 | 1 | -1 });
  useFrame((_, dt) => {
    const c = s.current;
    if (!useStore.getState().revealed || dt > 0.2) return;
    if (c.next && resting()) { const n = c.next; c.next = 0; c.wait = 30; onChange(n); return; }
    if (c.wait > 0) { c.wait--; return; }
    c.n++; c.sum += dt;
    if (c.n < 45) return;
    const slow = c.sum / c.n > 0.0195, crawling = c.sum / c.n > 0.034; // under about 51 fps
    c.bad = slow ? c.bad + 1 : 0; c.good = slow ? 0 : c.good + 1;
    c.n = c.sum = 0;
    // A short hiccup is ignored. If the slowdown was temporary, sharpness is restored once.
    if (c.bad >= 3) { c.bad = 0; if (crawling) { c.next = 0; c.wait = 30; onChange(1); } else c.next = 1; }
    else if (tier > 0 && !c.retried && c.good >= 8) { c.good = 0; c.retried = true; c.next = -1; }
    else if (c.next === 1 && c.good >= 3) c.next = 0; // it recovered by itself
  });
  return null;
}

/** Draws the picture. Once the cup is parked in its card and the page scrolls on, every third frame is enough: the canvas moves with the page, and the garage gets the time. */
function Draw() {
  const last = useRef({ n: 0, s: -1 });
  useFrame(({ gl, scene, camera }) => {
    const l = last.current, parked = rig.s >= END && l.s === rig.s && !resting(); l.s = rig.s;
    if (parked && ++l.n % 3) return;
    gl.render(scene, camera);
  }, 1);
  return null;
}

function CameraRig() {
  const { camera, size } = useThree(), drift = useRef({ x: 0, y: 0 }), framed = useRef("");
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera, v = view(size.width, size.height), k = 1 - Math.exp(-Math.min(dt, 0.1) * 4), d = drift.current;
    const calm = useStore.getState().reduced ? 0 : 1;
    d.x += (pointer.x * 0.35 * calm - d.x) * k;
    d.y += (-pointer.y * 0.18 * calm - d.y) * k;
    const free = 1 - span(rig.s, BRAKE, END - 0.05); // no drift once landed, so the cup stays exactly in its card
    cam.position.set(d.x * free, 1.95 + d.y * free, v.z);
    cam.lookAt(0, v.look, 0);
    const f = frame(rig.s), key = `${f.zoom.toFixed(5)} ${f.shift.toFixed(5)} ${size.width} ${size.height}`;
    if (key !== framed.current) {
      framed.current = key; cam.zoom = f.zoom;
      if (f.shift) cam.setViewOffset(size.width, size.height, 0, f.shift * size.height, size.width, size.height); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
  });
  return null;
}

/**
 * Holds its children back until their shaders have compiled off the main thread,
 * then reports ready once they have really been drawn behind the loader.
 */
function Precompiled({ children }: { children: ReactNode }) {
  const group = useRef<THREE.Group>(null), state = useRef<"wait" | "compiling" | number>("wait"), warm = useRef(0);
  const { gl, scene, camera } = useThree();
  useFrame(() => {
    if (state.current === "wait") {
      if (!scene.environment || ++warm.current < 3) return; // reflections first: they change which shaders are needed
      state.current = "compiling";
      void gl.compileAsync(scene, camera).catch(() => {}).then(() => { state.current = 0; });
    } else if (typeof state.current === "number" && state.current < 4) {
      group.current!.visible = true;
      if (++state.current === 4) useStore.getState().set({ sceneReady: true });
    }
  });
  return <group ref={group} visible={false}>{children}</group>;
}

export function Lights({ resolution }: { resolution: number }) {
  return (
    <>
      <directionalLight position={[4.5, 5.5, 4]} intensity={2.7} color="#fff6ea" />
      <directionalLight position={[-5, 3, -3]} intensity={1.4} color="#ffc89a" />
      {/* Garage tube lights, drawn once into the reflection map. */}
      <Environment frames={1} resolution={resolution} environmentIntensity={1.0}>
        <color attach="background" args={["#5a534d"]} />
        <Lightformer form="rect" intensity={5} position={[-4, 3, 3]} scale={[0.7, 7, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={3.2} position={[4.5, 2.5, 2.5]} scale={[1.3, 6, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={3} position={[0, 6, 0]} scale={[8, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1} color="#ffd9b0" position={[0, 1, 7]} scale={[9, 3, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={2.5} color="#ffb070" position={[0, 2, -6]} scale={[8, 2, 1]} target={[0, 1, 0]} />
      </Environment>
    </>
  );
}

export default function Scene({ mobile }: { mobile: boolean }) {
  // Drawn above screen resolution for clean edges. Slower devices lose the blurred beans first, then pixels.
  const [tier, setTier] = useState(0);
  const full = mobile ? Math.min(2, window.devicePixelRatio) : Math.min(2, Math.max(1.5, window.devicePixelRatio));
  const dpr = [full, Math.max(1, full * 0.84), Math.max(1, full * 0.68), Math.max(0.8, full * 0.55)][tier];
  const [visible, setVisible] = useState(true), wrap = useRef<HTMLDivElement>(null), panel = useStore((st) => st.panel), ready = useStore((st) => st.sceneReady); // drawn once even if a refresh lands further down
  const [shortStraw, setShort] = useState(() => matchMedia("(max-width: 767px)").matches);
  const q = mobile ? 0.7 : 1;

  useEffect(() => {
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1; } };
    let near = true;
    const vis = () => setVisible(near && !document.hidden);
    const io = new IntersectionObserver(([e]) => { near = e.isIntersecting; vis(); }, { rootMargin: "160px 0px" }); // no drawing once scrolled past
    const narrow = matchMedia("(max-width: 767px)"), cut = () => setShort(narrow.matches);
    narrow.addEventListener("change", cut);
    io.observe(wrap.current!);
    addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", vis);
    return () => { io.disconnect(); narrow.removeEventListener("change", cut); removeEventListener("pointermove", move); document.removeEventListener("visibilitychange", vis); };
  }, []);

  return (
    <div ref={wrap} className="size-full" data-tier={tier} data-live={visible && !panel}>
    <Canvas
      dpr={dpr} frameloop={(visible || !ready) && !panel ? "always" : "never"}
      camera={{ fov: 27, near: 1, far: 40, position: [0, 1.95, 11.2] }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}
      onCreated={({ gl }) => { gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; }}
      style={{ pointerEvents: "none" }}
    >
      <Governor tier={tier} onChange={(n) => setTier((t) => Math.min(3, Math.max(0, t + n)))} />
      <Lights resolution={mobile ? 128 : 256} />
      <CameraRig />
      <Draw />
      {DEBUG && <Debug name="hero" tier={tier} values={() => `scroll ${rig.s.toFixed(2)}  drink ${rig.pos.toFixed(2)}`} />}
      <Suspense fallback={null}>
        <Precompiled>
          <Track mobile={mobile} />
          <Lineup q={q} mobile={mobile} shortStraw={shortStraw} />
          <Beans key={tier > 0 ? "lite" : "full"} count={mobile ? 4 : 8} blurred={tier > 0 ? 0 : mobile ? 3 : 6} q={q * 0.8} />
        </Precompiled>
      </Suspense>
      <Tunnel mobile={mobile} />
    </Canvas>
    </div>
  );
}
