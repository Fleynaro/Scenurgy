import { assert, expect, it } from "vitest";
import {
  canonicalJson,
  parseWorldSeed,
  parseDurableId,
  parseSymbol,
  type Vec3,
} from "@scenurgy/contracts";
import { fitDwelling, fitEntry } from "@scenurgy/buildings-pack/fit-out";
import { partitions, offsetPartitions } from "@scenurgy/levels-pack/fit-out";
import {
  sitePose,
  sitePathLiftM,
  siteRangeBehavior,
  buildSiteGeometry,
} from "@scenurgy/settlement-pack";
import type { SiteFitOut } from "@scenurgy/settlement-pack/fit-out";
import {
  installSiteProviders,
  siteOrientationPack,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { withGalleryGround } from "./gallery-walk";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";

const signal = new AbortController().signal;

type Trim = "shoulder" | "upper" | "corner" | "clear";

/** @param trim - Independent supplier detailing, not an object ID cue.
 * @returns The real Levels install with one more structural or optical part.
 * The two triangular brackets have the same broad-phase overlap and all
 * their vertices outside the port. Only one cuts its upper left corner. */
function supplied(trim: Trim): SiteFitOut {
  return {
    ...offsetPartitions,
    provider: "spec:offset",
    version: "1.0." + String(["shoulder", "upper", "corner", "clear"].indexOf(trim) + 1),
    build(frame, h, style, seed) {
      const decorate = () => {
        if (trim === "upper" && frame.fine) return;
        const [x, y, z] = h.entry.pose.position;
        const c = h.entry.clearance;
        assert(c);
        const left = x - c.max[0] - 0.18,
          right = left + 0.36,
          top = y + c.max[1];
        const shape: Vec3[] =
          trim === "shoulder"
            ? [
                [left, y + 0.04, z],
                [right, y + 0.04, z],
                [right, y + 1.6, z],
                [left, y + 1.6, z],
              ]
            : trim === "upper"
              ? [
                  [left, top - 0.1, z],
                  [right, top - 0.1, z],
                  [right, top + 0.1, z],
                  [left, top + 0.1, z],
                ]
              : [
                  [left, top + 0.12, z - 0.06],
                  [left, top - 0.12, z - 0.06],
                  [right, top + (trim === "corner" ? 0.04 : 0.18), z + 0.09],
                ];
        frame.mesh.face(
          frame.owner,
          "corner.riser",
          "metal",
          0x555555,
          shape.map((v) => frame.point(v)),
          undefined,
          undefined,
          undefined,
          trim === "upper"
            ? { kind: "ignored", reason: parseSymbol("spec:clear", "") }
            : { kind: "opaque" },
          trim !== "corner",
        );
      };
      // Reverse the suppliers' order for the controls: both streams have
      // to be checked together, not just the last attached surface range.
      if (trim === "upper" || trim === "clear") decorate();
      offsetPartitions.build(frame, h, style, seed);
      if (trim === "corner" || trim === "shoulder") decorate();
    },
  };
}

async function attempt(guest: SiteFitOut, offset?: number, rotated = false) {
  const kit = await installSiteProviders([
    siteOrientationPack,
    offset === undefined ? fitDwelling(guest) : fitEntry(guest, offset),
  ]);
  const root = {
    world: parseDurableId("test:shift", ""),
    timeline: parseDurableId("test:origin", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(rotated ? 45923 : 171461),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const input = siteDraft(root, {
    size: 23,
    cellSize: rotated ? 2.25 : 2.4,
    style: rotated
      ? { period: 0.91, richness: 0, hue: 88 }
      : { period: 0.13, richness: 0.79, hue: 247 },
    relief: 0.1,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      {
        id: "home",
        form: "built:Housing",
        uses: ["built:use.Habitable"],
        floors: 1,
        facing: rotated ? "north" : "east",
        pin: rotated ? [11, 16] : [7, 12],
      },
      { id: "well", form: "well", pin: rotated ? [9, 3] : [19, 8] },
    ],
    links: [{ kind: "connect", from: "home", to: "well", distance: 1 }],
  });
  const before = journal.head();
  const result = await (
    await siteGeneration(journal, undefined, { installation: kit })
  ).handle(canonicalJson(input), signal);
  return { root, journal, result, before };
}

/** Exercise the original compact walk separately from the wider SDK
 * promise. Position every probe in the loaded rotated frame, not relative
 * to a chosen draw batch or where the interloper claims to be. */
async function traverse(guest: SiteFitOut, offset?: number, rotated = false) {
  const { result, journal, root } = await attempt(guest, offset, rotated);
  expect(result.kind, JSON.stringify(result)).toBe("Committed");
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const old = offset === undefined;
  const kit = await installSiteProviders([
    old ? fitDwelling(guest) : fitEntry(guest, offset),
    siteOrientationPack,
  ]);
  expect(kit.metadata.lock).toBe(root.catalog);
  if (!old) {
    const wrong = await installSiteProviders([fitEntry(guest, -offset), siteOrientationPack]);
    expect(wrong.metadata.lock).not.toBe(root.catalog);
    await expect(restoreSite(cold, undefined, wrong)).rejects.toThrow();
  }
  const station = (offset ?? 0) / 1000;
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: 8 * 1024 * 1024,
      signal,
    });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    assert(proof);
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const item = plan.placed.find((p) => p.id === "home");
    assert(item);
    expect(item.form).toBe("built:OpenHouse");
    const pose = sitePose(item, plan.cellSize),
      angle = (pose.turn * Math.PI) / 2,
      dx = Math.round(Math.sin(angle)),
      dz = Math.round(Math.cos(angle)),
      centre = (plan.size * plan.cellSize) / 2,
      x = pose.x - centre,
      z = pose.z - centre;
    expect(pose.turn).toBe(rotated ? 2 : 1);
    const half = (1.15 + 0.4 * item.style.richness) / 2,
      plane = 6 + 1.2 * item.style.richness;
    const point = (u: number, y: number, v: number): Vec3 => [
      x + u * dz + v * dx,
      item.y + y,
      z - u * dx + v * dz,
    ];
    // Recover the folded leaf limits in local coordinates from both delivered
    // buffers. A shifted SDK pose on the old centred geometry cannot pass.
    let low = Infinity,
      high = -Infinity;
    for (const b of mesh.batches)
      for (const r of b.parts) {
        if (r.owner !== item.id || !/^front\.f0\.door\.leaf\.(?:wood|worn|dark)$/u.test(r.part))
          continue;
        expect(siteRangeBehavior(b, r)).toMatchObject({ solid: true, opaque: true });
        for (let i = 3 * r.firstFace; i < 3 * (r.firstFace + r.faceCount); i++) {
          const j = 3 * Number(b.indices[i]);
          const u = (Number(b.positions[j]) - x) * dz - (Number(b.positions[j + 2]) - z) * dx;
          low = Math.min(u, low);
          high = Math.max(u, high);
        }
      }
    expect(low).toBeCloseTo(station + half, 5);
    expect(high).toBeCloseTo(station + 3 * half, 5);
    if (detail !== "near") continue;
    await withGalleryGround(plan, mesh, (ground, surfaces, scene) => {
      const cast = createSolidRayQuery(scene, () => ground.current(), 1, 0.001);
      const probe = (u: number, y: number) => {
        const from = point(u, sitePathLiftM + y, plane + 0.29),
          to = point(u, sitePathLiftM + y, plane - 0.29);
        return {
          solid: cast({ ...ground.current(), from, to }),
          visible: surfaces.inspect(from, [-dx, 0, -dz], 0.58),
        };
      };
      if (old) {
        // Historical centre-only profile: retain a physical counterexample,
        // not an exception in the new reader. 90 mm inside the declared width.
        expect(probe(station - half + 0.09, 0.82)).toMatchObject({
          solid: { kind: "Hit", owner: "site:home" },
          visible: { owner: item.id, part: "corner.riser" },
        });
      } else {
        for (const side of [-1, 1]) {
          for (const height of [0.02, 0.82, 2.23]) {
            expect(probe(station + side * (half - 0.01), height)).toMatchObject({
              solid: { kind: "Miss" },
              visible: null,
            });
          }
          expect(probe(station + side * (half + 0.025), 0.82)).toMatchObject({
            solid: { kind: "Hit", owner: "site:home" },
            visible: { owner: item.id },
          });
        }
      }
      const edge = ((item.depth + 1) * plan.cellSize) / 2;
      const start = point(station, 1.15, edge);
      expect(ground.controller.reset(ground.current(), start).kind).toBe("Placed");
      const count = Math.round((edge + 4) / siteWalker.stepMetres);
      for (const sign of [-1, 1]) {
        for (let step = 0; step < count; step++) {
          ground.advance();
          const moved = ground.controller.step(ground.current(), [sign * dx, sign * dz]);
          if (moved.kind !== "Moved") throw Error([sign, step, JSON.stringify(moved)].join(" "));
        }
        const end = ground.controller.snapshot();
        assert(end);
        if (sign < 0)
          expect(surfaces.inspect(end.centre, [0, -1, 0], 3)).toMatchObject({
            owner: item.id,
            part: "cell.bay0.floor.deck",
          });
        else
          expect(Math.hypot(end.centre[0] - start[0], end.centre[2] - start[2])).toBeLessThan(
            0.001,
          );
      }
    });
  }
}

it("separates a proved historical centre walk from a blocked shoulder on the same loaded pair", async () => {
  await traverse(supplied("shoulder"));
}, 20000);

it("walks in and out of shifted frontage on two bearings and retains a clear oblique corner on both tiers", async () => {
  await traverse(offsetPartitions, 197);
  await traverse(offsetPartitions, -230, true);
  await traverse(supplied("clear"), -177);
}, 30000);

it("atomically refuses a shoulder, far-only upper obstruction, oblique optical face or incompatible supplier", async () => {
  for (const [guest, shift] of [
    [supplied("shoulder"), 0],
    [supplied("upper"), -107],
    [supplied("corner"), -210],
    [partitions, 100],
  ] as const) {
    const { result, journal, before } = await attempt(guest, shift);
    expect(result.kind, guest.version).toBe("Unresolved");
    expect(journal.head()).toBe(before);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  }
  for (const invalid of [-231, 231, 0.5, NaN, Infinity])
    expect(() => fitEntry(offsetPartitions, invalid)).toThrow(RangeError);
}, 20000);
