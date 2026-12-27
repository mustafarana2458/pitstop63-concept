import { create } from "zustand";

/** Per-frame values. Kept outside React so animation never causes a re-render. */
export const rig = {
  /** Position in the line-up, 0 to 5. Always derived from scroll. */
  pos: 0,
  /** Extra offset used once, when the cups drive in after the flag. */
  entry: 3.4,
};

type State = {
  index: number; // nearest drink, for labels and assistive tech
  sceneReady: boolean; revealed: boolean; sound: boolean; reduced: boolean;
  set: (s: Partial<Omit<State, "set">>) => void;
};
export const useStore = create<State>((set) => ({
  index: 0, sceneReady: false, revealed: false, sound: false, reduced: false,
  set: (s) => set(s),
}));
