// Geometry copied from public/brand/logo-simbolo.svg and
// public/brand/logo-horizontal.svg. Update both places together.
/** Side of the symbol grid in viewBox units. */
const SYMBOL_SIDE = 32;
const SYMBOL_VIEWBOX = `0 0 ${SYMBOL_SIDE} ${SYMBOL_SIDE}`;
const SYMBOL_RADIUS = 7.5;
/** Monogram "N" drawn as a round-joined stroke in the background colour. */
const SYMBOL_LETTER = "M10 23V9l12 14V9";
const SYMBOL_LETTER_WIDTH = 3.2;
/** Control node on the diagonal of the N: outer disc and inner centre. */
const SYMBOL_NODE = { cx: 16, cy: 16, r: 3.5, innerR: 1.6 };
/**
 * "Nexora" as filled outlines (Roboto Bold), starting at x=42. Generated with
 * scripts/brand/gen_wordmark.py; see docs/logo.md.
 */
const TEXT_PATH =
  "M56.45 8V24H53.15L46.73 13.27V24H43.43V8H46.73L53.16 18.74V8ZM65.18 24.22Q63.8 24.22 62.7 23.77Q61.6 23.33 60.84 22.54Q60.07 21.75 59.67 20.7Q59.26 19.65 59.26 18.46V18.02Q59.26 16.67 59.64 15.55Q60.03 14.43 60.75 13.6Q61.47 12.78 62.5 12.34Q63.53 11.89 64.83 11.89Q66.09 11.89 67.07 12.31Q68.05 12.73 68.72 13.49Q69.38 14.26 69.72 15.34Q70.06 16.41 70.06 17.71V19.03H60.61V16.92H66.95V16.68Q66.95 16.02 66.72 15.5Q66.48 14.98 66.01 14.67Q65.53 14.36 64.8 14.36Q64.17 14.36 63.72 14.64Q63.27 14.91 62.99 15.41Q62.71 15.9 62.57 16.57Q62.44 17.23 62.44 18.02V18.46Q62.44 19.18 62.64 19.78Q62.84 20.38 63.22 20.82Q63.6 21.26 64.14 21.51Q64.69 21.75 65.38 21.75Q66.24 21.75 66.98 21.41Q67.72 21.08 68.26 20.4L69.8 22.07Q69.42 22.6 68.78 23.1Q68.14 23.59 67.24 23.91Q66.34 24.22 65.18 24.22ZM75.01 12.11 76.98 15.73 79 12.11H82.38L79.01 17.92L82.53 24H79.15L77 20.18L74.86 24H71.47L74.99 17.92L71.63 12.11ZM84.01 18.18V17.95Q84.01 16.64 84.38 15.53Q84.76 14.43 85.47 13.62Q86.18 12.8 87.23 12.35Q88.27 11.89 89.62 11.89Q90.98 11.89 92.03 12.35Q93.09 12.8 93.81 13.62Q94.53 14.43 94.9 15.53Q95.27 16.64 95.27 17.95V18.18Q95.27 19.47 94.9 20.58Q94.53 21.68 93.81 22.5Q93.09 23.32 92.04 23.77Q91 24.22 89.65 24.22Q88.29 24.22 87.25 23.77Q86.2 23.32 85.48 22.5Q84.76 21.68 84.38 20.58Q84.01 19.47 84.01 18.18ZM87.17 17.95V18.18Q87.17 18.92 87.31 19.57Q87.44 20.22 87.73 20.71Q88.02 21.2 88.49 21.47Q88.96 21.75 89.65 21.75Q90.31 21.75 90.78 21.47Q91.25 21.2 91.54 20.71Q91.82 20.22 91.96 19.57Q92.1 18.92 92.1 18.18V17.95Q92.1 17.22 91.96 16.58Q91.82 15.93 91.53 15.43Q91.24 14.93 90.77 14.65Q90.29 14.36 89.62 14.36Q88.95 14.36 88.49 14.65Q88.02 14.93 87.73 15.43Q87.44 15.93 87.31 16.58Q87.17 17.22 87.17 17.95ZM100.98 14.7V24H97.82V12.11H100.8ZM104.56 12.03 104.51 14.97Q104.28 14.93 103.95 14.91Q103.63 14.88 103.37 14.88Q102.7 14.88 102.21 15.05Q101.72 15.22 101.39 15.54Q101.07 15.87 100.91 16.35Q100.75 16.82 100.73 17.43L100.09 17.23Q100.09 16.08 100.32 15.1Q100.55 14.13 101 13.41Q101.44 12.68 102.09 12.29Q102.74 11.89 103.58 11.89Q103.84 11.89 104.11 11.93Q104.39 11.97 104.56 12.03ZM113.08 21.32V16.02Q113.08 15.45 112.89 15.04Q112.7 14.63 112.31 14.4Q111.92 14.16 111.31 14.16Q110.78 14.16 110.4 14.35Q110.01 14.53 109.8 14.86Q109.59 15.2 109.59 15.65H106.43Q106.43 14.89 106.78 14.21Q107.13 13.53 107.8 13.01Q108.47 12.48 109.4 12.19Q110.33 11.89 111.48 11.89Q112.87 11.89 113.95 12.35Q115.02 12.81 115.64 13.74Q116.26 14.66 116.26 16.04V21.13Q116.26 22.11 116.38 22.73Q116.51 23.35 116.74 23.81V24H113.54Q113.31 23.52 113.19 22.79Q113.08 22.05 113.08 21.32ZM113.49 16.76 113.52 18.55H111.75Q111.12 18.55 110.66 18.69Q110.2 18.84 109.9 19.09Q109.6 19.35 109.47 19.69Q109.33 20.03 109.33 20.44Q109.33 20.85 109.52 21.17Q109.7 21.49 110.05 21.68Q110.41 21.86 110.88 21.86Q111.59 21.86 112.12 21.57Q112.65 21.29 112.94 20.87Q113.23 20.45 113.24 20.08L114.08 21.42Q113.9 21.87 113.6 22.35Q113.3 22.84 112.84 23.26Q112.37 23.68 111.73 23.95Q111.08 24.22 110.19 24.22Q109.05 24.22 108.14 23.76Q107.22 23.31 106.69 22.5Q106.15 21.69 106.15 20.66Q106.15 19.73 106.51 19Q106.86 18.27 107.54 17.77Q108.23 17.27 109.26 17.02Q110.3 16.76 111.66 16.76Z";
/** viewBox width of the horizontal logo; its height equals SYMBOL_SIDE. */
const HORIZONTAL_WIDTH = 120;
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

/** The symbol shapes, drawn on the 32x32 grid. */
function SymbolShapes() {
  return (
    <>
      <rect width={SYMBOL_SIDE} height={SYMBOL_SIDE} rx={SYMBOL_RADIUS} fill="currentColor" />
      <path
        d={SYMBOL_LETTER}
        fill="none"
        stroke={BACKGROUND}
        strokeWidth={SYMBOL_LETTER_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
      <path d={TEXT_PATH} fill="currentColor" />
    </svg>
  );
}
