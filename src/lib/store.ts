import { create } from "zustand";

/** Per-frame values. Kept outside React so animation never causes a re-render. */
export const rig = {
  /** Position in the line-up, 0 to 5. Always derived from scroll. */
  pos: 0,
  /** Smoothed scroll through the whole lap, 0 to END, and its speed in screens per second. */
  s: 0, v: 0,
  /** Where the cup must land: centre x, base y and height in stage pixels. Measured from the menu card. */
  slot: { x: 0, y: 0, h: 0 },
  /** Where the cup really is, for the tests: base in stage pixels, and scale. */
  cup: { x: 0, y: 0, k: 0 },
  /** Extra offset used once, when the cups drive in after the flag. */
  entry: 3.4,
};

type State = {
  index: number; // nearest drink, for labels and assistive tech
  sceneReady: boolean; revealed: boolean; sound: boolean; reduced: boolean; panel: boolean; // full menu open
  set: (s: Partial<Omit<State, "set">>) => void;
};
export const useStore = create<State>((set) => ({
  index: 0, sceneReady: false, revealed: false, sound: false, reduced: false, panel: false,
  set: (s) => set(s),
}));
