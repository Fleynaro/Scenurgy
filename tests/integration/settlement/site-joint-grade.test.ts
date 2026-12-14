import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import publicSpace from "@scenurgy/public-space-pack/site-stock";
import utilities from "@scenurgy/utilities-pack/site-stock";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  buildSiteGeometry,
  siteCardinalTurns,
  sitePathLiftM,
  solveSite,
  verifySite,
  type Cell,
  type SiteFacing,
  type SiteGeometry,
  type SiteSample,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  siteOrientationPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { excursion, front, route } from "./site-footpath";

const id = (v: string) => parseDurableId(v, "");
const packs = [publicSpace, utilities, siteOrientationPack];
const signal = new AbortController().signal;
const size = 17;
type Mode = "both" | "high" | "low" | "around-only" | "short-only" | "mandated-spur";
interface Trial {
  readonly seed: number;
  readonly rotated: boolean;
  readonly pitch: number;
  readonly datum: number;
  readonly sparse?: boolean;
}
const straight: Trial = { seed: 417509, rotated: false, pitch: 3, datum: 4.5 };
const rotated: Trial = { seed: 732018, rotated: true, pitch: 2.76, datum: 5.125, sparse: true };

/** @param at - Anchor in the unrotated control. @param turn - Apply one exact quarter-turn.
 * @returns Survey cell in that scenario, including reflected dry approach directions. */
const orient = ([x, z]: Cell, turn: boolean): Cell => (turn ? [size - 1 - z, x] : [x, z]);
const clockwise = { south: "west", east: "south", north: "east", west: "north" } as const;
const routeDemands = [
  { kind: "connect", from: "a-upland", to: "b-upland", distance: 1 },
  { kind: "connect", from: "c-valley", to: "d-valley", distance: 1 },
] as const;

/** Both protected site uses need a route. Their cheapest independent lines
 * become incident neighbours, creating an unintended at-grade connection.
 * @param mode - Independent orders or explicit Director road changes.
 * @param trial - Pitch, height and orientation of this actual survey.
 * @returns Typed hard paint, ordinary typed road goals and four exact native roles. */
function survey(mode: Mode, trial: Trial): SiteSketch {
  const samples: SiteSample[] = [];
  const items: readonly [string, SiteSketch["items"][number]["form"], Cell, SiteFacing][] = [
    ["a-upland", "civic-fixtures:Clock", [5, 2], "south"],
    ["b-upland", "civic-fixtures:Clock", [11, 2], "south"],
    ["c-valley", "utility-fixtures:WaterStand", [2, 4], "east"],
    ["d-valley", "utility-fixtures:Hydrant", [14, 4], "west"],
  ];
  const sketch: SiteSketch = {
    size,
    cellSize: trial.pitch,
    relief: trial.datum,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { period: 0.7, hue: 47, richness: 0.44 },
    samples,
    items: items.map(([role, form, at, facing]) => ({
      id: role,
      form,
      pin: orient(at, trial.rotated),
      facing: trial.rotated ? clockwise[facing] : facing,
    })),
    links: routeDemands.filter((_, i) => i !== (mode === "low" ? 0 : mode === "high" ? 1 : -1)),
  };
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const at = orient([x, z], trial.rotated);
      const high = z === 3 && x >= 5 && x <= 11;
      const low = z === 4 && x >= 3 && x <= 13;
      const turn = (x === 3 || x === 13) && z >= 5 && z <= 8;
      const circuit = turn || (z === 8 && x >= 3 && x <= 13);
      if (
        !high &&
        !(low && !(mode === "around-only" && x === 8)) &&
        !(circuit && mode !== "short-only")
      )
        samples.push({ layer: "road", value: 0, at });
      const mouth = x === 5 || x === 11;
      const owners = items.some(([, , cell]) => cell[0] === x && cell[1] === z);
      if (
        (high && (!trial.sparse || mouth)) ||
        (low && (!trial.sparse || x <= 4 || x >= 12)) ||
        circuit ||
        owners
      )
        samples.push({ layer: "height", value: high || z === 2 ? 1 : 0, at });
      if (mode === "mandated-spur" && x === 5 && z === 4)
        samples.push({ layer: "road", value: 1, at });
    }
  return sketch;
}

/** @param mode - Director requirements, not a worker-supplied path.
 * @param trial - Held-out world settings.
 * @param maxWork - Optional genuinely bounded placement port instead of the normal host port.
 * @returns The installed-world result and, on success, independently replayable output. */
async function run(mode: Mode, trial = straight, maxWork?: number) {
  const installation = await installSiteProviders(packs);
  const root = {
    world: id("grading:survey"),
    timeline: id("grading:live"),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(trial.seed),
    catalog: installation.metadata.lock,
  };
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const writer = new InstalledLayoutRegistry([
    siteLayoutCapability(
      installation,
      maxWork === undefined
        ? undefined
        : (request, signal, observation) =>
            Promise.resolve(
              solveSite(request, {
                stock: installation.stock,
                maxWork,
                signal,
                ...(observation && { observation }),
              }),
            ),
    ),
  ]);
  const sketch = survey(mode, trial);
  const draft = canonicalJson(siteDraft(root, sketch));
  const result = await writer.handle(journal, draft, signal);
  return { result, journal, installation, before, root, sketch };
}

/** @param mesh - Native indexed output at either tier.
 * @param at - Exact world-frame point in metres.
 * @returns Top actually indexed path triangle hit, never a nominal plan height. */
function pathHeight(mesh: SiteGeometry, at: Cell) {
  const ray = new Ray(new Vector3(at[0], 25, at[1]), Vector3.Down(), 30);
  let top = -Infinity;
  for (const batch of mesh.batches)
    for (const part of batch.parts)
      if (part.owner === null && part.part === "path") {
        const read = (i: number) =>
          Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
        for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i += 3) {
          const hit = ray.intersectsTriangle(read(i), read(i + 1), read(i + 2));
          if (hit) top = Math.max(top, ray.origin.y - hit.distance);
        }
      }
  return top;
}

/** @param out - Actual rejected World. @param reason - Expected terminal distinction.
 * @returns No observable prefix or receipt was left behind. */
function refused(out: Awaited<ReturnType<typeof run>>, reason: string) {
  expect(out.result).toMatchObject({ kind: "Unresolved", reason });
  expect(out.journal.head()).toBe(out.before.head);
  expect(out.journal.read()).toBe(out.before.view);
  expect(out.journal.batches(undefined, 1)).toEqual([]);
  expect(out.journal.receipt(id("site:generate"))).toBeUndefined();
}

it.each([
  ["high", "00b5f5ddc8d47141c990f8d61cbab09f313ca45cf6fdd2aa3761c971c027e96b"],
  ["low", "1643ec61e9fbc309b928f7360fb5164f29b867ff6803a4aa2620d40c7308709a"],
  ["around-only", "7885c185d971745ac2e7237881f17ef549e5e7b85c815ee99ed50473e3de4d1d"],
] as const)("keeps the original directly gradeable %s archive byte-exact", async (mode, digest) => {
  const { result, journal, installation, root } = await run(mode);
  expect(result.kind).toBe("Committed");
  const saved = journal.captureRootCheckpoint();
  expect(await canonicalHash(saved)).toBe(digest);
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const recovered = await restoreSite(cold, undefined, installation);
  expect(recovered.plan.placed).toHaveLength(4);
  if (mode === "low") {
    const shortcut = route(recovered.plan, [3, 4], [13, 4]);
    expect(shortcut).toHaveLength(10);
    expect(shortcut.some(([x, z]) => x === 5 && z === 4)).toBe(true);
  }
});

it.each([straight, rotated])(
  "reopens two independently usable roads that conflict only in the joint graph, seed $seed",
  async (trial) => {
    const { result, journal, root, sketch } = await run("both", trial);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const cold = WorldJournal.recover(root, structuredClone(saved));
    const replacement = await installSiteProviders([...packs].reverse());
    expect(replacement.metadata.lock).toBe(root.catalog);
    const { request, plan } = await restoreSite(cold, undefined, replacement);
    expect(plan.placed).toHaveLength(4);
    for (const owner of sketch.items) {
      const actual = plan.placed.find((p) => p.id === owner.id);
      if (!actual || !owner.facing) throw Error("Missing pinned native owner");
      expect(actual).toMatchObject({
        form: owner.form,
        at: owner.pin,
        turn: siteCardinalTurns[owner.facing],
        y: owner.id.includes("upland") ? trial.datum : 0,
      });
      const asset = cold.read().asset(id("site:" + owner.id));
      expect(asset?.recipe.provider.split(":")[0]).toBe(owner.form.split(":")[0]);
    }
    const spot = (name: string) => {
      const item = plan.placed.find(({ id }) => id === name);
      if (!item) throw Error("Missing landing");
      return front(item);
    };
    const upper = spot("a-upland"),
      lower = spot("c-valley");
    const highPath = route(plan, upper, spot("b-upland"));
    const lowPath = route(plan, lower, spot("d-valley"));
    const elevation = ([x, z]: Cell) => Number(plan.tiles[z * size + x]?.y);
    expect(elevation(upper)).toBe(trial.datum);
    if (trial.sparse) expect(Math.min(...highPath.map(elevation))).toBeLessThan(trial.datum - 0.3);
    expect([lower, ...lowPath].map(elevation)).toEqual(Array(1 + lowPath.length).fill(0));
    expect(highPath).toHaveLength(6);
    expect(lowPath).toHaveLength(18);
    expect(lowPath).toContainEqual(orient([8, 8], trial.rotated));
    expect(() => route(plan, lower, upper)).toThrow("No continuous path");
    const open = orient([5, 4], trial.rotated);
    const index = open[1] * size + open[0];
    // This remains an open Director cell. The alternative is not hidden paint
    // or a mutation of its hard elevation; only hypothetical paving changed.
    expect(
      request.samples.some((p) => p.layer === "road" && p.at.every((v, axis) => v === open[axis])),
    ).toBe(false);
    expect(plan.tiles[index]?.road).toBe(false);
    const shortcut = {
      ...plan,
      tiles: plan.tiles.map((tile, i) =>
        i === index ? { ...tile, road: true, vegetation: 0, rock: 0 } : tile,
      ),
    };
    expect(verifySite(request, shortcut, replacement.stock)).toBe(false);
    const pos = ([x, z]: Cell): Cell => [
      (x + 0.5 - size / 2) * trial.pitch + 0.1,
      (z + 0.5 - size / 2) * trial.pitch + 0.1,
    ];
    for (const detail of ["near", "far"] as const) {
      const geometry = buildSiteGeometry(plan, detail, 0, size, undefined, replacement.stock);
      for (const cell of [upper, ...highPath, lower, ...lowPath])
        expect(pathHeight(geometry, pos(cell))).toBeCloseTo(elevation(cell) + sitePathLiftM, 4);
      expect(pathHeight(geometry, pos(open))).toBe(-Infinity);
      if (detail !== "near" || trial.rotated) continue;
      const surfaces = await readSiteSurfaces(geometry, plan, signal);
      if (!surfaces) throw Error("Missing native ground");
      const ticks = await excursion(plan, surfaces, signal, lower, 0.1, ({ pose, point, move }) => {
        for (const cell of [...lowPath, ...[lower, ...lowPath.slice(0, -1)].reverse()]) {
          move(point(cell));
          expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.5)).toMatchObject({
            owner: null,
            part: "path",
          });
        }
      });
      expect(ticks).toBeGreaterThan(500);
    }
  },
  18000,
);

it.each(["short-only", "mandated-spur"] as const)(
  "does not turn an incompatible %s into authority to move a landing, remove road paint or publish partially",
  async (mode) => {
    refused(await run(mode), "SearchExhausted");
  },
);

it("keeps a bounded placement refusal separate from an exact disconnected/no-detour search", async () => {
  refused(await run("both", straight, 1), "BudgetExceeded");
});
