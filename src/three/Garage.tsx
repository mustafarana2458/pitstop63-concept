"use client";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { resting } from "@/lib/quiet";
import { useStore } from "@/lib/store";
import { Debug, DEBUG } from "./Debug";
import { Governor } from "./Scene";

/** Scroll positions, in screens since the garage pinned, at which each light comes on. */
export const STRIP = -0.3, TUBES = [0.12, 0.36, 0.6, 0.84, 1.08], HEADLIGHTS = 1.5;

const TUBE_X = [-3.6, -1.8, 0, 1.8, 3.6], ROOF = 2.62, FLOOR = -1.95, MIRROR_Y = -1.02, WALL = -3.4;
const SLOPE = -0.5; // the stairs, and roughly the car, fall at this angle

export const SEAT = new THREE.Vector3(0, -0.35, -0.24); // puts the car's middle on the swing point

/* Points on this model, found once by dropping rays on the body: where the cables meet the metal, and the two headlights */
export const HOOKS = [[-0.62, 0.875, 1.35], [0.62, 0.875, 1.35], [-0.6, 1.052, -1.25], [0.6, 1.052, -1.25]].map((p) => new THREE.Vector3(...p));
const HEADS = [[-0.646, 0.652, 2.183], [0.646, 0.652, 2.183]].map((p) => new THREE.Vector3(...p));

/* Shared by every surface: how bright each light is now */
export const L = { tubes: { value: [0, 0, 0, 0, 0] }, strip: { value: 0 }, head: { value: 0 }, car: { value: new THREE.Vector2() },
  lift: { value: 0 }, lamps: { value: [new THREE.Vector3(), new THREE.Vector3()] }, mirror: { value: null as THREE.Texture | null }, mirrorAt: { value: new THREE.Matrix4() }, mirrorOn: { value: 0 }, body: null as THREE.Group | null };

/**
 * The picture is built from three layers, so that everything can be drawn at the screen's own resolution:
 *   ROOM   never moves. Drawn once with antialiasing, kept, and drawn again only when a light changes.
 *   CAR    drawn every frame with antialiasing, but only in the rectangle it covers.
 *   0      soft things on top (glow, beams, reflections, cables), which need no antialiasing pass of their own.
 */
const MIRRORED = 1, ROOM = 2, CAR = 3;
/* Layers are stored ready for the screen, so tone and gamma are applied in each material. Edges then blend cleanly even next to bright lamps. */
const FINISH = `vec3 finish(vec3 c) { c *= 1.1; // same curve as THREE.NeutralToneMapping
    float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o;
    float peak = max(c.r, max(c.g, c.b)); if (peak < 0.76) return c;
    float d = 0.24, np = 1.0 - d * d / (peak + d - 0.76); c *= np / peak; return mix(c, vec3(np), 1.0 - 1.0 / (0.15 * (peak - np) + 1.0)); }
  vec3 gammaOut(vec3 c) { return mix(pow(max(c, 0.0), vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }`;

/** Mirror image of the ceiling tubes, worked out per pixel. Far sharper than an environment map and it moves with the car. */
const TUBE_GLSL = `
  uniform float tubes[5];
  float tubeAt(vec3 p, vec3 r, float blur) {
    if (r.y < 0.03) return 0.0;
    float t = (${ROOF.toFixed(2)} - p.y) / r.y; vec2 q = p.xz + r.xz * t;
    float w = 0.012 + blur * t * 0.55, sum = 0.0;
    for (int i = 0; i < 5; i++) {
      vec2 d = vec2(abs(q.x - (-3.6 + 1.8 * float(i))), max(abs(q.y + 0.2) - 2.5, 0.0));
      sum += tubes[i] * (1.0 - smoothstep(0.09 - w * 0.3, 0.09 + w, length(d))) * 0.09 / (0.09 + w * 0.6);
    }
    return sum;
  }`;

export function lit<T extends THREE.MeshStandardMaterial>(m: T, gloss = 1, car = false, outline = 0) {
  const coat = (m as unknown as THREE.MeshPhysicalMaterial).clearcoat > 0;
  m.onBeforeCompile = (s) => {
    s.uniforms.tubes = L.tubes; s.uniforms.gloss = { value: gloss }; s.uniforms.lift = L.lift; s.uniforms.outline = { value: outline };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <project_vertex>", "#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform float gloss, lift, outline;${TUBE_GLSL}${FINISH}`)
      .replace("#include <opaque_fragment>", `
        vec3 eye = normalize(vViewPosition); float nv = clamp(dot(normal, eye), 0.0, 1.0), rim = pow(1.0 - nv, 5.0);
        vec3 bounce = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
        float turn = length(fwidth(normal)), calm = 1.0 / (1.0 + turn * 9.0);
        vec3 f0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
        vec3 shine = (f0 + (1.0 - f0) * rim) * tubeAt(vW, bounce, roughnessFactor * roughnessFactor + 0.01 + turn * 0.4) * 7.0 * gloss * calm;
        ${coat ? "shine += (0.055 + 0.945 * rim) * tubeAt(vW, bounce, 0.004 + turn * 0.4) * vec3(1.0, 0.95, 0.88) * 11.0 * gloss * calm;" : ""}
        shine = min(shine, vec3(1.25));
        ${car ? `// soft light from under and behind: outlines the sills, wheels and front bumper
        float under = smoothstep(0.45, -0.75, inverseTransformDirection(normal, viewMatrix).y), edge = 1.0 - nv;
        outgoingLight += lift * vec3(1.0, 0.74, 0.5) * (edge * edge * edge * (0.04 + 0.3 * under) * (gloss > 0.0 ? 1.0 : 0.12) + under * (0.01 + 0.2 * diffuseColor.rgb)) * (outline > 0.0 ? 0.3 : 1.0);
        // a soft warm edge on dark paint, strongest where it faces up and while the room is still dark, so the shape stays clear of the wall
        if (outline > 0.0) outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.3, 0.6, 0.1))), outgoingLight, 0.22); // black stays black, not brown
        outgoingLight += min(lift * 6.0, 1.0) * (1.6 - 0.8 * lift) * outline * vec3(1.0, 0.87, 0.72) * edge * sqrt(edge) * (0.06 + 0.94 * smoothstep(-0.1, 1.0, inverseTransformDirection(normal, viewMatrix).y));` : ""}
        outgoingLight += shine;
        diffuseColor.a = clamp(diffuseColor.a + dot(shine, vec3(0.4)) + rim * 0.4, 0.0, 1.0);
        #include <opaque_fragment>`).replace("#include <tonemapping_fragment>", "gl_FragColor.rgb = gammaOut(finish(gl_FragColor.rgb));").replace("gl_FragColor.rgb = gammaOut(gl_FragColor.rgb);", "");
  };
  m.customProgramCacheKey = () => `lit${coat}${car}`;
  return m;
}

let model: Promise<GLTF> | null = null;
const pause = () => new Promise<void>((r) => setTimeout(r));
export const loadCar = () => (model ??= (MeshoptDecoder.useWorkers?.(1), new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/car/car.glb").then(async (g) => { await straighten(g.scene); return g; })));

/** The model comes with its front wheels turned 30 degrees. Straight, like the real car, they show the rims and the red calipers. */
async function straighten(scene: THREE.Object3D) {
  const turn = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), spin = new THREE.Matrix3(), side = [-1, 1].map((k) => new THREE.Matrix4().makeTranslation(k * 0.976, 0, 1.485).multiply(turn.makeRotationY(Math.PI / 6)).multiply(new THREE.Matrix4().makeTranslation(k * -0.976, 0, -1.485)));
  spin.setFromMatrix4(turn); scene.updateMatrixWorld(true);
  const wheels: THREE.Mesh[] = []; scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && /^(Tire|Rim|Disc|Brake$)/.test((m.material as THREE.Material).name)) wheels.push(m); });
  for (const mesh of wheels) {
    await pause(); // one part at a time, so no frame waits for it
    const g = mesh.geometry, p = g.attributes.position, q = g.attributes.normal, there = mesh.matrixWorld, back = there.clone().invert(), out = new THREE.Matrix3().getNormalMatrix(there), home = new THREE.Matrix3().getNormalMatrix(back);
    const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(there); n.fromBufferAttribute(q, i);
      if (v.z > 0) { v.applyMatrix4(side[v.x > 0 ? 1 : 0]); n.applyMatrix3(out).applyMatrix3(spin).applyMatrix3(home).normalize(); }
      v.applyMatrix4(back).toArray(P, i * 3); n.toArray(N, i * 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.computeBoundingSphere();
  }
}

/** Larger calipers for the black car: each is stretched around its own wheel and toward the spokes, inside the rim. */
function growCalipers(mesh: THREE.Mesh, scene: THREE.Object3D) {
  if (mesh.userData.grown) return; mesh.userData.grown = true; scene.updateMatrixWorld(true);
  const there = scene.matrixWorld.clone().invert().multiply(mesh.matrixWorld), back = there.clone().invert(), p = mesh.geometry.attributes.position, v = new THREE.Vector3(), out = new Float32Array(p.count * 3);
  const wheel = (z: number) => (z > 0 ? 1.485 : -1.31), boxes = new Map<string, { a: number; b: number; x: number; y: number }>();
  const polar = () => { const y = v.y - 0.38, z = v.z - wheel(v.z); return { key: `${v.x > 0}${v.z > 0}`, y, z, r: Math.hypot(y, z), t: Math.atan2(y, z) }; };
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(there); const q = polar(), b = boxes.get(q.key) ?? { a: 9, b: 0, x: 0, y: 0 }; b.a = Math.min(b.a, q.r); b.b = Math.max(b.b, q.r); b.x += Math.cos(q.t); b.y += Math.sin(q.t); boxes.set(q.key, b); }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(there); const q = polar(), b = boxes.get(q.key)!, mid = Math.atan2(b.y, b.x), off = Math.atan2(Math.sin(q.t - mid), Math.cos(q.t - mid));
    const r = 0.12 + ((q.r - b.a) / (b.b - b.a)) * 0.135, t = mid + off * 2.3;
    v.set(v.x + Math.sign(v.x) * 0.035, 0.38 + Math.sin(t) * r, wheel(v.z) + Math.cos(t) * r).applyMatrix4(back).toArray(out, i * 3);
  }
  mesh.geometry.setAttribute("position", new THREE.BufferAttribute(out, 3)); mesh.geometry.computeBoundingSphere();
}

/** Matte black with dark wheels and red calipers, after the car that hangs in the cafe. `other` swaps in different paint (scripts/render-white-car.mjs). */
export function paintCar(scene: THREE.Object3D, other: Record<string, (m: THREE.MeshStandardMaterial) => THREE.Material> = {}) {
  const std = (o: THREE.MeshStandardMaterialParameters, g?: number, outline?: number) => lit(new THREE.MeshStandardMaterial(o), g, true, outline);
  const looks: Record<string, (m: THREE.MeshStandardMaterial) => THREE.Material> = {
    "Paint 1 Carmine": (m) => std({ color: "#0d0d0e", metalness: 0, roughness: 0.5, aoMap: m.aoMap, aoMapIntensity: 0.6 }, 1.5, 0.15),
    "Paint 2 Carmine": (m) => std({ color: "#08080a", metalness: 0, roughness: 0.4, aoMap: m.aoMap, aoMapIntensity: 0.5 }, 1.2, 0.13),
    Glass: () => std({ color: "#050404", metalness: 0, roughness: 0.02, transparent: true, opacity: 0.88, depthWrite: false }, 1.2, 0.08),
    "Interior 3 Carmine": (m) => std({ color: "#8c6f55", roughness: 0.6, metalness: 0, aoMap: m.aoMap }, 0.3), // taupe leather
    // Satin black. Partly non-metal on purpose: a pure metal only mirrors the dark room, and thin spokes then sparkle
    Rim2: () => std({ color: "#1f1d1c", metalness: 0.4, roughness: 0.45 }, 0.6, 0.22),
    Rim1: () => std({ color: "#191716", metalness: 0.4, roughness: 0.48 }, 0.6, 0.22),
    Tiretread: (m) => std({ color: "#0d0c0b", roughness: 0.88, normalMap: m.normalMap, normalScale: new THREE.Vector2(0.16, 0.16) }, 0.08, 0.12),
    Tireside: () => std({ color: "#0f0e0d", roughness: 0.8 }, 0.1, 0.12),
    Disc: () => std({ color: "#4a4642", metalness: 0.5, roughness: 0.55 }, 0.1),
    Brake: (m) => std({ color: new THREE.Color("#ff0d04").multiplyScalar(1.5), metalness: 0, roughness: 0.4, aoMap: m.aoMap, aoMapIntensity: 0.3 }), // brighter than paint can be, because it sits in the shade of the wheel
    Mirror: () => std({ color: "#c9c4bd", metalness: 1, roughness: 0.04 }),
    ...other,
  };
  const lamps = { head: null as THREE.MeshStandardMaterial | null, tail: null as THREE.MeshStandardMaterial | null };
  const made = new Map<THREE.Material, THREE.Material>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const old = mesh.material as THREE.MeshStandardMaterial;
    let m = made.get(old);
    if (!m) {
      m = looks[old.name]?.(old) ?? (/light/.test(old.name) ? lit(old, 0) : lit(old, /Mechanical|Trim|Panel/.test(old.name) ? 0 : 0.6, true, 0.1)); // hidden parts must not catch the ceiling
      m.name = old.name; made.set(old, m); // keeps its name, so painting twice gives the same result
      if (old.name === "Headlight") { lamps.head = old; old.emissive.set("#fff1d6"); old.color.set("#22201d"); }
      if (old.name === "Brakelight") { lamps.tail = old; old.emissive.set("#ff1a08"); }
      if (old.name === "Signallight") old.emissiveIntensity = 0.15;
    }
    mesh.material = m;
    if (old.name === "Brake" && !other.Brake) growCalipers(mesh, scene);
    if (/Interior|Floormat|Hardware|Dashboard/.test(old.name)) mesh.visible = false; // behind the dark glass, never seen
    mesh.layers.set(CAR);
    if (/Paint|Rim|Tire|Headlight|Glass/.test(old.name)) mesh.layers.enable(MIRRORED);
    if (old.name === "Glass") mesh.renderOrder = 2;
  });
  return lamps;
}

/**
 * A flat bar whose edges fade over exactly one pixel, worked out in the shader. Rails, cables and the LED strip use it:
 * they are long, thin and nearly straight, which is where ordinary antialiasing still shows steps.
 */
const lineMaterial = (color: string, upright = false) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tubes: L.tubes, strip: L.strip, tint: { value: new THREE.Color(color) }, glow: { value: 0 } },
  vertexShader: "varying vec2 u; varying vec3 p; void main(){ u = uv; p = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }",
  fragmentShader: `varying vec2 u; varying vec3 p; uniform vec3 tint; uniform float tubes[5], strip, glow; ${FINISH} void main(){
    float a = ${upright ? "u.x" : "u.y"}, x = abs(a * 2. - 1.), w = fwidth(a) * 2.;
    float light = .03 + .12 * strip; for (int i = 0; i < 5; i++) { float d = p.x - (-3.6 + 1.8 * float(i)); light += tubes[i] * .26 * exp(-d * d * .5); }
    float round = ${upright ? "1. - x * x * .75" : ".35 + .65 * a"};
    gl_FragColor = vec4(mix(tint * light * round, tint, glow), 1. - smoothstep(1. - 1.5 * w, 1., x));
    gl_FragColor.rgb = gammaOut(gl_FragColor.rgb);
  }`,
});

/** Soft round glow, drawn as light only. */
const glowMaterial = (color: string, frag: string) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 }, tint: { value: new THREE.Color(color) } },
  vertexShader: "varying vec2 u; varying vec3 n, e; void main(){ u = uv; vec4 v = modelViewMatrix * vec4(position,1.); n = normalMatrix * normal; e = -v.xyz; gl_Position = projectionMatrix * v; }",
  fragmentShader: `varying vec2 u; varying vec3 n, e; uniform float on; uniform vec3 tint; void main(){ float a; ${frag} gl_FragColor = vec4(tint * a * on, 1.); }`,
});

function HangingCar({ portrait }: { portrait: boolean }) {
  const { scene } = use(loadCar());
  const built = useMemo(() => ({ lamps: paintCar(scene), hooks: HOOKS, head: HEADS }), [scene]);

  useEffect(() => { L.body = body.current; return () => { L.body = null; }; }, []);
  const pivot = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), cables = useRef<THREE.Group>(null);
  const flare = useMemo(() => glowMaterial("#ffe9c8", "vec2 c = u - .5; float d = length(c) * 2.; a = (.95 * exp(-d * d * 150.) + .34 * exp(-d * 8.) + .5 * exp(-abs(c.y) * 150.) * exp(-abs(c.x) * 9.)) * smoothstep(1., .55, d);"), []);
  const beam = useMemo(() => glowMaterial("#ffe6c4", "float k = abs(dot(normalize(n), normalize(e))), z = 1. - u.y; a = smoothstep(.01, .2, z) * pow(u.y, 1.6) * pow(k, 1.7) * (.25 + .03 * sin(z * 17. + u.x * 12.));"), []);
  const steel = useMemo(() => lit(new THREE.MeshStandardMaterial({ color: "#5d5853", metalness: 0.6, roughness: 0.6 }), 0), []), wire = useMemo(() => lineMaterial("#75695d", true), []);
  const cone = useMemo(() => { const g = new THREE.CylinderGeometry(0.06, 1.0, 5.4, 48, 1, true); g.translate(0, -2.7, 0); g.rotateX(-Math.PI / 2 + 0.07); return g; }, []);
  const s = useRef({ a: 0, v: 0, last: 0, vel: 0 }), v = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, dt) => {
    const c = s.current, h = Math.min(dt, 1 / 30), calm = useStore.getState().reduced, now = scrollY / innerHeight;
    // A pendulum: scrolling pushes the hoist, the car follows, then settles
    c.vel += ((now - c.last) / Math.max(dt, 1e-3) - c.vel) * (1 - Math.exp(-h * 9)); c.last = now;
    const push = calm ? 0 : THREE.MathUtils.clamp(c.vel, -3, 3) * 0.42;
    c.v += (-7.2 * c.a - 0.85 * c.v - push) * h;
    c.a = THREE.MathUtils.clamp(c.a + c.v * h, -0.13, 0.13);
    const t = clock.elapsedTime, idle = calm ? 0 : 1;
    pivot.current!.rotation.set(c.a * 0.22 + idle * Math.sin(t * 0.53) * 0.004, 0, c.a + idle * Math.sin(t * 0.71) * 0.006);
    body.current!.rotation.set(0, (portrait ? 0.56 : 0.62) + c.a * 0.5 + idle * Math.sin(t * 0.37) * 0.012, 0);
    pivot.current!.updateMatrixWorld();
    built.hooks.forEach((p, i) => {
      v.copy(p).add(SEAT); body.current!.localToWorld(v); pivot.current!.worldToLocal(v);
      const cable = cables.current!.children[i], len = 3.2 - v.y; // up through the ceiling
      cable.position.set(v.x, v.y, v.z); cable.children[0].scale.y = len; cable.children[0].position.y = len / 2;
    });
    built.head.forEach((p, i) => { v.copy(p).add(SEAT); body.current!.localToWorld(v); L.lamps.value[i].copy(v); });
    const on = L.head.value;
    if (built.lamps.head) built.lamps.head.emissiveIntensity = 0.05 + on * 9;
    if (built.lamps.tail) built.lamps.tail.emissiveIntensity = 0.1 + on * 3;
    flare.uniforms.on.value = beam.uniforms.on.value = on;
  });
  return (
    <group position-y={ROOF + 0.6}>
      <group ref={pivot}>
        <group position={[portrait ? 0 : 0.1, -(ROOF + 0.6) + (portrait ? 0.2 : 0.24), 0]} rotation-z={portrait ? -0.16 : -0.25}>
          <group ref={body}>
            <primitive object={scene} position={SEAT} />
            {built.head.map((p, i) => (
              <group key={i} position={[p.x + SEAT.x, p.y + SEAT.y, p.z + SEAT.z]}>
                <mesh geometry={cone} material={beam} renderOrder={4} />
                <Flare material={flare} />
              </group>
            ))}
          </group>
        </group>
        <group ref={cables} position-y={0}>
          {built.hooks.map((_, i) => (
            <group key={i}>
              <mesh material={wire} renderOrder={1}><planeGeometry args={[0.03, 1]} /></mesh>
              <mesh material={steel} position-y={0.1} layers={CAR}><cylinderGeometry args={[0.026, 0.026, 0.17, 12]} /></mesh>
              <mesh material={steel} position-y={0.005} layers={CAR}><sphereGeometry args={[0.036, 16, 10]} /></mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

/** Always turned to the camera. */
function Flare({ material }: { material: THREE.Material }) {
  const ref = useRef<THREE.Mesh>(null), q = useMemo(() => new THREE.Quaternion(), []);
  useFrame(({ camera }) => { const m = ref.current!; m.parent!.getWorldQuaternion(q).invert(); m.quaternion.copy(q).multiply(camera.quaternion);
    m.position.copy(camera.position); m.parent!.worldToLocal(m.position).setLength(0.75); }); // toward the camera, clear of the bodywork
  return <mesh ref={ref} material={material} renderOrder={5}><planeGeometry args={[1.9, 1.9]} /></mesh>;
}

/** Wall, floor, ceiling tubes and the staircase with its light strip, after the real cafe. */
function Room({ lamp }: { lamp: React.RefObject<THREE.DirectionalLight | null> }) {
  const plaster = useMemo(() => {
    const N = 256, d = new Uint8Array(N * N * 4), grid = (c: number, seed: number) => { const g = Array.from({ length: c * c }, (_, i) => { const v = Math.sin((i + 1) * 12.9898 + seed) * 43758.5453; return v - Math.floor(v); }); return (x: number, y: number) => { const X = (x / N) * c, Y = (y / N) * c, i = Math.floor(X), j = Math.floor(Y), sm = (t: number) => t * t * (3 - 2 * t), u = sm(X - i), v = sm(Y - j), at = (a: number, b: number) => g[(a % c) + (b % c) * c]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
    const a = grid(8, 1), b = grid(32, 5), c = grid(128, 9);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 * (0.56 * a(x, y) + 0.28 * b(x, y) + 0.16 * c(x, y)); d[i + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }, []);
  const wall = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { tubes: L.tubes, strip: L.strip, head: L.head, plaster: { value: plaster } },
    vertexShader: `varying vec3 p, c; varying float ends; uniform float tubes[5], strip, head; void main(){
      p = (modelMatrix * vec4(position,1.)).xyz; c = vec3(.012, .009, .007);
      ends = smoothstep(5.4, 3.2, abs(dot(p.xy - vec2(-1.2, -.42), vec2(${Math.cos(SLOPE).toFixed(4)}, ${Math.sin(SLOPE).toFixed(4)})))) * strip;
      for (int i = 0; i < 5; i++) { float x = p.x - (-3.6 + 1.8 * float(i)); c += vec3(1., .9, .78) * tubes[i] * .13 * exp(-x * x * .9) * smoothstep(-2.6, 2.7, p.y); }
      // washed a little brighter behind the car, so that black reads against it
      c += vec3(1., .88, .72) * (tubes[0] + tubes[1] + tubes[2] + tubes[3] + tubes[4]) * .062 * exp(-pow(p.x - .3, 2.) * .07 - pow(p.y - .55, 2.) * .3);
      c += vec3(1., .85, .6) * head * .1 * exp(-pow(distance(p.xy, vec2(3.6, -.9)), 2.) * .3);
      gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }`,
    fragmentShader: `varying vec3 p, c; varying float ends; uniform sampler2D plaster; ${FINISH}
      void main(){
        float d = dot(p.xy - vec2(-1.2, -.42), vec2(${Math.sin(-SLOPE).toFixed(4)}, ${Math.cos(-SLOPE).toFixed(4)})), g = exp(-abs(d) * 1.5);
        vec3 col = vec3(.36, .3, .26) * (.82 + .35 * texture2D(plaster, p.xy * .175).r) * (c + vec3(1., .66, .32) * ends * (.42 * g + .5 * g * g * g * g) * (d < 0. ? 1. : .5));
        if (p.y < ${FLOOR.toFixed(2)}) col = vec3(0.); // nothing below the floor
        col += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .004; // hides banding
        gl_FragColor = vec4(col, 1.);
        gl_FragColor.rgb = gammaOut(gl_FragColor.rgb);
      }`,
  }), [plaster]);
  const floor = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, blending: THREE.NoBlending, // "transparent" only so that it is painted in order with the thin lines
    uniforms: { tubes: L.tubes, strip: L.strip, head: L.head, car: L.car, },
    vertexShader: "varying vec3 p; void main(){ p = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }",
    fragmentShader: `varying vec3 p; uniform float strip, head; uniform vec2 car; ${TUBE_GLSL}${FINISH}
      float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 g = p.xz / .9, w = fwidth(g); vec2 s = sin(g * 3.14159), sw = w * 3.14159;
        float chk = smoothstep(-1., 1., s.x / max(sw.x, .001)) , chz = smoothstep(-1., 1., s.y / max(sw.y, .001));
        float tile = mix(chk, 1. - chk, chz);
        vec3 base = mix(vec3(.012, .008, .007), vec3(.4, .335, .27), tile * (1. - smoothstep(.35, 1., max(w.x, w.y))) + .4 * smoothstep(.35, 1., max(w.x, w.y)));
        float all = (tubes[0] + tubes[1] + tubes[2] + tubes[3] + tubes[4]) / 5.;
        vec3 light = vec3(1., .9, .78) * .02;
        for (int i = 0; i < 5; i++) { float x = p.x - (-3.6 + 1.8 * float(i)); light += vec3(1., .9, .78) * tubes[i] * .09 * exp(-x * x * .22); }
        light += vec3(1., .66, .32) * strip * .22 * exp(-max(0., p.z + 3.4) * .9) * exp(-pow(p.x - 1.6, 2.) * .14);
        vec2 q = (p.xz - car - vec2(.1, .1)) * vec2(.5, .8); light *= 1. - .62 * all * exp(-dot(q, q) * 1.1);
        // the headlights' pool, stretched along the beam
        vec2 b = mat2(.75, -.66, .66, .75) * (p.xz - car - vec2(2.9, 1.0)); light += vec3(1., .86, .62) * head * .42 * exp(-(b.x * b.x * .1 + b.y * b.y * .55));
        vec3 eye = normalize(cameraPosition - p), r = reflect(-eye, vec3(0., 1., 0.)); float f = .05 + .95 * pow(1. - eye.y, 5.);
        vec3 col = base * light + f * tubeAt(p, r, .02 + .015 * h(floor(g))) * vec3(1., .92, .8) * .55;
        float t = (${WALL.toFixed(2)} - p.z) / min(r.z, -.001); vec2 m = (p + r * t).xy; // the strip mirrored in the polish
        float d = dot(m - vec2(-1.2, -.42), vec2(${Math.sin(-SLOPE).toFixed(4)}, ${Math.cos(-SLOPE).toFixed(4)}));
        col += f * strip * vec3(1., .62, .28) * (exp(-abs(d) * 9.) * .8 + exp(-abs(d) * 2.) * .16);
        col *= smoothstep(9., 4., length(p.xz)) * smoothstep(7.8, 3.6, p.z) * (1. - .82 * smoothstep(-2.4, 1.6, p.z)); // darker toward the heading
        col += (h(gl_FragCoord.xy) - .5) * .004;
        gl_FragColor = vec4(col, 1.);
        gl_FragColor.rgb = gammaOut(gl_FragColor.rgb);
      }`,
  }), []);
  const sheen = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    uniforms: { head: L.head, lamps: L.lamps, mirror: L.mirror, mirrorAt: L.mirrorAt, mirrorOn: L.mirrorOn },
    vertexShader: "varying vec3 p; void main(){ p = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }",
    fragmentShader: `varying vec3 p; uniform float head, mirrorOn; uniform vec3 lamps[2]; uniform sampler2D mirror; uniform mat4 mirrorAt; ${FINISH}
      void main(){
        vec2 g = p.xz / .9, s = sin(g * 3.14159); float tile = step(s.x * s.y, 0.); vec3 col = vec3(0.);
        if (head > 0.) for (int i = 0; i < 2; i++) { // each lamp's long streak in the polish, always pointing at the viewer
          vec2 to = lamps[i].xz - cameraPosition.xz, at = p.xz - cameraPosition.xz, n = normalize(to); float side = (n.x * at.y - n.y * at.x) / max(dot(n, at), .1) * 8.;
          col += head * vec3(1., .85, .6) * (.13 * exp(-side * side * 26.) + .05 * exp(-side * side * 3.)) * (.45 + .55 * tile);
        }
        if (mirrorOn > 0.) { // the car, blurred. The mirror sits a little high so its image falls inside the frame
          vec3 m3 = cameraPosition + (p - cameraPosition) * (${MIRROR_Y.toFixed(2)} - cameraPosition.y) / (${FLOOR.toFixed(2)} - cameraPosition.y);
          vec4 k = mirrorAt * vec4(m3, 1.); vec2 uvm = k.xy / k.w;
          vec3 m = vec3(0.); float all = 0.; for (int i = 0; i < 9; i++) { float a = float(i) * 2.4, q = sqrt((float(i) + .5) / 9.), k9 = 1. - .7 * q; m += k9 * min(texture2D(mirror, uvm + vec2(cos(a) * .022, sin(a) * .06) * q, 3.2).rgb, vec3(.34)); all += k9; }
          col += mirrorOn * pow(m / all, vec3(2.)) * (.34 + .1 * tile) * (1. - smoothstep(.6, 4.2, p.z)); // very soft, and fading out toward the heading
        }
        gl_FragColor = vec4(gammaOut(col * smoothstep(9., 4., length(p.xz)) * smoothstep(7.8, 3.6, p.z)), 1.);
      }`,
  }), []);
  // One flat quad per tube holds the lamp, its smooth edge and the glow around it
  const tube = useMemo(() => TUBE_X.map(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { on: { value: 0 } },
    vertexShader: "varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec2 q; uniform float on; void main(){
      vec2 d = abs(q) - vec2(.055, 2.5), w = fwidth(q) * .75; float a = (1. - smoothstep(-w.x, w.x, d.x)) * (1. - smoothstep(-w.y, w.y, d.y));
      float g = length(max(d, 0.)), halo = on * (.3 * exp(-g * 11.) + .1 * exp(-g * 4.)) * smoothstep(.6, .3, g);
      vec3 lamp = mix(vec3(.11, .105, .1), vec3(1., .985, .94), on);
      gl_FragColor = vec4(lamp * a + vec3(1., .9, .74) * halo * (1. - a), a);
    }`,
  })), []);
  const led = useMemo(() => lineMaterial("#ffcf8a"), []), rail = useMemo(() => lineMaterial("#2a231f"), []), wood = useMemo(() => lineMaterial("#8a3c1c"), []);
  const iron = useMemo(() => lit(new THREE.MeshStandardMaterial({ color: "#050404", roughness: 0.5, metalness: 0.4 }), 0.5), []);
  const steps = useRef<THREE.InstancedMesh>(null), posts = useRef<THREE.InstancedMesh>(null);
  const tubeGeo = useMemo(() => new THREE.PlaneGeometry(1.4, 6.3).rotateX(Math.PI / 2), []);
  const RUN = 11, N = 27;
  useEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < N; i++) { const x = (i / (N - 1) - 0.5) * RUN * Math.cos(SLOPE); o.position.set(x, x * Math.tan(SLOPE) + 0.1, 0); o.scale.set(1, 1, 1); o.updateMatrix(); steps.current!.setMatrixAt(i, o.matrix); }
    for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * RUN * Math.cos(SLOPE); o.position.set(x, x * Math.tan(SLOPE) + 0.62, 0.42); o.updateMatrix(); posts.current!.setMatrixAt(i, o.matrix); }
    steps.current!.instanceMatrix.needsUpdate = posts.current!.instanceMatrix.needsUpdate = true;
  }, []);
  useFrame(({ scene }) => {
    const t = L.tubes.value, sum = t.reduce((a, b) => a + b) / 5;
    tube.forEach((m, i) => { m.uniforms.on.value = t[i]; });
    led.uniforms.glow.value = L.strip.value; L.lift.value = 0.16 * L.strip.value + 0.84 * sum;
    scene.environmentIntensity = 0.03 + 0.09 * L.strip.value + 0.62 * sum;
    if (lamp.current) lamp.current.intensity = 0.02 + 2.6 * sum;
    L.car.value.set(0.35, 0.3); // the still room uses the car's resting place
  });
  return (
    <>
      <mesh layers={ROOM} renderOrder={0} material={wall} position={[0, 0.4, WALL]}><planeGeometry args={[26, 12, 130, 60]} /></mesh>
      {/* painted in two parts: a strip behind the stairs, then the rest over their foot */}
      <mesh layers={ROOM} renderOrder={1} material={floor} position={[0, FLOOR, -3.05]} rotation-x={-Math.PI / 2}><planeGeometry args={[26, 0.7]} /></mesh>
      <mesh layers={ROOM} renderOrder={8} material={floor} position={[0, FLOOR, 2.65]} rotation-x={-Math.PI / 2}><planeGeometry args={[26, 10.7]} /></mesh>
      <mesh renderOrder={0} material={sheen} position={[0, FLOOR, 2.65]} rotation-x={-Math.PI / 2}><planeGeometry args={[26, 10.7]} /></mesh>
      {TUBE_X.map((x, i) => <mesh key={x} layers={ROOM} renderOrder={9} material={tube[i]} position={[x, ROOF, -0.2]}><primitive object={tubeGeo} attach="geometry" /></mesh>)}
      <group position={[-1.2, -0.3, WALL + 0.55]}>
        <mesh layers={ROOM} renderOrder={2} material={iron} rotation-z={SLOPE} position-y={-0.02}><boxGeometry args={[RUN, 0.16, 0.07]} /></mesh>
        <mesh layers={ROOM} renderOrder={3} material={led} rotation-z={SLOPE} position={[0, -0.14, 0.05]}><planeGeometry args={[RUN, 0.045]} /></mesh>
        <instancedMesh layers={ROOM} renderOrder={4} ref={steps} args={[undefined, iron, N]} frustumCulled={false}><boxGeometry args={[0.4, 0.045, 0.8]} /></instancedMesh>
        <instancedMesh layers={ROOM} renderOrder={5} ref={posts} args={[undefined, iron, 9]} frustumCulled={false}><boxGeometry args={[0.045, 1.05, 0.045]} /></instancedMesh>
        {[0.34, 0.54, 0.74, 0.94].map((y) => <mesh key={y} layers={ROOM} renderOrder={6} material={rail} rotation-z={SLOPE} position={[0, y, 0.45]}><planeGeometry args={[RUN, 0.03]} /></mesh>)}
        <mesh layers={ROOM} renderOrder={7} material={wood} rotation-z={SLOPE} position={[0, 1.16, 0.46]}><planeGeometry args={[RUN, 0.065]} /></mesh>
      </group>
    </>
  );
}

/** The render targets behind the layers, and the two quads that put them on screen. */
function useLayers() {
  return useMemo(() => {
    const flat = { depthBuffer: false, resolveDepthBuffer: false, resolveStencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    const room = new THREE.WebGLRenderTarget(4, 4, { ...flat, samples: 4 }), car = new THREE.WebGLRenderTarget(4, 4, { ...flat, depthBuffer: true, samples: 4 });
    const mirror = new THREE.WebGLRenderTarget(384, 206, { resolveDepthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const quad = (t: THREE.WebGLRenderTarget, over: boolean) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false, transparent: over, blending: over ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { t: { value: t.texture }, box: { value: new THREE.Vector4(0, 0, 1, 1) } }, // box: left, bottom, width, height, as parts of the screen
        vertexShader: "varying vec2 u; uniform vec4 box; void main(){ u = uv; gl_Position = vec4((box.xy + uv * box.zw) * 2. - 1., 0., 1.); }",
        fragmentShader: "varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, u); }",
      }));
      m.frustumCulled = false; m.renderOrder = over ? 2 : -1; return m;
    };
    const low = new THREE.PerspectiveCamera(), near = new THREE.PerspectiveCamera(); low.layers.set(MIRRORED); near.layers.set(CAR);
    L.mirror.value = mirror.texture;
    return { room, car, mirror, roomQuad: quad(room, false), carQuad: quad(car, true), low, near };
  }, []);
}
type Layers = ReturnType<typeof useLayers>;

const CORNERS = [-1.3, 1.3].flatMap((x) => [-0.02, 1.17].flatMap((y) => [-1.96, 2.44].map((z) => new THREE.Vector3(x, y, z).add(SEAT))));

/** While warming up, only one part of the picture is drawn per frame: 1 room, 2 car, 3 mirror, 4 everything together. */
function Painter({ layers, every, sharp, part }: { layers: Layers; every: number; sharp: number; part: React.RefObject<number> }) {
  const mem = useRef({ n: 0, lights: "", w: 0, h: 0, k: 0, boxW: 0, boxH: 0 }), v = useMemo(() => new THREE.Vector3(), []), px = useMemo(() => new THREE.Vector2(), []);
  useEffect(() => () => { layers.room.dispose(); layers.car.dispose(); layers.mirror.dispose(); }, [layers]);
  useFrame(({ gl, scene, camera }) => {
    const c = camera as THREE.PerspectiveCamera, m = mem.current, { room, car, low, near } = layers;
    gl.getDrawingBufferSize(px); const W = px.x, H = px.y, body = L.body, cw = Math.round(W * sharp), ch = Math.round(H * sharp); m.n++; // cw, ch: the screen in the car's own pixels
    const only = part.current; if (!body || !only) return; // still being prepared
    // where the car is on screen
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1; body.updateWorldMatrix(true, false);
    for (const p of CORNERS) { v.copy(p).applyMatrix4(body.matrixWorld).project(c); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const bw = ((x1 - x0) / 2) * cw, bh = ((y1 - y0) / 2) * ch, resized = W !== m.w || H !== m.h;
    if (resized || sharp !== m.k || bw > m.boxW || bh > m.boxH) { // with room to swing, so this happens once
      m.boxW = Math.ceil(bw * 1.12 + 24); m.boxH = Math.ceil(bh * 1.2 + 24); car.setSize(m.boxW, m.boxH); m.k = sharp;
      if (resized) { room.setSize(W, H); m.w = W; m.h = H; m.lights = ""; }
    }
    gl.autoClear = true;
    const lights = [L.strip.value, ...L.tubes.value, L.head.value].map((x) => x.toFixed(2)).join();
    if (only !== 2 && only !== 3 && lights !== m.lights && (m.n % 3 === 1 || m.lights === "")) { // at most every third frame while a lamp flickers
      m.lights = lights; c.layers.set(ROOM); gl.setClearColor("#050302", 1); gl.setRenderTarget(room); gl.render(scene, c); c.layers.set(0);
    }
    if (only === 1) { gl.setRenderTarget(null); return; }
    const left = Math.round(((x0 + x1) / 4 + 0.5) * cw - m.boxW / 2), bottom = Math.round(((y0 + y1) / 4 + 0.5) * ch - m.boxH / 2); // whole pixels, so the image does not swim
    near.position.copy(c.position); near.quaternion.copy(c.quaternion); near.fov = c.fov; near.aspect = c.aspect; near.near = c.near; near.far = c.far;
    near.setViewOffset(cw, ch, left, ch - bottom - m.boxH, m.boxW, m.boxH); near.updateMatrixWorld();
    gl.setClearColor(0, 0); if (only !== 3) { gl.setRenderTarget(car); gl.render(scene, near); }
    (layers.carQuad.material as THREE.ShaderMaterial).uniforms.box.value.set(left / cw, bottom / ch, m.boxW / cw, m.boxH / ch);
    // the car again from below the floor: small, every few frames, blurred by the floor shader
    L.mirrorOn.value = 1;
    if (only === 2) { gl.setRenderTarget(null); return; }
    if (only === 3 || m.n % every === 0) {
      c.getWorldDirection(v); low.fov = c.fov; low.aspect = c.aspect; low.near = c.near; low.far = c.far; low.updateProjectionMatrix();
      low.position.set(c.position.x, 2 * MIRROR_Y - c.position.y, c.position.z); low.lookAt(low.position.x + v.x, low.position.y - v.y, low.position.z + v.z); low.updateMatrixWorld();
      L.mirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(low.projectionMatrix).multiply(low.matrixWorldInverse);
      gl.setRenderTarget(layers.mirror); gl.render(scene, low);
    }
    gl.setRenderTarget(null); if (only === 3) return;
    gl.setClearColor("#050302", 1); gl.render(scene, c);
  }, 1); // a priority above zero hands drawing over to this function
  return <><primitive object={layers.roomQuad} /><primitive object={layers.carQuad} /></>;
}

/** Works out which lights are on from the scroll position. Each one stutters like a real tube as it starts. */
function Switches({ section, ready }: { section: React.RefObject<HTMLElement | null>; ready: React.RefObject<boolean> }) {
  const since = useRef<number[]>(Array(7).fill(-1));
  useFrame(() => {
    const el = section.current;
    if (!el || !ready.current) return;
    const p = -el.getBoundingClientRect().top / innerHeight, t = performance.now() / 1000, calm = useStore.getState().reduced; // not the canvas clock: that returns to 0 after every pause, which made the lights negative
    const level = [STRIP, ...TUBES, HEADLIGHTS].map((at, i) => {
      if (p < at) { since.current[i] = -1; return 0; }
      if (since.current[i] < 0) since.current[i] = t;
      const a = Math.max(0, t - since.current[i]); // a light is never less than off
      if (calm) return 1;
      if (i === 0) return Math.min(1, a / 0.7);
      if (i === 6) return a < 0.13 ? 1 : a < 0.28 ? 0 : a < 0.41 ? 1 : a < 0.56 ? 0 : Math.min(1, 0.6 + (a - 0.56) * 2); // two flashes, then on
      return a < 0.05 ? 0.7 : a < 0.12 ? 0.05 : a < 0.17 ? 0.9 : a < 0.27 ? 0.12 : Math.min(1, 0.55 + (a - 0.27) * 2.2);
    });
    L.strip.value = level[0]; L.tubes.value = level.slice(1, 6); L.head.value = level[6];
    const on = level.filter((x) => x > 0).length;
    if (el.dataset.lights !== String(on)) el.dataset.lights = String(on);
    const lit = (0.14 + 0.86 * (level.slice(1, 6).reduce((a, b) => a + b) / 5)).toFixed(3); if (el.style.getPropertyValue("--lit") !== lit) el.style.setProperty("--lit", lit);
  });
  return null;
}

/**
 * Gets everything ready long before the garage is on screen, in small slices: one shader, texture or layer at a time, each in its own frame
 * and only while the page is resting. If the visitor is almost there already, it no longer waits for a rest.
 */
function WarmUp({ flag, part, stage, view, section, onReady }: { view: Layers; flag: React.RefObject<boolean>; part: React.RefObject<number>; section: React.RefObject<HTMLElement | null>; stage: React.RefObject<THREE.Group | null>; onReady: () => void }) {
  const { gl, scene, camera } = useThree(), jobs = useRef<(() => void)[] | null>(null), busy = useRef(0), wait = useRef(0), done = useRef(false);
  useFrame(() => {
    if (done.current || !scene.environment || !L.body) return;
    if (!resting() && section.current!.getBoundingClientRect().top > innerHeight * 1.4) return;
    if (!jobs.current) {
      const textures = new Set<THREE.Texture>(), seen = new Set<THREE.Material>(), list: (() => void)[] = [];
      const compile = (o: THREE.Object3D, layered: boolean) => () => {
        busy.current++; if (layered) { view.near.layers.enableAll(); gl.setRenderTarget(view.car); }
        void gl.compileAsync(o, layered ? view.near : camera, scene).catch(() => {}).then(() => { busy.current--; });
        if (layered) { gl.setRenderTarget(null); view.near.layers.set(CAR); }
      };
      stage.current!.traverse((o) => {
        const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; const m = mesh.material as THREE.MeshStandardMaterial; if (seen.has(m)) return; seen.add(m);
        for (const t of [m.map, m.aoMap, m.normalMap, m.emissiveMap, m.metalnessMap, m.roughnessMap]) if (t) textures.add(t);
        list.push(compile(o, !o.layers.isEnabled(0)));
      });
      for (const o of [view.roomQuad, view.carQuad]) list.push(compile(o, false));
      for (const t of textures) list.push(() => gl.initTexture(t));
      for (const k of [1, 2, 3, 4]) list.push(() => { stage.current!.visible = true; part.current = k; });
      jobs.current = list; return;
    }
    // Refreshed inside the garage: the page is still covered, so there is nothing to keep smooth
    if (!useStore.getState().revealed) while (jobs.current.length > 4) jobs.current.shift()!();
    if (part.current && part.current < 4) { part.current = 0; wait.current = 2; return; } // that part was drawn in the last frame
    if (wait.current-- > 0) return;
    const late = section.current!.getBoundingClientRect().top < innerHeight; // already on screen: a dark room hurts more than a busy frame
    if (jobs.current.length <= 4 && busy.current) return; // shaders link in the background
    if (jobs.current.length) { let n = late && jobs.current.length > 4 ? Math.min(4, jobs.current.length - 4) : 1; while (n--) jobs.current.shift()!(); wait.current = late ? 0 : 1; return; }
    done.current = true; part.current = 5; flag.current = true; onReady();
  });
  return null;
}

function Eye({ portrait }: { portrait: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const c = camera as THREE.PerspectiveCamera, a = size.width / size.height;
    c.fov = 28; c.position.set(portrait ? 0 : 0.25, -0.35, portrait ? Math.min(23, 9.5 / a) : Math.max(9.4, 15.2 / a));
    c.lookAt(portrait ? 0 : 0.25, portrait ? -0.75 : -0.12, 0); c.updateProjectionMatrix();
  }, [camera, size, portrait]);
  return null;
}

export default function Garage({ section, live, mobile }: { section: React.RefObject<HTMLElement | null>; live: boolean; mobile: boolean }) {
  const [tier, setTier] = useState(0), [shown, setShown] = useState(false), ready = useRef(false), part = useRef(0), stage = useRef<THREE.Group>(null), lamp = useRef<THREE.DirectionalLight>(null);
  const [portrait, setPortrait] = useState(() => innerWidth < innerHeight);
  useEffect(() => { const f = () => setPortrait(innerWidth < innerHeight); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  const view = useLayers();
  // Fixed for the whole picture. If a computer cannot keep up, the floor reflection is refreshed less often, and then only the car,
  // which moves and is antialiased, is drawn a little smaller. The room, lights, railing and cables never lose sharpness.
  const dpr = mobile ? Math.min(2, devicePixelRatio) : Math.min(1.95, Math.max(1.5, devicePixelRatio));
  const sharp = [1, 1, 0.88, 0.78][tier];
  return (
    <div className="size-full transition-opacity duration-700" data-garage-live={live} data-garage-ready={shown} data-garage-tier={tier} style={{ opacity: shown ? 1 : 0 }}>
      {/* resize: by default the canvas waits for scrolling to stop before it appears */}
      <Canvas resize={{ scroll: false, debounce: 0 }} dpr={dpr} frameloop={live || !shown ? "always" : "never"} onCreated={({ gl }) => { gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; }} camera={{ fov: 28, near: 0.5, far: 40, position: [0, 0, 10] }}
        gl={{ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }}>
        {shown && <Governor tier={tier} onChange={(n) => setTier((t) => Math.min(3, Math.max(0, t + n)))} />}
        <Environment frames={1} resolution={128}>
          <color attach="background" args={["#0d0a08"]} />
          <Lightformer form="rect" intensity={1.6} color="#ffe9cf" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[9, 5, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#ffb067" position={[-1, 0.4, -5]} rotation-z={SLOPE} scale={[9, 0.7, 1]} />
          {/* two long softboxes on the camera side draw the line along the doors */}
          <Lightformer form="rect" intensity={9} color="#ffeeda" position={[1, 1.1, 7]} target={[0, 0, 0]} scale={[15, 0.7, 1]} />
          <Lightformer form="rect" intensity={2.2} color="#ffdcb8" position={[2, -1.6, 7]} target={[0, 0, 0]} scale={[15, 1.6, 1]} />
          <Lightformer form="rect" intensity={0.12} color="#b98a63" position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} />
        </Environment>
        <Eye portrait={portrait} />
        <Switches section={section} ready={ready} />
        {DEBUG && <Debug name="garage" tier={tier} values={() => { const el = section.current!, f = (x: number) => x.toFixed(2);
          return `headlights ${f(L.head.value)}  strip ${f(L.strip.value)}  tubes ${L.tubes.value.map(f).join(" ")}\nfade: heading ${el.style.getPropertyValue("--lit")}  car edge ${f(L.lift.value)}  reflection ${L.mirrorOn.value}  position ${f(-el.getBoundingClientRect().top / innerHeight)}`; }} />}
        <Suspense fallback={null}>
          <group ref={stage} visible={false}><Room lamp={lamp} /><HangingCar portrait={portrait} /></group>
          <directionalLight ref={lamp} position={[1.5, 5, 6]} color="#fff0dc" onUpdate={(l) => l.layers.enableAll()} />
          <Painter layers={view} every={tier === 0 ? 3 : 8} sharp={sharp} part={part} />
          <WarmUp flag={ready} part={part} section={section} stage={stage} view={view} onReady={() => { setShown(true); useStore.getState().set({ garageReady: true }); }} />
        </Suspense>
      </Canvas>
    </div>
  );
}
