import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import { facade } from "@scenurgy/buildings-pack/houses/facade";
import { roof } from "@scenurgy/buildings-pack/houses/roof";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { treePortrait, growthPresets } from "@scenurgy/nature-pack/trees";
import { describe, expect, it } from "vitest";
import { Skyline } from "@scenurgy/generation-pack/urban";

/** Return the independently measured fraction across a real storey and
 * compare it with the shader's perspective-correct UV. V must not share
 * the U divisor: that would make each higher storey progressively shorter. */
describe("Measured facade courses", () => {
  for (const taper of [0.41, -0.56, 0])
    it("matches every floor and both triangle interiors at taper " + String(taper), () => {
      for (const yaw of [0, Math.PI * 0.37]) {
        const origin = { x: 914432, z: -227584 };
        const at = { x: origin.x + 58, y: 25, z: origin.z + 71 };
        const subject = new Skyline(origin);
        const stock = { width: 32, depth: 19.2, floors: 17, storeyHeight: 3, roof: "flat" };
        // Plain wall followed by a taper, then solid roof and tree stock:
        // activation partway through a page must not shift adjacent streams.
        subject.building("plain", at, yaw, stock);
        subject.building("tower", at, yaw, { ...stock, taper });
        const preset = growthPresets[0];
        if (!preset) throw Error("Missing stock tree");
        const tree = treePortrait(preset.values, false);
        subject.tree("park", at, yaw, tree);
        const m = subject.finish();
        if (!m?.surfaceMap) throw Error("No surface chart");
        const {
          positions,
          indices,
          courseWidth,
          surfaceMap: { uv },
        } = m;
        expect(positions.length / 3).toBe(40 + tree.positions.length / 3);
        expect(indices.length / 3).toBe(20 + tree.indices.length / 3);
        if (taper) {
          expect(courseWidth?.length).toBe(40 + tree.positions.length / 3);
          expect(courseWidth?.slice(0, 20).every((v) => v === 1)).toBe(true);
          expect(courseWidth?.slice(36).every((v) => v === 1)).toBe(true);
        } else expect(courseWidth).toBeUndefined();
        for (let side = 0; side < 4; side++) {
          const a = 20 + 4 * side,
            b = a + 1;
          const dx = Number(positions[3 * b]) - Number(positions[3 * a]);
          const dz = Number(positions[3 * b + 2]) - Number(positions[3 * a + 2]);
          const span = dx * dx + dz * dz;
          for (const [tri, p, q] of [
            [0, 0.1, 0.24],
            [0, 0.28, 0.52],
            [1, 0.25, 0.41],
            [1, 0.55, 0.13],
            [0, 0, 0.5],
            [1, 0.5, 0],
          ] as const) {
            const weights = [1 - p - q, p, q];
            let u = 0,
              v = 0,
              w = 0,
              x = 0,
              z = 0,
              y = 0;
            for (const [i, k] of weights.entries()) {
              const j = Number(indices[30 + side * 6 + 3 * tri + i]);
              const weight = courseWidth?.[j] ?? 1;
              u += k * Number(uv[2 * j]) * weight;
              v += k * Number(uv[2 * j + 1]);
              w += k * weight;
              x += k * Number(positions[3 * j]);
              y += k * Number(positions[3 * j + 1]);
              z += k * Number(positions[3 * j + 2]);
            }
            const h = (y - at.y) / stock.storeyHeight;
            const relative = ((x - 58) * dx + (z - 71) * dz) / span;
            const actual = 0.5 + relative / (1 - (taper * h) / stock.floors);
            expect(u / w).toBeCloseTo(actual * (side % 2 ? 6 : 10), 4);
            expect(v).toBeCloseTo(h, 5);
          }
        }
      }
    });
});

/** Bounds of the actual window frame, not a chart inferred from the glass
 * panes' inner rebate. Edges of the frame coincide with the physical cut. */
function rowFrames(d: Draft, floor: number) {
  const prefix = "front.f" + String(floor) + ".window";
  const frames = d.shapes.filter((s) => s.id.startsWith(prefix) && s.type === "WindowFrame");
  if (!frames.length) throw Error("Missing native front window");
  return {
    low: Math.min(...frames.map((s) => s.center[1] - s.size[1] * 0.5)),
    high: Math.max(...frames.map((s) => s.center[1] + s.size[1] * 0.5)),
  };
}

describe("Facades with a raised foundation", () => {
  it("retains grade-relative charts on apartment, commercial and industrial stock", () => {
    const origin = { x: 128, z: -256 };
    const at = { x: 160, y: 6, z: -220 };
    for (const stock of [decodeApartment({}), decodeCommercial({}), decodeIndustrial({})]) {
      const horizon = new Skyline(origin);
      horizon.building("on-grade", at, 0.42, stock);
      const mesh = horizon.finish();
      if (!mesh?.surfaceMap || !mesh.courseProfile) throw Error("Expected native stock profile");
      const { uv } = mesh.surfaceMap;
      const height = stock.floors * stock.storeyHeight;
      for (let i = 0; i < 16; i += 4) {
        const top = i + 2;
        expect(uv[i * 2 + 1]).toBe(0);
        expect(uv[(i + 1) * 2 + 1]).toBe(0);
        expect(uv[top * 2 + 1]).toBe(stock.floors);
        expect(mesh.positions[i * 3 + 1]).toBe(at.y);
        expect(mesh.positions[top * 3 + 1]).toBeCloseTo(at.y + height, 5);
      }
    }
  });

  for (const [roofForm, plinth] of [
    ["flat", 0],
    ["gable", 0.36],
    ["hip", 0.72],
  ] as const) {
    it("registers all native rows and the same roof datum for " + roofForm, () => {
      const house = decodeHouse({
        width: 12,
        depth: 11,
        floors: 3,
        storeyHeight: 3.2,
        interior: false,
        cladding: "plaster",
        roof: roofForm,
        plinth,
        glazing: 0.92,
        modern: 0.78,
        dormer: 0,
        chimney: 0,
        annex: "none",
      });
      const origin = { x: 128, z: -256 };
      const at = { x: 154.8, y: 5.2, z: -194.2 };
      const proxy = new Skyline(origin);
      proxy.building("offset", at, 0.64, house);
      const actual = proxy.finish();
      const control = new Skyline(origin);
      control.building("on-grade", at, 0.64, { ...house, plinth: 0 });
      const neutral = control.finish();
      if (!actual?.surfaceMap || !actual.courseProfile || !neutral?.surfaceMap)
        throw Error("Missing bounded facade chart");
      const { uv } = actual.surfaceMap;

      expect(actual.positions.byteLength).toBe(neutral.positions.byteLength);
      expect(actual.courseProfile.byteLength).toBe(neutral.courseProfile?.byteLength);
      expect(actual.courseWidth?.byteLength).toBe(neutral.courseWidth?.byteLength);
      expect(uv.byteLength).toBe(neutral.surfaceMap.uv.byteLength);
      expect(actual.indices).toEqual(neutral.indices);
      expect(actual.normals).toEqual(neutral.normals);
      expect(actual.colors).toEqual(neutral.colors);
      expect(actual.courseProfile).toEqual(neutral.courseProfile);

      // +Z is the third outward quad in the normal site chart. Rotation
      // must not turn its plate into a different footprint or floor.
      const front = 8,
        y0 = Number(actual.positions[front * 3 + 1]),
        y1 = Number(actual.positions[(front + 2) * 3 + 1]),
        v0 = Number(uv[front * 2 + 1]),
        v1 = Number(uv[(front + 2) * 2 + 1]);
      expect(v0).toBeCloseTo(-plinth / house.storeyHeight, 6);
      expect(v1).toBe(house.floors);
      const toHeight = (v: number) => y0 + ((v - v0) * (y1 - y0)) / (v1 - v0);
      expect(toHeight(0) - at.y).toBeCloseTo(plinth, 6);
      expect(y1 - at.y).toBeCloseTo(plinth + house.floors * house.storeyHeight, 5);

      for (const lod of [0, 2]) {
        const d = new Draft(lod);
        facade(d, house);
        roof(d, house);
        const zero = new Draft(lod);
        roof(zero, { ...house, plinth: 0 });
        // The native roof's own shape and overhang may be more detailed
        // than the survey, but both start at the same physical datum.
        expect(d.groups.get("roof")?.position[1]).toBeCloseTo(y1 - at.y, 5);
        expect(
          Number(d.groups.get("roof")?.position[1]) - Number(zero.groups.get("roof")?.position[1]),
        ).toBeCloseTo(plinth, 6);
        for (let i = 0; i < house.floors; i++) {
          const packed = Number(actual.courseProfile[front * 3 + (i === 0 ? 1 : 0)]);
          const nativeRow = rowFrames(d, i);
          const bottom = toHeight(i + ((packed >> 8) & 255) / 255);
          const top = toHeight(i + (packed & 255) / 255);
          expect(Math.abs(bottom - at.y - nativeRow.low)).toBeLessThan(0.02);
          expect(Math.abs(top - at.y - nativeRow.high)).toBeLessThan(0.02);
          expect(top).toBeLessThan(y1);
        }
      }

      // Vertex count/orders are unchanged. Only the body top and the
      // entire old roof are translated by the recovered founded band.
      const lastBodyVertex = 20;
      for (let j = lastBodyVertex; j < actual.positions.length / 3; j++) {
        expect(
          Number(actual.positions[j * 3 + 1]) - Number(neutral.positions[j * 3 + 1]),
        ).toBeCloseTo(plinth, 5);
      }
    });
  }
});
