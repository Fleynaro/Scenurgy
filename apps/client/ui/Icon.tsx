/** Trusted vector paths in a common 24-unit coordinate space. */
const paths = {
  spark: "M10 4l2.3 6.7L19 13l-6.7 2.3L10 22l-2.3-6.7L1 13l6.7-2.3L10 4ZM19 2v6M16 5h6",
  search: "M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
  star: "m12 3 2.8 5.7 6.3 1-4.55 4.4 1.05 6.25-5.6-2.96-5.6 2.96 1.05-6.25L2.9 9.7l6.3-1Z",
  play: "M6 4l14 8-14 8z",
  pause: "M6 4h4v16H6zm8 0h4v16h-4z",
  portrait: "M4 9V5h4m8 0h4v4M4 15v4h4m8 0h4v-4M9 10v1m6-1v1m-6 3q3 3 6 0",
  spin: "M3 12a9 5 0 1 1 2.5 3.4M3 17v-5h5M12 3v4m0 10v4",
  grid: "M3 4h18v16H3zM9 4v16m6-16v16M3 9h18M3 15h18",
  camera: "M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  expand: "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
  wire: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l18 10m0-10L3 17m9 5V2",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  upload: "M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5",
  redo: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
  layers: "M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5",
  back: "M20 12H4m7-7-7 7 7 7",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  seed: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7 7h.1M17 7h.1M12 12h.1M7 17h.1M17 17h.1",
  library: "M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z",
  text: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h5",
  folder: "M3 6V4h7l2 3h9v13H3zM3 10h18",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  sliders: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zm6 6h4v4h-4zm-6 6h4v4H7z",
  fly: "m3 11 18-8-8 18-2-8zM11 13 21 3",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  panel: "M3 4h18v16H3zM14 4v16",
  cube: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10",
  close: "m6 6 12 12M6 18 18 6",
  exit: "M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5",
  cursor: "M5 3l15 10-7 1-4 7z",
  up: "M12 20V4m-7 7 7-7 7 7",
  down: "M12 4v16m-7-7 7 7 7-7",
  plus: "M12 5v14M5 12h14",
  resume: "M3 10a9 9 0 1 1 1.7 7M3 5v5h5m4-3v5l3.5 2",
  diagonal: "m6 18 12-12M7 6h11v11",
  mountain: "m2 18 7-11 3.5 5.5L15 9l7 10H2Zm5-8 2 2.8 1.8-2",
  map: "m2.5 5.5 6-2.5 7 3 6-2.5v15l-6 2.5-7-3-6 2.5Zm6-2.5v15m7-12v15",
  checkpoint:
    "M5 19.5h14a2 2 0 0 0 2-2v-4.6L18.6 6H5.4L3 12.9v4.6a2 2 0 0 0 2 2Zm-1.8-6.3h17.6M15.5 16.5h.1m2.9 0h.1",
};

/**
 * @param props - Icon name and optional outside dimension in CSS pixels.
 * @returns A decorative current-color glyph. Its enclosing control supplies the name.
 */
export function Icon({
  name,
  size = 20,
}: {
  readonly name: keyof typeof paths;
  readonly size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
