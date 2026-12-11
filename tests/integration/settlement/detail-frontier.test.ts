import { expect, it } from "vitest";
import type { GroundPose } from "../../../apps/client/physics/traversal";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { parseDurableId } from "@scenurgy/contracts";
import { DetailFrontier, DetailResidency } from "@scenurgy/generation";
import type {
  ContactRenderLayers,
  DetailRef,
  DetailUnit,
  FrontierRead,
} from "@scenurgy/generation";
import {
  buildCottageShell,
  materializeLevelPavement,
  verifyCottageShell,
  verifyFlushEntrance,
  verifyLevelPavement,
} from "@scenurgy/settlement-pack";
import type { FlushEntranceReadback } from "@scenurgy/settlement-pack";
import { verifyTerrainPortal } from "@scenurgy/nature-pack";
import { build as buildRock, fixture as rockFixture } from "../nature/volume-fixture";

const limits = {
  maxUnits: 6,
  maxLeases: 5,
  maxReads: 10,
  maxRunning: 1,
  maxBytes: 2 * 1024 * 1024,
};
type CrossingResource = { readonly mesh: ContactRenderLayers } & (
  | {
      readonly kind: "approach";
      readonly frame: DetailUnit["frame"];
      readonly connector: FlushEntranceReadback["connector"];
    }
  | { readonly kind: "opening"; readonly aperture: FlushEntranceReadback["aperture"] }
);
/** @param mesh - Actual retained CPU streams. @returns Number of render and independently indexed contact bytes. */
function bytes(mesh: ContactRenderLayers): number {
  const { geometry: g, collision: c } = mesh;
  return (
    g.positions.byteLength +
    g.normals.byteLength +
    g.indices.byteLength +
    (g.mapping.kind === "uv0" ? g.mapping.uv.byteLength : 0) +
    c.positions.byteLength +
    c.indices.byteLength
  );
}
/** @param approach - Exact source payload. @param opening - Exact destination payload.
 * @param widthMm - Full minimum profile width in millimetres.
 * @returns Independent flush-boundary check over measured apron and aperture. */
function verify(approach: DetailRef, opening: DetailRef, widthMm: number) {
  return (from: FrontierRead<CrossingResource>, to: FrontierRead<CrossingResource>) => {
    const source = from.read(approach),
      target = to.read(opening);
    if (source?.kind !== "approach" || target?.kind !== "opening") return "Unknown" as const;
    const clearance = verifyFlushEntrance({
      exteriorFrame: source.frame,
      connector: source.connector,
      aperture: target.aperture,
      profile: { widthMm, heightMm: 2000, interiorReachMm: 1000 },
    });
    return clearance === undefined ? ("Blocked" as const) : ("Verified" as const);
  };
}
const rock = rockFixture(),
  approachFrame = rock.q.frame;
const threshold = { xMm: 2000, yMm: 0, zMm: 10500 };
/** @param name - Unit identity. @param digit - Immutable fixture version.
 * @returns Descriptor used for the single facade or underground opening, independently of its algorithm. */
function unit(name: string, digit: string): DetailUnit {
  const id = parseDurableId(name, "");
  return {
    id,
    owner: id,
    frame: approachFrame,
    recipe: digit.repeat(64),
    maxBytes: 512 * 1024,
    requires: [],
  };
}

it.each(["cottage", "rock"] as const)(
  "keeps occupied paving until the measured %s aperture accepts the profile",
  async (family) => {
    const apron = unit("support:outside", "1"),
      opening = unit("opening:inside", "2");
    const pavement = {
      frame: approachFrame,
      footprint: { minXmm: -2000, maxXmm: 2000, minZmm: 9000, maxZmm: 12000 },
      groundMm: -125,
      thicknessMm: 125,
    };
    /** @returns Actual verified top support boundary and its retained mesh. */
    function buildApproach(): CrossingResource {
      const mesh = materializeLevelPavement(pavement);
      if (!mesh || !verifyLevelPavement(pavement, mesh)) throw new Error("Unverified approach");
      // Read the emitted upper contact plane and its actual span. An intact visual
      // would not repair a missing support side or independently displaced collider.
      const positions = mesh.collision.positions,
        x: number[] = [],
        z: number[] = [],
        y: number[] = [];
      for (let i = 0; i < positions.length; i += 3) {
        const a = positions[i],
          b = positions[i + 1],
          c = positions[i + 2];
        if (a === undefined || b === undefined || c === undefined)
          throw new Error("Incomplete contact vertex");
        x.push(1000 * a);
        y.push(1000 * b);
        z.push(1000 * c);
      }
      const yMm = Math.max(...y),
        zMm = (Math.min(...z) + Math.max(...z)) / 2;
      return {
        kind: "approach",
        frame: mesh.frame,
        mesh,
        connector: {
          from: { xMm: Math.min(...x), yMm, zMm },
          to: { xMm: Math.max(...x), yMm, zMm },
          halfWidthMm: (Math.max(...z) - Math.min(...z)) / 2,
        },
      };
    }
    /** @returns Actual independently measured width, headroom, floor and supported interior reach. */
    function buildOpening(): CrossingResource {
      if (family === "cottage") {
        const anchor = {
          frame: approachFrame,
          westMm: threshold.xMm,
          floorMm: threshold.yMm,
          centerZmm: threshold.zMm,
        };
        const mesh = buildCottageShell(anchor),
          proof = verifyCottageShell(anchor, mesh);
        if (proof.kind !== "Verified") throw new Error("Unverified cottage geometry");
        return {
          kind: "opening",
          mesh,
          aperture: { frame: mesh.frame, threshold, outward: "-x", ...proof },
        };
      }
      const { q, p } = rock,
        mesh = buildRock(q),
        proof = verifyTerrainPortal(q, p, mesh);
      if (proof.kind !== "Verified") throw new Error("Unverified terrain aperture");
      return {
        kind: "opening",
        mesh,
        aperture: {
          frame: proof.frame,
          outward: "-x",
          threshold: {
            xMm: proof.portalPlaneMm,
            yMm: proof.floorMm,
            zMm: q.originMm[2] + (p.acrossMin + p.widthCells / 2) * q.cellMm,
          },
          clearWidthMm: proof.clearWidthMm,
          clearHeightMm: proof.headroomMm,
          interiorReachMm: proof.lengthMm - p.outsideCells * q.cellMm,
        },
      };
    }
    const jobs = new Map([
      [apron.id, buildApproach],
      [opening.id, buildOpening],
    ]);
    // The second opening load is deliberately suspended while the capsule reaches
    // the edge of the only native authority it has, the exterior pavement.
    let releaseOpening: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseOpening = resolve;
    });
    let delayOpening = false;
    const disposed: string[] = [];
    const stream = new DetailResidency<CrossingResource>(
      {
        lookup: (id) => (id === apron.id ? apron : id === opening.id ? opening : undefined),
        load: async (spec) => {
          if (spec.id === opening.id && delayOpening) await gate;
          const value = jobs.get(spec.id)?.();
          if (!value) throw new Error("Unknown recipe");
          return { value, bytes: bytes(value.mesh) };
        },
        dispose: (resource) => {
          disposed.push(resource.value.kind);
        },
      },
      limits,
    );
    const initial = stream.acquire([apron], "required");
    if (initial.kind !== "Leased") throw new Error("No source support");
    await initial.lease.ready;
    const frontier = new DetailFrontier(stream, initial.lease);
    const wide = await frontier.move([opening], verify(apron, opening, 3500));
    expect(wide).toEqual({ kind: "Held", reason: "Blocked" });
    expect(frontier.read(apron)?.kind).toBe("approach");
    expect(disposed).toEqual(["opening"]);
    const profile = {
      radius: 0.35,
      height: 1.8,
      stepMetres: 0.125,
      maxGrade: 0.125,
      skinMetres: 0.02,
      groundSearchMetres: 0.25,
      endpointError: 1e-5,
      maxDistance: 12,
    };
    const join = verify(apron, opening, 1000);
    const outside = frontier.read(apron);
    if (outside?.kind !== "approach") throw Error("Missing verified pavement");
    const x = outside.connector.to.xMm / 1000;
    const z = outside.connector.to.zMm / 1000;
    const sourceBody = { owner: apron.owner, contact: outside.mesh.collision };
    delayOpening = true;
    const late = frontier.move([apron, opening], join);
    // Exercise a real movement command against source-only coverage. The start
    // fits, but moving one eighth of a metre places the capsule across the seam.
    // Its whole swept volume must remain certified, even though its centre still
    // lies over the old pavement. An incomplete move cannot update the pose.
    const held = await withNativeContacts(
      {
        frame: outside.frame,
        covered: { min: [-2, -1, 9], max: [x, 3, 12] },
        bodies: [sourceBody],
        profile,
      },
      (_, { scene, domain }): GroundPose => {
        const walker = createGroundedTraversal(scene, () => domain, profile);
        try {
          const placed = walker.reset(domain, [x - 0.4375, 1, z]);
          if (placed.kind !== "Placed") throw Error("Could not place on verified exterior");
          expect(placed.pose.support).toBe(apron.owner);
          expect(frontier.read(opening)).toBeUndefined();
          expect(stream.stats()).toMatchObject({ running: 1, providerCalls: 3 });
          expect(walker.step(domain, [1, 0])).toEqual({ kind: "Incomplete", reason: "coverage" });
          expect(walker.snapshot()).toBe(placed.pose);
          return placed.pose;
        } finally {
          walker.dispose();
        }
      },
    );
    // An incompatible pin supersedes the suspended load. Even if that original
    // provider finishes later, it cannot install the obsolete request or evict
    // the current actor's support. A fresh request must recheck the join.
    expect(await frontier.move([{ ...opening, recipe: "f".repeat(64) }], join)).toEqual({
      kind: "Held",
      reason: "IncompatibleRecipe",
    });
    expect(await late).toEqual({ kind: "Stopped", reason: "Superseded" });
    releaseOpening?.();
    expect(frontier.read(apron)).toBe(outside);
    expect(frontier.read(opening)).toBeUndefined();
    expect(await frontier.move([apron, opening], join)).toEqual({ kind: "Advanced" });
    const inside = frontier.read(opening);
    if (inside?.kind !== "opening" || frontier.read(apron) !== outside)
      throw Error("Crossing requires both verified surfaces");
    // Install both occupants of the accepted contact closure. Restore uses a
    // fresh native epoch at the exact old coordinates; it cannot teleport the
    // capsule across the boundary. Independent rays identify the actual floor
    // on each substep, and every complete capsule translation must clear.
    await withNativeContacts(
      {
        frame: outside.frame,
        covered: { min: [-2, -1, 9], max: [x + 3, 3, 12] },
        bodies: [sourceBody, { owner: opening.owner, contact: inside.mesh.collision }],
        profile,
      },
      (query, { scene, domain }) => {
        const joined = { ...domain, epoch: held.epoch + 1 };
        const walker = createGroundedTraversal(scene, () => joined, profile);
        try {
          expect(walker.restore(joined, held)).toMatchObject({
            kind: "Placed",
            pose: { centre: held.centre },
          });
          const restored = walker.snapshot();
          expect(walker.step(held, [1, 0])).toEqual({ kind: "Incomplete", reason: "stale" });
          expect(walker.snapshot()).toBe(restored);
          for (let i = 1; i <= 16; i++) {
            const moved = walker.step(joined, [1, 0]);
            if (moved.kind !== "Moved")
              throw Error("Native seam traversal failed: " + JSON.stringify(moved));
            expect(moved.pose.centre[0]).toBeCloseTo(held.centre[0] + i * profile.stepMetres, 5);
            expect(moved.pose.centre[1]).toBeCloseTo(held.centre[1], 4);
            expect(moved.pose.centre[2]).toBeCloseTo(z, 5);
            if (moved.pose.centre[0] > x) expect(moved.pose.support).toBe(opening.owner);
          }
          const end = walker.snapshot();
          if (!end) throw Error("Missing measured interior pose");
          expect(end.centre[0] - profile.radius).toBeGreaterThan(x);
          expect(query.ray(end.centre, [end.centre[0], -0.5, z])).toMatchObject({
            kind: "Hit",
            owner: opening.owner,
          });
        } finally {
          walker.dispose();
        }
      },
    );
    // Only release the source after the entire capsule is over the inside floor.
    expect(await frontier.move([opening], join)).toEqual({ kind: "Advanced" });
    expect(disposed).toEqual(["opening", "opening", "approach"]);
    expect(frontier.read(apron)).toBeUndefined();
    expect(frontier.read(opening)).toBe(inside);
    frontier.close();
    expect(stream.stats().residentBytes).toBe(0);
  },
);
