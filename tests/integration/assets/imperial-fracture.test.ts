import { it, expect } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

const detail = ["near", "mid", "far"] as const;

async function imperial(lod: string, length = 1600, hangarOpen = 100) {
  const card = cards.find((c) => c.id === "star-destroyer");
  const preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing Imperial inspection");
  return card.build(
    checkedGalleryValues(card, { ...preset.values, lod, length, hangarOpen, destructible: true }),
  );
}

it.each(detail)(
  "Imperial %s: closes the buried neck, an offset station and the inclined stern spine",
  async (lod) => {
    const m = await imperial(lod);
    const index = m.meshes.length;
    for (const [part, y, z, force, extent] of [
      ["bridgeNeck", 226, -490, 0.69, 0.32],
      ["bridgeNeck", 222, -513, 0.69, 0.3],
      ["sternSpine", 174, -635, 0.75, 0.38],
    ] as const) {
      const s = createGalleryDamageSession(m);
      const cast = (a = 0, b = 0) => s.pick([-610, y + a, z + b], [1, 0, 0]);
      const other = () => s.pick([610, y, z], [-1, 0, 0]);
      const back = other();
      let site = cast();
      if (!site || !back || site.part !== part) throw Error("Missing Imperial upright");
      // The first view used to land directly on the opposite skin, over
      // 58 m away, despite a cutter that could only remove ~18 m.
      for (const [p, a] of [
        [force, extent],
        [0.7, 0.29],
      ] as const) {
        const delta = s.impact(site, p, a);
        let sealed = 0;
        for (let i = -4; i <= 4; i++)
          for (let j = -4; j <= 4; j++) {
            const h = cast(i * 0.033 * delta.radius, j * 0.033 * delta.radius);
            if (h?.mesh === index && h.part === part && h.point[0] < back.point[0] - 10) sealed++;
          }
        expect(sealed).toBe(81);
        const layer = cast();
        if (!layer) throw Error("Aperture inside an occupied member");
        expect(layer.distance).toBeGreaterThan(site.distance + 10);
        expect(other()?.point).toEqual(back.point);
        expect(s.meshes[index]?.opacity ?? 1).toBe(1);
        expect(s.meshes[index]?.flow?.some((v, i) => i % 4 === 3 && v === 6)).toBe(true);
        if (z !== -490) break;
        site = layer;
      }
    }
  },
  20000,
);

it.each(detail)(
  "Imperial %s: preserves visible docking rooms beneath stock and after cuts alongside both apertures",
  async (lod) => {
    const m = await imperial(lod);
    const s = createGalleryDamageSession(m);
    for (const [roof, x, z, edge] of [
      ["bayRoof", 10, 155, 80],
      ["forwardBay", 5, 360, 35],
    ] as const) {
      const fromBay = () => s.pick([x, -400, z], [0, 1, 0]);
      const top = () => s.pick([x, 400, z], [0, -1, 0]);
      const sight = fromBay(),
        contact = top();
      if (!contact || sight?.part !== roof) throw Error("Missing open Imperial dock");
      s.impact(contact, 0.71, 0.33);
      expect(top()?.mesh).toBe(m.meshes.length);
      expect(fromBay()?.point).toEqual(sight.point);
      // Overlap the edge of the negative space. The lower lip can be
      // excavated, but must not grow a cap into the inlet or over a gantry.
      const e = roof === "bayRoof" ? 101 : 366;
      const rim = s.pick([edge, -235, e], [0, 1, 0]);
      if (!rim) throw Error("Missing starboard jamb");
      s.impact(rim, 0.72, 0.3);
      for (const width of [0, edge / 3, edge * 0.55, edge * 0.78]) {
        const entry = s.pick([width, -235, e], [0, 1, 0]);
        if (!entry) throw Error("Missing authored equipment or ceiling");
        expect(entry.mesh).toBeLessThan(m.meshes.length);
      }
    }
  },
  20000,
);

it.each(detail)(
  "Imperial %s: preserves the wedge; distinguishes structural cells, machinery and exterior glass",
  async (lod) => {
    const m = await imperial(lod);
    const s = createGalleryDamageSession(m);
    // The former decorative band is gone. Probe the actual centre pane in the command room.
    const glass = () => s.pick([0, 288.76, 237], [0, 0, -1]);
    const front = glass();
    expect(front?.part).toBe("imperialBridge.bridge.shell.visor.centre.glass");
    for (const [x, y, z, p, area, code] of [
      [165, 400, 27, 0.5, 0.65, 7],
      [70, 450, -495, 0.77, 0.32, 5],
    ] as const) {
      const top = () => s.pick([x, y, z], [0, -1, 0]);
      const hit = top();
      if (!hit) throw Error("Missing Imperial deck");
      s.impact(hit, p, area);
      expect(top()?.mesh).toBe(m.meshes.length);
      expect(s.meshes[m.meshes.length]?.flow?.some((v, i) => i % 4 === 3 && v === code)).toBe(true);
      expect(glass()?.point).toEqual(front?.point);
    }
  },
  15000,
);

it("Imperial: both protected mouths scale with the hull; closing the shutter does not fill the room", async () => {
  const m = await imperial("far", 800, 0);
  const section = m.fracture?.section;
  expect(section?.clearances?.[0]?.max).toEqual([37, 10, 117.5]);
  expect(section?.clearances?.[1]?.max).toEqual([15.5, -4, 210.5]);
  expect(section?.pitch).toBeCloseTo(3.25);
  const s = createGalleryDamageSession(m);
  expect(s.pick([6, -160, 80], [0, 1, 0])?.part).toBe("starboardDoor");
  expect(s.pick([6, -2, 80], [0, 1, 0])?.part).toBe("bayRoof");
});
