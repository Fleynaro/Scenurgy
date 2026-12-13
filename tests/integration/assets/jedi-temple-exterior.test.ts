import { createHash } from "node:crypto";
import {
  applyPose,
  checkedGalleryValues,
  composePoses,
  type GalleryMesh,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildTempleAssembly,
  matePose,
  matchTempleDoors,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";
import {
  buildJediTempleExterior,
  prepareJediTempleExterior,
  verifyJediTempleExterior,
  jediTempleExteriorGallery as card,
  templeExteriorFields,
} from "@scenurgy/star-wars-pack/city/landmarks/jedi-temple";
import { describe, it, expect } from "vitest";

type Landmark = ReturnType<typeof buildJediTempleExterior>;
/** Axis-aligned two-sided sample of the installed triangles. A shadow, metadata
 * string or collision-only surrogate must not substitute for an optical opening. */
function probe(site: Landmark, from: Vec3, axis: 1 | 2, solid: boolean) {
  const v = axis === 1 ? 2 : 1;
  let nearest = Infinity,
    owner = "";
  function cast(p: Float32Array, m?: GalleryMesh) {
    const indices = m?.indices;
    for (let k = 0; k < (indices?.length ?? p.length / 3); k += 3) {
      const i = 3 * (indices?.[k] ?? k),
        j = 3 * (indices?.[k + 1] ?? k + 1),
        l = 3 * (indices?.[k + 2] ?? k + 2);
      const x = p[i] ?? NaN,
        y = p[i + v] ?? NaN;
      const a = (p[j] ?? NaN) - x,
        b = (p[j + v] ?? NaN) - y,
        c = (p[l] ?? NaN) - x,
        d = (p[l + v] ?? NaN) - y;
      const area = a * d - b * c;
      if (Math.abs(area) < 1e-10) continue;
      const dx = from[0] - x,
        dy = from[v] - y,
        s = (dx * d - dy * c) / area,
        t = (dy * a - dx * b) / area;
      if (s < 0 || t < 0 || s + t > 1) continue;
      const hit =
        (1 - s - t) * (p[i + axis] ?? NaN) + s * (p[j + axis] ?? NaN) + t * (p[l + axis] ?? NaN);
      const distance = axis === 1 ? from[1] - hit : hit - from[2];
      if (distance < 0 || distance >= nearest) continue;
      nearest = distance;
      const r = m?.surfaces?.find((r) => k >= r.firstIndex && k < r.firstIndex + r.indexCount);
      owner = r?.part ?? "";
      if (m && !owner) throw Error("Unbound Temple pick");
    }
  }
  if (solid) cast(site.contact);
  else for (const m of site.meshes) cast(m.positions, m);
  return { distance: nearest, owner };
}
/** Hash a single transferable stream without text encoding float samples. */
const digest = (a: Float32Array | Uint8Array) => createHash("sha256").update(a).digest("hex");

describe("Coruscant · exterior Jedi Temple", () => {
  it("keeps the five named spires, controlled extent, contact and port frames across all LODs", async () => {
    const hashes = new Set<string>();
    let cost = Infinity;
    for (const lod of [0, 1, 2] as const) {
      const plan = await prepareJediTempleExterior({ lod, x: -1100, y: 20, z: 1240 });
      await verifyJediTempleExterior(plan);
      expect(plan.construction.bounds.min).toEqual([-1520, 20, 820]);
      expect(plan.construction.bounds.max).toEqual([-680, 748, 1660]);
      expect(new Set(plan.towers).size).toBe(5);
      const frames = new Map<string, LocalPose>();
      for (const q of plan.construction.parts) {
        const parent = q.parent ? frames.get(q.parent) : undefined;
        frames.set(q.id, parent ? composePoses(parent, q.pose) : q.pose);
      }
      for (const id of plan.towers) expect(frames.get(id)?.position[1]).toBe(400);
      for (const port of plan.construction.attachments) {
        const q = frames.get(port.part);
        if (!q) throw Error("Missing entry frame");
        expect(composePoses(q, port.pose).position).toEqual(
          plan.sockets.find((s) => s.via === port.id)?.at,
        );
      }
      hashes.add(digest(plan.contact));
      expect(plan.facts.Triangles).toBeLessThan(cost);
      cost = plan.facts.Triangles;
      expect(plan.facts.Draws).toBeLessThanOrEqual(12);
    }
    expect(hashes.size).toBe(1);
  }, 30000);

  it("samples the clear sleeve, physical tread heights and both distinct carvings", () => {
    for (const lod of [0, 1, 2] as const) {
      const site = buildJediTempleExterior({ lod });
      const {
        entrance: {
          at: [x, y, z],
          width,
          height,
        },
        settings: p,
      } = site;
      expect(width / p.width).toBeLessThan(0.004);
      expect(height / site.height).toBeLessThan(0.005);
      for (const solid of [true, false]) {
        for (const u of [-0.49, 0, 0.49])
          for (const v of [0.02, 0.58, 0.98]) {
            expect(
              probe(site, [x + u * width, y + v * height, z - 1], 2, solid).distance,
            ).toBeGreaterThan(p.sleeve + 1);
          }
        for (const sign of [-1, 1]) {
          const side = probe(site, [x + sign * (width / 2 + 0.08), y + 1.2, z - 3], 2, solid);
          expect(side.distance).toBeLessThan(4);
          const q = probe(site, [x + sign * (p.flightWidth / 2 + 2.6), y + 5, z - 16], 2, solid);
          expect(q.distance).toBeLessThan(8);
          if (!solid) {
            // The ornamental stola lies in front of the robe except in the skyline LOD.
            // The lower hem belongs to the original masonry effigy at every LOD.
            const id = "hall.temple.gate." + (sign > 0 ? "right." : "left.");
            expect(q.owner).toContain(id + (lod === 2 ? "carving" : "stola"));
            const hem = probe(
              site,
              [x + sign * (p.flightWidth / 2 + 2.6), y + 4.1, z - 16],
              2,
              false,
            );
            expect(hem.owner).toContain(id + "carving");
          }
        }
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < p.steps; j++) {
            const dz = 12 + (2 - i) * (p.steps * p.tread + 2.25) + (p.steps - j - 0.5) * p.tread;
            const d = probe(site, [x + 1.87, y + 0.5, z - dz], 1, solid);
            expect(d.distance).toBeCloseTo(0.5 + (3 * p.steps - 1 - i * p.steps - j) * p.riser, 4);
            if (!solid) expect(d.owner).toContain("flight" + String(i) + ".step" + String(j));
          }
        expect(probe(site, [0, y + 1.7, z + 0.56 * p.sleeve], 1, solid).distance).toBeCloseTo(
          1.7,
          4,
        );
      }
    }
  }, 25000);

  it("matches the real interior threshold by a rigid pose, not scaling the whole assembly", async () => {
    const indoor = (await buildTempleAssembly(2)).entrance.socket;
    const { socket } = buildJediTempleExterior({ lod: 2 });
    const pose = matePose(indoor, socket);
    const moved = {
      ...indoor,
      at: applyPose(indoor.at, pose),
      yaw: indoor.yaw - 2 * Math.atan2(pose.rotation[1], pose.rotation[3]),
    };
    matchTempleDoors(moved, socket);
    expect(() => {
      matchTempleDoors(moved, { ...socket, width: socket.width + 0.05 });
    }).toThrow();
  }, 45000);

  it("does not change pedestrian scale as the mass changes; validates custom rows and field limits", () => {
    const a = buildJediTempleExterior({ lod: 2 }),
      b = buildJediTempleExterior({ lod: 2, width: 1190, height: 458, tower: 430 });
    expect(a.entrance).toEqual(b.entrance);
    expect(a.height).not.toBe(b.height);
    for (const choice of card.presets) checkedGalleryValues(card, choice.values);
    for (const key of ["min", "max"] as const) {
      const values = Object.fromEntries(
        templeExteriorFields.map((f) => [f.key, f.kind === "range" ? f[key] : 0]),
      );
      const m = buildJediTempleExterior(values);
      expect(m.towers).toEqual(a.towers);
      expect(m.meshes.every((q) => q.positions.every(Number.isFinite))).toBe(true);
    }
    for (const input of [
      { tiers: 0 },
      { steps: 8.1 },
      { portalWidth: 0 },
      { power: 1.1 },
      { x: NaN },
      { z: Infinity },
      { depth: 100 },
    ])
      expect(() => buildJediTempleExterior(input)).toThrow();
  });
  it("keeps the portal and roof supports inside 100 mixed sites, including mirrored offsets", () => {
    // Co-prime strides vary width independently of depth, lit bays and stair.
    for (let i = 0; i < 100; i++) {
      const site = buildJediTempleExterior({
        lod: 2,
        x: i * 17 - 849,
        z: 1700 - i * 41,
        y: (i % 3) * 9 - 13,
        width: 620 + ((i * 157) % 581),
        depth: 680 + ((i * 197) % 521),
        height: 220 + ((i * 17) % 246),
        taper: (45 + (i % 17)) / 100,
        setback: (42 + (i % 26)) / 100,
        radius: 13 + (i % 29) * 0.5,
        slenderness: (50 + (i % 33)) / 100,
        tower: 210 + ((i * 67) % 246),
        satellite: (56 + (i % 29)) / 100,
        steps: 5 + (i % 6),
        tread: (32 + (i % 17)) / 100,
        guardian: 4 + (i % 21) * 0.25,
        portalWidth: (32 + (i % 33)) * 0.05,
        portalHeight: (44 + (i % 21)) * 0.05,
        sleeve: 8 + (i % 41) * 0.25,
        bays: 5 + (i % 10),
        prongs: 3 + (i % 5),
      });
      const {
        entrance: {
          at: [x, y, z],
        },
        settings: p,
      } = site;
      for (const solid of [true, false]) {
        expect(
          probe(site, [x + 0.41 * p.portalWidth, y + 0.74 * p.portalHeight, z - 1], 2, solid)
            .distance,
        ).toBeGreaterThan(p.sleeve + 1);
      }
      const clearance = (Math.min(p.width, p.depth) * p.taper * (0.88 - p.setback)) / 2;
      expect(clearance).toBeGreaterThan(1.29 * p.radius * p.slenderness);
      expect(site.towers.length).toBe(5);
      expect(site.socket.at[2]).toBeCloseTo(z + p.sleeve, 7);
    }
  }, 15000);
  it("keeps the visible portal and spire crowns in the same near-neutral mineral palette", () => {
    const { meshes, towers } = buildJediTempleExterior({ lod: 0 });
    // Sample the actual coating on the semantic geometry, not only slider defaults.
    // Compare intrinsic sRGB before lighting so the test is independent of time of day.
    const assertNeutral = (region: string) => {
      const coatings = meshes.filter(
        (mesh) =>
          !(mesh.emission && mesh.emission > 0) &&
          mesh.opacity === undefined &&
          mesh.surfaces?.some(({ part }) => part.includes(region)),
      );
      expect(coatings.length, region).toBeGreaterThan(0);
      for (const { color, material } of coatings) {
        expect(Math.max(...color) - Math.min(...color), region + " / " + material).toBeLessThan(
          0.085,
        );
      }
    };
    assertNeutral(".gate.beam");
    assertNeutral(".gate.transom");
    for (const [index, tower] of towers.entries())
      assertNeutral(tower + (index === 0 ? ".head" : ".gallery"));
  });
  it("rebuilds the same intrinsic mineral maps when switching power and changes fixture emission", () => {
    const test = (power: number) => {
      const m = buildJediTempleExterior({ lod: 1, power });
      return {
        pigment: m.meshes.map((q) => [
          q.color,
          q.surfaceMap ? digest(q.surfaceMap.rgba) : null,
          digest(q.positions),
        ]),
        lit: m.meshes.some((q) => (q.emission ?? 0) > 0),
      };
    };
    const dark = test(0),
      bright = test(1);
    expect(bright.pigment).toEqual(dark.pigment);
    expect(bright.lit).toBe(true);
    expect(dark.lit).toBe(false);
  });
});
