import { TempleCorridorBuilder } from "../card";

/** Three independently addressed flights. The rug and its tactile step
 * edges are one continuous grading operation, never floating ramp decals. */
export const processionalStair = new TempleCorridorBuilder({
  id: "jedi-temple-processional-stair",
  name: "Processional stair",
  description: "A cobalt runner over repeated flights with lit reliefs between dressed piers.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  defaults: {
    width: 5,
    height: 5.9,
    bays: 4,
    pitch: 3.8,
    steps: 6,
    repeated: true,
    carpet: 0.63,
    wall: 0x93887f,
    shaft: 0x9f9b96,
    rim: 0x948e81,
    rug: 0x244fa9,
    paving: 0x6e757f,
    ceiling: 0x4c443d,
    metal: 0x776e5c,
    plaque: 0.95,
    crown: 0.75,
    wash: 1,
    pedestal: 1.25,
    pillar: 0.3,
    reveal: 1,
    lampHeight: 2.05,
    tube: 0.58,
    flutes: 10,
  },
  presets: [
    ["Blue processional", "Three six-riser flights, bronze plaques and dark limestone.", {}],
    [
      "Lower reading stair",
      "Single narrow red flight with high windows.",
      {
        repeated: false,
        steps: 9,
        bays: 3,
        window: 0.47,
        rug: 0x863534,
        wall: 0xc9ad83,
        rail: 0.6,
        flutes: 0,
      },
    ],
    [
      "Sunlit crossing",
      "A short landing with bronze slats and east outlet.",
      { right: true, bays: 2, steps: 4, carpet: 0, ribs: 9, paving: 0xd1b590, shaft: 0x74553c },
    ],
    [
      "Staggered survey",
      "A roof-off side view with wider landings.",
      { bays: 5, width: 6.8, steps: 5, rail: 0.45, cutaway: true, light: 0xabc9ee },
    ],
  ],
});
