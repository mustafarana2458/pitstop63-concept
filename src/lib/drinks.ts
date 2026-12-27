export type Drink = {
  id: string; name: [string, string]; price: number; cup: "cold" | "hot";
  /** page colour, text colour, stripe colour */
  bg: string; ink: string; accent: string;
  /** colours of the garnish floating around the cup */
  bits: string[];
};

const CREAM = "#fdf2e3";
const INK = "#2a1714";

export const DRINKS: Drink[] = [
  { id: "sea-salt-vanilla-latte", name: ["Sea Salt", "Vanilla Latte"], price: 963, cup: "cold", bg: "#b5a58e", ink: INK, accent: "#4b2e2a", bits: ["#fff6e8", "#e9d2ae"] },
  { id: "cold-foam-americano", name: ["Cold Foam", "Americano"], price: 763, cup: "cold", bg: "#5e160c", ink: CREAM, accent: "#c4482a", bits: ["#f5e8d6", "#8a2c14"] },
  { id: "peanut-butter-hot-chocolate", name: ["Peanut Butter", "Hot Chocolate"], price: 1163, cup: "hot", bg: "#4b2e2a", ink: CREAM, accent: "#b5a58e", bits: ["#d3a566", "#a8743a"] },
  { id: "biscoff-hot-chocolate", name: ["Biscoff", "Hot Chocolate"], price: 1163, cup: "hot", bg: "#96401a", ink: CREAM, accent: "#e2a066", bits: ["#c06a28", "#8f4615"] },
  { id: "pistachio-white-chocolate", name: ["Pistachio", "White Chocolate"], price: 1163, cup: "hot", bg: "#5c6832", ink: CREAM, accent: "#c3cc83", bits: ["#a9b84a", "#6d7a2a", "#7a4528"] },
  // Last on purpose: this cup continues into the coffee story
  { id: "salted-caramel-latte", name: ["Salted", "Caramel Latte"], price: 1163, cup: "cold", bg: "#cc8430", ink: INK, accent: "#4b2e2a", bits: ["#7a3a08", "#fff0d2"] },
];

export const LAST = DRINKS.length - 1;
