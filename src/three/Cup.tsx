"use client";
import { use, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Drink } from "@/lib/drinks";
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

type NutName = "peanut" | "pistachio" | "crumb";

/** Lets the browser paint between pieces of work, so the start lights never stutter. */
const breathe = () => new Promise<void>((r) => setTimeout(r));

async function buildAssets(q: number) {
  const seg = Math.round(112 * q);
  const mask = logoMask(), paper = paperTextures(), baked = biscuitTextures();
  await breathe();
  const liquid: Record<string, THREE.Material> = {};
  for (const [id, paint] of Object.entries(LIQUIDS)) {
    await breathe();
    const map = liquidTexture(paint); // soft gradients, so a small texture is enough
    // A little emission stands in for light passing through the drink.
    liquid[id] = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.26, roughness: 0.32, side: THREE.DoubleSide });
  }
  await breathe();
  const shapes = {
    shell: geo.coldShell(seg), liquidGeo: geo.coldLiquid(seg), lid: geo.clearLid(seg), foam: geo.foamCap(q),
    hot: geo.hotBody(seg), trim: geo.hotTrim(seg), cream: geo.whippedCream(q), biscuit: geo.biscuit(q),
    coldLogo: geo.decal(geo.coldR, 1.27, 1.04), hotLogo: geo.decal(geo.hotR, 1.08, 0.96),
    straw: new THREE.CylinderGeometry(0.042, 0.042, 0.95, 14), ice: new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.045),
  };
  const seats: geo.Seat[] = [], total = Math.round(520 * (0.3 + 0.7 * q));
  for (let i = 0; i < total; i += 40) { await breathe(); seats.push(...geo.creamSeats(shapes.cream, i, Math.min(total, i + 40), total)); }
  await breathe();
  const set = (seed: number, flesh: string, skin: string) => [0, 1, 2].map((k) => geo.nutShard(seed + k * 1.37, flesh, skin));
  const nuts = { peanut: set(1.1, "#e3bd82", "#9a5a2c"), pistachio: [...set(5.3, "#b9c04f", "#6f7a2a"), geo.nutShard(9.7, "#a8683f", "#5a2a20")], crumb: set(3.2, "#c9813f", "#96521f") };
  return {
    ...shapes, seats, nuts,
    plastic: plastic(), printWhite: print(mask, "#ffffff", "#ffffff"), printMaroon: print(mask, "#f8f2ea", "#5f201b"), liquid,
    iceMat: plastic("#fff3e0", 0.13),
    foamMat: new THREE.MeshStandardMaterial({ color: "#f8ead6", roughness: 0.42, side: THREE.DoubleSide }),
    creamMat: new THREE.MeshStandardMaterial({ color: "#fdf4e6", roughness: 0.4, side: THREE.DoubleSide }),
    paper: new THREE.MeshStandardMaterial({ color: "#ab9484", map: paper.shade, bumpMap: paper.grain, bumpScale: 0.4, roughness: 0.82, side: THREE.DoubleSide }),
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
  "peanut-butter-hot-chocolate": { nut: "peanut", ring: 1, top: 0.6, size: 0.052 },
  "biscoff-hot-chocolate": { nut: "crumb", ring: 0.35, top: 0.8, size: 0.04 },
  "pistachio-white-chocolate": { nut: "pistachio", ring: 1, top: 0.55, size: 0.052 },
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

function Ice({ q }: { q: number }) {
  const a = useAssets(q);
  const cubes = useMemo(() => Array.from({ length: 17 }, (_, i) => {
    const ang = i * 2.39996, y = 1.5 + 0.42 * ((i * 0.37) % 1), s = 0.72 + 0.5 * noise(i * 1.7, 4.5, 1.5), r = geo.coldR(y) - 0.155 * s;
    return { s, p: [Math.sin(ang) * r, y, Math.cos(ang) * r] as const, r: [0.7 * Math.sin(i * 5), ang + 0.5 * Math.sin(i * 2), 1.4 * Math.cos(i * 3)] as const };
  }), []);
  return cubes.map((c, i) => <mesh key={i} geometry={a.ice} material={a.iceMat} position={c.p} rotation={c.r} scale={c.s} renderOrder={2} />);
}

export function Cup({ drink, q }: { drink: Drink; q: number }) {
  const a = useAssets(q);
  if (drink.cup === "hot") {
    return (
      <group>
        <mesh geometry={a.hot} material={a.paper} />
        <mesh geometry={a.trim} material={a.paperWhite} />
        <mesh geometry={a.hotLogo} material={a.printMaroon} renderOrder={5} />
        <mesh geometry={a.cream} material={a.creamMat} />
        <Topping id={drink.id} q={q} />
        {drink.id.startsWith("biscoff") && <mesh geometry={a.biscuit} material={a.biscuitMat} position={[0.12, 2.47, -0.16]} rotation={[-0.2, -0.12, 0.09]} />}
      </group>
    );
  }
  const foam = drink.id === "cold-foam-americano";
  return (
    <group>
      <mesh geometry={a.liquidGeo} material={a.liquid[drink.id]} />
      <Ice q={q} />
      {foam ? <mesh geometry={a.foam} material={a.foamMat} /> : (
        <>
          <mesh geometry={a.lid} material={a.plastic} renderOrder={4} />
          <mesh geometry={a.straw} material={a.black} position={[0.17, 2.66, -0.1]} rotation={[-0.06, 0, -0.13]} />
        </>
      )}
      <mesh geometry={a.shell} material={a.plastic} renderOrder={3} />
      <mesh geometry={a.coldLogo} material={a.printWhite} renderOrder={5} />
    </group>
  );
}
