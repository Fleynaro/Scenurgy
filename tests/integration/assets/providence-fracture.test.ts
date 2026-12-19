import { it, expect } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { handRoomPoint } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/room-mounts";

const detail = ["near", "mid", "far"] as const;
async function hand(lod: string, length = 1088, beam = 100) {
  // The exterior contains a real cross-deck. The separately selectable
  // Levels rooms are not installed inside the exterior's other members.
  const card = cards.find((c) => c.id === "invisible-hand");
  const preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing Providence exterior");
  return card.build(
    checkedGalleryValues(card, { ...preset.values, lod, length, beam, destructible: true }),
  );
}
type Live = ReturnType<typeof createGalleryDamageSession>;
const across = (s: Live, y: number, z: number, sign = 1) =>
  s.pick([-300 * sign, y, z], [sign, 0, 0]);

it.each(detail)(
  "Providence %s: closes two deep waist cuts, then recuts live material rather than reaching opposite paint",
  async (lod) => {
    const m = await hand(lod);
    const s = createGalleryDamageSession(m);
    const index = m.meshes.length;
    function verify(y: number, z: number) {
      const layer = s.meshes[index];
      if (!layer?.flow) throw Error("Missing section volume");
      expect(layer.detail?.kind).toBe("section");
      expect(layer.opacity ?? 1).toBe(1);
      expect(layer.flow.some((v, i) => i % 4 === 3 && v === 5)).toBe(true);
      expect(layer.indices.length / 3).toBeLessThan(10000);
      let closed = 0;
      for (let j = -18; j <= 18; j += 3)
        for (let k = -18; k <= 18; k += 3) if (across(s, y + j, z + k)?.mesh === index) closed++;
      expect(closed).toBe(169);
    }

    for (const z of [259, 144]) {
      const left = across(s, 6, z),
        right = across(s, 6, z, -1);
      if (!left || !right) throw Error("Missing painted shell");
      expect(left.part).toBe("portWing");
      expect(right.part).toBe("starboardWing");
      s.impact(left, 1, 1.3);
      verify(6, z);
      expect(across(s, 6, z, -1)?.point).toEqual(right.point);
      // A short overlapping dorsal insert hid both ends of this one
      // otherwise enclosed strip, outside the larger central probe grid.
      expect(across(s, 13.58, 239.91)?.mesh).toBe(index);
    }
    const previous = across(s, 6, 259);
    if (!previous || previous.mesh !== index) throw Error("Missing first cut");
    s.impact(previous, 0.65, 0.67);
    verify(6, 259);
    expect(across(s, 6, 259)?.distance).toBeGreaterThan(previous.distance + 10);
    expect(across(s, -7, 241.4)?.mesh).toBe(index);
  },
  20000,
);

it.each(detail)(
  "Providence %s: a breach above the open bay must leave the real flight deck traversable",
  async (lod) => {
    const m = await hand(lod);
    const s = createGalleryDamageSession(m);
    const route = () => {
      for (const [y, z] of [
        [3, -186],
        [-5, -157],
        [7, -145],
        [0, -113],
        [1, -245],
      ] as const)
        expect(across(s, y, z)).toBeUndefined();
    };
    route();
    const edge = across(s, 22, -184);
    if (!edge) throw Error("Missing coaming");
    s.impact(edge, 0.7, 0.93);
    expect(across(s, 22, -184)?.mesh).toBe(m.meshes.length);
    route();
  },
  15000,
);

it("scales the protected opening with beam and length rather than caching the default silhouette", async () => {
  const m = await hand("far", 1250, 110);
  const bay = m.fracture?.section?.clearances?.[0];
  expect(bay?.min).toEqual([-141.625, -7.5, -315]);
  expect(bay?.max).toEqual([141.625, 15, -115]);
});

const pressurePane = /^bridgeShell\.dooku\.bay\.\d+\.pane$/;

function tower(meshes: GalleryModel["meshes"], offsetY = 0) {
  const counts = { glass: 0, metal: 0, lowGlass: 0 };
  for (const mesh of meshes) {
    if (mesh.detail?.kind === "section") continue;
    for (const r of mesh.surfaces ?? []) {
      const glass = r.part === "bridge#pane" || pressurePane.test(r.part);
      const metal = r.part === "bridge" || r.part.startsWith("bridge.salon.");
      if (!metal && !glass) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const point = mesh.indices[i];
        if (point === undefined) throw Error("Missing bridge vertex");
        const y = (mesh.positions[point * 3 + 1] ?? NaN) + offsetY;
        if (y > 165) counts[glass ? "glass" : "metal"]++;
        else if (r.part === "bridge#pane") counts.lowGlass++;
      }
    }
  }
  return counts;
}

it.each(detail)(
  "Providence %s: the severed tower carries its panes; lower deck lights stay on the ship",
  async (lod) => {
    const m = await hand(lod);
    const s = createGalleryDamageSession(m);
    const original = tower(m.meshes);
    const hit = across(s, 137, -378);
    if (!hit || hit.part !== "bridge") throw Error("Missing upper pylon");
    const cut = s.impact(hit, 0.69, 0.9);
    expect(original.glass).toBeGreaterThan(0);
    expect(tower(s.meshes)).toEqual({ metal: 0, glass: 0, lowGlass: original.lowGlass });
    const head = cut.detached?.find((d) => tower(d.meshes, d.position[1]).metal > 0);
    if (!head) throw Error("Missing moving bridge");
    expect(Math.hypot(...head.velocity)).toBeGreaterThan(0);
    expect(tower(head.meshes, head.position[1]).glass).toBe(original.glass);
  },
  15000,
);

it.each(detail)(
  "Providence %s: a cut through a real salon pane leaves the other aperture intact",
  async (lod) => {
    const m = await hand(lod);
    const s = createGalleryDamageSession(m);
    // Pick the middle of the second straight window on each side, away
    // from the structural mullions and independent of exterior highlights.
    const [, y, z] = handRoomPoint("dooku", [0, 4.7, -5], {
      length: 1088,
      beam: 100,
      bridgeHeight: 100,
    });
    const front = across(s, y, z);
    const rear = across(s, y, z, -1);
    if (!front || !rear || !pressurePane.test(front.part) || !pressurePane.test(rear.part))
      throw Error("Missing actual pressure pane pair");
    expect(front.part).not.toBe(rear.part);
    const actual = m.fracture?.components.find((p) => p.part === front.part);
    expect(actual).toMatchObject({
      breakaway: true,
      coreKind: "glass",
      supports: [front.part.replace(/\.pane$/, ".jamb.left")],
    });
    const cut = s.impact(front, 0.2, 0.25);
    expect(cut.debris.length).toBeGreaterThan(0);
    expect(across(s, y, z)?.part).not.toBe(front.part);
    expect(across(s, y, z, -1)?.point).toEqual(rear.point);
  },
  15000,
);
