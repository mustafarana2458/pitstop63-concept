import { create } from "zustand";
import { DRINKS } from "./drinks";

/** Demo order. It lives in memory only and is never sent anywhere. */
type Order = { items: Record<string, number>; change: (id: string, by: number) => void };
export const useOrder = create<Order>((set) => ({
  items: {},
  change: (id, by) => set((s) => {
    const items = { ...s.items, [id]: Math.max(0, (s.items[id] ?? 0) + by) };
    if (!items[id]) delete items[id];
    return { items };
  }),
}));
export const lines = (items: Record<string, number>) => DRINKS.filter((d) => items[d.id]).map((d) => ({ drink: d, n: items[d.id] }));
