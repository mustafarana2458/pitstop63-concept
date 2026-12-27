import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash, noise } from "./textures";

const lerp = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;

export const COLD = { h: 2.4, r0: 0.5, r1: 0.77 };
export const HOT = { h: 1.95, r0: 0.51, r1: 0.77 };
export const coldR = (y: number) => lerp(COLD.r0, COLD.r1, y / COLD.h);
export const hotR = (y: number) => lerp(HOT.r0, HOT.r1, y / HOT.h);

const V = (x: number, y: number) => new THREE.Vector2(x, y);

/** Lathe whose V coordinate follows height rather than point index. */
function lathe(pts: THREE.Vector2[], seg: number, h: number) {
  const g = new THREE.LatheGeometry(pts, seg);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setY(i, THREE.MathUtils.clamp(p.getY(i) / h, 0, 1));
  return g;
}

/** Clear cup wall with the moulded ribs seen on the real cup, plus a rolled rim. */
export function coldShell(seg: number) {
  const pts = [V(0.001, 0.02), V(COLD.r0 - 0.05, 0.02), V(COLD.r0 - 0.01, 0), V(COLD.r0 + 0.012, 0.03)];
  const step = (y: number, d: number) => { pts.push(V(coldR(y) + d, y), V(coldR(y) + d + 0.016, y + 0.02), V(coldR(y) + d + 0.016, y + 0.045), V(coldR(y) + d, y + 0.07)); };
  step(0.22, 0.008); pts.push(V(coldR(0.8) + 0.008, 0.8), V(coldR(1.5) + 0.008, 1.5));
  step(1.93, 0.008); step(2.13, 0.01);
  pts.push(V(coldR(2.34) + 0.012, 2.34));
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI * 1.5; pts.push(V(0.815 + Math.cos(a) * 0.032, 2.385 + Math.sin(a) * 0.032)); }
  return lathe(pts, seg, COLD.h);
}

export function coldLiquid(seg: number, top = 2.33) {
  const pts = [V(0.001, 0.04)];
  for (let i = 0; i <= 14; i++) { const y = lerp(0.04, top, i / 14); pts.push(V(coldR(y) - 0.02, y)); }
  pts.push(V(0.35, top + 0.02), V(0.001, top + 0.03));
  return lathe(pts, seg, COLD.h);
}

export function clearLid(seg: number) {
  return lathe([V(0.001, 2.47), V(0.6, 2.47), V(0.66, 2.5), V(0.74, 2.5), V(0.8, 2.47), V(0.845, 2.44), V(0.86, 2.4), V(0.852, 2.34)], seg, COLD.h);
}

export function hotBody(seg: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 6; i++) { const y = lerp(0.13, HOT.h, i / 6); pts.push(V(hotR(y), y)); }
  return lathe(pts, seg, HOT.h);
}
export function hotTrim(seg: number) {
  const base = lathe([V(0.001, 0.03), V(HOT.r0 - 0.04, 0.03), V(HOT.r0 - 0.02, 0), V(HOT.r0 + 0.008, 0.015), V(hotR(0.13) + 0.008, 0.13), V(hotR(0.13) - 0.002, 0.14)], seg, HOT.h);
  const rim: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 1.6; rim.push(V(HOT.r1 + 0.012 + Math.cos(a) * 0.036, HOT.h + Math.sin(a) * 0.036)); }
  rim.push(V(HOT.r1 - 0.05, HOT.h - 0.1), V(0.001, HOT.h - 0.1));
  return mergeGeometries([base, lathe(rim, seg, HOT.h)])!;
}

/** Curved panel that hugs the tapered cup wall; the logo is printed on it. */
export function decal(rAt: (y: number) => number, y: number, width: number, seg = 28) {
  const h = width / 3, rm = rAt(y), len = width / rm;
  const g = new THREE.CylinderGeometry(rAt(y + h / 2) + 0.014, rAt(y - h / 2) + 0.014, h, seg, 1, true, -len / 2, len);
  g.translate(0, y, 0);
  return g;
}

/** Generic grid surface: f maps (t, angle) to a point. */
function surface(nt: number, na: number, f: (t: number, a: number) => [number, number, number]) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nt; i++) for (let j = 0; j <= na; j++) { pos.push(...f(i / nt, (j / na) * TAU)); uv.push(j / na, i / nt); }
  for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(); // weld shading where the surface closes
  for (let i = 0; i <= nt; i++) {
    const s = i * (na + 1), e = s + na;
    a.fromBufferAttribute(n, s).add(b.fromBufferAttribute(n, e)).normalize();
    n.setXYZ(s, a.x, a.y, a.z); n.setXYZ(e, a.x, a.y, a.z);
  }
  return g;
}

/** One piped rosette: a star nozzle twisted as it rises. */
function rosette(R: number, H: number, twist: number, q: number) {
  return surface(Math.round(12 * q), Math.round(48 * q), (t, a) => {
    const r = R * Math.pow(1 - t, 0.7) * (1 + 0.17 * Math.cos(6 * a) * (1 - t * 0.6)) + 0.001;
    const b = a + t * twist;
    return [Math.sin(b) * r, H * (t - 0.12 * Math.sin(t * Math.PI)), Math.cos(b) * r];
  });
}
export function whippedCream(q: number) {
  const parts = [
    rosette(0.5, 0.5, 2.6, q).translate(0, 0.02, 0),
    // A bed that fills the cup to the lip, so there are no gaps under the rosettes
    surface(Math.round(10 * q), Math.round(56 * q), (t, a) => { const s = Math.sin(a), c = Math.cos(a), r = t * 0.768; return [s * r, 0.03 + 0.06 * (1 - t ** 6) + 0.03 * (noise(s * r * 7 + 3, 1, c * r * 7) - 0.3), c * r]; }),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    parts.push(rosette(0.27, 0.27 + 0.05 * noise(i, 3, 1), 2.2, q * 0.75).translate(Math.sin(a) * 0.485, 0, Math.cos(a) * 0.485));
  }
  return mergeGeometries(parts)!.translate(0, HOT.h - 0.03, 0);
}

/** Thick foam that sits proud of the rim and runs over it. */
export function foamCap(q: number) {
  return surface(Math.round(26 * q), Math.round(96 * q), (t, a) => {
    const s = Math.sin(a), c = Math.cos(a), n = noise(s * 1.7 * t + 4, 2, c * 1.7 * t) - 0.5 + (noise(s * 5 * t, 6, c * 5 * t) - 0.5) * 0.35;
    if (t < 0.7) {
      const k = t / 0.7;
      return [s * k * 0.85, 2.44 + 0.17 * (1 - k ** 4) + n * 0.09 * (1 - k * 0.6), c * k * 0.85];
    }
    const k = (t - 0.7) / 0.3, drip = 0.13 + 0.24 * Math.pow(noise(s * 2.6, 9, c * 2.6), 2.2);
    const r = 0.85 + Math.sin(k * Math.PI) * 0.055 - k * 0.055;
    return [s * r, 2.44 - drip * k, c * r];
  });
}

/** Coffee bean: a flattened ellipsoid with a crease along one side. */
export function bean(q: number) {
  const g = new THREE.SphereGeometry(1, Math.round(22 * q), Math.round(16 * q));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const crease = z > 0 ? 0.42 * Math.exp(-Math.pow((x - 0.13 * Math.sin(y * 2.6)) / 0.13, 2)) * (1 - y * y * 0.6) : 0;
    p.setXYZ(i, x * 0.7, y, z * (z > 0 ? 0.42 : 0.55) - crease * 0.5);
  }
  g.computeVertexNormals();
  return g;
}

/** Biscuit body: rounded rectangle, scalloped edge, pillowed faces. The relief is a bump map. */
export function biscuit(q: number) {
  const W = 0.45, H = 0.25, r = 0.075, na = Math.round(204 * q), T = 0.1;
  const sx = W - r, sy = H - r, arc = (Math.PI / 2) * r, per = 4 * (sx + sy) + 4 * arc;
  const edge = (s: number): [number, number] => {
    let d = (s % 1) * per, x = 0, y = 0, nx = 0, ny = 0;
    // Walk the outline: four straight sides with a rounded corner after each.
    for (const [px, py, dx, dy, len] of [[-sx, H, 1, 0, 2 * sx], [W, sy, 0, -1, 2 * sy], [sx, -H, -1, 0, 2 * sx], [-W, -sy, 0, 1, 2 * sy]]) {
      if (d <= len) { x = px + dx * d; y = py + dy * d; nx = -dy; ny = dx; break; }
      d -= len;
      if (d <= arc) {
        const a = d / r, cx = Math.sign(px + dx * len) * sx, cy = Math.sign(py + dy * len) * sy, c = Math.cos(a), k = Math.sin(a);
        nx = -dy * c + dx * k; ny = dx * c + dy * k; x = cx + nx * r; y = cy + ny * r; break;
      }
      d -= arc;
    }
    const w = 0.0085 * Math.cos(s * TAU * 34);
    return [x + nx * w, y + ny * w];
  };
  const g = surface(20, na, (t, a) => {
    const front = t <= 0.5, k = front ? t * 2 : (1 - t) * 2, [x, y] = edge(a / TAU);
    const kk = Math.sin((k * Math.PI) / 2) ** 0.8, round = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (kk - 0.84) / 0.16), 2)));
    return [x * kk, y * kk, (front ? 1 : -1) * (T / 2) * round];
  });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (W * 2.06) + 0.5, p.getY(i) / (H * 2.08) + 0.5);
  g.deleteAttribute("normal"); // weld the seam, then smooth across it
  const welded = mergeVertices(g, 1e-5);
  welded.computeVertexNormals();
  return welded;
}

/**
 * A shard of crushed nut: a lumpy kernel, broken along a few soft planes.
 * Broken faces are pale flesh, the outside keeps some skin; both are baked as vertex colours.
 */
export function nutShard(seed: number, flesh: string, skin: string) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 2);
  g.deleteAttribute("uv"); g.deleteAttribute("normal"); g = mergeVertices(g, 1e-3);
  const p = g.attributes.position, v = new THREE.Vector3(), col: number[] = [], c = new THREE.Color(), F = new THREE.Color(flesh), S = new THREE.Color(skin);
  const cuts = [0, 1, 2, 3].map((k) => ({ off: 0.3 + 0.3 * noise(seed * 3.1, k * 2.7, 4.5), n: new THREE.Vector3(noise(seed * 1.7, k * 5.3, 1.5) - 0.5, noise(seed * 2.9, k * 3.3, 2.5) - 0.5, noise(seed * 4.1, k * 4.7, 3.5) - 0.5).normalize() }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const lump = noise(v.x * 1.2 + seed * 7, v.y * 1.2, v.z * 1.2), fine = noise(v.x * 3.4 + seed, v.y * 3.4 + 5, v.z * 3.4);
    v.multiplyScalar(0.72 + lump * 0.5 + (fine - 0.5) * 0.3);
    let broken = 0;
    for (const k of cuts) { const over = v.dot(k.n) - k.off; if (over > 0) { v.addScaledVector(k.n, -over * 0.88); broken = Math.max(broken, Math.min(1, over * 5)); } }
    c.copy(S).lerp(F, Math.min(1, broken + (fine > 0.55 ? 0.6 : 0.12))).multiplyScalar(0.78 + fine * 0.42);
    col.push(c.r, c.g, c.b);
    p.setXYZ(i, v.x, v.y * 0.72, v.z * 0.86);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export type Seat = { p: THREE.Vector3; n: THREE.Vector3; r: number };
/** Finds where crumbs land by dropping rays onto the cream, so every piece rests on a surface inside the rim. */
export function creamSeats(cream: THREE.BufferGeometry, from: number, to: number, count: number): Seat[] {
  const mesh = new THREE.Mesh(cream, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), seats: Seat[] = [];
  for (let i = from; i < to; i++) {
    const ring = i < count * 0.7;
    const r = ring ? 0.61 + 0.13 * Math.sqrt(hash(i, 1, 6)) : Math.sqrt(hash(i, 3, 6)) * 0.6, a = hash(i, 2, 6) * TAU;
    ray.set(new THREE.Vector3(Math.sin(a) * r, 4, Math.cos(a) * r), down);
    const hit = ray.intersectObject(mesh)[0];
    if (hit) { const n = hit.normal!.clone(); if (n.y < 0) n.negate(); seats.push({ p: hit.point.clone(), n, r }); }
  }
  return seats;
}
