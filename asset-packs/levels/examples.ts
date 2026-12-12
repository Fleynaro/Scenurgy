import type { Finish, LevelIntent } from "./plan/spec";
import { freezeData } from "@scenurgy/contracts";

/** Reusable finish *values* only. No meshes or style switches live here.
 * Mixing a few keys onto a Director-authored wall is always legal. */
export const laboratory: Partial<Finish> = {
  wall: 0xe1e6eb,
  rib: 0x9eafbe,
  pipes: 0,
  overhead: 0,
  lamps: 1,
  lightWidth: 0.55,
  grille: 0.1,
  metal: 0.1,
};
export const foundry: Partial<Finish> = {
  wall: 0x534249,
  pipes: 4,
  rib: 0x1f252a,
  light: 0xff803f,
  overhead: 3,
  metal: 0.32,
  grille: 0.9,
};
export const observatory: Partial<Finish> = {
  wall: 0x616b86,
  rib: 0x243150,
  pipes: 0,
  overhead: 2,
  lamps: 2,
  windows: 0.2,
  grille: 0.6,
  metal: 0.31,
};
export const reclamation: Partial<Finish> = {
  wall: 0x566458,
  rib: 0x273737,
  light: 0xff9943,
  pipe: 0x95462c,
  overgrowth: 0.91,
  density: 0.91,
  vineLength: 2.2,
  abandonment: 0.63,
  damage: 0.41,
  pipes: 3,
  windows: 0.09,
};
export const masonry: Partial<Finish> = {
  metal: 0,
  roughness: 0.87,
  stone: 0.98,
  wall: 0x817268,
  deck: 0x5e554b,
  rib: 0x433732,
  light: 0xf39b45,
  pipes: 0,
  overhead: 0,
  lamps: 0,
  panels: 0,
  grille: 0,
  guidance: 0,
  stripes: 0,
  windows: 0,
  rings: 0,
  glow: 0.1,
};

export interface LevelExample {
  readonly title: string;
  readonly description: string;
  /** Ordinary sparse input, never privileged by the planner. */
  readonly intent: LevelIntent;
}
/** World and Gallery share these exact descriptors. The first mixes an
 * explicit hub and three portals with autonomously resolved destinations;
 * subsequent descriptors demonstrate topology-first and hybrid drafting. */
export const levelExamples: readonly LevelExample[] = freezeData([
  {
    title: "Meridian observatory",
    description:
      "Three independently shaped gates off a circular observation hall. A curved laboratory access meets a round tube.",
    intent: {
      seed: 34,
      finish: observatory,
      rooms: [
        { id: "atrium", shape: "round", width: 15, height: 5 },
        { id: "research", finish: laboratory },
        { id: "relay" },
        { id: "west" },
      ],
      links: [
        {
          id: "lab",
          from: "atrium",
          to: "research",
          bearing: 34,
          profile: "square",
          turn: 58,
          run: 20,
          width: 3.9,
          endProfile: "round",
          finish: laboratory,
          door: "split",
        },
        {
          id: "relay",
          from: "atrium",
          to: "relay",
          bearing: -31,
          profile: "round",
          door: "iris",
          open: false,
        },
        {
          id: "west",
          from: "atrium",
          to: "west",
          bearing: 172,
          profile: "chamfer",
          turn: -20,
          finish: foundry,
        },
      ],
    },
  },
  {
    title: "Keel to bridge",
    description:
      "Three decks, two flights, a cargo hangar and a narrow service ring. Other rooms and links are inferred.",
    intent: {
      seed: 15,
      count: 7,
      decks: 3,
      storey: 4.6,
      branching: 0.4,
      curvature: 0.46,
      finish: foundry,
      rooms: [
        {
          id: "hangar",
          shape: "box",
          width: 21,
          depth: 13,
          height: 7,
          finish: { windows: 0.54, pipes: 0, rings: 0 },
        },
      ],
    },
  },
  {
    title: "Green tide",
    description:
      "Broken service network with hanging vines. A clean refuge and sealed shutter override the shared damage.",
    intent: {
      seed: 44,
      count: [5, 7],
      roundness: 0.61,
      curvature: 0.8,
      finish: reclamation,
      rooms: [
        { id: "archive" },
        { id: "refuge", finish: { ...laboratory, abandonment: 0, damage: 0, overgrowth: 0 } },
      ],
      links: [
        {
          id: "bulkhead",
          from: "archive",
          to: "refuge",
          turn: -48,
          run: 13,
          profile: "arch",
          door: "shutter",
          open: false,
        },
      ],
    },
  },
  {
    title: "Vault chain",
    description:
      "A masonry study. The same station, branch and contact rules without luminous trim, racks or ducts.",
    intent: {
      seed: 72,
      count: 6,
      roundness: 0.78,
      profile: "vault",
      height: 4,
      width: 4.4,
      curvature: 0.85,
      finish: masonry,
    },
  },
  {
    title: "White spindle",
    description:
      "A clean multi-deck research suite specified only by a population and design distributions.",
    intent: {
      seed: 89,
      count: 8,
      decks: 2,
      branching: 0.8,
      curvature: 0.92,
      roundness: 0.49,
      profile: "arch",
      finish: laboratory,
    },
  },
] satisfies LevelExample[]);
