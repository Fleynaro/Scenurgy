import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { targetedPublicSpace } from "@scenurgy/public-space-pack/site-stock";
import {
  buildSiteGeometry,
  siteRangeBehavior,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteContext,
  siteDraft,
  siteLayoutCapability,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { installation } from "../../../apps/client/composition/installed-packs";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { walkApproachCatalog } from "../../../apps/client/composition/site/walk-approach.edition";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";

const modules = Object.values(
  import.meta.glob<SiteProviderPack | readonly SiteProviderPack[]>(
    "../../../asset-packs/*/site-stock.ts",
    { import: "default" },
  ),
);
const signal = new AbortController().signal;
const target = "civic-fixtures:BallTarget";
const vintage = { period: 0.23, richness: 0.24, hue: 29 };
const contemporary = { period: 0.83, richness: 0.78, hue: 247 };
const context = allocatePlayerDraft(parseWorldSeed(63057), "8748c3a9-537e-4892-ac6e-796e212211b8");

/** The exact same abstract target appears on two authored geographic fields.
 * No request says which provider to use, where to build in a broad region,
 * or which frame/board material implements those independent scalars. */
function sketch(form: SiteSketch["items"][number]["form"], compact = form): SiteSketch {
  return {
    size: 24,
    cellSize: 5,
    relief: 1.31,
    vegetation: 0.14,
    rivers: 0,
    lakes: 0,
    style: { period: 0.53, richness: 0.38, hue: 79 },
    zones: [
      {
        id: "west",
        vertices: [
          [0, 0],
          [12, 0],
          [12, 24],
          [0, 24],
        ],
      },
      {
        id: "east",
        vertices: [
          [12, 0],
          [24, 0],
          [24, 24],
          [12, 24],
        ],
      },
    ],
    items: [
      { id: "broad", form, region: [3, 4, 7, 6] },
      { id: "compact", form: compact, region: [9, 6, 9, 6] },
      { id: "later", form, region: [17, 5, 20, 7] },
      { id: "shop", form: "built:Shop", floors: 2, pin: [5, 16] },
      { id: "seating", form: "street-fixtures:WaitingPlace", pin: [18, 11] },
    ],
    samples: Array.from({ length: 22 }, (_, i) => ({
      at: [i + 1, 9],
      layer: "road",
      value: 1,
    })),
    links: [{ kind: "connect", from: "shop", to: "seating", distance: 1 }],
  };
}

function drafted(data: GenerationDraft, measured = false) {
  return canonicalJson({
    ...data,
    constraints: [
      ...data.constraints,
      ...(measured
        ? [author.require("need-target", "civic-fixtures:use.BallTarget", author.ref("broad"))]
        : []),
      ...(
        [
          ["west", vintage],
          ["east", contemporary],
        ] as const
      ).flatMap(([zone, style]) =>
        Object.entries(style).map(([axis, value]) =>
          author.require(
            zone + "." + axis,
            "palette:" + axis + "In",
            author.shape("zone." + zone),
            value,
          ),
        ),
      ),
    ],
  });
}

/** @param geometry - Native transferred renderer-shaped data, not a stock label.
 * @returns Each triangle stream and its ranges for the exact linked part. */
function part(geometry: SiteGeometry, owner: string, name: string) {
  const ranges = geometry.batches.flatMap((b) =>
    b.parts.filter((r) => r.owner === owner && r.part === name).map((r) => ({ batch: b, run: r })),
  );
  expect(ranges.length, owner + ":" + name).toBeGreaterThan(0);
  return ranges;
}

it("selects real dry plaza targets in two styled regions without substituting scenery or upgrading Standard", async () => {
  const [stock, programs, standard] = await Promise.all([
    Promise.all(modules.map((load) => load())).then((all) => all.flat()),
    installation.semantics(siteContext.setting),
    bundledSite(),
  ]);
  const active = await installSiteProviders(stock, programs);
  expect(active.metadata.lock).toBe(standard.metadata.lock);
  const kit = await installSiteProviders(
    [
      ...stock.filter((pack) => pack.namespace !== targetedPublicSpace.namespace),
      targetedPublicSpace,
    ],
    programs,
  );
  expect(kit.metadata.lock).not.toBe(standard.metadata.lock);
  const formerWalk = await siteForLock(walkApproachCatalog);
  expect(formerWalk.metadata.lock).toBe(walkApproachCatalog);
  expect(formerWalk.stock.hasWalkApproach).toBe(true);
  const old = siteAuthoring(() => Promise.resolve(standard));
  const now = siteAuthoring(() => Promise.resolve(kit));
  const previousHead = await old.genesis(context),
    head = await now.genesis(context);
  const host = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const previous = new WorldJournal(previousHead);
  const oldStart = previous.snapshot();
  // A new functional term cannot be downgraded to generic recreation
  // inside an archived or active Standard lock.
  await expect(
    host.handle(previous, drafted(siteDraft(previousHead, sketch(target))), signal),
  ).rejects.toThrow();
  expect(previous.snapshot()).toEqual(oldStart);

  // The original generic intent really worked and remains cold-readable.
  // Its period/role scope could not exclude decorative play structures.
  const fallback = await host.handle(
    previous,
    drafted(siteDraft(previousHead, sketch("civic-fixtures:RecreationFixture"))),
    signal,
  );
  assert(fallback.kind === "Committed", canonicalJson(fallback));
  const oldSaved = previous.captureRootCheckpoint();
  const oldCold = WorldJournal.recover(previousHead, structuredClone(oldSaved));
  const oldPlan = (await restoreSite(oldCold, undefined, standard)).plan;
  expect(oldPlan.placed).toHaveLength(5);
  expect(oldCold.captureRootCheckpoint()).toEqual(oldSaved);

  const proposal = siteDraft(head, sketch(target));
  const accepted = await now.review(
    context,
    drafted(
      {
        ...proposal,
        // A broad recreation role plus the hard use must be equivalent to
        // requesting the capability directly, not infer a decorative alternative.
        entities: proposal.entities.map((role) =>
          role.id === "broad"
            ? {
                ...role,
                type: "civic-fixtures:RecreationFixture",
              }
            : role,
        ),
      },
      true,
    ),
  );
  const world = new WorldJournal(head);
  const result = await host.handle(world, accepted.command, signal);
  assert(result.kind === "Committed", canonicalJson(result));
  const saved = world.captureRootCheckpoint();
  const cold = WorldJournal.recover(head, structuredClone(saved));
  const viewed = await restoreSite(cold, undefined, kit, undefined, {
    detail: "near",
    maxBytes: siteOutputBytes,
    signal,
  });
  const { plan } = viewed;
  const [wide, narrow, late] = ["broad", "compact", "later"].map((id) =>
    plan.placed.find((p) => p.id === id),
  );
  assert(wide && narrow && late);
  expect([wide.form, narrow.form, late.form]).toEqual([
    "civic-fixtures:SportsGoal",
    "civic-fixtures:BasketballHoop",
    "civic-fixtures:BasketballHoop",
  ]);
  expect([wide.style, narrow.style, late.style]).toEqual([vintage, vintage, contemporary]);
  expect(narrow.at).toEqual([9, 6]);
  for (const p of [wide, narrow, late]) {
    const owner = result.outcome.bindings[p.id];
    assert(owner);
    expect(cold.read().asset(owner)?.recipe).toMatchObject({
      catalog: kit.metadata.lock,
      outputType: p.form,
    });
    for (let z = p.at[1] - (p.depth - 1) / 2; z <= p.at[1] + (p.depth - 1) / 2; z++)
      for (let x = p.at[0] - (p.width - 1) / 2; x <= p.at[0] + (p.width - 1) / 2; x++)
        expect(plan.tiles[z * plan.size + x]).toMatchObject({
          water: false,
          road: false,
          excluded: false,
          y: p.y,
        });
  }
  const oldLater = oldPlan.placed.find((p) => p.id === "later");
  // Same east palette and spatial request, but merely asking for scenery
  // could yield a climbing frame rather than a ball target.
  expect(oldLater?.form).toBe("civic-fixtures:ClimbingFrame");

  const near = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const far = buildSiteGeometry(plan, "far", 0, plan.size, undefined, kit.stock);
  for (const geometry of [near, far]) {
    const read =
      geometry === near
        ? viewed
        : await restoreSite(cold, undefined, kit, undefined, {
            detail: "far",
            maxBytes: siteOutputBytes,
            signal,
          });
    const lease = read.readback?.open(
      read.request,
      read.plan,
      kit.metadata.lock,
      geometry.detail,
      signal,
    );
    assert(lease);
    lease.accept(0, geometry);
    expect(lease.finish(geometry)).toBeGreaterThan(0);
    for (const { batch, run } of part(geometry, "broad", "frame.crossbar")) {
      expect(batch.material).toBe("wood");
      expect(siteRangeBehavior(batch, run)).toEqual({ solid: true, opaque: true });
    }
    expect(
      part(geometry, "compact", "target.panel").every(({ batch }) => batch.material === "wood"),
    ).toBe(true);
    expect(
      part(geometry, "later", "target.panel").every(
        ({ batch, run }) => batch.material === "glass" && !siteRangeBehavior(batch, run).opaque,
      ),
    ).toBe(true);
    for (const id of ["compact", "later"])
      expect(
        part(geometry, id, "rim.ring").every(
          ({ batch, run }) => siteRangeBehavior(batch, run).solid,
        ),
      ).toBe(true);
  }

  const surfaces = await readSiteSurfaces(near, plan, signal);
  assert(surfaces);
  const half = (plan.size * plan.cellSize) / 2;
  const absolute = (at: number) => (at + 0.5) * plan.cellSize - half;
  await withNativeContacts(
    {
      frame: parseDurableId("target:readback", ""),
      covered: { min: [-half, -16, -half], max: [half, 40, half] },
      bodies: surfaces.contacts.map((contact) => ({
        owner: parseDurableId(contact.owner === null ? "survey:land" : "site:" + contact.owner, ""),
        contact,
      })),
      profile: { radius: 0.28, height: 1.72, maxDistance: 5, endpointError: 1e-5 },
    },
    ({ ray }) => {
      for (const p of [narrow, late]) {
        const [x, z] = p.at.map(absolute);
        assert(x !== undefined && z !== undefined);
        expect(ray([x, p.y + 0.45, z], [x, p.y - 0.035, z])).toMatchObject({
          kind: "Hit",
          owner: "site:" + p.id,
        });
        const soil = ray([x + 0.95, p.y + 0.45, z], [x + 0.95, p.y - 0.035, z]);
        assert(soil.kind === "Hit");
        expect(soil.owner).toBe("survey:land");
        // Native meter-scale meshes quantize the returned contact point.
        // Bound that numerical error without accepting a different face.
        expect(Math.abs(soil.position[1] - p.y)).toBeLessThan(0.0015);

        // Derive the test ray from the actual indexed rim in its placed
        // orientation. Its centre must stay open, but the ring itself is solid.
        const low = [Infinity, Infinity, Infinity],
          high = [-Infinity, -Infinity, -Infinity];
        for (const { batch, run } of part(near, p.id, "rim.ring")) {
          for (let f = run.firstFace * 3; f < (run.firstFace + run.faceCount) * 3; f++) {
            const i = Number(batch.indices[f]) * 3;
            for (const axis of [0, 1, 2]) {
              const value = Number(batch.positions[i + axis]);
              low[axis] = Math.min(Number(low[axis]), value);
              high[axis] = Math.max(Number(high[axis]), value);
            }
          }
        }
        const cx = (Number(low[0]) + Number(high[0])) / 2,
          cz = (Number(low[2]) + Number(high[2])) / 2,
          top = Number(high[1]) + 0.08,
          bottom = Number(low[1]) - 0.08,
          rimX = Number(high[0]) - 0.012;
        expect(ray([cx, top, cz], [cx, bottom, cz]).kind).toBe("Miss");
        expect(ray([rimX, top, cz], [rimX, bottom, cz])).toMatchObject({
          kind: "Hit",
          owner: "site:" + p.id,
        });
      }
    },
  );

  // The same full layout is impossible when the narrow role explicitly
  // pins the wider goal. No supported alternative may relax that pin.
  const impossible = new WorldJournal(head);
  const before = impossible.snapshot();
  const refused = await host.handle(
    impossible,
    drafted(siteDraft(head, sketch(target, "civic-fixtures:SportsGoal"))),
    signal,
  );
  expect(refused.kind).toBe("Unresolved");
  expect(impossible.read()).toBe(before.view);
  expect(impossible.head().revision).toBe(0);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}, 30_000);
