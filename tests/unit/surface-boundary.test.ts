import { createHash } from "node:crypto";
import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { prepareSurfaceFace, tileFaceSamples } from "@scenurgy/generation";
import type { SurfaceCell, SurfaceFaceSnapshot } from "@scenurgy/generation";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("fixture:surface", "/frame");
const request = {
  frame,
  feature: parseDurableId("fixture:river", "/feature"),
  slot: parseLocalId("upperBend", "/slot"),
  revision: 7,
};
const west = { x: -2, z: 0 },
  east = { x: -1, z: 0 };
const profile = [
  { alongMm: 63999, heightMm: -51 },
  { alongMm: 100, heightMm: 11 },
  { alongMm: 200, heightMm: 90 },
];
// Use the platform hash and literal field order without calling the production codec.
const sha = (tuple: readonly unknown[]) =>
  createHash("sha256").update(JSON.stringify(tuple)).digest("hex");

describe("shared surface face contract", () => {
  it("keys both directions identically, while independent crossings and revisions stay distinct", async () => {
    const pin = await prepareSurfaceFace(east, west, request, [...profile].reverse());
    const logical = sha([
      "surface-face/v1",
      "fixture:surface",
      "surface-xz-64m/v1",
      "x",
      -2,
      0,
      "fixture:river",
      "upperBend",
    ]);
    expect(pin.key).toBe(logical);
    expect(pin.digest).toBe(
      sha([
        "surface-height-profile-mm/v1",
        logical,
        7,
        [
          [100, 11],
          [200, 90],
          [63999, -51],
        ],
      ]),
    );
    expect(await prepareSurfaceFace(west, east, request, profile)).toEqual(pin);
    // The same river crossing this face again cannot borrow the first bend's geometry.
    const other = await prepareSurfaceFace(
      east,
      west,
      { ...request, slot: parseLocalId("lowerBend", "/slot") },
      profile,
    );
    expect(other.key).not.toBe(pin.key);
    for (const changed of [
      await prepareSurfaceFace(east, west, { ...request, revision: 8 }, profile),
      await prepareSurfaceFace(east, west, request, [...profile, { alongMm: 300, heightMm: 91 }]),
    ]) {
      expect(changed.key).toBe(pin.key);
      expect(changed.digest).not.toBe(pin.digest);
    }
  });

  it("produces the same frame-space XYZ independently from either tile origin", async () => {
    // The checker reads returned local samples, adds each tile's actual origin,
    // then compares with an independently constructed plane in the common frame.
    const reconstruct = (snapshot: SurfaceFaceSnapshot, tile: SurfaceCell) =>
      tileFaceSamples(snapshot, frame, tile).map(([x, y, z]) => [
        tile.x * 64_000 + x,
        y,
        tile.z * 64_000 + z,
      ]);
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: -1024, max: 1024 }),
        fc.integer({ min: -1024, max: 1024 }),
        fc.boolean(),
        fc.integer({ min: 1, max: 63999 }),
        async (x, z, xNormal, delta) => {
          const a = { x, z },
            b = { x: x + (xNormal ? 1 : 0), z: z + (xNormal ? 0 : 1) };
          const samples = [
            { alongMm: 0, heightMm: 40 },
            { alongMm: 64000, heightMm: -20 },
            { alongMm: delta, heightMm: 7 },
          ];
          const snapshot = await prepareSurfaceFace(b, a, request, samples);
          const ordered = [
            [0, 40],
            [delta, 7],
            [64000, -20],
          ] as const;
          const expected = ordered.map(([along, y]) => [
            x * 64000 + (xNormal ? 64000 : along),
            y,
            z * 64000 + (xNormal ? along : 64000),
          ]);
          expect(reconstruct(snapshot, a)).toEqual(expected);
          expect(reconstruct(snapshot, b)).toEqual(expected);
        },
      ),
      { seed: 41017, numRuns: 70 },
    );
  });

  it("captures inputs before yielding to crypto and freezes the accepted profile", async () => {
    const from = { ...west },
      tag = { ...request },
      samples = profile.map((p) => ({ ...p }));
    const pending = prepareSurfaceFace(from, east, tag, samples);
    // A real worker may reuse the staging input before the SHA-256 promise resolves.
    from.z = 19;
    tag.revision = 99;
    samples.splice(0, samples.length, { alongMm: 2, heightMm: 100 });
    const snapshot = await pending;
    expect(snapshot).toEqual(await prepareSurfaceFace(west, east, request, profile));
    expect(Object.isFrozen(snapshot.samples) && snapshot.samples.every(Object.isFrozen)).toBe(true);
    expect(() => tileFaceSamples(snapshot, frame, { x: 0, z: 0 })).toThrow();
    expect(() =>
      tileFaceSamples(snapshot, parseDurableId("fixture:interior", "/frame"), east),
    ).toThrow();
  });

  it("rejects malformed or over-budget evidence before a neighboring job can consume it", async () => {
    for (const cell of [west, { x: -1, z: 1 }, { x: 3, z: 0 }, { x: 2 ** 31, z: 0 }])
      await expect(prepareSurfaceFace(west, cell, request, profile)).rejects.toMatchObject({
        code: "InvalidRequirement",
      });
    await expect(
      prepareSurfaceFace(west, east, { ...request, revision: -1 }, profile),
    ).rejects.toMatchObject({ code: "InvalidRequirement" });
    for (const p of [
      [],
      [{ alongMm: 0, heightMm: 0 }],
      [...profile, { alongMm: 100, heightMm: 12 }],
      [...profile, { alongMm: 64001, heightMm: 0 }],
      [...profile, { alongMm: 201, heightMm: NaN }],
    ])
      await expect(prepareSurfaceFace(west, east, request, p)).rejects.toMatchObject({
        code: "InvalidRequirement",
      });
    // All samples are duplicates: the size limit must fire before profile validation.
    await expect(
      prepareSurfaceFace(
        west,
        east,
        request,
        Array.from({ length: 4097 }, () => ({ alongMm: 0, heightMm: 0 })),
      ),
    ).rejects.toMatchObject({ code: "BudgetExceeded" });
  });
});
