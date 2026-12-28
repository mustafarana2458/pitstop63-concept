/** True while the page is resting, so heavy preparation can use the pause instead of a moving frame. */
let moved = 0;
if (typeof window !== "undefined") addEventListener("scroll", () => { moved = performance.now(); }, { passive: true });
export const resting = () => performance.now() - moved > 350;
