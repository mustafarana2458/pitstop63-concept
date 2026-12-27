"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { BRAKE, FINISH, span } from "@/lib/lap";
import { rig, useStore } from "@/lib/store";
import { bean } from "./geometry";
import { hash } from "./textures";

const NEAR = 9, DEPTH = 34; // things run from z = -25 to 9; the camera sits just beyond
const COLORS = ["#fff0d8", "#ffb468", "#ff5a34", "#fff0d8", "#ff8a3c"].map((c) => new THREE.Color(c));

/** Beans and streaks of garage light. They follow scroll position, and stretch and brighten with scroll speed. */
export function Tunnel({ mobile }: { mobile: boolean }) {
  // Built after the intro, so the loader never waits for it.
  const revealed = useStore((s) => s.revealed), reduced = useStore((s) => s.reduced), [on, setOn] = useState(false);
  useEffect(() => { if (!revealed || reduced) return; const t = setTimeout(() => setOn(true), 1500); return () => clearTimeout(t); }, [revealed, reduced]);
  return on ? <Rush streaks={mobile ? 54 : 110} beans={mobile ? 16 : 30} /> : null;
}

function Rush({ streaks, beans }: { streaks: number; beans: number }) {
  const root = useRef<THREE.Group>(null), light = useRef<THREE.InstancedMesh>(null), solid = useRef<THREE.InstancedMesh>(null), ready = useRef(false), drift = useRef(0);
  const { gl, scene, camera, size } = useThree(), narrow = size.width / size.height < 0.8;
  const beanGeo = useMemo(() => bean(0.6), []), o = useMemo(() => new THREE.Object3D(), []);
  const glow = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    // Adds light and leaves alpha alone, so it also glows over the page behind the canvas.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: "varying vec2 u; varying vec3 c; void main(){ u = uv; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 u; varying vec3 c; void main(){ float a = smoothstep(0., .5, u.x) * smoothstep(1., .5, u.x) * smoothstep(0., .7, u.y) * smoothstep(1., .93, u.y); gl_FragColor = vec4(c * a, 0.); }",
  }), []);
  const seeds = useMemo(() => Array.from({ length: streaks + beans }, (_, i) => {
    const h = (k: number) => hash(i, k, 57), far = i < streaks;
    return { a: h(1) * Math.PI * 2, r: far ? 1.75 + h(2) * (narrow ? 1.9 : 4.4) : 1.7 + h(2) * (narrow ? 0.9 : 2.6), z: h(3) * DEPTH, par: 0.7 + h(4) * 0.6, w: 0.03 + h(5) * 0.06, s: 0.13 + h(6) * 0.12, c: COLORS[i % COLORS.length], t: h(7) * 6 };
  }), [streaks, beans, narrow]);

  useEffect(() => {
    let live = true;
    void gl.compileAsync(scene, camera).catch(() => {}).then(() => { if (live) ready.current = true; });
    return () => { live = false; };
  }, [gl, scene, camera]);

  const M = useMemo(() => ({ m: new THREE.Matrix4(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), c: new THREE.Color() }), []);
  useFrame((_, dt) => {
    const amt = span(rig.s, FINISH + 0.2, FINISH + 0.95) * (1 - span(rig.s, BRAKE - 0.55, BRAKE + 0.15));
    root.current!.visible = ready.current && amt > 0;
    if (!root.current!.visible) return;
    const speed = Math.min(1, Math.abs(rig.v) / 2.6);
    drift.current += Math.min(dt, 0.05) * 1.6;
    const phase = (rig.s - FINISH) * 30 + drift.current;
    for (let i = 0; i < seeds.length; i++) {
      const b = seeds[i], run = (((b.z + phase * b.par) % DEPTH) + DEPTH) % DEPTH, z = NEAR - DEPTH + run;
      const edge = Math.min(1, run / 8) * Math.min(1, (DEPTH - run) / 5), sx = Math.sin(b.a), cy = Math.cos(b.a);
      if (i < streaks) {
        const len = 0.5 + speed * (4 + b.par * 6);
        M.x.set(cy, -sx, 0).multiplyScalar(b.w * (1 + speed * 0.6)); M.y.set(0, 0, len); M.z.set(sx, cy, 0);
        M.m.makeBasis(M.x, M.y, M.z).setPosition(sx * b.r, 1.15 + cy * b.r, z - len / 2);
        light.current!.setMatrixAt(i, M.m);
        light.current!.setColorAt(i, M.c.copy(b.c).multiplyScalar(amt * edge * (0.28 + speed * 0.9)));
      } else {
        o.position.set(sx * b.r, 1.15 + cy * b.r, z); o.rotation.set(b.t + run * 0.5, b.t * 2 + run * 0.3, b.t);
        o.scale.set(b.s, b.s, b.s).multiplyScalar(amt * edge); o.updateMatrix(); solid.current!.setMatrixAt(i - streaks, o.matrix);
      }
    }
    light.current!.instanceMatrix.needsUpdate = solid.current!.instanceMatrix.needsUpdate = true;
    if (light.current!.instanceColor) light.current!.instanceColor.needsUpdate = true;
  });
  return (
    <group ref={root} visible={false}>
      <instancedMesh key={`l${streaks}`} ref={(m) => { light.current = m; if (m && !m.instanceColor) m.setColorAt(0, new THREE.Color(0)); }} args={[undefined, glow, streaks]} frustumCulled={false} renderOrder={6}><planeGeometry /></instancedMesh>
      <instancedMesh key={`b${beans}`} ref={solid} args={[beanGeo, undefined, beans]} frustumCulled={false}><meshStandardMaterial color="#5a2c17" roughness={0.36} /></instancedMesh>
    </group>
  );
}
