import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { articles } from "@scenurgy/indoor-props-pack/technical";
import {
  buildSiteGeometry,
  parcelCells,
  siteRangeBehavior,
  stockExtents,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteContext,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { fittedHomeCatalog } from "../../../apps/client/composition/site/fitted-home.edition";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const signal = new AbortController().signal;
// Bundled Standard at the time of this audit. An eventual new active edition
// must not retroactively enroll lights in these fixed World archives.
const standard = "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110";
const rich = { period: 0.89, richness: 0.69, hue: 213 } as const;
const old = { period: 0.22, richness: 0.36, hue: 38 } as const;
const gallery = {
  id: "archive-hall",
  form: "rooms:Gallery",
  region: [2, 3, 14, 16],
  facing: "east",
} as const;
const house = {
  id: "slopeside",
  form: "built:Housing",
  uses: ["built:use.Habitable"],
  pin: [8, 13],
  floors: 1,
} as const;
const storage = { id: "belongings", form: "props:TravelChest" } as const;

async function setup(
  seed: number,
  room: typeof gallery | typeof house,
  style: SiteSketch["style"],
) {
  const catalog = room === gallery ? standard : fittedHomeCatalog;
  const kit = await siteForLock(catalog);
  const root = {
    world: parseDurableId("indoor-light:" + room.id, ""),
    timeline: parseDurableId("indoor-light:initial", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const project: SiteSketch = {
    size: 23,
    cellSize: room === gallery ? 3.3 : 2.4,
    style,
    relief: room === gallery ? 0.37 : 0.1,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [room, storage],
    links: [{ from: room.id, to: storage.id, kind: "servedBy" }],
  };
  const writer = await (room === gallery
    ? installedWorldGeneration()
    : installedWorldGeneration({}, [siteLayoutCapability(kit)]));
  return { kit, root, project, writer, seed };
}

/** Read actual lower-facing indexed plates rather than treating any member
 * of the shared light batch (e.g. a coloured button) as a luminaire. */
function diffusers(mesh: SiteGeometry, owner: string) {
  const probes = new Map<string, Vec3>();
  for (const batch of mesh.batches) {
    if (batch.material !== "light") continue;
    const vertex = (i: number, axis: 0 | 1 | 2) =>
      Number(batch.positions[Number(batch.indices[i]) * 3 + axis]);
    for (const run of batch.parts) {
      if (run.owner !== owner || !run.part.endsWith(".diffuser.diffuser")) continue;
      expect(siteRangeBehavior(batch, run)).toEqual({ opaque: true, solid: false });
      let lowest: Vec3 | undefined;
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i += 3) {
        const y = vertex(i, 1);
        if (y !== vertex(i + 1, 1) || y !== vertex(i + 2, 1) || (lowest && y >= lowest[1]))
          continue;
        const mid = (axis: 0 | 2) =>
          (vertex(i, axis) + vertex(i + 1, axis) + vertex(i + 2, axis)) / 3;
        lowest = [mid(0), y, mid(2)];
      }
      assert(lowest);
      probes.set(run.part, lowest);
    }
  }
  return probes;
}

const light = author.require("requested-light", "site:provide.light");

it("reopens existing native room diffusers, independently of real stock discovery", async () => {
  for (const [room, seed, style, painted, stock] of [
    [gallery, 190579, rich, true, true],
    [house, 610573, rich, true, false],
    [gallery, 44917, old, false, true],
  ] as const) {
    const { kit, root, project, writer } = await setup(seed, room, style);
    const journal = new WorldJournal(root);
    const draft = siteDraft(root, {
      ...project,
      ...(!stock && { limits: [{ form: "site:Light", max: 0 }] }),
    });
    const command = stock ? { ...draft, constraints: [...draft.constraints, light] } : draft;
    const result = await writer.handle(journal, canonicalJson(command), signal);
    assert(result.kind === "Committed", canonicalJson(result));
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const before = cold.snapshot();
    const owner = result.outcome.bindings[room.id],
      chest = result.outcome.bindings[storage.id];
    assert(owner && chest);
    const binding = cold.read().asset(owner);
    expect(binding).toEqual(journal.read().asset(owner));
    assert(binding);
    expect(Object.hasOwn(binding.recipe.construction, "emitters")).toBe(false);

    let visible: readonly string[] | undefined;
    for (const detail of ["near", "far"] as const) {
      const { request, plan, readback, decisions, edges } = await restoreSite(
        cold,
        undefined,
        kit,
        undefined,
        { signal, detail, maxBytes: 3 * 1024 * 1024 },
      );
      expect(plan.placed.find(({ id }) => id === storage.id)).toMatchObject({
        form: storage.form,
        bay: { owner: room.id, dependency: "site:Storage" },
      });
      expect(edges).toContainEqual({ from: owner, to: chest, relation: "site:servedBy" });
      const suppliers = decisions.filter(({ uses }) => uses.includes("site:Light"));
      expect(suppliers).toHaveLength(stock ? 1 : 0);
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const receipt = readback?.open(request, plan, root.catalog, detail, signal);
      assert(receipt);
      receipt.accept(0, mesh);
      expect(receipt.finish(mesh)).toBeGreaterThan(0);
      for (const { id } of suppliers) {
        expect(id).not.toBe(room.id); // The scope needs a separate installed stock role.
        const fixture = plan.placed.find((p) => p.id === id);
        assert(fixture && !fixture.bay);
        expect(kit.stock.form(fixture.form)?.services).toContain("site:Light");
        expect(
          mesh.batches.some((b) => b.parts.some((p) => p.owner === id && p.faceCount > 0)),
        ).toBe(true);
      }
      const probes = diffusers(mesh, room.id);
      expect(probes.size > 0).toBe(painted);
      const names = [...probes.keys()].sort();
      if (detail === "far") expect(names).toEqual(visible);
      else {
        visible = names;
        if (!painted) continue;
        const optical = await readSiteSurfaces(mesh, plan, signal);
        assert(optical);
        expect(
          [...probes].some(([part, [x, y, z]]) => {
            const hit = optical.inspect([x, y - 0.24, z], [0, 1, 0], 0.65);
            return hit?.owner === room.id && hit.part === part;
          }),
        ).toBe(true);
      }
    }
    expect(cold.snapshot()).toEqual(before);
  }
}, 30_000);

it("does not grant a light service to decorative faces or install a Gallery-only task lamp", async () => {
  const { kit, root, project, writer, seed } = await setup(190579, gallery, rich);
  const authored = siteDraft(root, { ...project, limits: [{ form: "site:Light", max: 0 }] });
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const blocked = await writer.handle(
    journal,
    canonicalJson({ ...authored, constraints: [...authored.constraints, light] }),
    signal,
  );
  expect(blocked).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });

  // Verify the real builder and self-light channel exist; that still does not
  // define a known Site type or a load-bearing tabletop/power interface.
  const lamp = articles.find(({ id }) => id === "desk-lamp");
  assert(lamp);
  const model = lamp.buildNative({ brightness: 0.77 }, 1);
  expect(model.meshes.some(({ emission }) => emission === 0.77)).toBe(true);
  expect(Object.hasOwn(model.construction, "emitters")).toBe(false);
  const unknown = siteDraft(root, {
    ...project,
    items: [...project.items, { id: "reading-lamp", form: "props:DeskLamp" }],
  });
  await expect(writer.handle(journal, canonicalJson(unknown), signal)).rejects.toMatchObject({
    code: "UnknownVocabulary",
    path: "/entities/2/type",
  });
  expect(journal.snapshot()).toEqual(before);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);

  const contacts = kit.stock.policy.contacts.find(
    ({ parent, dependency }) => parent === "rooms:Interior" && dependency === "site:Light",
  );
  assert(contacts?.interior);
  const offered = [...kit.metadata.providerOutputsForType("site:Light", siteContext)].flatMap(
    ({ provider, type }) => {
      const recipe = kit.stock.offer(provider.id, type);
      return recipe ? [recipe] : [];
    },
  );
  expect(offered.map(({ type }) => type).sort()).toEqual([
    "site:Lamp",
    "street-fixtures:StreetLight",
  ]);
  // This is the admitted Gallery floor-body bound, not the overall ceiling
  // height. Both existing bodies are too tall in these exact local profiles.
  for (const step of [1, project.cellSize])
    for (const recipe of offered) {
      const box = stockExtents(
        {
          ...parcelCells(recipe, step),
          id: "measured-fixture",
          form: recipe.form,
          style: project.style,
          floors: recipe.floors,
          entrance: false,
          support: "land",
        },
        step,
        seed,
        undefined,
        kit.stock,
      );
      assert(box);
      expect(box.max[1] - box.min[1]).toBeGreaterThan(contacts.interior.headroom);
    }
}, 15_000);
