// Geometry copied from public/brand/logo-simbolo.svg and
// public/brand/logo-horizontal.svg. Update both places together.

/** Side of the symbol grid in viewBox units. */
const SYMBOL_SIDE = 32;
const SYMBOL_VIEWBOX = `0 0 ${SYMBOL_SIDE} ${SYMBOL_SIDE}`;
const SYMBOL_RADIUS = 7.5;
/** Cube silhouette; filled and stroked with the background to round corners. */
const SYMBOL_HEXAGON = "M16 5 27 10.5v11L16 27 5 21.5v-11Z";
const SYMBOL_HEXAGON_STROKE_WIDTH = 1.5;
/** "Y" seams that split the cube into three faces. */
const SYMBOL_SEAMS = "M3 9.5 16 16 29 9.5M16 16v13";
const SYMBOL_SEAM_WIDTH = 2.5;
/** Control node on the central vertex: outer ring and inner centre. */
const SYMBOL_NODE = { cx: 16, cy: 16, r: 3.75, innerR: 1.75 };

/** "Productos paramétricos" drawn as a single monoline path, starting at x=42. */
const TEXT_PATH =
  "M43 20V8h2a3.5 3.5 0 0 1 0 7h-2M53 12v8m0-5a3 3 0 0 1 3-3h1.5M62 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M82.5 8v12m-8-4a4 4 0 1 0 8 0a4 4 0 1 0-8 0M87 12v4a4 4 0 0 0 8 0m0-4v8M106.3 13.2a4 4 0 1 0 0 5.6M112.8 8v9a3 3 0 0 0 3 3m-5-8h5M120.3 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M138.4 13a3 2 0 1 0-2.6 3a3 2 0 1 1-2.6 3M148.8 24V12m0 4a4 4 0 1 0 8 0a4 4 0 1 0-8 0M169.3 12v8m-8-4a4 4 0 1 0 8 0a4 4 0 1 0-8 0M173.8 12v8m0-5a3 3 0 0 1 3-3h1.5M190.8 12v8m-8-4a4 4 0 1 0 8 0a4 4 0 1 0-8 0M195.3 20v-8m0 3a3 3 0 0 1 6 0v5m0-5a3 3 0 0 1 6 0v5M211.8 16h8a4 4 0 1 0-1.2 2.8M215.3 8.5l2-2M226.3 8v9a3 3 0 0 0 3 3m-5-8h5M233.8 12v8m0-5a3 3 0 0 1 3-3h1.5M242.8 8.5h0m0 3.5v8M254.1 13.2a4 4 0 1 0 0 5.6M258.6 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M276.7 13a3 2 0 1 0-2.6 3a3 2 0 1 1-2.6 3";
const TEXT_STROKE_WIDTH = 2;
/** viewBox width of the horizontal logo; its height equals SYMBOL_SIDE. */
const HORIZONTAL_WIDTH = 280;
const HORIZONTAL_VIEWBOX = `0 0 ${HORIZONTAL_WIDTH} ${SYMBOL_SIDE}`;

/** Theme background; the component always renders inside the page. */
const BACKGROUND = "var(--color-bg)";

interface LogoSymbolProps {
  className?: string;
  /** Rendered side in px; CSS (e.g. `.brand-mark`) may override it. */
  size?: number;
}

interface LogoHorizontalProps {
  className?: string;
  /** Rendered height in px; width keeps the viewBox aspect ratio. */
  height?: number;
}

/** The five symbol shapes, drawn on the 32x32 grid. */
function SymbolShapes() {
  return (
    <>
      <rect width={SYMBOL_SIDE} height={SYMBOL_SIDE} rx={SYMBOL_RADIUS} fill="currentColor" />
      <path
        d={SYMBOL_HEXAGON}
        fill={BACKGROUND}
        stroke={BACKGROUND}
        strokeWidth={SYMBOL_HEXAGON_STROKE_WIDTH}
        strokeLinejoin="round"
      />
      <path d={SYMBOL_SEAMS} fill="none" stroke="currentColor" strokeWidth={SYMBOL_SEAM_WIDTH} />
      <circle cx={SYMBOL_NODE.cx} cy={SYMBOL_NODE.cy} r={SYMBOL_NODE.r} fill="currentColor" />
      <circle cx={SYMBOL_NODE.cx} cy={SYMBOL_NODE.cy} r={SYMBOL_NODE.innerR} fill={BACKGROUND} />
    </>
  );
}

export function LogoSymbol({ className, size = 40 }: LogoSymbolProps) {
  return (
    <svg
      className={className}
      viewBox={SYMBOL_VIEWBOX}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <SymbolShapes />
    </svg>
  );
}

export function LogoHorizontal({ className, height = 32 }: LogoHorizontalProps) {
  return (
    <svg
      className={className}
      viewBox={HORIZONTAL_VIEWBOX}
      width={(height * HORIZONTAL_WIDTH) / SYMBOL_SIDE}
      height={height}
      aria-hidden="true"
      focusable="false"
    >
      <SymbolShapes />
      <path
        d={TEXT_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth={TEXT_STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
