import { expect, it } from "vitest";
import { fixture } from "./bus-fixture";
import { axisHit, draws, extents } from "./starship-probes";

/** Challenge the window selector with both kinds of opening on one wall.
 * Deliberately leave the last section straight so physical rays can be
 * derived from the actual indexed frame rather than the layout function. */
it("keeps one marked, undivided emergency pane per selected passenger deck", async () => {
  const f = await fixture();
  const input = {
    decks: 2,
    sections: 2,
    firstAngle: 0,
    curtains: "drawn",
    transom: "quarter",
    sunFilm: true,
    doorSide: "both",
    doorCount: 4,
    doorMechanism: "folding",
    doorOpen: 100,
    seating: "standing",
    handrails: "none",
    windowPitch: 0.87,
    windowRadius: 94,
  };
  for (const [mode, decks] of [
    ["none", []],
    ["lower", [0]],
    ["upper", [1]],
    ["both", [0, 1]],
  ] as const) {
    const recipe = await f.prepare({ ...input, emergencyExit: mode });
    const parts = recipe.construction.parts;
    const exits = parts.filter((p) => p.type === "buses:EmergencyWindow");
    expect(exits).toHaveLength(decks.length);
    expect(parts.filter((p) => p.type === "buses:EmergencyRelease")).toHaveLength(decks.length);
    for (const deck of decks) {
      const selected = exits.filter(
        (p) => p.id.startsWith("section1.") && p.id.includes(".deck" + String(deck) + "run"),
      );
      expect(selected).toHaveLength(1);
      const pane = selected[0];
      if (!pane?.parent) throw Error("Missing egress window frame");
      const stock = pane.parent;
      // Only the designated aperture loses its film, sliders and curtains.
      const local = parts.filter((p) => p.id.startsWith(stock + "."));
      for (const type of ["QuarterLight", "WindowLatch", "SunShade", "Curtain"]) {
        expect(local.some((p) => p.type === "buses:" + type)).toBe(false);
        expect(parts.some((p) => p.type === "buses:" + type)).toBe(true);
      }
      expect(recipe.construction.slots.find((s) => s.part === pane.id)?.optical.kind).toBe(
        "transmissive",
      );
    }
    if (mode !== "both") continue;
    for (const level of [0, 1, 2]) {
      const runs = draws(recipe, await f.build(recipe, level));
      for (const pane of exits) {
        const glass = runs.filter((d) => d.part === pane.id);
        const [bottom, top] = extents(glass, 1),
          [rear, front] = extents(glass, 2);
        const z = (rear + front) / 2 + 0.007,
          y = (bottom + top) / 2;
        const side = extents(glass, 0)[0] < 0 ? -1 : 1;
        expect(axisHit(runs, y, z, 0, side)?.part).toBe(pane.id);
        const pull = pane.id + ".pull";
        const [a, c] = extents(
          runs.filter((d) => d.part === pull),
          1,
        );
        // Start 110 mm inboard, outside the furniture. The first hit must
        // be the raised handgrip rather than another sheet of glazing.
        const inner = extents(glass, 0)[0] - side * 0.11;
        expect(axisHit(runs, (a + c) / 2, z, 0, side === 1 ? -1 : 1, inner)?.part).toBe(pull);
        const legend = pane.id + ".exit";
        expect(runs.some((d) => d.part === legend)).toBe(true);
        for (const face of [".inside", ".outside"])
          expect(runs.some((d) => d.part === legend + face)).toBe(level < 2);
      }
    }
  }
  const one = await f.prepare({ emergencyExit: "upper", decks: 1 });
  expect(one.construction.parts.some((p) => p.type === "buses:EmergencyWindow")).toBe(false);
}, 60000);

it("parks telescoping and folding leaves clear of opposing doorways", async () => {
  const f = await fixture();
  for (const [doorMechanism, doorLeaves, foldingLeaves, n] of [
    ["sliding", "two", "four", 2],
    ["sliding", "four", "four", 4],
    ["folding", "single", "two", 2],
  ] as const) {
    const recipe = await f.prepare({
      length: 12,
      doorLayout: "central",
      doorSide: "both",
      doorCount: 1,
      doorOpen: 100,
      driverCab: false,
      seating: "standing",
      handrails: "none",
      doorMechanism,
      doorLeaves,
      foldingLeaves,
    });
    const leaves = recipe.construction.parts.filter((p) => p.type === "buses:DoorLeaf");
    expect(leaves).toHaveLength(2 * n);
    for (const level of [0, 1, 2]) {
      const runs = draws(recipe, await f.build(recipe, level));
      for (const z of [-6.18, -5.82]) expect(axisHit(runs, 1.4, z, 0, 1)).toBeUndefined();
      if (doorMechanism === "sliding") {
        // Telescoping leaves park at the same station on separate tracks.
        const tracks = leaves
          .filter((p) => p.id.startsWith("section0.sideL"))
          .map((leaf) =>
            extents(
              runs.filter((d) => d.part === leaf.id),
              0,
            ),
          )
          .sort((a, c) => a[0] - c[0]);
        expect(tracks).toHaveLength(n);
        for (const [i, track] of tracks.entries())
          if (i) expect(track[0]).toBeGreaterThan(tracks[i - 1]?.[1] ?? Infinity);
      }
    }
  }
}, 60000);
