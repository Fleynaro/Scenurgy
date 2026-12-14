import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import {
  buildSiteGeometry,
  parcelCells,
  siteStockRegistry,
  siteSurfaceBehavior,
  stockExtents,
} from "@scenurgy/settlement-pack";
import type { SiteSketch, SketchItem } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import { geometryReply, packetHash, siteReply } from "../../../apps/client/compute/site/packet";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";

const stop = new AbortController().signal;
const style = { period: 0.25, richness: 0.51, hue: 348 };

/** Use the real packet codec and materializer, not a gallery or a mock renderer.
 * @param kit - Independent verified worker installation. @param body - Plan or mesh payload.
 * @returns A detached transfer, after checking trace and full packet digest. */
async function work(kit: SiteInstallation, body: object) {
  const t = new Telemetry("test.site.native", false),
    span = t.start("test.site.request");
  try {
    const packet = new TextEncoder().encode(
      canonicalJson({ ...body, catalog: kit.metadata.lock }),
    ).buffer;
    const hash = await packetHash(packet);
    const { output, transfer } = await executeSiteWork(
      { kind: "site.work", version: 1, packet, hash, trace: t.inject(span) },
      t,
      stop,
      kit,
    );
    expect(output.traceId).toBe(span.spanContext().traceId);
    expect(output.hash).toBe(hash);
    return structuredClone(output.value, { transfer });
  } finally {
    t.finish(span, "ok");
  }
}

/** @param kit - Verified local providers. @param items - Public typed roles, no builder IDs.
 * @param extra - Extra pins, terrain or topological requirements. */
async function generate(
  kit: SiteInstallation,
  items: readonly SketchItem[],
  extra: Partial<SiteSketch> = {},
) {
  const root = {
    world: parseDurableId("field:stock", ""),
    timeline: parseDurableId("field:root", ""),
    seed: parseWorldSeed(107),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const command = siteDraft(root, {
    size: 28,
    cellSize: 4,
    style,
    relief: 2,
    vegetation: 0.12,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items,
    ...extra,
  });
  const host = await siteGeneration(
    journal,
    async (request) => siteReply(await work(kit, { op: "plan", request })),
    { installation: kit },
  );
  const result = await host.handle(canonicalJson(command), stop);
  return { root, journal, result };
}

it("selects two residential suppliers by scoped context, connects them, and transfers each measured facade after replay", async () => {
  const kit = await installSiteProviders([siteBuildings]);
  expect(sketchVocabulary(kit).goals["built:Housing"]).toBe("Residential housing");
  const { root, journal, result } = await generate(
    kit,
    [
      { id: "courtyard", form: "built:Housing", pin: [6, 8] },
      {
        id: "opposite",
        form: "built:Housing",
        style: { period: 0.83, richness: 0.34, hue: 176 },
        pin: [20, 16],
        floors: 4,
      },
    ],
    { links: [{ from: "courtyard", to: "opposite", kind: "connect", distance: 1 }] },
  );
  expect(result).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const fresh = await installSiteProviders([siteBuildings]);
  const { plan, request } = await restoreSite(cold, undefined, fresh);
  expect(plan.tiles.filter((t) => t.road).length).toBeGreaterThan(12);
  expect(plan.placed.map((p) => p.form).sort()).toEqual(["built:Apartments", "built:Dwelling"]);
  for (const p of plan.placed) {
    expect(cold.read().asset(parseDurableId("site:" + p.id, ""))?.recipe).toMatchObject({
      outputType: p.form,
      packageDigest: fresh.metadata.packPin("built")?.digest,
    });
    const counts: number[] = [];
    for (const detail of ["near", "far"] as const) {
      const mesh = geometryReply(
        await work(fresh, {
          op: "geometry",
          request,
          plan,
          detail,
          begin: p.at[1],
          end: p.at[1] + 1,
          firstSurface: 0,
        }),
      );
      if (mesh === "split" || mesh.nextSurface !== undefined) throw Error("Unexpected partial row");
      const parts = mesh.batches.flatMap((b) =>
        b.parts.filter((s) => s.owner === p.id).map((s) => ({ ...s, material: b.material })),
      );
      expect(parts.some((s) => s.part.includes(".door.") || s.part.includes(".entry."))).toBe(true);
      expect(parts.some((s) => s.part === "frontage.walk" && s.faceCount === 2)).toBe(true);
      const pane = parts.find((s) => s.material === "glass");
      if (!pane) throw Error("Missing mapped glass");
      expect(siteSurfaceBehavior(pane.material, pane.part)).toEqual({ opaque: false, solid: true });
      counts.push(parts.reduce((n, s) => n + s.faceCount, 0));
    }
    const [fine = 0, coarse = 0] = counts;
    expect(coarse).toBeGreaterThan(50);
    expect(fine).toBeGreaterThan(coarse);
  }
}, 30000);

it("narrows business and industry by use and refuses a hard exclusion on the same frontage", async () => {
  const kit = await installSiteProviders([siteBuildings]);
  const items = [
    { id: "goods", form: "built:Industry", uses: ["built:use.Warehouse"], pin: [6, 7] },
    { id: "shop", form: "built:Business", uses: ["built:use.Retail"], pin: [18, 7] },
  ] as const;
  const { root, journal, result } = await generate(kit, items);
  expect(result).toMatchObject({ kind: "Committed" });
  const { plan } = await restoreSite(
    WorldJournal.recover(root, journal.captureRootCheckpoint()),
    undefined,
    kit,
  );
  expect(plan.placed.map((p) => p.form).sort()).toEqual(["built:Depot", "built:Shop"]);
  expect(plan.tiles.some((t) => t.road)).toBe(false);
  for (const level of ["near", "far"] as const) {
    const mesh = buildSiteGeometry(plan, level, 0, plan.size, undefined, kit.stock);
    expect(
      mesh.batches.some((batch) => batch.parts.some((run) => run.part === "frontage.walk")),
    ).toBe(false);
  }
  const failed = await generate(kit, items, {
    samples: [{ at: [7, 7], layer: "exclude", value: 1 }],
  });
  expect(failed.result.kind).not.toBe("Committed");
  expect(failed.journal.head().revision).toBe(0);
}, 30000);

it("projects each native building on a fine metric grid and rejects an impossible multi-family demand", async () => {
  const kit = await installSiteProviders([siteBuildings]);
  for (const recipe of siteBuildings.recipes) {
    const item = {
      id: "probe",
      form: recipe.form,
      ...parcelCells(recipe, 1),
      floors: recipe.floors,
      entrance: true,
      style,
      support: "land" as const,
    };
    const envelope = stockExtents(item, 1, 93, undefined, kit.stock);
    expect(envelope?.max[1], recipe.form).toBeGreaterThan(2.7 * item.floors);
  }
  const bad = await generate(kit, [
    { id: "constrained", form: "built:Housing", uses: ["built:use.MultiFamily"], floors: 1 },
  ]);
  expect(bad.result.kind).not.toBe("Committed");
  expect(bad.journal.head().revision).toBe(0);
}, 30000);

it("selects passenger and goods vehicles by use in a connected working district", async () => {
  const kit = await installSiteProviders([siteBuildings, siteVehicles]);
  const { root, journal, result } = await generate(
    kit,
    [
      { id: "warehouse", form: "built:Industry", uses: ["built:use.Warehouse"], pin: [6, 7] },
      { id: "delivery", form: "move:Freight", uses: ["move:use.Road"], pin: [15, 10] },
      { id: "commute", form: "move:Transit", uses: ["move:use.Road"], pin: [21, 16] },
    ],
    {
      links: [
        { from: "warehouse", to: "delivery", kind: "connect", distance: 1 },
        { from: "delivery", to: "commute", kind: "connect", distance: 1 },
      ],
    },
  );
  expect(result).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { plan, request } = await restoreSite(cold, undefined, kit);
  expect(plan.placed.map((p) => p.form).sort()).toEqual(["built:Depot", "move:Bus", "move:Lorry"]);
  expect(plan.tiles.filter((t) => t.road).length).toBeGreaterThan(7);
  for (const p of plan.placed.filter((item) => item.form.startsWith("move:"))) {
    expect(cold.read().asset(parseDurableId("site:" + p.id, ""))?.recipe).toMatchObject({
      outputType: p.form,
      packageDigest: kit.metadata.packPin("move")?.digest,
    });
    const totals: number[] = [];
    for (const detail of ["near", "far"] as const) {
      let firstSurface = 0,
        faces = 0;
      const parts = new Set<string>();
      for (;;) {
        const mesh = geometryReply(
          await work(kit, {
            op: "geometry",
            request,
            plan,
            detail,
            begin: p.at[1],
            end: p.at[1] + 1,
            firstSurface,
          }),
        );
        if (mesh === "split") throw Error("Unpageable vehicle");
        for (const batch of mesh.batches)
          for (const slice of batch.parts) {
            if (slice.owner !== p.id) continue;
            parts.add(slice.part);
            faces += slice.faceCount;
          }
        if (mesh.nextSurface === undefined) break;
        expect(mesh.nextSurface).toBeGreaterThan(firstSurface);
        firstSurface = mesh.nextSurface;
      }
      expect(parts.has("bay.paving")).toBe(true);
      expect(parts.has("frontage.walk")).toBe(true);
      expect(
        [...parts].filter((part) => part.endsWith(".tyre.tread.tyre")).length,
      ).toBeGreaterThanOrEqual(4);
      totals.push(faces);
    }
    const [near = 0, far = 0] = totals;
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(500);
  }
}, 30000);

it("measures every parked transport against its own ground datum and refuses incompatible services", async () => {
  const kit = await installSiteProviders([siteVehicles]);
  for (const recipe of siteVehicles.recipes) {
    for (const period of [0, 1]) {
      const item = {
        id: "probe",
        form: recipe.form,
        ...parcelCells(recipe, 1),
        floors: 1,
        entrance: true,
        style: { ...style, period },
        support: "land" as const,
      };
      const envelope = stockExtents(item, 1, 307, undefined, kit.stock);
      expect(envelope?.max[1], recipe.form).toBeGreaterThan(1.05);
    }
  }
  const bad = await generate(kit, [{ id: "notrail", form: "move:Rail", uses: ["move:use.Air"] }]);
  expect(bad.result.kind).not.toBe("Committed");
  expect(bad.journal.head().revision).toBe(0);
}, 30000);

it("refuses a missing approach and a one-corner gap even if the outer pad and vehicle still fit", () => {
  const recipe = siteVehicles.recipes.find((r) => r.form === "move:Car");
  if (!recipe?.verify) throw Error("Missing verified car");
  const step = 4.25;
  const item = {
    form: recipe.form,
    id: "parking",
    ...parcelCells(recipe, step),
    style,
    floors: 1,
    entrance: true,
    support: "land" as const,
  };
  const missing = siteStockRegistry([
    {
      ...recipe,
      build(frame, owner, w, d, seed) {
        recipe.build(frame, owner, w, d, seed, false);
      },
    },
  ]);
  expect(stockExtents(item, step, 911, undefined, missing)).toBeUndefined();
  let changed = false;
  const altered = siteStockRegistry([
    {
      ...recipe,
      verify(owner, mesh) {
        if (mesh.detail === "far")
          for (const batch of mesh.batches) {
            const strip = batch.parts.find((run) => run.part === "frontage.walk");
            if (!strip) continue;
            const tip = batch.indices[3 * strip.firstFace + 1];
            if (tip === undefined) throw Error("Missing walk tip");
            // Pull a single rim vertex backwards by 12 cm. The other rim keeps
            // exactly the same AABB. Neither an area check nor a tag would catch it.
            const z = tip * 3 + 2;
            batch.positions[z] = (batch.positions[z] ?? 0) - 0.12;
            changed = true;
          }
        return recipe.verify(owner, mesh);
      },
    },
  ]);
  expect(stockExtents(item, step, 911, undefined, altered)).toBeUndefined();
  expect(changed).toBe(true);
});
