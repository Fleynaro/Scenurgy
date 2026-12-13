import { TempleCorridorBuilder } from "../card";

/** Low, close-set lit niches. One recessed wall door is deliberately
 * static: a painted division is not a traversable passage. */
export const lanternPassage = new TempleCorridorBuilder({
  id: "jedi-temple-lantern-passage",
  name: "Lantern passage",
  description:
    "A compact return with amber sconces, flanked by ribbed piers, inset panels and bronze bands.",
  sheet: new URL("./presets.jpg", import.meta.url).href,
  defaults: {
    width: 4.8,
    height: 4.5,
    bays: 3,
    sideDoor: true,
    right: true,
    blindEnd: true,
    wall: 0x897566,
    shaft: 0x675959,
    rim: 0x7b685b,
    metal: 0x47352e,
    paving: 0x937463,
    ceiling: 0x55433d,
    flutes: 6,
    girths: 3,
    plaque: 0,
    reveal: 0,
    pedestal: 0.6,
    pillar: 0.35,
    crown: 0,
    lampHeight: 2.05,
    lampSize: 0.19,
    tube: 0.62,
    light: 0xffce86,
    grain: 0.55,
  },
  presets: [
    ["Lantern recess", "Recessed door panels and paired dark piers.", {}],
    [
      "Quiet entrance",
      "Open continuation with soft white lights and warm limestone.",
      {
        sideDoor: false,
        right: false,
        blindEnd: false,
        bays: 2,
        girths: 2,
        wall: 0xbdab92,
        light: 0xffedce,
        plaque: 0.85,
      },
    ],
    [
      "Portico crossing",
      "A taller branching passage with three rose glass lights.",
      {
        left: true,
        blindEnd: false,
        window: 0.53,
        bays: 5,
        height: 6.8,
        glass: 0xc95e46,
        flutes: 12,
        pedestal: 1.25,
        carpet: 0.55,
      },
    ],
    [
      "Survey return",
      "An overhead look at a gilded elbow.",
      { cutaway: true, bays: 2, width: 6.5, rim: 0xc1975c, light: 0xf9e0a4, paired: true },
    ],
  ],
});
