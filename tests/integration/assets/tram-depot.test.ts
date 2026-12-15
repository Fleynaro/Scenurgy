import { it, expect } from "vitest";
import { fixtures } from "@scenurgy/streetscape-pack";
import { exteriorProviders } from "@scenurgy/generation-pack/providers";

it("keeps the depot railheads on the approach and both clearways open in every native edition", async () => {
  const depot = fixtures.find((f) => f.id === "tram-depot");
  const provider = exteriorProviders.find((p) => p.id === "streetscape.tram-depot");
  if (!depot || !provider) throw Error("Missing tram depot");
  const { construction } = depot.native.buildNative({}, 1);
  const point = (id: string) =>
    construction.attachments.find((a) => a.id === "mount." + id)?.pose.position;
  expect(point("arrival.left")).toEqual([-1.54, 0.033, -17]);
  expect(point("arrival.right")).toEqual([1.54, 0.033, -17]);
  expect(point("wire.left")).toEqual([-1.54, 5.0975, -17]);
  expect(point("wire.right")).toEqual([1.54, 5.0975, -17]);
  expect(construction.attachments.filter((a) => a.id.startsWith("mount.arrival."))).toHaveLength(2);
  // An open portal requires a real passage through its collider set;
  // declaring an attachment over a rectangular hull is not sufficient.
  for (const shape of construction.colliders) {
    const c = construction.parts.find((p) => p.id === shape.part)?.pose.position;
    if (!c || shape.response !== "solid" || shape.shape.kind !== "box")
      throw Error("Unexpected depot contact");
    const [w, h, d] = shape.shape.size;
    if (c[1] - h / 2 >= 5.35 || c[1] + h / 2 < 0.04 || c[2] - d / 2 >= 14) continue;
    for (const path of [-1.54, 1.54])
      expect(Math.abs(c[0] - path) - w / 2).toBeGreaterThanOrEqual(1.36);
  }
  for (const lod of [0, 1, 2] as const) {
    const result = await provider.build({
      id: "shed",
      classId: "tram-depot",
      seed: 91,
      lod,
      params: { width: 26, depth: 34 },
    });
    if (result.issue) throw Error(result.issue.message);
    const { min, max, meshes } = result.asset;
    expect(min.x).toBeCloseTo(-13, 5);
    expect(max.x).toBeCloseTo(13, 5);
    expect(min.z).toBeCloseTo(-17, 5);
    expect(max.z).toBeCloseTo(17, 5);
    expect(min.y).toBeCloseTo(0, 6);
    const ends = new Set<number>();
    const feeder = new Set<number>();
    for (const m of meshes)
      for (let j = 0; j < m.positions.length; j += 3) {
        const x = m.positions[j] ?? 0,
          y = m.positions[j + 1] ?? 0,
          z = m.positions[j + 2] ?? 0;
        if (Math.abs(y - 5.115) < 1e-6 && Math.abs(z + 17) < 1e-6)
          feeder.add(Math.round(x * 10000));
        if (Math.abs(y - 0.033) < 1e-6 && Math.abs(z + 17) < 1e-6) ends.add(Math.round(x * 10000));
      }
    if (lod < 2)
      for (const x of [-1.54, 1.54])
        for (const s of [-0.0175, 0.0175])
          expect(feeder.has(Math.round(10000 * (x + s)))).toBe(true);
    for (const x of [-1.54, 1.54])
      for (const s of [1, -1])
        for (const edge of [-0.039, 0.039])
          expect(ends.has(Math.round(10000 * (x + s * 0.7175 + edge)))).toBe(true);
  }
});

it("fits depot details inside the available masonry without moving the approaches", () => {
  const depot = fixtures.find((f) => f.id === "tram-depot");
  if (!depot) throw Error("Missing tram depot");
  const model = (options: Record<string, boolean | number>) => {
    const { construction, geometry } = depot.native.buildNative(options, 1);
    const ids = new Set(geometry.flatMap((batch) => batch.surfaces.map((s) => s.slot)));
    return {
      // Count the visible surfaces, not just construction records retained at a distance.
      windows: [...ids].filter((id) => id.startsWith("office.") && id.endsWith(".pane.backing")),
      vents: [...ids].filter((id) => id.endsWith(".pane.vent")),
      emblem: [...ids].filter((id) => id.startsWith("mark.glyph.") && !id.includes(".stripe.")),
      entries: construction.attachments.filter((a) => a.id.startsWith("mount.arrival.")),
    };
  };
  const full = model({});
  expect(full.windows).toHaveLength(4);
  expect(full.vents).toHaveLength(3);
  expect(full.emblem).toHaveLength(2);
  expect(model({ glazingRows: 1 }).windows).toHaveLength(2);
  // A ribbed shutter at either edge of the smallest workshop leaves no spare return.
  for (const compact of [
    model({ pitch: 0, width: 18, insignia: false }),
    model({ glazingRows: 0, louvres: false, insignia: false }),
  ]) {
    expect(compact.windows).toHaveLength(0);
    expect(compact.vents).toHaveLength(0);
    expect(compact.emblem).toHaveLength(0);
    expect(compact.entries).toEqual(full.entries);
  }
});
