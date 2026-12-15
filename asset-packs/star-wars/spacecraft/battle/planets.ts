/** Five named views, independent of the era filter: location is not allegiance. */
export type BattlePlanetId = "coruscant" | "geonosis" | "mustafar" | "hoth" | "scarif";
/** Display RGB stops as 0xRRGGBB. Numbers describe intrinsic patterns, not
 * baked illumination. The rendering host supplies the live day/night boundary. */
export interface OrbitSurface {
  readonly low: number;
  readonly high: number;
  readonly cloud: number;
  readonly atmosphere: number;
  /** City and molten emission, or shallow water pigment on the shelf. */
  readonly glow: number;
  /** Fraction of shore tint; 0 disables it (no coupling to emission). */
  readonly shallows: number;
  /** Opacity of the opt-in tilted annulus, independent of surface relief. */
  readonly rings: number;
  readonly scale: number;
  readonly threshold: number;
  readonly relief: number;
  readonly cloudCover: number;
  readonly settlements: number;
  readonly fissures: number;
}
export interface BattlePlanet {
  readonly id: BattlePlanetId;
  readonly name: string;
  readonly description: string;
  readonly source: string;
  readonly surface: OrbitSurface;
}

/** Editable visual recipes; no images or directional lighting in the pack. */
export const battlePlanets: readonly BattlePlanet[] = [
  {
    id: "coruscant",
    name: "Coruscant",
    description: "The city-covered seat of government. Amber settlement arcs trace dense districts on the night side beneath a cool upper haze.",
    source: "https://www.starwars.com/databank/coruscant/",
    surface: {
      low: 0x252937,
      high: 0x828690,
      cloud: 0xb3c0ce,
      atmosphere: 0x66a1ee,
      glow: 0xffbd67,
      shallows: 0,
      rings: 0,
      scale: 1.56,
      threshold: 0.44,
      relief: 0.31,
      cloudCover: 0.2,
      settlements: 1,
      fissures: 0,
    },
  },
  {
    id: "geonosis",
    name: "Geonosis",
    description: "The ringed, arid home of the Geonosians. Long rust-red ridges and pale sediment bands show through a dusty ochre atmosphere.",
    source: "https://www.starwars.com/databank/geonosis",
    surface: {
      low: 0x692c1c,
      high: 0xce8250,
      cloud: 0xeac493,
      atmosphere: 0xd88947,
      glow: 0x000000,
      shallows: 0,
      rings: 0.72,
      scale: 1.13,
      threshold: 0.48,
      relief: 0.8,
      cloudCover: 0.16,
      settlements: 0,
      fissures: 0,
    },
  },
  {
    id: "mustafar",
    name: "Mustafar",
    description: "A volcanic world of dark rock and lava. Incandescent seams follow the crust under a thin red-orange limb.",
    source: "https://www.starwars.com/databank/mustafar",
    surface: {
      low: 0x160f14,
      high: 0x62322c,
      cloud: 0x956b63,
      atmosphere: 0xf4491d,
      glow: 0xff530d,
      shallows: 0,
      rings: 0,
      scale: 1.73,
      threshold: 0.5,
      relief: 0.56,
      cloudCover: 0.14,
      settlements: 0,
      fissures: 1,
    },
  },
  {
    id: "hoth",
    name: "Hoth",
    description: "A frozen world where the Alliance hid Echo Base. Fractured blue ice breaks up bright snowfields beneath polar cloud cover.",
    source: "https://www.starwars.com/databank/hoth",
    surface: {
      low: 0x3b79a2,
      high: 0xd8eaf7,
      cloud: 0xf5fbff,
      atmosphere: 0x89ceff,
      glow: 0x000000,
      shallows: 0,
      rings: 0,
      scale: 1.36,
      threshold: 0.41,
      relief: 0.81,
      cloudCover: 0.56,
      settlements: 0,
      fissures: 0,
    },
  },
  {
    id: "scarif",
    name: "Scarif",
    description: "A tropical ocean dotted with islands. Pale shallows outline small green land masses between broad cloud banks.",
    source: "https://www.starwars.com/databank/scarif",
    surface: {
      low: 0x08395e,
      high: 0x4b925f,
      cloud: 0xd1e9f0,
      atmosphere: 0x3cb8f7,
      glow: 0x49b8bb,
      shallows: 1,
      rings: 0,
      scale: 0.81,
      threshold: 0.61,
      relief: 0.12,
      cloudCover: 0.68,
      settlements: 0,
      fissures: 0,
    },
  },
];
