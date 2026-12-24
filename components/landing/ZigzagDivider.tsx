const ZIGZAG_POINTS = (() => {
  const pts: string[] = ["0,10"];
  const step = 20;
  for (let x = step, i = 0; x < 1200; x += step, i++) {
    pts.push(`${x},${i % 2 === 0 ? 2 : 18}`);
  }
  pts.push("1200,10");
  return pts.join(" ");
})();

const ZIGZAG_PATH = `M ${ZIGZAG_POINTS.split(" ").join(" L ")}`;
const ZIGZAG_FILL_PATH = `${ZIGZAG_PATH} L 1200,22 L 0,22 Z`;

export default function ZigzagDivider() {
  return (
    <div
      className="relative -mb-px w-full overflow-hidden bg-[var(--bg-hero)] leading-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 20"
        fill="none"
        preserveAspectRatio="none"
        className="block h-[16px] w-full"
      >
        <path d={ZIGZAG_FILL_PATH} fill="var(--bg-features)" />
        <path
          d={ZIGZAG_PATH}
          stroke="var(--border-color)"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
