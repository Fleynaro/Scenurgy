import { TempleCorridorBuilder } from "../card";

/** One genuine side continuation and one dressed but sealed far wall;
 * deleting the leaf also restores that second axial passage socket. */
export const gildedArcade = new TempleCorridorBuilder({
  id: "jedi-temple-gilded-arcade",
  name: "Gilded arcade",
  description: "Dark shafts on pale pedestals under a gilt ribbed soffit, with a turning bay.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  defaults: {
    width: 5.6,
    height: 4.8,
    bays: 5,
    pitch: 3.8,
    left: true,
    endDoor: true,
    wall: 0x97835b,
    shaft: 0x574b42,
    rim: 0xd4b474,
    metal: 0xb69351,
    ceiling: 0xd7ac59,
    paving: 0x5d5b5e,
    flutes: 9,
    plaque: 0,
    reveal: 0,
    pedestal: 0.85,
    pillar: 0.22,
    crown: 1,
    ribs: 10,
    tube: 0.73,
    light: 0xffe698,
    wash: 0.96,
    gain: 1.1,
  },
  presets: [
    ["Gold return", "Side outlet, ribbed ceiling, amber sconces, enclosed far door.", {}],
    [
      "Silver forum",
      "Four unsealed portals below a cool stone ceiling.",
      {
        right: true,
        endDoor: false,
        width: 7,
        bays: 3,
        wall: 0xc7c6c4,
        metal: 0xa3a0a5,
        rim: 0xdfdbdc,
        light: 0xbbe2ff,
        ceiling: 0x6c8190,
      },
    ],
    [
      "Lamp cloister",
      "An open colonnade beside pale glass.",
      { endDoor: false, window: 0.45, bays: 4, shaft: 0xb09264, ribs: 0, stars: 5 },
    ],
    [
      "Climbing arcade",
      "A split-level survey of a beamed walk.",
      { steps: 8, bays: 3, cutaway: true, pitch: 4.6, rail: 0.8, carpet: 0.35, rug: 0x6c381b },
    ],
  ],
});
