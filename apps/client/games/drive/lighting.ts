export const tones = ["aces", "neutral", "standard", "off"] as const;
export const shadowModes = ["auto", "off", "512", "1024", "2048"] as const;
export const lightingSliders = {
  exposure: { label: "Exposure", min: -2, max: 2, step: 0.1, unit: " EV" },
  contrast: { label: "Contrast", min: 0.7, max: 1.4, step: 0.05, unit: "×" },
  sun: { label: "Sun / moon", min: 0, max: 1.75, step: 0.05, unit: "×" },
  fill: { label: "Sky fill", min: 0, max: 1.75, step: 0.05, unit: "×" },
  haze: { label: "Distance haze", min: 0, max: 1.75, step: 0.05, unit: "×" },
} as const;
type Slider = keyof typeof lightingSliders;

/** Stage-only light controls. Neither gameplay nor world materials are regenerated. */
export type LightingOptions = Readonly<
  Record<Slider, number> & {
    tone: (typeof tones)[number];
    shadows: (typeof shadowModes)[number];
    clouds: boolean;
  }
>;

export const lightingPresets = {
  fast: {
    exposure: 0,
    contrast: 1,
    sun: 0.9,
    fill: 1.05,
    haze: 0.75,
    tone: "standard",
    shadows: "512",
    clouds: false,
  },
  natural: {
    exposure: 0,
    contrast: 1,
    sun: 1,
    fill: 1,
    haze: 1,
    tone: "neutral",
    shadows: "1024",
    clouds: true,
  },
  film: {
    exposure: 0.2,
    contrast: 1.15,
    sun: 1.15,
    fill: 0.85,
    haze: 1.2,
    tone: "aces",
    shadows: "2048",
    clouds: true,
  },
} as const satisfies Record<string, LightingOptions>;

export function checkedLighting(value: Partial<LightingOptions> | undefined): LightingOptions {
  const fallback = lightingPresets.natural;
  const slider = (key: Slider) => {
    const n = value?.[key];
    const { min, max } = lightingSliders[key];
    return typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback[key];
  };
  return {
    exposure: slider("exposure"),
    contrast: slider("contrast"),
    sun: slider("sun"),
    fill: slider("fill"),
    haze: slider("haze"),
    tone: tones.find((tone) => tone === value?.tone) ?? fallback.tone,
    shadows: shadowModes.find((mode) => mode === value?.shadows) ?? fallback.shadows,
    clouds: typeof value?.clouds === "boolean" ? value.clouds : fallback.clouds,
  };
}

export function sameLighting(a: LightingOptions | undefined, b: LightingOptions | undefined): boolean {
  if (a === b) return true;
  const left = a ?? lightingPresets.natural;
  const right = b ?? lightingPresets.natural;
  return (
    left.tone === right.tone &&
    left.shadows === right.shadows &&
    left.clouds === right.clouds &&
    (Object.keys(lightingSliders) as Slider[]).every((key) => left[key] === right[key])
  );
}

/** Select an effective map without exceeding driver limits or forcing an FBO for Off. */
export function shadowEdge(mode: LightingOptions["shadows"], suggested: number, limit: number) {
  if (mode === "off") return 1;
  const edge = Math.max(1, Math.min(limit, mode === "auto" ? suggested : Number(mode)));
  return 2 ** Math.floor(Math.log2(edge));
}

/** Scene sky packets take precedence over the gallery's authored light fallback. */
export function skyDarkness(intensity?: number) {
  return intensity === undefined ? 0 : Math.min(1, Math.max(0, 1 - intensity));
}
