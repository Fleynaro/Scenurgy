import { design } from "../../home/design";
import { around, orbit } from "../../home/forge";

export default design({
  id: "soap-dispenser",
  category: "bath",
  name: "Soap dispenser",
  description: "A refillable bottle with formed shoulders, exposed stem and a downturned nozzle.",
  tags: ["pump", "lotion", "bath"],
  palette: [0x4d898a, 0x2d3e3f, 0xd2ac6e],
  controls: {
    radius: [44, 27, 64, "Vessel radius.", "mm"],
    height: [138, 94, 195, "Height to shoulder.", "mm"],
    neck: [41, 28, 65, "Opening diameter relative to body.", "%"],
    shoulder: [21, 11, 36, "Proportion of sloped transition.", "%"],
    collar: [19, 12, 29, "Screw collar height.", "mm"],
    plunger: [25, 9, 38, "Stem extension.", "mm"],
    reach: [58, 38, 85, "Projection of the tip.", "mm"],
    drop: [12, 5, 20, "Nozzle downturn.", "mm"],
    ribs: [8, 0, 17, "Outer grip ridge count."],
  },
  defaultName: "Ocean ceramic",
  examples: [
    [
      "Compact washroom",
      "Low jar and short pump.",
      { radius: 35, height: 105, reach: 41, plunger: 16, ribs: 0, body: 0xe8debd, trim: 0xae9163 },
    ],
    [
      "Apothecary",
      "Tall bottle with relief ribs.",
      { height: 181, radius: 49, neck: 34, reach: 74, ribs: 15, body: 0x674b31, trim: 0xe0b164 },
    ],
  ],
  draw(f, p) {
    const { height: h, radius: r } = p;
    const n = r * p.neck * 0.01,
      y = h * (1 - p.shoulder * 0.01);
    f.turn("bottle", "ceramic", [
      [0, 0],
      [r - 6, 0],
      [r, 7],
      [r, y],
      [r * 0.91, y + (h - y) * 0.4],
      [n, h],
      [0, h],
    ]);
    if (f.level < 2)
      around(p.ribs, (u, i) => {
        f.rod("rib." + String(i), "ceramic", orbit(r, 8, u), orbit(r, y - 2, u), 2);
      });
    // A shared height datum binds all three pump parts; the tip must not
    // separate from the button when extending the nozzle.
    const top = h + p.collar + p.plunger;
    // The moving spout must clear the collar at full travel even on a
    // short-reach bottle with the widest neck and the tallest pump.
    const a = f.live ? Math.max(p.reach, n + 8) : p.reach,
      drop = f.live ? Math.min(p.drop, p.collar + 5) : p.drop;
    f.cyl("cap", "edge", n + 2, h, h + p.collar);
    f.cyl("stem", "grip", n * 0.58, h + p.collar, top);
    f.panel("pump", "grip", [a * 0.45, top, 0], [a + 23, 11, 21], 9);
    f.rod("outlet", "grip", [a, top, 0], [a, top - drop, 0], 5.5);
    f.cyl("opening", "rubber", 3.9, top - drop - 0.3, top - drop, [a, 0, 0], 3.9, 1, f.wire);

    f.live?.add({
      id: "press",
      path: ["pump"],
      label: "Dispenser",
      initial: 0,
      durationTicks: 14,
      stops: [
        { id: "up", value: 0, label: "Released" },
        { id: "down", value: 1, label: "Pressed" },
      ],
      outputs: [
        {
          part: "stem",
          kind: "axialScale",
          anchor: [0, h + p.collar, 0],
          axis: [0, 1, 0],
          initialScale: 1,
          finalScale: 6 / p.plunger,
        },
        ...["pump", "outlet", "opening"].map((part) => ({
          part,
          kind: "translate" as const,
          delta: [0, 6 - p.plunger, 0] as const,
        })),
      ],
    });
  },
});
