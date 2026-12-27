import * as THREE from "three";
import { ITSTOP, P_MARK, P_TRANSFORM as P, SIXTY_THREE, STRIPES } from "@/lib/logo";

/* ---------- value noise ---------- */
export const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const fade = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (a: number, b: number, d: number) => hash(xi + a, yi + b, zi + d);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x: number, y: number, z: number) => noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
const ss = (a: number, b: number, x: number) => fade(Math.min(1, Math.max(0, (x - a) / (b - a))));

type RGB = [number, number, number];
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* ---------- liquids: v is height in the cup, 0 to 1 ---------- */
type Paint = (v: number, cx: number, cz: number) => RGB;
const C = {
  cream: hex("#f6e6cd"), milk: hex("#efe3d2"), vanilla: hex("#e8bd84"), espresso: hex("#a9500f"), amber: hex("#c46a1c"),
  drizzle: hex("#b4540e"), cola: hex("#6b1c0b"), colaDeep: hex("#350b04"), colaGlow: hex("#9a3411"), syrup: hex("#b0702a"), caramel: hex("#93510d"),
};
export const LIQUIDS: Record<string, Paint> = {
  "sea-salt-vanilla-latte": (v, x, z) => {
    const n = fbm(x * 2 + 5, v * 3, z * 2);
    let c = mix(C.vanilla, C.amber, ss(0.28, 0.5, v + (n - 0.5) * 0.28));
    c = mix(c, C.espresso, ss(0.5, 0.74, v + (n - 0.5) * 0.2));
    c = mix(c, C.cream, ss(0.79, 0.825, v + (n - 0.5) * 0.07));
    // Caramel smeared inside the wall: broad soft washes with a few darker runs.
    const wash = noise(x * 2.2 + 9, v * 2.4 + x * 0.8, z * 2.2), run = noise(x * 7 + 2, v * 0.6, z * 7);
    c = mix(c, C.amber, ss(0.5, 0.85, wash) * ss(0.78, 0.92, v) * 0.22);
    return mix(c, C.amber, ss(0.6, 0.68, run) * ss(0.82 + 0.1 * noise(x * 6, 3, z * 6), 0.99, v) * 0.6);
  },
  "cold-foam-americano": (v, x, z) => {
    const n = fbm(x * 1.6, v * 2.2, z * 1.6);
    let c = mix(C.colaDeep, C.cola, ss(0, 0.55, v + (n - 0.5) * 0.4));
    c = mix(c, C.colaGlow, ss(0.62, 0.84, v + (n - 0.5) * 0.3) * 0.75);
    return mix(c, C.cream, ss(0.835, 0.85, v + (n - 0.5) * 0.05));
  },
  "salted-caramel-latte": (v, x, z) => {
    // Vertical streaks: caramel bleeding down into milk.
    const streak = fbm(x * 5 + 3, v * 1.1, z * 5);
    const n = fbm(x * 2, v * 3 + 4, z * 2);
    let c = mix(C.syrup, C.milk, ss(0.045, 0.085, v + (n - 0.5) * 0.03));
    c = mix(c, C.syrup, ss(0.36, 0.52, v + (streak - 0.5) * 0.62));
    c = mix(c, C.caramel, ss(0.5, 0.74, v + (streak - 0.5) * 0.5));
    c = mix(c, C.milk, ss(0.62, 0.66, streak) * ss(0.4, 0.55, v) * 0.55);
    c = mix(c, C.cream, ss(0.815, 0.84, v + (n - 0.5) * 0.05));
    const drip = ss(0.56, 0.62, noise(x * 6 + 20, 1, z * 6)) * ss(0.8 + 0.14 * noise(x * 6, 7, z * 6), 0.985, v);
    return mix(c, C.drizzle, drip * 0.9);
  },
};

export function liquidTexture(paint: Paint, w = 512, h = 192) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(w, h);
  for (let i = 0; i < w; i++) {
    const a = (i / w) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); // sampled on a circle, so there is no seam
    for (let j = 0; j < h; j++) {
      const c = paint(1 - j / (h - 1), x, z), k = (j * w + i) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/**
 * Logo print as two masks: red = lettering, green = stripes. The shader supplies the inks,
 * so edges stay clean instead of blending with the canvas background when scaled down.
 */
export function logoMask() {
  const s = 1.36, cv = document.createElement("canvas");
  cv.width = Math.round(1500 * s); cv.height = Math.round(500 * s);
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height);
  g.scale(s, s); g.translate(-27, -7);
  g.fillStyle = "#f00";
  g.save(); g.translate(P.x, P.y); g.scale(P.s, P.s); g.fill(new Path2D(P_MARK)); g.restore();
  [...ITSTOP, ...SIXTY_THREE].forEach((d) => g.fill(new Path2D(d), "evenodd"));
  g.fillStyle = "#0f0";
  STRIPES.forEach((d) => g.fill(new Path2D(d)));
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 16;
  return t;
}

/** Paper cup: fibre grain for the bump, and soft occlusion under the rim and above the base. */
export function paperTextures() {
  const n = 256, cv = document.createElement("canvas"); cv.width = cv.height = n;
  const g = cv.getContext("2d")!, img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = (i / n) | 0, v = 118 + (hash(x, y, 1) - 0.5) * 46 + (hash(x >> 1, y >> 2, 2) - 0.5) * 44;
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 420; i++) { // pressed fibres
    const x = hash(i, 1, 5) * n, y = hash(i, 2, 5) * n, a = hash(i, 3, 5) * 6.28, l = 4 + hash(i, 4, 5) * 13;
    g.strokeStyle = hash(i, 5, 5) > 0.5 ? "rgba(215,215,215,.3)" : "rgba(45,45,45,.3)";
    g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const grain = new THREE.CanvasTexture(cv);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(9, 4); grain.anisotropy = 8;

  const c2 = document.createElement("canvas"); c2.width = 4; c2.height = 256;
  const h = c2.getContext("2d")!, r = h.createLinearGradient(0, 0, 0, 256);
  r.addColorStop(0, "#8d8580"); r.addColorStop(0.045, "#cfc9c5"); r.addColorStop(0.13, "#fff"); r.addColorStop(0.72, "#fbf9f7"); r.addColorStop(0.93, "#b9b0aa"); r.addColorStop(1, "#8f8680");
  h.fillStyle = r; h.fillRect(0, 0, 4, 256);
  const shade = new THREE.CanvasTexture(c2); shade.colorSpace = THREE.SRGBColorSpace; shade.wrapS = THREE.RepeatWrapping;
  return { grain, shade };
}

/** Biscuit relief: a raised frame, a dotted border and five leaning bars. No lettering, no third-party mark. */
export function biscuitTextures() {
  const W = 512, H = 288, make = (bump: boolean) => {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d")!;
    g.fillStyle = bump ? "#6a6a6a" : "#c98548"; g.fillRect(0, 0, W, H);
    // Each shape is stroked from wide and low to narrow and high, which gives rounded shoulders.
    const steps = 7, tone = (k: number) => (bump ? `rgb(${106 + k * 20},${106 + k * 20},${106 + k * 20})` : `rgba(150,84,34,${0.05 + k * 0.022})`);
    for (let k = 0; k <= steps; k++) {
      g.strokeStyle = g.fillStyle = tone(k); g.lineJoin = g.lineCap = "round";
      const w = 1 - (k / steps) * 0.6;
      g.lineWidth = 15 * w; g.beginPath(); g.roundRect(56, 50, W - 112, H - 100, 26); g.stroke();
      [38, 29, 22, 16, 11].forEach((b, i) => { const x = [128, 200, 262, 315, 359][i]; g.lineWidth = b * w; g.beginPath(); g.moveTo(x - 30, 202); g.lineTo(x + 52, 88); g.stroke(); });
      for (let i = 0; i < 19; i++) for (const y of [27, H - 27]) { g.beginPath(); g.arc(50 + i * 22.9, y, 6 * w, 0, 7); g.fill(); }
      for (let i = 0; i < 9; i++) for (const x of [30, W - 30]) { g.beginPath(); g.arc(x, 56 + i * 22, 6 * w, 0, 7); g.fill(); }
    }
    for (let i = 0; i < 2600; i++) { // baked crumb and pores
      const d = hash(i, 9, 1) > 0.55; g.fillStyle = bump ? (d ? "rgba(20,20,20,.28)" : "rgba(190,190,190,.16)") : (d ? "rgba(112,56,20,.26)" : "rgba(240,190,120,.2)");
      g.beginPath(); g.arc(hash(i, 1, 9) * W, hash(i, 2, 9) * H, 0.7 + hash(i, 3, 9) * 1.7, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; if (!bump) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: make(false), bump: make(true) };
}

/** Out-of-focus bean for the background, so depth of field costs nothing. */
export function softBean() {
  const n = 128, cv = document.createElement("canvas"); cv.width = cv.height = n;
  const g = cv.getContext("2d")!, img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) / n) * 2 - 1, y = (((i / n) | 0) / n) * 2 - 1, d = Math.hypot(x / 0.66, y / 0.95);
    const lit = ss(1, 0, Math.hypot(x + 0.22, y + 0.35) / 0.7) * 46, crease = ss(0.3, 0, Math.abs(x - y * 0.12)) * 20;
    img.data.set([74 + lit - crease, 38 + lit * 0.7 - crease, 22 + lit * 0.5 - crease, 255 * (1 - ss(0.35, 1, d))], i * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function shadowTexture() {
  // Dark tight core where the base touches the ground, plus a wide soft falloff.
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  const ring = (r1: number, stops: [number, number][], x = 128) => { const r = g.createRadialGradient(x, 128, 0, x, 128, r1); stops.forEach(([p, a]) => r.addColorStop(p, `rgba(12,5,2,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); };
  ring(120, [[0, 0.5], [0.4, 0.34], [1, 0]], 134);
  ring(60, [[0, 0.95], [0.8, 0.9], [0.9, 0.45], [1, 0]]);
  return new THREE.CanvasTexture(cv);
}
