import { describe, expect, it } from "vitest";
import type { Provider, VectorMap } from "@scenurgy/generation-pack";
import { generatePage, openVectorGeneration } from "@scenurgy/generation-pack";

const seedMap: VectorMap = { version: 1, mode: "exterior", seed: 51, features: [] };

const footprint: Provider = {
  id: "example:footprint",
  classes: ["marker"],
  build(r) {
    return Promise.resolve({
      asset: {
        classId: r.classId,
        providerId: this.id,
        params: r.params ?? {},
        meshes: [
          {
            part: "top",
            material: "marker",
            color: [0.3, 0.5, 0.7],
            positions: new Float32Array([-2, 0, -1, 3, 0, -1, 3, 0, 2, -2, 0, 2]),
            indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
          },
        ],
        min: { x: -2, y: 0, z: -1 },
        max: { x: 3, y: 0, z: 2 },
        frontYaw: 0,
        anchor: { x: 0, y: 0, z: 0 },
      },
    });
  },
};

describe("Vector World page boundary", () => {
  it("returns independently addressable native relief and rejects impossible addresses", async () => {
    const a = { x: -947, z: 711 };
    const first = await generatePage({ map: seedMap, page: a, lod: 2 });
    expect(first.issues).toEqual([]);
    expect(first.page).toEqual(a);
    const ground = first.instances.find((x) => x.providerId === "generation:relief");
    const mesh = ground?.meshes[0];
    if (!ground || !mesh) throw Error("missing native relief");
    expect(mesh.indices.length).toBeGreaterThan(100);
    expect(ground.at.x).toBe(a.x * 128);
    expect(Math.max(...mesh.positions)).toBeLessThan(512);
    const bad = await generatePage({ map: seedMap, page: { x: Infinity, z: 0 }, lod: 2 });
    expect(bad.issues[0]?.code).toBe("invalid");
    expect(bad.instances).toEqual([]);
  });

  it("binds a rotated exact pivot to one owner and reports its overlapping neighbor", async () => {
    const map: VectorMap = {
      ...seedMap,
      features: [
        {
          id: "flat-receiver",
          kind: "area",
          role: "settlement",
          points: [
            { x: 72, z: 26 },
            { x: 187, z: 26 },
            { x: 187, z: 85 },
            { x: 72, z: 85 },
          ],
        },
        {
          id: "exact",
          kind: "point",
          role: "object",
          at: { x: 128, z: 55 },
          yaw: 0.87,
          need: { classId: "marker" },
        },
      ],
    };
    const session = openVectorGeneration(map, { providers: [footprint] });
    const left = { x: 0, z: 0 },
      right = { x: 1, z: 0 };
    const [outside, inside] = await Promise.all([
      session.page({ page: left, lod: 2 }),
      session.page({ page: right, lod: 2 }),
    ]);
    expect(outside.instances.some((x) => x.source === "exact")).toBe(false);
    expect(outside.dependencies).toContainEqual(right);
    expect(inside.instances.find((x) => x.source === "exact")).toMatchObject({
      id: "pin:exact",
      at: { x: 128, z: 55 },
      yaw: 0.87,
    });
    const again = await session.page({ page: right, lod: 1 });
    expect(again.instances.find((x) => x.source === "exact")).toEqual(
      inside.instances.find((x) => x.source === "exact"),
    );
  });

  it("resolves a native nature asset and a real aperture from one exterior source", async () => {
    const map: VectorMap = {
      ...seedMap,
      features: [
        {
          id: "native-ridge",
          kind: "area",
          role: "mountain",
          points: [
            { x: -90, z: -90 },
            { x: 110, z: -90 },
            { x: 110, z: 110 },
            { x: -90, z: 110 },
          ],
        },
        { id: "entrance", kind: "point", role: "cave", at: { x: 15.37, z: 48.683 }, yaw: -1.18 },
        {
          id: "tree",
          kind: "point",
          role: "object",
          at: { x: 90, z: 90 },
          need: { classId: "tree" },
        },
      ],
    };
    const result = await generatePage({ map, page: { x: 0, z: 0 }, lod: 2 });
    expect(result.instances.some((i) => i.source === "entrance" && i.meshes.length > 0)).toBe(true);
    const tree = result.instances.find((i) => i.source === "tree");
    expect(tree?.providerId, JSON.stringify(result.issues)).toBe("nature.branching-tree");
    expect(tree?.at.x).toBe(90);
    expect(tree?.at.z).toBe(90);
  });

  it("projects a skew authored water crossing with dry approaches", async () => {
    const map: VectorMap = {
      ...seedMap,
      seed: 597,
      features: [
        {
          id: "crossing",
          kind: "line",
          role: "road",
          width: 8,
          points: [
            { x: -118, z: -30 },
            { x: 119, z: 36 },
          ],
        },
        {
          id: "watercourse",
          kind: "line",
          role: "river",
          width: 16,
          points: [
            { x: -40, z: -240 },
            { x: 5, z: 5 },
            { x: 10, z: 175 },
          ],
        },
      ],
    };
    const run = openVectorGeneration(map);
    const addresses = [
      { x: -1, z: -1 },
      { x: 0, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: -1 },
    ];
    const outputs = await Promise.all(addresses.map((page) => run.page({ page, lod: 2 })));
    const parts = outputs.flatMap((p) => p.instances).filter((i) => i.source === "crossing");
    expect(parts.some((i) => i.classId === "bridge")).toBe(true);
    expect(parts.some((i) => i.classId === "road")).toBe(true);
    expect(parts.every((i) => i.providerId === "routes:network")).toBe(true);
    expect(new Set(parts.map((i) => i.id)).size).toBe(parts.length);
  });

  it("retains dry approaches when a coarse road-section seam is inside the river", async () => {
    const map: VectorMap = {
      ...seedMap,
      features: [
        {
          id: "crossing",
          kind: "line",
          role: "road",
          width: 8,
          points: [
            { x: -111, z: -30 },
            { x: 113, z: 35 },
          ],
        },
        {
          id: "watercourse",
          kind: "line",
          role: "river",
          width: 16,
          points: [
            { x: -40, z: -250 },
            { x: 7, z: 8 },
            { x: 9, z: 174 },
          ],
        },
      ],
    };
    const run = openVectorGeneration(map);
    const addresses = [
      { x: -1, z: -1 },
      { x: 0, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: -1 },
    ];
    const outputs = await Promise.all(addresses.map((page) => run.page({ page, lod: 2 })));
    const parts = outputs.flatMap((p) => p.instances).filter((i) => i.source === "crossing");
    expect(parts.some((i) => i.classId === "bridge")).toBe(true);
    expect(parts.filter((i) => i.classId === "road").length).toBeGreaterThanOrEqual(2);
  });

  it("uses the physical district boundary even without a separately drawn city", async () => {
    const points = [
      { x: -200, z: -150 },
      { x: 207, z: -155 },
      { x: 243, z: 180 },
      { x: -226, z: 158 },
    ];
    const map: VectorMap = {
      ...seedMap,
      features: [
        {
          id: "hillward",
          kind: "area",
          role: "district",
          points,
          context: { density: 0.9, era: "modern" },
        },
      ],
    };
    const result = await generatePage({ map, page: { x: 0, z: 0 }, lod: 2 });
    expect(result.issues).toEqual([]);
    const construction = result.instances.filter((i) => i.providerId.startsWith("buildings."));
    expect(construction.length).toBeGreaterThan(2);
    expect(construction.some((i) => i.source === "hillward" && i.meshes.length > 0)).toBe(true);
  });

  it("reports a hard false provider and pre-cancellation instead of relocating the pin", async () => {
    const map: VectorMap = {
      ...seedMap,
      features: [
        {
          id: "must",
          kind: "point",
          role: "object",
          at: { x: 12, z: 12 },
          need: { classId: "marker", providerId: "missing:provider" },
        },
      ],
    };
    const session = openVectorGeneration(map, { providers: [footprint] });
    const job = { page: { x: 0, z: 0 }, lod: 2 as const };
    const declined = await session.page(job);
    expect(declined.instances.some((i) => i.source === "must")).toBe(false);
    expect(declined.issues).toContainEqual(
      expect.objectContaining({ source: "must", code: "unsupported" }),
    );
    expect((await session.page(job, AbortSignal.abort())).issues[0]?.code).toBe("cancelled");
  });
});
