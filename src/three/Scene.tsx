"use client";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { DRINKS } from "@/lib/drinks";
import { rig, useStore } from "@/lib/store";
import { Cup } from "./Cup";
import { bean } from "./geometry";
import { hash, shadowTexture, softBean } from "./textures";

const R = 6; // radius of the corner the cups drive around
const pointer = { x: 0, y: 0 };

/** Signed distance from the front slot, wrapped to -3..3. */
const wrap = (d: number) => ((((d + 3) % 6) + 6) % 6) - 3;

function Lineup({ q, mobile }: { q: number; mobile: boolean }) {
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

    const t = clock.elapsedTime;
    slots.current.forEach((g, i) => {
      if (!g) return;
      const o = wrap(i - pos), a = o * gap, near = Math.max(0, 1 - Math.abs(o));
      g.visible = Math.abs(o) < 2.7;
      if (!g.visible) return;
      g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R - R);
      const cup = g.children[1];
      const k = (0.8 + 0.28 * near) * THREE.MathUtils.smoothstep(2.7 - Math.abs(o), 0, 0.35);
      cup.scale.setScalar(k);
      const idle = reduced ? 0 : Math.sin(t * 0.7) * 0.16 * near;
      cup.rotation.set(0, a * 0.5 - o * 1.1 * (1 - near) * 0.35 + idle + pointer.x * 0.22 * near, L.x);
      cup.position.y = reduced ? 0 : Math.abs(L.x) * 0.12;
      g.children[0].scale.setScalar(k * 2.35);
    });
  });

  return DRINKS.map((d, i) => (
    <group key={d.id} ref={(g) => { slots.current[i] = g; }}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.012} material={shadow} renderOrder={1}><planeGeometry /></mesh>
      <group><Cup drink={d} q={q} /></group>
    </group>
  ));
}

/** The corner itself: a kerb and a painted line that turn with the carousel. */
function Track({ mobile }: { mobile: boolean }) {
  const gap = mobile ? 0.325 : 0.395;
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { spin: { value: 0 } },
    vertexShader: "varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `
      varying vec2 p; uniform float spin;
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
        gl_FragColor = vec4(c, max(alpha, base) * edge);
        #include <colorspace_fragment>
      }`,
  }), []);
  useFrame(() => { mat.uniforms.spin.value = (rig.pos - rig.entry) * gap; });
  return <mesh rotation-x={-Math.PI / 2} position={[0, 0, -R]} material={mat}><ringGeometry args={[R - 2.2, R + 1.4, 96, 1]} /></mesh>;
}

/**
 * Loose beans. Sharp ones stay behind the whole line-up, so they can never cross a logo;
 * a few pre-blurred ones sit further back for depth.
 */
function Beans({ count, blurred, q }: { count: number; blurred: number; q: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), soft = useRef<THREE.Group>(null);
  const g = useMemo(() => bean(q), [q]), tex = useMemo(() => softBean(), []), o = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => Array.from({ length: count + blurred }, (_, i) => {
    const r = (k: number) => hash(i, k, 85), far = i >= count;
    return { x: ((i * 0.618) % 1) * 14, y: far ? 1.2 + r(1) * 2 : 1.4 + r(1) * 1.8, z: far ? -6.4 - r(3) : -4.4 - r(3) * 1.2, s: far ? 0.5 + r(4) * 0.5 : 0.13 + r(4) * 0.09, w: 0.3 + r(5) * 0.6, p: r(6) * 9, par: far ? 0.55 : 1 };
  }), [count, blurred]);

  useFrame(({ clock }) => {
    const t = useStore.getState().reduced ? 0 : clock.elapsedTime, pos = rig.pos - rig.entry;
    seeds.forEach((b, i) => {
      const x = ((((b.x - pos * 2.2 * b.par) % 14) + 14) % 14) - 7, y = b.y + Math.sin(t * b.w + b.p) * 0.14;
      if (i < count) {
        o.position.set(x, y, b.z); o.rotation.set(t * b.w * 0.5 + b.p, t * b.w * 0.4 + b.p * 2, b.p + pos * b.w); o.scale.setScalar(b.s);
        o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix);
      } else {
        const m = soft.current!.children[i - count] as THREE.Mesh;
        m.position.set(x, y, b.z); m.rotation.z = b.p + t * b.w * 0.15; m.scale.setScalar(b.s);
      }
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={ref} args={[g, undefined, count]} frustumCulled={false}><meshStandardMaterial color="#4a2413" roughness={0.36} /></instancedMesh>
      <group ref={soft}>{Array.from({ length: blurred }, (_, i) => <mesh key={i} renderOrder={-1}><planeGeometry /><meshBasicMaterial map={tex} transparent opacity={0.6} depthWrite={false} toneMapped={false} /></mesh>)}</group>
    </>
  );
}

/** Watches real frame times once the intro is over, and steps quality down only if they are too long. */
function Governor({ tier, onChange }: { tier: number; onChange: (step: 1 | -1) => void }) {
  const s = useRef({ n: 0, sum: 0, bad: 0, good: 0, wait: 90, retried: false });
  useFrame((_, dt) => {
    const c = s.current;
    if (!useStore.getState().revealed || dt > 0.2) return;
    if (c.wait > 0) { c.wait--; return; }
    c.n++; c.sum += dt;
    if (c.n < 45) return;
    const slow = c.sum / c.n > 0.0195; // under about 51 fps
    c.bad = slow ? c.bad + 1 : 0; c.good = slow ? 0 : c.good + 1;
    c.n = c.sum = 0;
    // A short hiccup is ignored. If the slowdown was temporary, sharpness is restored once.
    if (c.bad >= 3) { c.bad = 0; c.wait = 30; onChange(1); }
    else if (tier > 0 && !c.retried && c.good >= 8) { c.good = 0; c.wait = 30; c.retried = true; onChange(-1); }
  });
  return null;
}

function CameraRig() {
  const { camera, size } = useThree();
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera, tall = size.width / size.height < 0.8;
    const z = tall ? 13.4 : 11.2, look = tall ? 0.98 : 0.84, k = 1 - Math.exp(-Math.min(dt, 0.1) * 4);
    const calm = useStore.getState().reduced ? 0 : 1;
    cam.position.x += (pointer.x * 0.35 * calm - cam.position.x) * k;
    cam.position.y += (1.95 - pointer.y * 0.18 * calm - cam.position.y) * k;
    cam.position.z = z;
    cam.lookAt(0, look, 0);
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

export default function Scene({ mobile }: { mobile: boolean }) {
  // Drawn above screen resolution for clean edges. Slower devices lose the blurred beans first, then pixels.
  const [tier, setTier] = useState(0);
  const full = mobile ? Math.min(2, window.devicePixelRatio) : Math.min(2, Math.max(1.5, window.devicePixelRatio));
  const dpr = [full, Math.max(1, full * 0.84), Math.max(1, full * 0.68), Math.max(0.8, full * 0.55)][tier];
  const [visible, setVisible] = useState(true), wrap = useRef<HTMLDivElement>(null);
  const q = mobile ? 0.7 : 1;

  useEffect(() => {
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1; } };
    let near = true;
    const vis = () => setVisible(near && !document.hidden);
    const io = new IntersectionObserver(([e]) => { near = e.isIntersecting; vis(); }); // no drawing once scrolled past
    io.observe(wrap.current!);
    addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", vis);
    return () => { io.disconnect(); removeEventListener("pointermove", move); document.removeEventListener("visibilitychange", vis); };
  }, []);

  return (
    <div ref={wrap} className="size-full" data-tier={tier}>
    <Canvas
      dpr={dpr} frameloop={visible ? "always" : "never"}
      camera={{ fov: 27, near: 1, far: 40, position: [0, 1.95, 11.2] }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}
      style={{ pointerEvents: "none" }}
    >
      <Governor tier={tier} onChange={(n) => setTier((t) => Math.min(3, Math.max(0, t + n)))} />
      <directionalLight position={[4.5, 5.5, 4]} intensity={2.7} color="#fff6ea" />
      <directionalLight position={[-5, 3, -3]} intensity={1.4} color="#ffc89a" />
      {/* Garage tube lights, drawn once into the reflection map. */}
      <Environment frames={1} resolution={mobile ? 128 : 256} environmentIntensity={1.0}>
        <color attach="background" args={["#5a534d"]} />
        <Lightformer form="rect" intensity={5} position={[-4, 3, 3]} scale={[0.7, 7, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={3.2} position={[4.5, 2.5, 2.5]} scale={[1.3, 6, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={3} position={[0, 6, 0]} scale={[8, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1} color="#ffd9b0" position={[0, 1, 7]} scale={[9, 3, 1]} target={[0, 1, 0]} />
        <Lightformer form="rect" intensity={2.5} color="#ffb070" position={[0, 2, -6]} scale={[8, 2, 1]} target={[0, 1, 0]} />
      </Environment>
      <CameraRig />
      <Suspense fallback={null}>
        <Precompiled>
          <Track mobile={mobile} />
          <Lineup q={q} mobile={mobile} />
          <Beans key={tier > 0 ? "lite" : "full"} count={mobile ? 4 : 8} blurred={tier > 0 ? 0 : mobile ? 3 : 6} q={q * 0.8} />
        </Precompiled>
      </Suspense>
    </Canvas>
    </div>
  );
}
