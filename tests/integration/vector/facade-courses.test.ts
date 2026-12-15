import { describe, expect, it } from "vitest";
import { createResolver, type ProjectedMesh, type ResolveRequest } from "@scenurgy/generation-pack";
import { Skyline } from "@scenurgy/generation-pack/urban";
// These are the wire IDs, not gallery names. A street counter is distinct
// from a department-store rail (3), dining from a guest room (5), and a
// public reception from a private stair landing (8). Keep upper uses intact.
const counters = 10;
const meters = (mesh: ProjectedMesh) => {
  const panes = [];
  for (const s of mesh.surfaces ?? []) {
    if (!s.windowOpening) continue;
    const vertices = mesh.indices.slice(
      s.firstIndex + s.indexCount - 6,
      s.firstIndex + s.indexCount,
    );
    const xs = Array.from(vertices, (i) => Number(mesh.positions[3 * i]));
    const ys = Array.from(vertices, (i) => Number(mesh.positions[3 * i + 1]));
    const normals = Number(mesh.normals?.[3 * Number(vertices[0]) + 2]);
    panes.push({
      room: s.windowRoom,
      front: normals > 0.99,
      width: Math.max(...xs) - Math.min(...xs),
      sill: Math.min(...ys),
      head: Math.max(...ys),
    });
  }
  return panes;
};

const lot = (
  classId: "apartment" | "commercial",
  frontage: NonNullable<ResolveRequest["frontage"]>,
  seed: number,
  lod: 0 | 1 | 2,
): ResolveRequest => ({
  id: "address",
  classId,
  frontage,
  seed,
  lod,
  context: { era: "modern", cost: 0.63 },
  params: {
    floors: 3,
    width: 24,
    depth: 18,
    roof: "flat",
    taper: 0,
    setbacks: 0,
    abandonment: 0,
    ...(classId === "apartment"
      ? { footprint: "bar", balconies: 0, loggias: 0, bayWindows: 0 }
      : { footprint: "rectangle", belly: 0, purpose: "office", windowStyle: "punched" }),
  },
});

describe("The public edge has its own address, not four stores around an empty shell", () => {
  const resolve = createResolver();
  for (const kind of ["apartment", "commercial"] as const) {
    it(
      kind + " retains the native opening schedule and pigment without adding skyline triangles",
      async () => {
        const profiles = new Set<number>();
        for (const seed of [812, 804, 712]) {
          const req = lot(kind, "retail", seed, 0);
          const { asset, issue } = await resolve(req);
          if (!asset) throw Error(issue.message);
          const rise = Number(asset.params.storeyHeight);
          const stock = new Skyline({ x: 0, z: 0 });
          stock.building("lot", { x: 0, y: 5, z: 0 }, 0, asset.params);
          const mesh = stock.finish();
          if (!mesh?.surfaceMap || !mesh.courseProfile) throw Error("Unprofiled tower");
          expect(mesh.indices).toHaveLength(30);
          expect(mesh.positions).toHaveLength(60);
          expect(mesh.courseProfile).toHaveLength(60);
          expect(mesh.courseProfile.slice(48).every((v) => v === 0)).toBe(true);
          const panes = asset.meshes.flatMap(meters);
          const row = panes.filter((s) => s.front && s.sill >= rise && s.head < 2 * rise);
          const count = Number(mesh.surfaceMap.uv[18]);
          expect(row.length).toBe(count);
          const upper = Number(mesh.courseProfile[24]),
            front = Number(mesh.courseProfile[25]);
          profiles.add(upper);
          expect(mesh.courseProfile[26]).toBe(asset.params.glassColour);
          expect(front).not.toBe(mesh.courseProfile[1]);
          for (const light of row) {
            expect(light.room).toBe(kind === "apartment" ? 1 : 2);
            expect(Math.abs((light.sill - rise) / rise - ((upper >> 8) & 255) / 255)).toBeLessThan(
              0.002,
            );
            expect(Math.abs((light.head - rise) / rise - (upper & 255) / 255)).toBeLessThan(0.002);
            expect(
              Math.abs(
                (light.width * count) / (24 - (kind === "apartment" ? 0.18 : 0.2)) -
                  (upper >> 16) / 255,
              ),
            ).toBeLessThan(0.002);
          }
          const first = panes.filter((p) => p.sill < rise);
          expect(first.some((p) => p.front && p.room === counters)).toBe(true);
          expect(
            first.filter((p) => !p.front).every((p) => p.sill >= 1 && p.room !== counters),
          ).toBe(true);
          for (const light of first.filter((p) => p.front)) {
            expect(Math.abs(light.sill / rise - ((front >> 8) & 255) / 255)).toBeLessThan(0.002);
            expect(Math.abs(light.head / rise - (front & 255) / 255)).toBeLessThan(0.002);
          }
        }
        expect(profiles.size).toBe(3);
      },
    );

    it(
      kind + " distinguishes private, lobby, dining, service and shop windows at every tier",
      async () => {
        for (const [frontage, room] of [
          ["private", 1],
          ["lobby", 6],
          ["hospitality", 9],
          ["service", 4],
          ["retail", counters],
        ] as const) {
          let recipe;
          for (const lod of [0, 1, 2] as const) {
            const request = lot(kind, frontage, 905, lod);
            const { asset, issue } = await resolve(request);
            if (!asset) throw Error(issue.message);
            recipe ??= asset.params;
            expect(asset.params).toEqual(recipe);
            expect(asset.params.groundUse).toBe(frontage);
            const rise = Number(recipe.storeyHeight);
            const facing = asset.meshes.flatMap(meters).filter((p) => p.front && p.sill < rise);
            expect(facing.length).toBeGreaterThan(0);
            expect(facing.every((p) => p.room === room)).toBe(true);
            if (frontage === "private") expect(facing.every((p) => p.sill >= 1)).toBe(true);
            expect(asset.params.glassOpacity).toBe(1);
          }
        }
      },
    );
  }
  it("keeps the pitch of a shared office ribbon, with a shop only at its street edge", async () => {
    // At this size the facade owns a single glass sheet per elevation.
    // Width = N complete pitches minus two exterior half-piers, not one
    // oversized window and not N isolated panes in the material budget.
    const q = lot("commercial", "retail", 117, 2);
    const request = {
      ...q,
      params: {
        ...q.params,
        floors: 13,
        windowStyle: "ribbon",
        glazing: 0.4,
        curtainWall: 0.24,
        rhythm: 0.65,
      },
    };
    const { asset, issue } = await resolve(request);
    if (!asset) throw Error(issue.message);
    const rise = Number(asset.params.storeyHeight);
    const stock = new Skyline({ x: 0, z: 0 });
    stock.building("lot", { x: 0, y: 0, z: 0 }, 0, asset.params);
    const mesh = stock.finish();
    if (!mesh?.surfaceMap || !mesh.courseProfile) throw Error("Missing ribbon");
    const panes = asset.meshes.flatMap(meters);
    const upper = panes.filter((p) => p.front && p.sill >= rise && p.sill < 2 * rise);
    expect(upper).toHaveLength(1);
    const n = Number(mesh.surfaceMap.uv[18]);
    const fraction = (Number(mesh.courseProfile[24]) >> 16) / 255;
    expect(Math.abs((1 - Number(upper[0]?.width) / 23.8) * n - (1 - fraction))).toBeLessThan(0.002);
    const grade = panes.filter((p) => p.sill < rise);
    expect(grade.some((p) => p.front && p.room === counters)).toBe(true);
    expect(grade.some((p) => !p.front && p.room === 4 && p.sill >= 1.37)).toBe(true);
  });
  it("preserves explicitly authored glass, program, size and ground override", async () => {
    const req = lot("commercial", "retail", 22, 1);
    const params = {
      ...req.params,
      glazing: 0,
      curtainWall: 0,
      storefront: 0,
      glassOpacity: 0.33,
      groundUse: "service",
      purpose: "library",
    };
    const { asset } = await resolve({ ...req, params });
    expect(asset?.params).toMatchObject(params);
    expect(asset?.meshes.flatMap(meters)).toHaveLength(0);
  });
  it("keeps adjacent office slabs legible at either distance without reassigning their supplier", async () => {
    const pitches = new Set<number>();
    for (const floors of [17, 20]) {
      const q: ResolveRequest = {
        ...lot("commercial", "lobby", 158966506, 0),
        context: { era: "modern", cost: 0.55 },
        maxWidth: 34,
        maxDepth: 29,
        params: { floors },
      };
      const { asset, issue } = await resolve(q);
      if (!asset) throw Error(issue.message);
      const { asset: far } = await resolve({ ...q, lod: 2 });
      expect(far?.params).toEqual(asset.params);
      // Pinning a purpose opts out of the inference pass. It is otherwise the
      // same stock, which gives us a control for every non-window parameter.
      const { asset: pinned } = await resolve({ ...q, params: { floors, purpose: "office" } });
      const { rhythm, glazing } = asset.params;
      expect({ ...pinned?.params, rhythm, glazing }).toEqual(asset.params);
      expect(Number(rhythm)).toBeLessThanOrEqual(Number(pinned?.params.rhythm));
      const stock = new Skyline({ x: 0, z: 0 });
      stock.building("lot", { x: 0, y: 0, z: 0 }, 0, asset.params);
      const mesh = stock.finish();
      if (!mesh?.surfaceMap || !mesh.courseProfile) throw Error("Unprofiled plate");
      // A second shell caps this supplier; neither depends on bay count.
      expect(mesh.indices).toHaveLength(60);
      const bays = Number(mesh.surfaceMap.uv[18]);
      pitches.add(bays);
      const code = Number(mesh.courseProfile[24]);
      const rise = Number(asset.params.storeyHeight);
      const panes = asset.meshes.flatMap(meters);
      const upper = panes.filter((p) => p.front && p.sill >= rise && p.sill < 2 * rise);
      expect(upper).toHaveLength(1);
      for (const pane of upper) {
        expect(pane.room).toBe(2);
        expect(pane.width).toBeGreaterThan(Number(asset.params.width) * (1 - 1 / bays));
        expect(pane.width).toBeLessThanOrEqual(Number(asset.params.width));
        expect(Math.abs(pane.sill / rise - 1 - ((code >> 8) & 255) / 255)).toBeLessThan(0.002);
        expect(Math.abs(pane.head / rise - 1 - (code & 255) / 255)).toBeLessThan(0.002);
      }
      expect(panes.some((p) => p.front && p.sill < rise && p.room === 6)).toBe(true);
      expect(panes.some((p) => !p.front && p.room === 4 && p.sill < rise && p.sill >= 1.37)).toBe(
        true,
      );
    }
    expect(pitches.size).toBe(2);
  });
});
