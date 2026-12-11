import { expect, it } from "vitest";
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
    const disposed: string[] = [];
    const stream = new DetailResidency<CrossingResource>(
      {
        lookup: (id) => (id === apron.id ? apron : id === opening.id ? opening : undefined),
        load: (spec) => {
          const value = jobs.get(spec.id)?.();
          if (!value) throw new Error("Unknown recipe");
          return Promise.resolve({ value, bytes: bytes(value.mesh) });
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
    const entered = await frontier.move([opening], verify(apron, opening, 1000));
    expect(entered).toEqual({ kind: "Advanced" });
    expect(disposed).toEqual(["opening", "approach"]);
    expect(frontier.read(apron)).toBeUndefined();
    expect(frontier.read(opening)?.kind).toBe("opening");
    frontier.close();
    expect(stream.stats().residentBytes).toBe(0);
  },
);
