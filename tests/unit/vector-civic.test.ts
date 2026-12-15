import { expect, it } from "vitest";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { facade, type Wall } from "@scenurgy/buildings-pack/commercial/facade";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { facade as apartment, facadeTypes } from "@scenurgy/buildings-pack/apartments/facade";

const shell: Wall = {
  id: "wing.f0.front",
  parent: "wing.f0",
  a: [-12, 8],
  b: [12, 8],
  floor: 0,
  count: 40,
  contacts: [],
};
const edge: Wall = { ...shell, entrance: 12 };

it("keeps the glass centre of every folded reveal open, without relief in a bridge or door", () => {
  const recipe = decodeCommercial({
    purpose: "museum",
    galleryVeil: 0.85,
    windowStyle: "ribbon",
    screens: 0,
    fins: 0,
    groundUse: "lobby",
  });
  const upper = { ...shell, floor: 1 };
  for (const level of [0, 1, 2]) {
    const d = new Draft(level);
    facade(d, recipe, upper);
    const screen = d.shapes.filter((s) => s.id.includes(".veil"));
    expect(screen.length).toBeGreaterThanOrEqual(4);
    for (const s of screen) {
      expect(s.type).toBe("SunScreen");
      expect(s.options.solid).toBeFalsy();
      expect(s.points).toHaveLength(4);
      const points = s.points ?? [];
      const y = points.map((p) => p[1]),
        x = points.map((p) => p[0]);
      expect(Math.min(...y)).toBeGreaterThan(recipe.storeyHeight);
      expect(Math.max(...y)).toBeLessThan(2 * recipe.storeyHeight);
      // Each trapezoid occupies one side of a folded window and cannot
      // cover the centre of its own aperture.
      const pane = d.shapes.find(
        (o) => o.type === "WindowPane" && o.options.parent === s.options.parent,
      );
      if (!pane) throw Error("Unowned reveal");
      const pointsOfModule = screen.filter((q) => q.id === s.id).flatMap((q) => q.points ?? []);
      const xs = pointsOfModule.map((v) => v[0]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = pane.center[1];
      expect(
        Math.min(...x) > cx || Math.max(...x) < cx || Math.min(...y) > cy || Math.max(...y) < cy,
      ).toBe(true);
    }
    const plain = new Draft(level);
    facade(plain, { ...recipe, galleryVeil: 0 }, upper);
    expect(plain.shapes.filter((s) => s.options.solid)).toEqual(
      d.shapes.filter((s) => s.options.solid),
    );
    const reserved = new Draft(level);
    facade(reserved, recipe, edge);
    facade(reserved, recipe, { ...upper, id: "wing.f1.front", passage: 12 });
    expect(reserved.shapes.some((s) => s.id.includes(".veil"))).toBe(false);
  }
});

it("keeps a restaurant distinct from the guest rooms above it and legible in the cheapest street tier", () => {
  for (const level of [0, 1, 2]) {
    for (const [groundUse, tenant] of [
      ["hospitality", "cafe"],
      ["retail", "bakery"],
    ] as const) {
      const p = decodeCommercial({
        purpose: "hotel",
        groundUse,
        tenant,
        signage: 0.9,
        storefront: 0.9,
        awnings: 0.8,
        storeyHeight: 3.2,
      });
      const d = new Draft(level, 417);
      facade(d, p, edge);
      facade(d, p, { ...shell, id: "wing.f1.front", floor: 1 });
      expect(d.groups.get(edge.id)?.windowUse).toBe(groundUse === "retail" ? "counter" : "dining");
      expect(d.groups.get("wing.f1.front")?.windowUse).toBeUndefined();
      const text = d.shapes.filter((s) => s.type === "SignLetter");
      expect(new Set(text.map((s) => s.id)).size).toBe(tenant.length);
      expect(text.every((s) => s.options.parent === edge.id + ".sign")).toBe(true);
      if (level === 2) expect(text.every((s) => s.points?.length === 4)).toBe(true);
      expect(d.shapes.filter((s) => s.type === "DoorHandle")).toHaveLength(2);
      expect(d.shapes.filter((s) => s.type === "DoorLeaf").map((s) => s.finish)).toEqual([
        "glass",
        "glass",
      ]);
      const blank = new Draft(level, 417);
      facade(blank, { ...p, signage: 0 }, edge);
      expect(blank.shapes.some((s) => s.type === "Sign" || s.type === "SignLetter")).toBe(false);
    }
  }
});

it("attaches a tenant plaque to a short apartment hood, never a private or abandoned entrance", () => {
  for (const level of [0, 1, 2]) {
    for (const groundUse of ["private", "retail", "hospitality"] as const) {
      for (const abandonment of [0, 1]) {
        const d = new Draft(level, 88);
        apartment(d, decodeApartment({ storeyHeight: 2.8, groundUse, abandonment }), edge);
        const letters = d.shapes.filter((s) => s.type === "SignLetter");
        expect(letters.length > 0).toBe(groundUse !== "private" && !abandonment);
        expect(letters.every((s) => s.center[1] > 2.25 && s.center[1] < 2.58)).toBe(true);
        expect(d.shapes.every((s) => facadeTypes.some((t) => t === s.type))).toBe(true);
        expect(d.shapes.filter((s) => s.type === "DoorHandle")).toHaveLength(2);
      }
    }
  }
});

it("fits public halls and loading gates without sacrificing explicit pins or rejecting narrow workshops", async () => {
  const resolve = createResolver();
  const props = { id: "east", seed: 54, context: { era: "modern" }, maxWidth: 28, maxDepth: 25 };
  for (const lod of [0, 1, 2] as const) {
    for (const [classId, purpose] of [
      ["commercial", "museum"],
      ["industrial", "workshop"],
      ["industrial", "depot"],
    ] as const) {
      const request = {
        ...props,
        lod,
        classId,
        params: {
          purpose,
          ...(purpose === "museum"
            ? { groundUse: "lobby", galleryVeil: 0, signage: 0, columns: 0, floors: 3 }
            : {}),
        },
      };
      const result = await resolve(request);
      if (result.issue) throw Error(result.issue.message);
      const asset = result.asset;
      expect(asset.params).toMatchObject(request.params);
      expect(asset.max.z - asset.min.z).toBeLessThanOrEqual(props.maxDepth);
      if (purpose === "museum") {
        expect(
          asset.meshes.some((m) =>
            m.surfaces?.some((s) => s.part.includes(".veil") || s.part.includes(".sign")),
          ),
        ).toBe(false);
      } else expect(asset.params.gateSystem).toBe(purpose === "workshop" ? "folding" : "sectional");
    }
  }
});
