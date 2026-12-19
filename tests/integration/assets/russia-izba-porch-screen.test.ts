import { expect, it } from "vitest";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { mesh } from "@scenurgy/buildings-pack/houses/mesh";
import cards from "../../../asset-packs/russia/izba/gallery";
import { decodeIzba as decode } from "../../../asset-packs/russia/izba/parameters";
import { surveyIzba as survey } from "../../../asset-packs/russia/izba/survey";

type View = ReturnType<typeof survey>["d"];
type Draw = ReturnType<typeof mesh>[number];

function vertices(draws: readonly Draw[], belongs: (part: string) => boolean): V[] {
  const values: V[] = [];
  for (const { positions, indices, surfaces } of draws)
    for (const { slot, firstIndex, indexCount } of surfaces) {
      // The material suffix is part of the signed slot, not the physical ID.
      if (!belongs(slot.slice(0, slot.lastIndexOf(".")))) continue;
      for (let k = firstIndex; k < firstIndex + indexCount; k++) {
        const i = 3 * Number(indices[k]);
        values.push([Number(positions[i]), Number(positions[i + 1]), Number(positions[i + 2])]);
      }
    }
  return values;
}

function bounds(points: readonly V[]) {
  if (!points.length) throw Error("No mesh evidence");
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (const j of [0, 1, 2] as const) {
      min[j] = Math.min(min[j], p[j]);
      max[j] = Math.max(max[j], p[j]);
    }
  return { min, max };
}

function overlaps(a: ReturnType<typeof bounds>, b: ReturnType<typeof bounds>) {
  return ([0, 1, 2] as const).every(
    (i) => a.min[i] <= b.max[i] + 1e-5 && b.min[i] <= a.max[i] + 1e-5,
  );
}

const screen = (id: string) => id.includes(".screen.");
const changed = (id: string) => screen(id) || /\.entrance\.(east|west)\.(?:\d|end|top)/.test(id);

it("uses the original outer posts and deck, preserving the surveyed approach and envelope at all tiers", () => {
  for (const entrance of ["front", "east", "yard"] as const)
    for (const level of [0, 1, 2]) {
      const p = decode({ entrance, porchShelter: "open", plinth: 0.44, deck: 1.64, shutters: 0 });
      const base = survey(p, 320, level, true);
      const live = survey({ ...p, porchShelter: "both" }, 320, level, true);
      const a = mesh(base.d),
        b = mesh(live.d);
      expect(bounds(vertices(a, () => true))).toEqual(bounds(vertices(b, () => true)));
      expect(live.d.shapes.filter((s) => !changed(s.id))).toEqual(
        base.d.shapes.filter((s) => !changed(s.id)),
      );
      expect(live.bearings).toEqual(base.bearings);
      expect(live.entries).toEqual(base.entries);
      expect(live.d.galleryControls).toEqual(base.d.galleryControls);
      const key = entrance + ".f1.entrance";
      const deck = bounds(vertices(b, (id) => id === key + ".deck"));
      for (const hand of ["east", "west"]) {
        const wall = key + "." + hand + ".screen";
        const cap = bounds(vertices(b, (id) => id === wall + ".cap"));
        const shoe = bounds(vertices(b, (id) => id === wall + ".shoe"));
        const rear = bounds(vertices(b, (id) => id === wall + ".stud"));
        const post = bounds(
          vertices(b, (id) => id === key + (hand === "east" ? ".right" : ".left") + ".post"),
        );
        expect(overlaps(cap, post)).toBe(true);
        expect(overlaps(cap, rear)).toBe(true);
        expect(overlaps(shoe, deck)).toBe(true);
        expect(overlaps(rear, deck)).toBe(true);
        expect(vertices(b, (id) => id === wall + ".board").length > 0).toBe(level === 0);
      }
    }
});

it("keeps every moving leaf outside the installed panel through the full hinge travel", () => {
  const p = decode({
    entrance: "front",
    porchShelter: "both",
    width: 10,
    front: 3,
    deck: 1.9,
    plinth: 0.66,
    shutters: 1,
    shutterOpen: 0,
    boarding: 0,
    abandonment: 0,
    trim: 0.11,
    openingWidth: 1.4,
  });
  const d: View = survey(p, 21, 0, true).d,
    stock = mesh(d);
  const screens = ["east", "west"].map((hand) =>
    bounds(vertices(stock, (id) => id.startsWith("front.f1.entrance." + hand + ".screen."))),
  );
  const hinges = d.galleryControls.filter((c) => c.path?.[0]?.startsWith("front."));
  expect(hinges.length).toBeGreaterThan(1);
  let swept = 0;
  for (const control of hinges)
    for (const out of control.outputs) {
      if (out.kind !== "hinge") continue;
      const points = vertices(stock, (id) => id === out.part);
      if (!points.length) throw Error("Unbound shutter or door");
      for (let i = 0; i <= 36; i++) {
        const angle = (out.radians * i) / 36,
          [x, y, z] = out.pivot;
        const moved = bounds(
          points.map(([a, b, c]) =>
            applyPose([a - x, b - y, c - z], {
              position: out.pivot,
              rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)],
            }),
          ),
        );
        for (const wall of screens) expect(overlaps(moved, wall)).toBe(false);
        swept++;
      }
    }
  expect(swept).toBeGreaterThan(100);
  const snug = { ...p, deck: 1.24, trim: 0.22, openingWidth: 1.58 };
  expect(survey(snug, 21, 0).d.shapes.some((s) => screen(s.id))).toBe(false);
});

it("is genuinely seeded, keeps the balcony untreated, and bounds the cost of the new stock", async () => {
  const p = decode({
    entrance: "front",
    deck: 1.84,
    floors: 2,
    balcony: 0.66,
    shutters: 0,
    porchShelter: "auto",
  });
  const forms = new Set<string>();
  for (let seed = 1; seed < 18; seed++) {
    const d = survey(p, seed, 2).d;
    expect(d.shapes.some((s) => s.id.startsWith("front.f2.entrance") && screen(s.id))).toBe(false);
    forms.add(
      d.shapes
        .filter((s) => screen(s.id) && s.type === "Handrail")
        .map((s) => s.id)
        .join(","),
    );
  }
  expect(forms.size).toBeGreaterThan(2);

  const card = cards[0];
  if (!card) throw Error("Missing Izba Models entry");
  const triangles = (m: GalleryModel) => m.meshes.reduce((sum, d) => sum + d.indices.length / 3, 0);
  for (const lod of ["near", "mid", "far"]) {
    const pins = { ...p, seed: 387, lod };
    const base = await card.build({ ...pins, porchShelter: "open" });
    const changed = await card.build({ ...pins, porchShelter: "both" });
    expect(changed.meshes.length).toBe(base.meshes.length);
    // Four construction members per side, plus 2–12 near boards. Shortened
    // old rails are subtracted; coarse stock stays bounded without a new draw.
    expect(triangles(changed) - triangles(base)).toBeLessThanOrEqual(lod === "near" ? 384 : 96);
    expect(changed.mechanisms).toEqual(base.mechanisms);
  }
});
