/** Copied from the main menu image. Three spellings corrected on request: Cappuccino, Flat White, After Eight. Prices in PKR. */
export type Item = [name: string, price: number] | [name: string, hot: number, iced: number | null];
export const MENU: { name: string; cols: string[]; items: Item[] }[] = [
  { name: "Coffee", cols: ["Hot\n(8 ounce)", "Iced\n(14 ounce)"], items: [
    ["Vanilla", 663, 763], ["Hazelnut", 663, 763], ["Caramel", 663, 863], ["Spanish Latte", 763, 863], ["Spanish Cinnamon", 763, 963],
    ["Kinder Latte", 963, 1063], ["Lotus Latte", 963, 1063], ["Salted Caramel Latte", 663, 963], ["Tiramisu", 663, 963], ["Mocha", 863, 963],
    ["Pistachio Latte", 963, 1063], ["Spanish Cortado", 663, null], ["Cortado", 563, null], ["Flat White", 563, null], ["Cappuccino", 663, null],
    ["Latte", 663, 763], ["Americano", 563, 663], ["Honey Americano", 663, 763], ["Orange Americano", 663, 763],
  ] },
  { name: "Chocolate", cols: ["PKR"], items: [["Belgium Hot Chocolate", 863], ["Signature Iced Chocolate", 863], ["Signature Coconut Hot Chocolate", 963], ["Signature Hazelnut Hot Chocolate", 963], ["Bounty Hot Chocolate", 963]] },
  { name: "Frappes", cols: ["PKR"], items: [["Vanilla", 963], ["Hazelnut", 963], ["Caramel", 963], ["Mocha", 1063], ["Lotus", 1063], ["Ferrero", 1263], ["Bounty", 1063], ["Kinder", 1263], ["Pistachio", 1263], ["After Eight", 1063]] },
  { name: "Chillers", cols: ["PKR"], items: [["Pine boost", 763], ["Berry Passion Drive", 763], ["Kiwi Kick", 763], ["Blueberry Surge", 763], ["Strawberry passion fruit", 763], ["Strawberry", 763]] },
  { name: "Matcha", cols: ["PKR"], items: [["Plain Matcha", 663], ["Cold Foam Matcha", 663], ["Strawberry Matcha", 963], ["Vanilla Matcha", 863], ["Coconut Matcha", 963], ["Blueberry Matcha", 863]] },
  { name: "Iced Tea", cols: ["PKR"], items: [["Peach", 763], ["Pineapple", 763], ["Passionfruit", 663], ["Plain", 563]] },
  { name: "V60", cols: ["PKR"], items: [["Iced/Hot", 963]] },
  { name: "Smoothies", cols: ["PKR"], items: [["Strawberry", 963], ["Blueberry", 963]] },
  { name: "Add Ons", cols: ["PKR"], items: [["Oat Milk", 363], ["Lactose Free", 63], ["Extra Shot", 263], ["Water", 163]] },
];
