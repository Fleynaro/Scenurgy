import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

async function inspect(id: string, lod: string) {
  const card = cards.find((c) => c.id === id),
    preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing ship card");
  const model = await card.build(
    checkedGalleryValues(card, { ...preset.values, lod, destructible: true }),
  );
  const pitch = model.fracture?.section?.pitch;
  if (!pitch) throw Error("Missing section pitch");
  return { session: createGalleryDamageSession(model), pitch, source: model.meshes.length };
}

// A valid chart is a field in the original model's coordinates, not UVs
// stretched across the new cut. Detect both rescaling and a phase jump
// on a surviving triangle when another part of the cut is rebuilt.
function binds(mesh: GalleryMesh | undefined, pitch: number, tag: number) {
  if (!mesh?.flow) throw Error("Missing chart");
  expect(mesh.detail?.kind).toBe("section");
  expect(mesh.surfaceMap).toBeUndefined();
  const { positions, flow } = mesh;
  expect(flow.length).toBe((4 * positions.length) / 3);
  const keys = new Set<string>();
  let error = 0;
  for (let i = 0; i < flow.length; i += 4) {
    if (flow[i + 3] !== tag) throw Error("Incorrect exposed material");
    for (let j = 0; j < 3; j++) {
      error = Math.max(
        error,
        Math.abs((flow[i + j] ?? NaN) * pitch - (positions[(3 * i) / 4 + j] ?? NaN)),
      );
    }
    keys.add(flow.slice(i, i + 4).join());
  }
  expect(error).toBeLessThan(0.0001);
  return keys;
}

const samples = [
  {
    id: "munificent",
    x: -31,
    y: -500,
    z: -222,
    power: 0.63,
    area: 0.94,
    exposed: "engines.manifold",
    tag: 6,
  },
  { id: "lucrehulk", x: 426, y: 550, z: -24, power: 0.7, area: 1, exposed: "carrier", tag: 7 },
];
for (const lod of ["near", "mid", "far"]) {
  it.each(samples)(
    lod + " $id: a closed field through the contact patch and a stable chart after another cut",
    async ({ id, x, y, z, power, area, exposed, tag }) => {
      const { session: s, pitch, source } = await inspect(id, lod);
      const pick = (u: number, v: number) => s.pick([x + u, y, z + v], [0, -Math.sign(y), 0]);
      const hit = pick(0, 0);
      if (!hit) throw Error("Missing stock");
      expect(s.impact(hit, power, area).removed).toBeGreaterThan(0);
      expect(s.meshes).toHaveLength(source + 1);
      // The entire inner patch must be backed, not just the centre. A hit
      // on a remote, unrelated surface cannot satisfy this test.
      let covered = 0;
      for (let u = -6; u <= 6; u++)
        for (let v = -6; v <= 6; v++) {
          if (pick(u * 1.2, v * 1.2)?.mesh === source) covered++;
        }
      expect(covered).toBe(169);
      expect(pick(0, 0)?.part).toBe(exposed);
      const before = binds(s.meshes[source], pitch, tag);
      const repeat = pick(4, 2);
      if (repeat?.mesh !== source) throw Error("Missing newly exposed material");
      expect(s.impact(repeat, 0.235, 0.395).removed).toBeGreaterThan(0);
      const deeper = pick(4, 2);
      expect(deeper?.mesh).toBe(source);
      expect(Math.abs(deeper?.point[1] ?? Infinity)).toBeLessThan(Math.abs(repeat.point[1]));
      expect(s.meshes).toHaveLength(source + 1);
      const after = binds(s.meshes[source], pitch, tag);
      const shared = [...before].filter((k) => after.has(k)).length;
      expect(shared).toBeGreaterThan(before.size * 0.9);
      expect(after.size).toBeGreaterThan(shared);
    },
  );

  it(lod + " Lucrehulk: opening the curved hangar roof exposes its original floor", async () => {
    const { session: s, source } = await inspect("lucrehulk", lod);
    const probe = (x: number, z: number) => s.pick([x, 550, z], [0, -1, 0]);
    const hit = probe(210, 365);
    if (!hit) throw Error("Missing roof");
    expect(s.pick([210, 0, 365], [0, -1, 0])?.part).toBe("starboard.hangar.deck");
    expect(s.impact(hit, 1, 1.63).removed).toBeGreaterThan(0);
    let deck = 0,
      section = 0;
    for (let i = -12; i <= 18; i++)
      for (let j = -12; j <= 12; j++) {
        const p = probe(210 + i * 2, 365 + j * 2);
        if (p?.mesh === source && p.part === "starboard.hangar.ceiling") section++;
        else if (p && p.mesh < source && p.part === "starboard.hangar.deck") deck++;
      }
    // Both outcomes must exist: the cut bevel above, and the real floor
    // below the modeled gap. Do not fill the passage or the empty V beyond.
    expect(section).toBeGreaterThan(0);
    expect(deck).toBeGreaterThan(600);
    expect(probe(0, 330)).toBeUndefined();
  });
}
