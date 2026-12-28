/** Open 9 AM to 3 AM the next morning, every day, by the clock in Lahore. */
export const OPENS = 9, CLOSES = 3;
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function statusAt(now: Date) {
  const [h, m] = clock.format(now).split(":").map(Number);
  const open = h >= OPENS || h < CLOSES; // after midnight it is still yesterday's shift
  return { open, time: `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`, next: open ? "Closes at 3 AM" : "Opens at 9 AM" };
}
