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
  cream: hex("#f8ead8"), milk: hex("#efe4d8"), vanilla: hex("#efcba2"), latte: hex("#c08a55"), coffee: hex("#8c4b22"), dark: hex("#6f3413"),
  foam: hex("#fcf5ea"), cola: hex("#6b1c0b"), colaDeep: hex("#350b04"), colaGlow: hex("#9a3411"), syrup: hex("#b88a56"), gold: hex("#c08546"), caramel: hex("#8a4f1c"),
};
const LIQUID: Record<string, Paint> = {
  "sea-salt-vanilla-latte": (v, x, z) => {
    const n = fbm(x * 2 + 5, v * 3, z * 2), m = fbm(x * 4 + 1, v * 5, z * 4);
    let c = mix(C.vanilla, C.latte, ss(0.24, 0.46, v + (n - 0.5) * 0.22));
    c = mix(c, C.coffee, ss(0.4, 0.62, v + (n - 0.5) * 0.24));
    c = mix(c, C.dark, ss(0.56, 0.7, v + (m - 0.5) * 0.3) * 0.6);
    c = mix(c, C.latte, ss(0.7, 0.8, v + (m - 0.5) * 0.22) * 0.55); // cream clouding into the coffee
    return mix(c, C.cream, ss(0.785, 0.83, v + (m - 0.5) * 0.09));
  },
  "cold-foam-americano": (v, x, z) => {
    const n = fbm(x * 1.6, v * 2.2, z * 1.6);
    let c = mix(C.colaDeep, C.cola, ss(0, 0.55, v + (n - 0.5) * 0.4));
    c = mix(c, C.colaGlow, ss(0.62, 0.84, v + (n - 0.5) * 0.3) * 0.75);
    return mix(c, C.foam, ss(0.835, 0.85, v + (n - 0.5) * 0.05));
  },
  "salted-caramel-latte": (v, x, z) => {
    // Coffee hangs in the milk in soft tongues, wispy above and below
    const bend = (noise(x * 3, v * 5, z * 3) - 0.5) * 0.5, tongue = fbm(x * 5 + 3 + bend, v * 1.5, z * 5 + bend), n = fbm(x * 2.4, v * 3 + 4, z * 2.4);
    const low = ss(0.33, 0.5, v + (tongue - 0.5) * 0.52), high = 1 - ss(0.71, 0.79, v + (tongue - 0.5) * 0.3);
    let c = mix(C.syrup, C.milk, ss(0.05, 0.09, v + (n - 0.5) * 0.03));
    c = mix(c, mix(C.gold, C.caramel, ss(0.46, 0.66, v + (n - 0.5) * 0.4)), low * high);
    c = mix(c, C.milk, ss(0.6, 0.7, fbm(x * 7 + 9 + bend, v * 2.2, z * 7)) * low * high * 0.6);
    return mix(c, C.cream, ss(0.76, 0.84, v));
  },
};

/* What sticks to the inside of the wall is drawn as crisp strokes over the soft liquid. a is the angle from the front, v the height. */
type Pen = { g: CanvasRenderingContext2D; x: (a: number) => number; y: (v: number) => number };
const OVER: Record<string, (p: Pen) => void> = {
  // Caramel smeared round the top: broad thin washes, then a web of darker strings
  "sea-salt-vanilla-latte": ({ g, x, y }) => {
    const heavy = (a: number) => 0.4 + 0.6 * Math.exp(-(((a + 0.3) / 1) ** 4)); // most of it on the front left, like the photo
    // Marbled: thin sheets of caramel dragged along the plastic, with darker, thicker edges and strings where it gathered
    const W = 800, T = 84, cv = document.createElement("canvas"); cv.width = W; cv.height = T; const c = cv.getContext("2d")!, img = c.createImageData(W, T);
    for (let i = 0; i < W; i++) {
      const a = (i / W) * Math.PI * 2, X = Math.sin(a), Z = Math.cos(a), h = heavy(a > Math.PI ? a - Math.PI * 2 : a);
      for (let j = 0; j < T; j++) {
        const d = j / T, wx = (noise(X * 3 + 7, d * 3, Z * 3) - 0.5) * 1.5, wy = (noise(X * 3 + 1, d * 3 + 9, Z * 3 + 5) - 0.5) * 1.3;
        const f = fbm(X * 4.2 + wx + d * 0.7, d * 1.5 + wy, Z * 4.2 + wx), g2 = fbm(X * 8 + wx * 1.8 + 3 - d, d * 2.4 + wy * 1.6, Z * 8 + wx * 1.8);
        const low = 1 - ss(0.45 + 0.5 * h, 0.62 + 0.55 * h, d + (g2 - 0.5) * 0.5), sheet = ss(0.48, 0.58, f + (h - 0.62) * 0.3 - d * 0.05), edge = 1 - ss(0, 0.05, Math.abs(f + (h - 0.62) * 0.3 - d * 0.05 - 0.53)), str = 1 - ss(0, 0.045, Math.abs(g2 - 0.5));
        const thick = Math.min(1, edge * 0.8 + str * 0.75 * h + sheet * ss(0.52, 0.66, g2) * 0.7), alpha = Math.min(0.95, sheet * 0.5 + thick * 0.75) * low * (1 - ss(0.72, 0.95, d)), k = (j * W + i) * 4, p = mix([212, 142, 72], [146, 74, 22], thick);
        img.data[k] = p[0]; img.data[k + 1] = p[1]; img.data[k + 2] = p[2]; img.data[k + 3] = alpha * 255;
      }
    }
    c.putImageData(img, 0, 0); g.drawImage(cv, x(0), y(1), x(Math.PI * 2) - x(0), y(1 - 0.27) - y(1));
  },
  // Thin glossy runs from the rim, each with its own length and a rounder end, and a few dark crumbs in the cream
  "salted-caramel-latte": ({ g, x, y }) => {
    const band = g.createLinearGradient(0, y(1), 0, y(0.93)); band.addColorStop(0, "rgba(176,108,50,.5)"); band.addColorStop(1, "rgba(200,130,60,0)"); g.fillStyle = band; g.fillRect(0, 0, 1e4, y(0.9));
    [[-0.84, 0.105, 6], [-0.6, 0.045, 3], [-0.2, 0.065, 3.4], [0.3, 0.13, 5.6], [0.44, 0.05, 2.8], [0.74, 0.1, 6.4], [1.12, 0.06, 3], [1.5, 0.11, 4], [2.1, 0.08, 5], [2.7, 0.12, 4], [-1.3, 0.07, 3.4], [-1.9, 0.12, 4.6], [-2.6, 0.06, 3]].forEach(([a, len, w], i) => {
      const n = 14, wob = (k: number) => x(a) + Math.sin(k * 5 + i * 2) * 1.6, half = (k: number) => w * (1.5 - 1.05 * ss(0, 0.35, k) + 0.5 * ss(0.62, 0.92, k)), side = (s: number, k: number): [number, number] => [wob(k) + s * half(k), y(1 - len * k)];
      const path = () => { g.beginPath(); g.moveTo(...side(-1, 0)); for (let j = 1; j <= n; j++) g.lineTo(...side(-1, j / n)); g.arc(wob(1), y(1 - len), half(1), Math.PI, 0, true); for (let j = n; j >= 0; j--) g.lineTo(...side(1, j / n)); g.closePath(); };
      const body = g.createLinearGradient(x(a) - w, 0, x(a) + w, 0); body.addColorStop(0, "#8a430e"); body.addColorStop(0.45, "#bf6a20"); body.addColorStop(1, "#8f470f");
      path(); g.fillStyle = body; g.fill();
      g.strokeStyle = "rgba(255,224,170,.85)"; g.lineWidth = Math.max(1, w * 0.3); g.lineCap = "round"; g.beginPath(); g.moveTo(wob(0.3) - w * 0.25, y(1 - len * 0.3)); g.lineTo(wob(0.9) - w * 0.25, y(1 - len * 0.9)); g.stroke();
    });
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI + ((i * 0.618 + 0.1) % 1) * Math.PI * 2, v = 0.765 + hash(i, 2, 61) * 0.105, r = 1.8 + hash(i, 3, 61) ** 2 * 4.6;
      g.fillStyle = i % 4 === 3 ? "rgba(150,88,36,.75)" : `rgba(${44 + hash(i, 4, 61) * 26},${24 + hash(i, 4, 61) * 12},14,.92)`;
      g.beginPath(); g.ellipse(x(a), y(v), r * 1.2, r * (0.6 + 0.35 * hash(i, 5, 61)), hash(i, 6, 61) * 3, 0, 7); g.fill();
    }
  },
};
export const LIQUIDS = Object.keys(LIQUID);

export function liquidTexture(id: string, w = 320, h = 120) {
  const paint = LIQUID[id], cv = document.createElement("canvas"), base = document.createElement("canvas"), K = 3.2; // the liquid is soft, so it is worked out small; only the strokes need the pixels
  base.width = w; base.height = h; cv.width = w * K; cv.height = h * K;
  const b = base.getContext("2d")!, img = b.createImageData(w, h);
  for (let i = 0; i < w; i++) {
    const a = (i / w) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); // sampled on a circle, so there is no seam
    for (let j = 0; j < h; j++) {
      const c = paint(1 - j / (h - 1), x, z), k = (j * w + i) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
  }
  b.putImageData(img, 0, 0);
  const g = cv.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(base, 0, 0, w * K, h * K);
  // The front of the cup is the seam of the texture, so strokes are drawn on both sides of it
  for (const turn of [0, 1]) OVER[id]?.({ g, x: (a) => (a / (Math.PI * 2) + turn) * w * K, y: (v) => (1 - v) * h * K });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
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
