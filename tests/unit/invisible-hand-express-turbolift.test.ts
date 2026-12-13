import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { profiles, section, type Socket } from "@scenurgy/levels-pack";
import { verifyRouteJoin } from "@scenurgy/star-wars-pack/levels/invisible-hand/observation-route/placement";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { turboliftSymbols } from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolifts";
import {
  buildExpressTurbolift,
  expressFields,
  expressTurboliftGallery,
  expressTurboliftSymbols,
  expressTurboliftBudget,
  planExpressTurbolift,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolift-shaft";

type Bank = Awaited<ReturnType<typeof buildExpressTurbolift>>;
const levels = [0, 1, 2] as const;

/** @param bank - A finished instance, not a parametric layout.
 * @param kind - Independent collision soup or fully bound optical draws.
 * @param from - Position in the lower lobby's frame, in metres.
 * @param axis - 0 for X, 1 for Y, 2 for Z; the remaining two axes span
 * the projection plane. @param sign - Direction along that axis.
 * @returns Distance and the closest real surface. Intersect against actual
 * projected triangles, without asking the construction which object it is. */
function ray(bank: Bank, kind: "solid" | "visual", from: Vec3, axis: 0 | 1 | 2, sign: -1 | 1 = -1) {
  const data =
    kind === "visual"
      ? bank.complete
      : [{ positions: bank.contact, indices: undefined, surfaces: undefined }];
  let distance = Infinity,
    part = "",
    slot = "";
  const frame = bank.entry.socket;
  const sin = Math.sin(frame.yaw),
    cos = Math.cos(frame.yaw);
  const u = axis === 2 ? 0 : axis === 0 ? 1 : 2,
    v = axis === 2 ? 1 : axis === 0 ? 2 : 0;
  for (const { positions, indices, surfaces } of data) {
    let range = 0;
    const vertex = (i: number): Vec3 => {
      const at = 3 * (indices?.[i] ?? i);
      const x = (positions[at] ?? NaN) - frame.at[0],
        z = (positions[at + 2] ?? NaN) - frame.at[2];
      return [
        sin * x - cos * z - from[0],
        (positions[at + 1] ?? NaN) - frame.at[1] - from[1],
        cos * x + sin * z - from[2],
      ];
    };
    for (let i = 0; i < (indices?.length ?? positions.length / 3); i += 3) {
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + 2);
      const x = b[u] - a[u],
        y = b[v] - a[v],
        z = c[u] - a[u],
        w = c[v] - a[v];
      const det = x * w - y * z;
      if (Math.abs(det) < 1e-10) continue;
      const k = (z * a[v] - a[u] * w) / det,
        l = (y * a[u] - a[v] * x) / det;
      if (k < -1e-6 || l < -1e-6 || k + l > 1.000001) continue;
      const d = sign * (a[axis] + k * (b[axis] - a[axis]) + l * (c[axis] - a[axis]));
      if (d < 0 || d >= distance) continue;
      distance = d;
      while (i >= (surfaces?.[range + 1]?.firstIndex ?? Infinity)) range++;
      part = surfaces?.[range]?.part ?? "";
      slot = surfaces?.[range]?.slot ?? "";
    }
  }
  return { distance, part, slot };
}

/** @returns The SDK measurements for every complete optical range, never
 * counts from the gallery's table nor the deliberately incomplete cutaway. */
function certified(bank: Bank, level: number) {
  const digest = "6".repeat(64);
  return validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:express.fixture", ""),
      digest,
      recipeVersion: 1,
      catalog: digest,
      packageDigest: digest,
      dependencyFingerprint: digest,
      construction: bank.construction,
    },
    {
      recipe: digest,
      level,
      schemaVersion: 1,
      geometry: bank.complete.map((m, i) => {
        if (!m.surfaces || !m.normals) throw Error("Missing optical detail");
        return {
          id: parseLocalId("draw." + String(i), ""),
          positions: m.positions,
          indices: m.indices,
          normals: m.normals,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
          surfaces: m.surfaces,
        };
      }),
    },
    expressTurboliftBudget,
  );
}

it("joins two independently generated Levels runs at their real room and sweep ports", async () => {
  const incoming = await buildTransferCorridor(2, { turn: 23, length: 11 });
  const bank = await buildExpressTurbolift(1, { deckRise: 53.1, dockedLevel: 2 }, incoming.run.b);
  const [lower, upper] = bank.mouths;
  const outgoing = await buildTransferCorridor(2, { turn: -14, length: 9 }, upper.socket);
  expect(
    verifyRouteJoin("lower", lower.socket, incoming.run, 1, lower.port, incoming.construction)
      .roomPort,
  ).toEqual(bank.construction.attachments[0]);
  expect(
    verifyRouteJoin("upper", upper.socket, outgoing.run, 0, upper.port, outgoing.construction)
      .roomPort,
  ).toEqual(bank.construction.attachments[1]);
  expect(() =>
    verifyRouteJoin("wrong", lower.socket, outgoing.run, 0, lower.port, outgoing.construction),
  ).toThrow();
  const [x, y, z] = lower.socket.at;
  expect(upper.socket.at).toEqual([x, y + 53.1, z]);
  expect(upper.socket.yaw).toBe(lower.socket.yaw);
  expect(upper.port.id).toBe("landing.2.entry");
  expect(lower.port.id).toBe("landing.1.entry");
});

for (const profile of profiles)
  it("retains rotated, off-grid " + profile + " seams in both contact and optics", async () => {
    const origin: Socket = {
      at: [-13.413, 4.43, 23.733],
      yaw: 0.823,
      profile,
      width: 4.217,
      height: 3.655,
      via: "approach",
    };
    const bank = await buildExpressTurbolift(2, { deckRise: 38.5 }, origin);
    expect(planExpressTurbolift(bank.c, origin).mouths).toEqual(bank.mouths);
    for (const floor of [0, 38.5]) {
      for (const kind of ["solid", "visual"] as const) {
        for (const [x, y] of section(origin).slice(1, 4)) {
          expect(ray(bank, kind, [x * 0.85, floor + y, 0.15], 2).distance).toBeGreaterThan(1);
          expect(ray(bank, kind, [x - 0.12, floor + y, 0.15], 2).distance).toBeCloseTo(0.15, 4);
        }
        expect(ray(bank, kind, [0.1, floor + origin.height + 0.14, 0.15], 2).distance).toBeCloseTo(
          0.15,
          4,
        );
      }
      expect(ray(bank, "solid", [0.11, floor + 1, -0.04], 1).distance).toBeCloseTo(1, 4);
    }
  });

for (const lod of levels)
  it(
    "has a continuous well, latched empty landing and reachable parked car at LOD" + String(lod),
    async () => {
      const bank = await buildExpressTurbolift(lod, {
        deckRise: 45,
        tail: 4,
        bays: 2,
        dockedBay: 1,
        dockedLevel: 2,
      });
      const occupied = -bank.pitch / 2;
      const empty = -occupied;
      for (const kind of ["solid", "visual"] as const) {
        // One uninterrupted drop to the pit, not stacked floors hidden behind
        // a door. The neighbouring occupied chamber ends at the parked car.
        const pit = ray(bank, kind, [empty, 48, -9.25], 1);
        expect(pit.distance).toBeCloseTo(52.24, 4);
        if (kind === "visual") expect(pit.part).toBe("shaft.well.2.pit");
        expect(ray(bank, kind, [occupied, 42, -9.25], 1).distance).toBeCloseTo(46.24, 4);
        for (const x of [occupied, empty]) {
          const door = ray(bank, kind, [x + 0.18, 1.21, -4], 2);
          expect(door.distance).toBeCloseTo(2.9768, 3);
          if (kind === "visual")
            expect(door.part).toMatch(/^landing\.1\.bay\.[12]\.(left|right|lock)$/);
        }
        expect(ray(bank, kind, [occupied, 46.32, -4], 2).distance).toBeGreaterThan(7.38);
        // The painted seal sits four millimetres proud of the leaf.
        const seal = ray(bank, kind, [empty, 46.32, -4], 2);
        expect(seal.distance).toBeCloseTo(kind === "solid" ? 2.9768 : 2.9728, 3);
        if (kind === "visual") expect(seal.part).toBe("landing.2.bay.2.lock");
      }
      for (const d of [6.72, 6.79, 6.81, 6.91, 7.13, 7.16, 9.41, 11.4])
        expect(ray(bank, "solid", [occupied + 0.14, 46, -d], 1).distance).toBeCloseTo(1, 4);
    },
  );

it("keeps white lantern, blue locator, red glass and a guide independently pickable across detail levels", async () => {
  for (const lod of levels) {
    const b = await buildExpressTurbolift(lod);
    const step = (b.crown - b.sill) / b.courses;
    const mid = -(b.c.lobbyDepth + b.depth) / 2;
    const k = b.c.guideInset * (b.depth - b.c.lobbyDepth);
    for (const i of [2, 6]) {
      const id = "shaft.well.1.";
      const row = ".course." + String(i);
      const y = b.sill + (i + 0.5) * step;
      const white = ray(b, "visual", [0, y + 0.14 * step, mid], 0);
      expect(white.part).toBe(id + "left" + row + ".lamp");
      expect(white.slot).toMatch(/\.white$/);
      expect(ray(b, "visual", [0, y + 0.19 * step, mid], 2).part).toBe(
        id + "spine" + row + ".locator.lens",
      );
      expect(ray(b, "visual", [0, y - 0.21 * step, mid + k - 0.117], 0).part).toBe(
        id + "left" + row + ".signal.glass",
      );
      expect(ray(b, "visual", [0, y, mid + k], 0).part).toBe(id + "left.a.track");
      expect(ray(b, "visual", [0, y + 0.14 * step, mid], 0, 1).part).toBe(
        id + "right" + row + ".lamp",
      );
    }
  }
});

it("certifies the intact maps and makes inspection and detail independent of physical state", async () => {
  const reference = await buildExpressTurbolift();
  const peel = await buildExpressTurbolift(0, { cutaway: true });
  const known = new Set([...turboliftSymbols, ...expressTurboliftSymbols].map((s) => s.id));
  expect(peel.meshes.length).toBeLessThan(peel.complete.length);
  expect(peel.construction).toEqual(reference.construction);
  expect(peel.contact).toEqual(reference.contact);
  for (const [i, draw] of peel.complete.entries()) {
    const other = reference.complete[i];
    if (!other) throw Error("Changed intact batch count");
    expect(createHash("sha256").update(draw.positions).update(draw.indices).digest("hex")).toBe(
      createHash("sha256").update(other.positions).update(other.indices).digest("hex"),
    );
  }
  let bytes = Infinity,
    triangles = Infinity;
  for (const lod of levels) {
    const b = lod === 0 ? reference : await buildExpressTurbolift(lod);
    const result = certified(b, lod);
    expect(result.bytes).toBeLessThan(bytes);
    expect(result.triangles).toBeLessThan(triangles);
    ({ bytes, triangles } = result);
    expect(b.construction.parts.every((p) => known.has(p.type))).toBe(true);
    expect(
      b.construction.slots.every(
        (s) => known.has(s.substance) && known.has(s.appearance) && s.optical.kind === "opaque",
      ),
    ).toBe(true);
    expect(b.construction.attachments).toEqual(reference.construction.attachments);
    expect(b.contact).toEqual(reference.contact);
    expect(b.construction.colliders).toMatchObject([
      {
        response: "solid",
        shape: { kind: "mesh", digest: createHash("sha256").update(b.contact).digest("hex") },
      },
    ]);
  }
});

it("bounds the densest three-well recipe and never admits a floating cabin or silent extra stop", async () => {
  const max = Object.fromEntries(
    expressFields.filter((f) => f.kind === "range").map((f) => [f.key, f.max]),
  );
  const huge = await buildExpressTurbolift(0, {
    ...max,
    panelPitch: 3.5,
    blueCadence: 1,
    redCadence: 1,
    pitch: 0.7,
  });
  expect(huge.bays.filter((b) => b.docked)).toHaveLength(1);
  expect(certified(huge, 0).triangles).toBeLessThan(expressTurboliftBudget.maxTriangles);
  const small = await buildExpressTurbolift(0, {
    deckRise: 25,
    tail: 0,
    doorWidth: 2,
    doorHeight: 2.3,
    returnWidth: 0.8,
    headroom: 1.9,
    spacing: 0.4,
    portalWidth: 2,
    portalHeight: 2.3,
    carDepth: 3.4,
    lobbyDepth: 4,
    panelPitch: 8,
    dockedBay: 0,
  });
  expect(small.bays.every((b) => !b.open && !b.docked)).toBe(true);
  expect(small.construction.parts.some((p) => p.id.includes(".car"))).toBe(false);
  expect(certified(small, 0).triangles).toBeLessThan(huge.facts["Intact triangles"]);
  for (const patch of [
    { deckRise: 24.9 },
    { deckRise: 96.1 },
    { deckRise: NaN },
    { bays: 4 },
    { dockedLevel: 3 },
    { dockedBay: 2 },
    { guideInset: 0.5 },
    { redCadence: 0 },
  ])
    expect(() => planExpressTurbolift(patch)).toThrow();
  const wrongCount = { ...small.c, landingCount: 1 };
  expect(() => planExpressTurbolift(wrongCount)).toThrow();
  expect(() => planExpressTurbolift({ portalWidth: 4.1 }, huge.entry.socket)).toThrow(/adapter/);
});

it("builds all editable gallery variants with independent finish and on/off controls", async () => {
  const gallery = expressTurboliftGallery;
  expect(gallery.fields.length).toBeGreaterThan(40);
  for (const p of gallery.presets) {
    const built = await gallery.build(p.values);
    expect(built.meshes.length).toBeGreaterThan(0);
  }
  const dark = await buildExpressTurbolift(2, { glow: 0, dockedOpen: false, statusTint: 0x00ff00 });
  expect(dark.complete.every((m) => (m.emission ?? 0) === 0)).toBe(true);
  expect(dark.bays.some((b) => b.open)).toBe(false);
});
