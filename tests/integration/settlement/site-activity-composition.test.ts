import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDecision } from "@scenurgy/generation";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import { defineRule, entity, ensureExists, require as obligation } from "@scenurgy/rule-sdk";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import { buildSiteGeometry, parcelCells, stockExtents } from "@scenurgy/settlement-pack";
import type { SiteGeometry, SiteSample } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
const size = 16,
  step = 6,
  style = { period: 0.41, richness: 0.34, hue: 247 };
const signal = new AbortController().signal;
const source = "tests/integration/settlement/site-activity-composition.test.ts";
const market = entity("commercial", "site:Trade", { requestedBy: "site:use.trade" });
const cargo = ensureExists("freight-policy:supply", "move:Freight", {
  owner: market,
  via: "site:servedBy",
});
const rule = defineRule({
  id: "freight-policy:service",
  name: "Retail deliveries",
  description:
    "An activated trading place needs a retail premises and a nearby measured unloading berth.",
  source,
  match: market,
  then: [
    cargo,
    obligation("shop", "built:use.Retail", market),
    obligation("load", "site:servedBy", market, cargo),
    obligation("unloading", "move:use.Freight", cargo),
  ],
});

/** @param reverse - Independent discovery order, including the cold environment.
 * @returns Exact ordinary planner installation with an additional declarative policy. */
async function install(reverse: boolean) {
  const a = reverse ? [siteVehicles, siteBuildings] : [siteBuildings, siteVehicles];
  const bare = await installSiteProviders(a);
  const stockPins = ["site", "built", "move"].map((id) => {
    const pin = bare.metadata.packPin(id);
    if (!pin) throw Error("Missing exact stock " + id);
    return pin;
  });
  const contact: SiteProviderPack = {
    namespace: "freight-contract",
    version: "1.0.0",
    symbols: [],
    recipes: [],
    dependencies: stockPins.slice(1),
    contacts: [{ parent: "site:Trade", dependency: "move:Freight" }],
  };
  const packs = reverse ? [contact, ...a] : [...a, contact];
  const contactPin = (await installSiteProviders(packs)).metadata.packPin(contact.namespace);
  if (!contactPin) throw Error("Missing exact functional contact");
  const modules = installGenerationPacks([
    {
      id: "freight-policy",
      semantics: () =>
        Promise.resolve([
          {
            namespace: "freight-policy",
            version: "1.0.0",
            pack: "Retail deliveries",
            source,
            dependencies: [...stockPins, contactPin],
            rules: [rule],
            predicates: [],
          },
        ]),
    },
  ]);
  return installSiteProviders(packs, await modules.semantics("site:setting"));
}

/** @returns The same surveyed scope with a five-cell square for the premises, a
 * three-cell yard and isolated threshold cells. No role, pose, name or producer
 * is selected by the paint. Even with the extra threshold cell, the berth span
 * available beside the built shop is shorter than the measured railway stock. */
function restrictedGround(): SiteSample[] {
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const shell = x >= 3 && x <= 7 && z >= 3 && z <= 7;
      const berth = x >= 9 && x <= 11 && z >= 4 && z <= 6;
      const thresholds =
        (x === 5 && z === 8) ||
        (x === 8 && z === 5) ||
        (x === 10 && z === 7) ||
        (x === 6 && z === 8);
      if (!(shell || berth || thresholds)) samples.push({ at: [x, z], layer: "exclude", value: 1 });
    }
  return samples;
}

/** @param scene - Reusable actual Babylon scene with a headless context.
 * @param geometry - Rebuilt committed buffers from the normal renderer-shaped output.
 * @param owner - Exact contributor whose indexed triangle ranges must reach the draw.
 * @returns Number of attributed faces fed through the production upload path. */
function uploaded(scene: Scene, geometry: SiteGeometry, owner: string): number {
  const meshes: Mesh[] = [];
  const materials: PBRMaterial[] = [];
  let faces = 0;
  try {
    for (const batch of geometry.batches) {
      const ranges = batch.parts.filter((part) => part.owner === owner);
      if (!ranges.length) continue;
      const mesh = new Mesh("accepted-" + batch.material, scene);
      const material = new PBRMaterial("finish-" + batch.material, scene);
      meshes.push(mesh);
      materials.push(material);
      upload(mesh, batch, material);
      expect(mesh.getTotalIndices()).toBe(batch.indices.length);
      expect(mesh.getVerticesData(VertexBuffer.ColorKind)?.length).toBe(batch.colors.length);
      expect(mesh.material).toBe(material);
      for (const part of ranges) {
        expect(3 * (part.firstFace + part.faceCount)).toBeLessThanOrEqual(mesh.getTotalIndices());
        faces += part.faceCount;
      }
    }
    scene.render();
    return faces;
  } finally {
    for (const mesh of meshes) mesh.dispose();
    for (const mat of materials) mat.dispose();
  }
}

it("expands a single trade goal into independent native retail and delivery", async () => {
  const standard = await bundledSite();
  const kit = await install(false),
    coldKit = await install(true);
  expect(kit.metadata.lock).toBe(coldKit.metadata.lock);
  expect(kit.metadata.lock).not.toBe(standard.metadata.lock);
  const trace: GenerationDecision[] = [];
  const host = await installedWorldGeneration({ trace: (row) => trace.push(row) }, [
    siteLayoutCapability(kit),
  ]);
  const root = {
    world: parseDurableId("activity:survey", ""),
    timeline: parseDurableId("activity:world", ""),
    seed: parseWorldSeed(107),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const width = (form: string) => {
    const recipe = kit.stock.form(form);
    if (!recipe) throw Error("No installed native stock");
    const cells = parcelCells(recipe, step);
    const bounds = stockExtents(
      { ...cells, id: "measure", form, style, entrance: true, support: "land", floors: 1 },
      step,
      107,
      undefined,
      kit.stock,
    );
    if (!bounds) throw Error("No measured envelope " + form);
    return bounds.max[2] - bounds.min[2];
  };
  expect(width("move:Boxcar")).toBeGreaterThan(4 * step);
  expect(width("move:Lorry")).toBeLessThan(3 * step);
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  new ArcRotateCamera("composition", 0.8, 1, 125, Vector3.Zero(), scene);
  new HemisphericLight("sample", Vector3.Up(), scene);
  try {
    for (const constrained of [false, true]) {
      const journal = new WorldJournal(root);
      const source = siteDraft(root, {
        size,
        cellSize: step,
        items: [],
        links: [],
        relief: 0,
        vegetation: 0,
        rivers: 0,
        lakes: 0,
        style,
        samples: constrained ? restrictedGround() : [],
      });
      const draft = {
        ...source,
        constraints: [...source.constraints, author.require("trade", "site:provide.trade")],
      };
      expect(draft.entities).toEqual([]);
      trace.length = 0;
      const result = await host.handle(journal, canonicalJson(draft), signal);
      const freightOffers = trace.flatMap(({ phase, branch, offers }) => {
        if (phase !== "providers") return [];
        const offer = offers?.find((row) => row.type.startsWith("move:"));
        return offer ? [{ branch, type: offer.type }] : [];
      });
      expect(freightOffers).toEqual(
        constrained
          ? [
              { branch: 1, type: "move:Boxcar" },
              { branch: 2, type: "move:Lorry" },
            ]
          : [{ branch: 1, type: "move:Boxcar" }],
      );
      expect(
        trace.some(
          ({ phase, branch, reason }) =>
            phase === "specialist" && branch === 1 && reason === "SearchExhausted",
        ),
      ).toBe(constrained);
      expect(
        trace.some(({ phase, outcome }) => phase === "verification" && outcome === "verified"),
      ).toBe(true);
      expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
      const archive = journal.captureRootCheckpoint();
      const restored = WorldJournal.recover(root, archive);
      const record = await restoreSite(restored, undefined, coldKit);
      const shop = record.plan.placed.find((row) => row.form === "built:Shop");
      const ticket = record.plan.placed.find(
        (row) => row.form === (constrained ? "move:Lorry" : "move:Boxcar"),
      );
      if (!shop || !ticket)
        throw Error(
          "Unexpected concrete outcomes: " + record.plan.placed.map((row) => row.form).join(","),
        );
      expect(record.edges).toContainEqual({
        from: "site:" + shop.id,
        to: "site:" + ticket.id,
        relation: "site:servedBy",
      });
      for (const [item, namespace] of [
        [shop, "built"],
        [ticket, "move"],
      ] as const) {
        const owner = parseDurableId("site:" + item.id, "");
        expect(restored.read().asset(owner)?.recipe).toMatchObject({
          outputType: item.form,
          packageDigest: coldKit.metadata.packPin(namespace)?.digest,
        });
        const faces = (["near", "far"] as const).map((detail) =>
          uploaded(
            scene,
            buildSiteGeometry(
              record.plan,
              detail,
              item.at[1],
              item.at[1] + 1,
              undefined,
              coldKit.stock,
            ),
            item.id,
          ),
        );
        expect(faces[1]).toBeGreaterThan(100);
        expect(faces[0]).toBeGreaterThan(faces[1] ?? Infinity);
      }
      expect(restored.captureRootCheckpoint()).toEqual(archive);
    }
    // The host can still serve the original shipped lock in the same process.
    // Its root goal has no freight assignment because it never opted in.
    const unextended = { ...root, catalog: standard.metadata.lock };
    const ordinary = new WorldJournal(unextended);
    const base = siteDraft(unextended, {
      size,
      cellSize: step,
      items: [],
      links: [],
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      style,
      samples: [],
    });
    const outcome = await host.handle(
      ordinary,
      {
        ...base,
        constraints: [...base.constraints, author.require("trade", "site:provide.trade")],
      },
      signal,
    );
    expect(outcome).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const plain = await restoreSite(ordinary, undefined, standard);
    expect(plain.plan.placed.some((part) => part.form.startsWith("move:"))).toBe(false);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}, 30000);
