import { ITSTOP, P_MARK, P_TRANSFORM as P, SIXTY_THREE, STRIPES } from "@/lib/logo";

type Props = { variant?: "stacked" | "line"; stripe?: string; className?: string };

export function Logo({ variant = "stacked", stripe = "currentColor", className }: Props) {
  const word = (
    <>
      <path d={P_MARK} transform={`translate(${P.x} ${P.y}) scale(${P.s})`} />
      {ITSTOP.map((d) => <path key={d} d={d} fillRule="evenodd" />)}
    </>
  );
  const stripes = STRIPES.map((d) => <path key={d} d={d} fill={stripe} />);
  const num = SIXTY_THREE.map((d) => <path key={d} d={d} fillRule="evenodd" />);

  if (variant === "line") {
    // One row, as on the shopfront: word, stripes and number share a cap height.
    return (
      <svg viewBox="190 26 2390 176" className={className} fill="currentColor" role="img" aria-label="PitStop 63">
        {word}
        <g transform="translate(1466 -168.9) scale(0.76)">{stripes}</g>
        <g transform="translate(1528 -138.8) scale(0.695)">{num}</g>
      </svg>
    );
  }
  return (
    <svg viewBox="45 26 1466 462" className={className} fill="currentColor" role="img" aria-label="PitStop 63">
      {word}{stripes}{num}
    </svg>
  );
}
