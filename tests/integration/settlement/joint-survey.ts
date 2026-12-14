import { expect } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import { buildSiteGeometry, observeRiverSpans, type SiteSketch } from "@scenurgy/settlement-pack";
import { checkDistricts, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  districtSitePack,
  cavernSitePack,
  habitatSitePack,
  traverseSitePack,
  regionalSitePack,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { galleryRoutes, walkGalleries } from "./gallery-walk";

const packs = (landscape: SiteProviderPack) =>
  [
    siteBuildings,
    regionalSitePack,
    siteVehicles,
    traverseSitePack,
    landscape,
    districtSitePack,
    cavernSitePack,
  ] as const;

/** Independent field, not a menu file or an asserted solution. The only authored
 * road is a short west boundary opening. In particular there is no supplied
 * channel, landing, gallery yaw, address, deck station or building recipe. */
export const upland: SiteSketch = {
  size: 33,
  cellSize: 4.2,
  relief: 1.2,
  vegetation: 0.52,
  rivers: 0,
  lakes: 0,
  style: { period: 0.24, richness: 0.65, hue: 32 },
  zones: [
    {
      id: "orchard",
      vertices: [
        [2, 3],
        [29, 2],
        [30, 23],
        [25, 29],
        [5, 29],
        [2, 21],
      ],
    },
    {
      id: "saddle",
      vertices: [
        [9, 7],
        [23, 7],
        [24, 24],
        [17, 21],
        [8, 24],
      ],
    },
  ],
  features: [
    { id: "glen", kind: "river", zones: ["orchard", "saddle"], crossing: true },
    {
      id: "grove",
      kind: "forest",
      area: 36,
      near: { feature: "glen", distance: 3 },
      zones: ["orchard"],
    },
  ],
  items: [
    {
      id: "host",
      form: "shelter",
      amount: [3, 4],
      include: ["annex"],
      zones: ["orchard"],
      terrain: [
        { kind: "near", feature: "glen", distance: 6 },
        { kind: "near", feature: "grove", distance: 8 },
      ],
    },
    {
      id: "annex",
      form: "shelter",
      style: { period: 0.22, richness: 0.78, hue: 185 },
      terrain: [{ kind: "near", feature: "grove", distance: 4 }],
    },
    {
      id: "hollow",
      form: "hollow:Subterranean",
      zones: ["orchard"],
      terrain: [{ kind: "near", feature: "grove", distance: 1 }],
    },
  ],
  links: [{ from: "host", to: "hollow", kind: "connect", via: "glen", distance: 1 }],
  samples: [{ at: [30, 24], layer: "rock", value: 0.83 }],
  courses: [
    {
      id: "lane",
      layer: "road",
      vertices: [
        [0, 12],
        [2, 12],
      ],
    },
  ],
  frontages: [
    {
      id: "outlets",
      type: "built:Housing",
      min: [-57, -12],
      end: [-2, 24],
      count: [2, 2],
      floors: [1, 1],
    },
  ],
};

export const traverseSeed = 50609;
const signal = new AbortController().signal;

/** @param installation - One complete authorized provider set.
 * @param sketch - Signed sparse districts share this survey's authority.
 * @returns An empty journal, public draft and real host, not a solver fixture. */
export async function issueSurvey(installation: SiteInstallation, sketch: SiteSketch) {
  const root = {
    world: parseDurableId("world:upland", ""),
    timeline: parseDurableId("path:west", ""),
    seed: parseWorldSeed(traverseSeed),
    catalog: installation.metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation });
  return { root, journal, host, draft: siteDraft(root, sketch) };
}

/** @param landscape - Explicit profile; earlier releases must retain their independent check.
 * @returns A recovered survey to sample in a different signed origin. Both
 * this local native walk and the street-door walk consume this same checkpoint. */
export async function acrossUpland(landscape: SiteProviderPack = habitatSitePack) {
  const installation = await installUpland(landscape);
  const { root, journal, host, draft } = await issueSurvey(installation, upland);
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const active = await installSiteProviders([...packs(landscape)].reverse());
  expect(active.metadata.lock).toBe(installation.metadata.lock);
  const { plan, request } = await restoreSite(cold, undefined, active);
  const field = planSiteFrontier(request, plan, active.stock, active);
  if (field.kind !== "Planned" || !field.growth) throw Error("No continued street");
  const plot = plan.districts?.[0];
  if (!plot || plot.item.form !== "built:Dwelling") throw Error("Missing issued dwelling");
  expect(plan.districts).toHaveLength(2);
  expect(plot.front[0]).toBeLessThan(0);
  expect(checkDistricts(request, plan, active)).toBe(true);
  expect(checkDistricts(request, { ...plan, districts: [plot] }, active)).toBe(false);
  const crossing = observeRiverSpans(request, plan)?.get("glen");
  const gallery = plan.placed.find((p) => p.id === "hollow");
  const owners = request.populations?.find((p) => p.role === "host");
  if (!gallery || !crossing || !owners) throw Error("Incomplete crossing survey");
  expect(gallery.form).toBe("hollow:Cavern");
  expect(plan.placed.find((p) => p.id === "annex")?.style.hue).toBe(185);
  expect(plan.tiles[24 * plan.size + 30]?.rock).toBe(0.83);
  expect(plan.patches?.find((p) => p.id === "grove")?.cells).toHaveLength(36);
  expect(owners.ids).toContain("annex");
  expect(crossing.routes).toBe(owners.ids.length);
  const homes = plan.placed.filter((p) => owners.ids.includes(p.id));
  const channel = crossing.channel[0] + crossing.channel[1] * plan.size;
  const reached = galleryRoutes(plan, gallery),
    broken = galleryRoutes(plan, gallery, channel);
  expect(homes).toHaveLength(owners.ids.length);
  expect(homes.every(reached.has)).toBe(true);
  expect(homes.some(broken.has)).toBe(false);
  // Longest approach is a physical test choice, not a generation input.
  const [cells] = homes.map(reached.route).sort((a, b) => b.length - a.length);
  if (!cells) throw Error("No assigned homes");
  expect(cells).toContain(channel);
  const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, active.stock);
  const walked = await walkGalleries(plan, mesh, { id: gallery.id, cells, channel });
  expect(walked).toBeGreaterThan(
    2 * (cells.length - 1) * Math.floor(plan.cellSize / siteWalker.stepMetres),
  );
  return { saved, cold, active, request, plan, field, plot };
}

/** @param landscape - Pinned height and cover program.
 * @returns A fresh full installation; the later reader deliberately reverses this order. */
export const installUpland = (landscape: SiteProviderPack = habitatSitePack) =>
  installSiteProviders(packs(landscape));
