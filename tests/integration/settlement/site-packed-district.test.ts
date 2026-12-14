import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  packedVenueSitePack,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const size = 17;
const cases = [
  { seed: 6119237, step: 2, transpose: false },
  { seed: 6119279, step: 2.25, transpose: true },
] as const;

/** @param sample - Fixed before first generation. A reflection swaps grid axes
 * for both station indices and polygon corners; translate the second survey too.
 * @returns One sketch and expected row-major cells in the original survey frame.
 * These coordinates are specifications, not the eventual choice of suppliers. */
function survey({ step, transpose }: (typeof cases)[number]) {
  const at = (u: number, v: number): Cell => (transpose ? [10 + v, 6 + u] : [7 + u, 9 + v]);
  const cell = (u: number, v: number) => {
    const [x, z] = at(u, v);
    return x + size * z;
  };
  const ordered = <T>(rows: T[]) => (transpose ? rows.reverse() : rows);
  const items = ordered<SiteSketch["items"][number]>([
    {
      id: "guild",
      form: "shelter",
      zones: ["lot"],
      pin: at(0, 0),
      terrain: [{ kind: "inside", feature: "apron", distance: 0 }],
    },
    {
      id: "workshop",
      form: "work",
      amount: [2, 2],
      include: ordered(["press", "binder"]),
      coverage: [0.5, 1],
      zones: ordered(["lot", "wing"]),
      region: [...at(-1, -1), ...at(1, 0)],
    },
    { id: "press", form: "table", region: [...at(-1, -1), ...at(-1, 0)] },
    { id: "operator", form: "seat", pin: at(-1, 0) },
    { id: "binder", form: "table", pin: at(1, 0) },
  ]);
  const sketch: SiteSketch = {
    size,
    cellSize: step,
    style: { period: 0.64, hue: 247, richness: 0.38 },
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    zones: ordered([
      { id: "lot", vertices: [at(-2, -1), at(3, -1), at(3, 2), at(-2, 2)] },
      { id: "wing", vertices: [at(-1, -2), at(0, -2), at(0, 0), at(3, 0), at(3, 1), at(-1, 1)] },
    ]),
    features: [{ id: "apron", kind: "clearing", area: 15, zones: ["lot"] }],
    items,
    links: ordered<SiteSketch["links"][number]>([
      { kind: "servedBy", from: "guild", to: "workshop" },
      { kind: "servedBy", from: "press", to: "operator" },
    ]),
  };
  const lot = Array.from({ length: 15 }, (_, i) => cell((i % 5) - 2, Math.floor(i / 5) - 1));
  // The L and rectangle meet on four cells, including the empty through aisle.
  // A fixed chair draws its 91 cm deep desk to within 94 cm of its own centre.
  // At either pitch this passes the shared cell edge; the other desk is centred.
  return { sketch, lot, press: [cell(-1, -1), cell(-1, 0)], binder: [cell(1, 0)] };
}

/** @param mesh - Actual indexed stream. @param step - Metres per surveyed cell.
 * @param id - Individual member, not the population or the floor.
 * @returns Every cell with positive projected overlap with an emitted worktop
 * triangle. Test the three edge normals and both square axes, rejecting point
 * and line contact. The spatial reader uses neither this SAT nor these faces. */
function imprint(mesh: SiteGeometry, step: number, id: string) {
  const cells = new Set<number>();
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== id || p.part !== "worktop") continue;
      for (let face = p.firstFace; face < p.firstFace + p.faceCount; face++) {
        const vertex = (n: number) => {
          const i = b.indices[3 * face + n];
          if (i === undefined) throw Error("Missing top vertex");
          return Vector3.FromArray(b.positions, i * 3);
        };
        const a = vertex(0),
          c = vertex(1),
          d = vertex(2);
        if (Math.abs(Vector3.Cross(c.subtract(a), d.subtract(a)).y) < 1e-8) continue;
        const normals: Cell[] = [
          [1, 0],
          [0, 1],
        ];
        for (const side of [a.subtract(c), c.subtract(d), d.subtract(a)])
          normals.push([-side.z, side.x]);
        for (let i = 0; i < size * size; i++) {
          const x = ((i % size) - (size - 1) / 2) * step;
          const z = (Math.floor(i / size) - (size - 1) / 2) * step;
          if (
            normals.every(([u, v]) => {
              const radius = ((Math.abs(u) + Math.abs(v)) * step) / 2;
              const distances = [a, c, d].map((q) => (q.x - x) * u + (q.z - z) * v);
              return Math.min(...distances) < radius && Math.max(...distances) > -radius;
            })
          )
            cells.add(i);
        }
      }
    }
  return cells;
}

it.each(cases)(
  "reads distinct occupied cells inside a named district, seed $seed",
  async (sample) => {
    const { sketch, lot, press, binder } = survey(sample);
    const installed = await installSiteProviders([packedVenueSitePack, districtSitePack]);
    const root = {
      world: parseDurableId("test:district", ""),
      timeline: parseDurableId("test:paper", ""),
      seed: parseWorldSeed(sample.seed),
      catalog: installed.metadata.lock,
      writerEpoch: 1,
      nextSequence: 1,
      revision: 0,
    };
    const host = await installedWorldGeneration({}, [siteLayoutCapability(installed)]);
    const coarse = siteDraft(root, sketch);
    const issue = async (fraction: number) => {
      const local = author.require(
        "exact",
        "site:coverage",
        author.ref("workshop"),
        fraction,
        fraction,
      );
      const constraints = sample.transpose
        ? [local, ...coarse.constraints]
        : [...coarse.constraints, local];
      const journal = new WorldJournal(root);
      const result = await host.handle(
        journal,
        canonicalJson({ ...coarse, constraints }),
        new AbortController().signal,
      );
      return { journal, result };
    };
    const { journal, result } = await issue(3 / 4);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    expect(journal.head().revision).toBe(1);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const reader = await installSiteProviders([districtSitePack, packedVenueSitePack]);
    expect(reader.metadata.lock).toBe(root.catalog);
    const { request, plan } = await restoreSite(cold, undefined, reader);
    expect(new Set(plan.patches?.find((p) => p.id === "apron")?.cells)).toEqual(new Set(lot));
    const group = request.populations?.find((g) => g.role === "workshop");
    expect(group?.occupied).toEqual([3, 3]);
    expect([...(group?.ids ?? [])].sort()).toEqual(["binder", "press"]);
    const inside = plan.placed.filter((p) => p.bay?.owner === "guild");
    expect(inside).toHaveLength(4);
    expect(inside.find((p) => p.id === "press")?.joint?.peer).toBe("operator");
    expect(inside.some((p) => p.id === "binder")).toBe(true);
    for (const lod of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(plan, lod, 0, size, undefined, reader.stock);
      expect(imprint(mesh, sample.step, "press")).toEqual(new Set(press));
      expect(imprint(mesh, sample.step, "binder")).toEqual(new Set(binder));
    }
    // Two work surfaces really do fit. Their footprints cannot fit just two cells.
    const denied = await issue(2 / 4);
    expect(denied.result).toMatchObject({ kind: "Unresolved", reason: "SearchExhausted" });
    expect(denied.journal.head().revision).toBe(0);
    expect(denied.journal.batches(undefined, 2)).toEqual([]);
  },
  20000,
);
