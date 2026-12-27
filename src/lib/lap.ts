import { LAST } from "./drinks";

/**
 * The lap, measured in screens of scroll.
 * 0-5 hero drinks, 6-9 coffee story, 9-12 speed tunnel, 12-13 landing in the menu card.
 */
export const STORY = LAST + 1, FINISH = STORY + 3, BRAKE = 12, END = 13;
/** Places the scroll may rest, used by keys and by the settle. */
export const STOPS = [...Array.from({ length: FINISH + 1 }, (_, i) => i), END];

export const CHAPTERS = [
  { word: "Beans", line: "It starts with a handful of beans.", bg: "#b5a58e", ink: "#2a1714" },
  { word: "Espresso", line: "A dark shot of espresso goes in first.", bg: "#96401a", ink: "#fdf2e3" },
  { word: "Milk", line: "Cold milk drops in and starts to swirl.", bg: "#4b2e2a", ink: "#fdf2e3" },
  { word: "Caramel", line: "Salted caramel, a lid, a straw. Ready to roll.", bg: "#cc8430", ink: "#2a1714" },
];
export const NIGHT = { bg: "#120d0b", ink: "#fdf2e3" };

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** Eased 0 to 1 while s goes from a to b. */
export const span = (s: number, a: number, b: number) => smooth((s - a) / (b - a));
const lin = (s: number, a: number, b: number) => clamp01((s - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const FULL = 2.45, SHOT = 0.74, LATTE = 1.86;
const POURS = [
  { a: STORY + 0.08, b: STORY + 0.76, r: 0.034, color: "#3a1608" },
  { a: STORY + 1.08, b: STORY + 1.8, r: 0.05, color: "#f3e6d3" },
  { a: STORY + 2.04, b: STORY + 2.5, r: 0.024, color: "#a9560f" },
];

/** What is inside the cup at scroll position s. A pure function, so it plays backwards exactly. */
export function cupAt(s: number) {
  const level = s < STORY ? lerp(FULL, 0, span(s, 5.2, 5.74))
    : s < STORY + 1 ? lerp(0, SHOT, span(s, STORY + 0.14, STORY + 0.74))
    : s < STORY + 2 ? lerp(SHOT, LATTE, span(s, STORY + 1.14, STORY + 1.84))
    : lerp(LATTE, FULL, span(s, STORY + 2.12, STORY + 2.6));
  const pour = POURS.find((p) => s > p.a && s < p.b), t = pour ? (s - pour.a) / (pour.b - pour.a) : 0;
  return {
    level,
    /** 0 = espresso, 1 = the finished latte artwork from the hero */
    milk: s < STORY ? 1 : lin(s, STORY + 1.14, STORY + 1.92),
    syrup: s < STORY ? 1 : span(s, STORY + 2.1, STORY + 2.6),
    lidUp: s < STORY + 1 ? span(s, 5.08, 5.42) : 1 - span(s, STORY + 2.56, STORY + 2.92),
    /** Ice melts away with the level, then drops back in with the milk */
    iceSize: s < STORY ? span(level, 0.25, 0.9) : s > STORY + 1.35 ? 1 : 0,
    iceDrop: s < STORY ? 1 : lin(s, STORY + 1.36, STORY + 1.86),
    beans: s < STORY ? lin(s, 5.6, 5.97) : 1,
    beansOn: s > 5.6 && s < STORY + 0.76,
    pour: pour && { r: pour.r, color: pour.color, head: lerp(4.6, level, clamp01(t / 0.14)), tail: lerp(4.6, level, clamp01((t - 0.82) / 0.18)) },
  };
}
