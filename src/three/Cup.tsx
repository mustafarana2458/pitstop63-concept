"use client";
import { useFrame } from "@react-three/fiber";
import { use, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Drink } from "@/lib/drinks";
import { cupAt, FULL } from "@/lib/lap";
import { rig } from "@/lib/store";
import * as geo from "./geometry";
import { biscuitTextures, hash, LIQUIDS, liquidTexture, logoMask, noise, paperTextures } from "./textures";

/**
 * Clear plastic without a transmission pass. Real transmission renders the scene again per frame,
 * which integrated GPUs cannot afford with six cups. Instead the wall is nearly invisible face-on
 * and gains opacity at grazing angles and wherever it catches a light.
 */
function plastic(tint = "#ffffff", base = 0.07) {
  const m = new THREE.MeshPhysicalMaterial({
    color: tint, roughness: 0.09, metalness: 0, transparent: true, opacity: base, depthWrite: false, envMapIntensity: 1.5, side: THREE.FrontSide,
  });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
      float rimF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6);
      float glint = dot(totalSpecular, vec3(0.333));
      diffuseColor.a = clamp(opacity + rimF * 0.45 + glint * 3.2, 0.0, 0.95);
      outgoingLight += min(totalSpecular * 3.5, vec3(0.7));
      #include <opaque_fragment>`);
  };
  return m;
}

/**
 * Ice, placed by instance matrices in the cup's own space. A cube near the wall is pressed into the thin gap between drink and wall, so it can never leave the cup.
 * It takes its colour from the drink right around it, a little paler, and its lower half melts away into the coffee.
 */
function iceMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.2, envMapIntensity: 0.55, transparent: true, depthWrite: false }), drink = { value: map };
  m.onBeforeCompile = (s) => {
    s.uniforms.drink = drink;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCup; varying float vUp;").replace("#include <project_vertex>", `
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
      float inside = mix(${geo.COLD.r0.toFixed(3)}, ${geo.COLD.r1.toFixed(3)}, clamp(mvPosition.y / ${geo.COLD.h.toFixed(2)}, 0.0, 1.0)) - 0.005;
      float far = max(length(mvPosition.xz), 0.001), mid = length(instanceMatrix[3].xz), reach = 0.27 * length(instanceMatrix[0].xyz);
      float back = 1.0 - clamp((far - mid + reach) / (1.4 * reach + 0.0001), 0.0, 1.0), near = 1.0 - smoothstep(0.2, 0.34, inside - mid);
      mvPosition.xz *= mix(min(far, inside), inside - 0.2 * back * back * back, near) / far; mvPosition.y = max(mvPosition.y, 0.05);
      vCup = mvPosition.xyz; vUp = (mvPosition.y - instanceMatrix[3].y) / (reach + 0.0001);
      mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCup; varying float vUp; uniform sampler2D drink;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 around = textureLod(drink, vec2(atan(vCup.x, vCup.z) / 6.28318 + vNormal.x * 0.012, vCup.y / ${geo.COLD.h.toFixed(2)} - 0.02 + vNormal.y * 0.015), 3.0).rgb;
        diffuseColor.rgb = mix(around * 1.45 + vec3(0.05, 0.03, 0.012), vec3(0.82, 0.78, 0.72), smoothstep(2.0, 2.35, vCup.y)); // still clear while it falls`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = diffuseColor.rgb * 0.24;")
      .replace("#include <opaque_fragment>", `
        float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
        diffuseColor.a = 0.5 * smoothstep(-0.75, 0.35, vUp) * smoothstep(0.02, 0.5, facing);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "ice";
  return m;
}

/** Two-ink print. The mask is sampled slightly sharper than default so small lettering stays crisp. */
function print(mask: THREE.Texture, ink: string, stripe: string) {
  const m = new THREE.MeshStandardMaterial({ map: mask, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  m.onBeforeCompile = (s) => {
    s.uniforms.inkA = { value: new THREE.Color(ink) }; s.uniforms.inkB = { value: new THREE.Color(stripe) };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 inkA; uniform vec3 inkB;")
      .replace("#include <map_fragment>", `
        vec2 k = texture2D(map, vMapUv, -0.7).rg;
        diffuseColor = vec4(mix(inkA, inkB, k.g / max(k.r + k.g, 0.001)), min(1.0, k.r + k.g));`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * 0.16;");
  };
  return m;
}

/**
 * The latte that fills and empties. At full level it is identical to the plain liquid material.
 * Instead of cutting the mesh, everything above the level is pressed down onto it, which also forms the surface.
 */
function lapLiquid(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.26, roughness: 0.32, side: THREE.DoubleSide });
  const u = { uLevel: { value: FULL }, uMilk: { value: 1 }, uSyrup: { value: 1 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    const H = geo.COLD.h.toFixed(2);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uLevel;")
      .replace("#include <uv_vertex>", `#include <uv_vertex>\n vMapUv.y = min(vMapUv.y, uLevel / ${H}); vEmissiveMapUv = vMapUv;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (transformed.y > uLevel) {
          float wall = mix(${geo.COLD.r0.toFixed(3)}, ${geo.COLD.r1.toFixed(3)}, uLevel / ${H}) - 0.02;
          transformed.xz *= min(1.0, wall / max(length(transformed.xz), 0.001));
          transformed.y = uLevel;
        }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uLevel, uMilk, uSyrup; vec3 brew;")
      .replace("#include <map_fragment>", `
        brew = texture2D(map, vMapUv).rgb;
        if (uSyrup < 1.0) brew = mix(vec3(0.86, 0.75, 0.61), brew, max(uSyrup, smoothstep(0.08, 0.12, vMapUv.y)));
        if (uMilk < 1.0) {
          float a = vMapUv.x * 6.28318, v = vMapUv.y, top = uLevel / ${H};
          float n = 0.5 + 0.2 * sin(a * 2.0 + v * 17.0 + uMilk * 5.0) + 0.18 * sin(a * 3.0 - v * 23.0 + 1.7) + 0.12 * sin(a * 7.0 + v * 41.0 - uMilk * 7.0);
          vec3 shot = mix(vec3(0.028, 0.007, 0.002), vec3(0.10, 0.028, 0.007), smoothstep(0.0, top, v));
          shot = mix(shot, vec3(0.46, 0.2, 0.062), smoothstep(top - 0.03, top - 0.012, v)); // crema
          brew = mix(shot, brew, smoothstep(0.0, 0.35, uMilk * 1.5 - v / max(top, 0.01) * 0.55 - n * 0.55));
        }
        diffuseColor.rgb *= brew;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= brew;");
  };
  return m;
}

type NutName = "peanut" | "pistachio" | "crumb";

/** Lets the browser paint between pieces of work, so the start lights never stutter. */
const breathe = () => new Promise<void>((r) => setTimeout(r));

async function buildAssets(q: number) {
  const seg = Math.round(112 * q);
  const mask = logoMask(), paper = paperTextures(), baked = biscuitTextures();
  await breathe();
  const liquid: Record<string, THREE.Material> = {};
  for (const id of LIQUIDS) {
    await breathe();
    const map = liquidTexture(id);
    // A little emission stands in for light passing through the drink.
    liquid[id] = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.26, roughness: 0.32, side: THREE.DoubleSide });
  }
  await breathe();
  const shapes = {
    shell: geo.coldShell(seg), liquidGeo: geo.coldLiquid(seg), lid: geo.clearLid(seg), foam: geo.foamCap(q),
    hot: geo.hotBody(seg), trim: geo.hotTrim(seg), cream: geo.whippedCream(q), biscuit: geo.biscuit(q),
    coldLogo: geo.decal(geo.coldR, 1.27, 1.04), hotLogo: geo.decal(geo.hotR, 1.08, 0.96),
    pourGeo: new THREE.CylinderGeometry(1, 0.8, 1, 14), straw: new THREE.CylinderGeometry(0.042, 0.042, 0.95, 14), ice: new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.045),
  };
  await breathe();
  const seats = geo.creamSeats(shapes.cream, Math.round(520 * (0.3 + 0.7 * q)));
  await breathe();
  const set = (seed: number, flesh: string, skin: string) => [0, 1, 2].map((k) => geo.nutShard(seed + k * 1.37, flesh, skin));
  const chop = (seed: number, ...tones: [string, string][]) => tones.map(([flesh, skin], k) => geo.nutShard(seed + k * 1.37, flesh, skin, 1));
  const nuts = {
    peanut: chop(1.1, ["#dcb98a", "#a9713f"], ["#cfa36e", "#7d4a26"], ["#e6cda6", "#b98752"], ["#8d5a34", "#4f2a17"]),
    pistachio: chop(5.3, ["#a09a58", "#6b683a"], ["#cbb868", "#9c8742"], ["#8c5a3e", "#4e2c20"], ["#8b8c52", "#5c5c36"], ["#a87a50", "#6a3a26"]),
    crumb: set(3.2, "#c9813f", "#96521f"),
  };
  return {
    ...shapes, seats, nuts, coat: geo.rimCoat(seg), coated: geo.coatSeats(Math.round(1300 * (0.35 + 0.65 * q))),
    coatMat: { peanut: new THREE.MeshStandardMaterial({ color: "#8a5c36", roughness: 0.5 }), pistachio: new THREE.MeshStandardMaterial({ color: "#5f4a28", roughness: 0.5 }) } as Record<string, THREE.Material>,
    plastic: plastic(), printWhite: print(mask, "#ffffff", "#ffffff"), printMaroon: print(mask, "#f8f2ea", "#5f201b"), liquid, lapLiquid: lapLiquid((liquid["salted-caramel-latte"] as THREE.MeshStandardMaterial).map!),
    pourMat: new THREE.MeshStandardMaterial({ roughness: 0.3 }), beanMat: new THREE.MeshStandardMaterial({ color: "#4a2413", roughness: 0.36 }), bean: geo.bean(q * 0.7),
    iceMat: Object.fromEntries(LIQUIDS.map((id) => [id, iceMaterial((liquid[id] as THREE.MeshStandardMaterial).map!)])) as Record<string, THREE.Material>,
    foamMat: new THREE.MeshStandardMaterial({ color: "#fffdf8", roughness: 0.55, emissive: "#fff8ea", emissiveIntensity: 0.26, side: THREE.DoubleSide }),
    creamMat: new THREE.MeshStandardMaterial({ color: "#fdf4e6", roughness: 0.4, side: THREE.DoubleSide }),
    paper: new THREE.MeshStandardMaterial({ color: "#ab9b8f", map: paper.shade, bumpMap: paper.grain, bumpScale: 0.4, roughness: 0.82, side: THREE.DoubleSide }),
    paperWhite: new THREE.MeshStandardMaterial({ color: "#f6f1ea", bumpMap: paper.grain, bumpScale: 0.4, roughness: 0.65, side: THREE.DoubleSide }),
    black: new THREE.MeshStandardMaterial({ color: "#14100e", roughness: 0.35 }),
    biscuitMat: new THREE.MeshStandardMaterial({ map: baked.map, bumpMap: baked.bump, bumpScale: 5, roughness: 0.8, side: THREE.DoubleSide }),
    nutMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
  };
}
/** All six cups share one set of geometry and materials, built once per quality level. */
const built = new Map<number, Promise<Awaited<ReturnType<typeof buildAssets>>>>();
function useAssets(q: number) {
  let p = built.get(q);
  if (!p) built.set(q, (p = buildAssets(q)));
  return use(p);
}

/** ring = pieces around the edge of the cream, top = pieces scattered over it */
const TOPPING: Record<string, { nut: NutName; ring: number; top: number; size: number }> = {
  "peanut-butter-hot-chocolate": { nut: "peanut", ring: 0.4, top: 0.55, size: 0.05 },
  "biscoff-hot-chocolate": { nut: "crumb", ring: 0.35, top: 0.8, size: 0.04 },
  "pistachio-white-chocolate": { nut: "pistachio", ring: 0.4, top: 0.5, size: 0.054 },
};

function Topping({ id, q }: { id: string; q: number }) {
  const a = useAssets(q), t = TOPPING[id], group = useRef<THREE.Group>(null);
  const shards = a.nuts[t.nut], per = Math.ceil(a.seats.length / shards.length);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), spin = new THREE.Quaternion(), c = new THREE.Color();
    const rnd = (i: number, k: number) => hash(i, k, 25);
    shards.forEach((_, v) => {
      const m = group.current!.children[v] as THREE.InstancedMesh;
      let n = 0;
      for (let i = v; i < a.seats.length; i += shards.length) {
        const seat = a.seats[i], ring = seat.r > 0.59;
        if (rnd(i, 9) > (ring ? t.ring : t.top)) continue;
        // Mostly fine crumbs with a few big pieces, like nuts from a chopper
        const s = t.size * (0.4 + 0.85 * rnd(i, 5) ** 2);
        o.quaternion.setFromUnitVectors(up, seat.n).multiply(spin.setFromAxisAngle(up, i * 2.4));
        o.position.copy(seat.p).addScaledVector(seat.n, s * 0.3); // sunk in, never hovering
        const lim = 0.772 - s, r = Math.hypot(o.position.x, o.position.z);
        if (r > lim) { o.position.x *= lim / r; o.position.z *= lim / r; }
        o.scale.set(s, s * (0.6 + 0.4 * rnd(i, 7)), s * (0.65 + 0.55 * rnd(i, 8))); // chips and slivers, not balls
         o.updateMatrix();
        m.setMatrixAt(n, o.matrix); m.setColorAt(n, c.setScalar(0.82 + 0.36 * rnd(i, 6))); n++;
      }
      m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true;
    });
  }, [a, shards, t]);
  return <group ref={group}>{shards.map((g, i) => <instancedMesh key={i} args={[g, a.nutMat, per]} frustumCulled={false} />)}</group>;
}

/** A rim dipped in sauce and rolled in chopped nuts, thick enough to hide the white edge. */
function CoatedRim({ nut, q }: { nut: NutName; q: number }) {
  const a = useAssets(q), group = useRef<THREE.Group>(null), shards = a.nuts[nut], per = Math.ceil(a.coated.length / shards.length);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), spin = new THREE.Quaternion(), c = new THREE.Color();
    shards.forEach((_, v) => {
      const m = group.current!.children[v] as THREE.InstancedMesh; let n = 0;
      for (let i = v; i < a.coated.length; i += shards.length) {
        const seat = a.coated[i], s = 0.029 + 0.031 * hash(i, 5, 43) ** 1.6;
        o.quaternion.setFromUnitVectors(up, seat.n).multiply(spin.setFromAxisAngle(up, i * 2.4));
        o.position.copy(seat.p).addScaledVector(seat.n, s * 0.22); // more than half of it sits in the coat
        o.scale.set(s * (0.8 + 0.5 * hash(i, 6, 43)), s * 0.85, s * (0.8 + 0.5 * hash(i, 7, 43))); o.updateMatrix();
        m.setMatrixAt(n, o.matrix); m.setColorAt(n, c.setScalar(0.78 + 0.4 * hash(i, 8, 43))); n++;
      }
      m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true;
    });
  }, [a, shards]);
  return <><mesh geometry={a.coat} material={a.coatMat[nut]} /><group ref={group}>{shards.map((g, i) => <instancedMesh key={i} args={[g, a.nutMat, per]} frustumCulled={false} />)}</group></>;
}

/** Height of the lowest cream or foam in each drink. Every cube, y below this line, keeps its top under it. */
const LINE: Record<string, number> = { "sea-salt-vanilla-latte": 1.9, "cold-foam-americano": 2.0, "salted-caramel-latte": 1.76 }, LAP = "salted-caramel-latte";
const ICE = Array.from({ length: 17 }, (_, i) => {
  const ang = i * 2.39996, s = 0.66 + 0.34 * noise(i * 1.7, 4.5, 1.5), y = -0.24 * s - 0.17 * ((i * 0.37) % 1);
  return { ang, y, s, spin: [0.7 * Math.sin(i * 5), ang + 0.5 * Math.sin(i * 2), 1.4 * Math.cos(i * 3)] as const };
});

const cube = new THREE.Object3D();
function setIce(m: THREE.InstancedMesh, i: number, y: number, r: number, size: number) {
  const k = ICE[i]; cube.position.set(Math.sin(k.ang) * r, y, Math.cos(k.ang) * r); cube.rotation.set(...k.spin); cube.scale.setScalar(Math.max(size, 1e-4)); cube.updateMatrix(); m.setMatrixAt(i, cube.matrix);
}

/** Black straw. On phones it is cut short so it stays below the price. */
function Straw({ q, short }: { q: number; short: boolean }) {
  const a = useAssets(q);
  return <mesh geometry={a.straw} material={a.black} position={short ? [0.125, 2.49, -0.08] : [0.17, 2.66, -0.1]} scale-y={short ? 0.36 : 1} rotation={[-0.06, 0, -0.13]} />;
}

const PILE = Array.from({ length: 44 }, (_, i) => {
  const y = 0.13 + Math.floor(i / 9) * 0.1, r = Math.sqrt(hash(i, 1, 31)) * (geo.coldR(y) - 0.16), a = i * 2.39996 + hash(i, 2, 31);
  return { x: Math.sin(a) * r, y, z: Math.cos(a) * r, late: hash(i, 3, 31) * 0.3 + (i / 44) * 0.3, r: [hash(i, 4, 31) * 6, hash(i, 5, 31) * 6] };
});

/** The one cup that drives the whole lap: hero, story, tunnel and menu card. Same parts as Cup, moved by scroll. */
export function LapCup({ q, shortStraw }: { q: number; shortStraw: boolean }) {
  const a = useAssets(q), lid = useRef<THREE.Group>(null), ice = useRef<THREE.InstancedMesh>(null), beans = useRef<THREE.InstancedMesh>(null);
  const liquid = useRef<THREE.Mesh>(null), pour = useRef<THREE.Mesh>(null), done = useRef(-1), o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const s = Math.min(9, Math.max(5, rig.s)); // nothing inside changes outside the story
    if (s === done.current) return;
    done.current = s;
    const c = cupAt(s), u = a.lapLiquid.userData.u;
    u.uLevel.value = c.level; u.uMilk.value = c.milk; u.uSyrup.value = c.syrup;
    liquid.current!.visible = c.level > 0.05;
    lid.current!.visible = c.lidUp < 1;
    lid.current!.position.y = c.lidUp * 2.7; lid.current!.rotation.z = c.lidUp * 0.35;
    ice.current!.visible = c.iceSize > 0;
    ICE.forEach((k, i) => {
      const t = Math.min(1, Math.max(0, c.iceDrop * 1.7 - (i / 17) * 0.7)), y = Math.min(LINE[LAP] + k.y, c.level - 0.06) + 3.2 * (1 - t * t), size = k.s * c.iceSize;
      const r = Math.max(0, geo.coldR(Math.min(y, 2.3)) - 0.155 * k.s) * (0.45 + 0.55 * t ** 6);
      setIce(ice.current!, i, y, r, t > 0 || c.iceDrop >= 1 ? size : 0);
    });
    ice.current!.instanceMatrix.needsUpdate = true;
    beans.current!.visible = c.beansOn;
    if (c.beansOn) {
      PILE.forEach((b, i) => {
        const t = Math.min(1, Math.max(0, (c.beans - b.late) / 0.4)), up = (1 - t * t) * 4;
        o.position.set(b.x, b.y + up, b.z); o.rotation.set(b.r[0] + up * 2, b.r[1] + up, 0); o.scale.setScalar(0.135); o.updateMatrix(); beans.current!.setMatrixAt(i, o.matrix);
      });
      beans.current!.instanceMatrix.needsUpdate = true;
    }
    const p = c.pour, len = p ? p.tail - p.head : 0;
    pour.current!.visible = len > 0.01;
    if (p) { pour.current!.position.y = p.head + len / 2; pour.current!.scale.set(p.r, len, p.r); a.pourMat.color.set(p.color); }
  });
  return (
    <group>
      <mesh ref={liquid} geometry={a.liquidGeo} material={a.lapLiquid} />
      <instancedMesh ref={ice} args={[a.ice, a.iceMat[LAP], ICE.length]} frustumCulled={false} renderOrder={2} />
      <instancedMesh ref={beans} args={[a.bean, a.beanMat, PILE.length]} frustumCulled={false} visible={false} />
      <mesh ref={pour} geometry={a.pourGeo} material={a.pourMat} visible={false} />
      <group ref={lid}><mesh geometry={a.lid} material={a.plastic} renderOrder={4} /><Straw q={q} short={shortStraw} /></group>
      <mesh geometry={a.shell} material={a.plastic} renderOrder={3} />
      <mesh geometry={a.coldLogo} material={a.printWhite} renderOrder={5} />
    </group>
  );
}

function Ice({ id, q }: { id: string; q: number }) {
  const a = useAssets(q), ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => { ICE.forEach((k, i) => { const y = LINE[id] + k.y; setIce(ref.current!, i, y, geo.coldR(y) - 0.155 * k.s, k.s); }); ref.current!.instanceMatrix.needsUpdate = true; }, [a, id]);
  return <instancedMesh ref={ref} args={[a.ice, a.iceMat[id], ICE.length]} frustumCulled={false} renderOrder={2} />;
}

export function Cup({ drink, q, shortStraw = false }: { drink: Drink; q: number; shortStraw?: boolean }) {
  const a = useAssets(q);
  if (drink.cup === "hot") {
    const nut = TOPPING[drink.id].nut;
    return (
      <group>
        <mesh geometry={a.hot} material={a.paper} />
        <mesh geometry={a.trim} material={a.paperWhite} />
        <mesh geometry={a.hotLogo} material={a.printMaroon} renderOrder={5} />
        <mesh geometry={a.cream} material={a.creamMat} />
        <Topping id={drink.id} q={q} />
        {nut !== "crumb" && <CoatedRim nut={nut} q={q} />}
        {drink.id.startsWith("biscoff") && <mesh geometry={a.biscuit} material={a.biscuitMat} position={[0.12, 2.47, -0.16]} rotation={[-0.2, -0.12, 0.09]} />}
      </group>
    );
  }
  const foam = drink.id === "cold-foam-americano";
  return (
    <group>
      <mesh geometry={a.liquidGeo} material={a.liquid[drink.id]} />
      <Ice id={drink.id} q={q} />
      {foam ? <mesh geometry={a.foam} material={a.foamMat} /> : (
        <>
          <mesh geometry={a.lid} material={a.plastic} renderOrder={4} />
          <Straw q={q} short={shortStraw} />
        </>
      )}
      <mesh geometry={a.shell} material={a.plastic} renderOrder={3} />
      <mesh geometry={a.coldLogo} material={a.printWhite} renderOrder={5} />
    </group>
  );
}
