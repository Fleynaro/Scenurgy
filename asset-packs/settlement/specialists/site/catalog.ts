import { namedPair } from "../../site/landings";
import { portalOperation } from "./portals";
import { projectRoadside } from "../../site/roadside";
import { sketchPassage } from "../../site/sketch";
import { regionalLimitM } from "../../site/regions/contracts";
import { regionalDraft } from "./regional";
import type { SiteInstallation } from "./installation";
import { author, freezeData, parseDurableId } from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  GenerationAuthority,
  GenerationDraft,
  ShapeDraft,
} from "@scenurgy/contracts";
import { siteLayers, siteNeed, siteType, supportRelation } from "@scenurgy/settlement-pack";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteVectorShape } from "./survey";
import { siteFacingOperation } from "./orientation";
import type { WorldGenesis } from "@scenurgy/world";

export const siteContext = freezeData({
  setting: "site:setting",
  continuity: parseDurableId("site:local", ""),
});
export const siteFrame = parseDurableId("site:ground", "");
export { cavernSitePack } from "./cavern";
export { raisedGallerySitePack } from "./raised-gallery";
export { karstSitePack, erodedKarstSitePack, incisedKarstSitePack } from "./karst";
export { descentSitePack, cleftSitePack, foldedSitePack } from "./descent";
export { throughSitePack } from "./through";
export { districtSitePack } from "./district";
export { traverseSitePack } from "./traverse";
export { strataSitePack } from "./strata";
export { walkNetworkSitePack } from "./walk-network";
export { reachSitePack } from "./reach";
export { packedVenueSitePack, venueSitePack } from "./venue";
export { installedSite, installSiteProviders } from "./installation";
export type { SiteInstallation, SiteProviderPack, SiteProviderLink } from "./installation";
/** @param head - Host-selected root. @param kit - Independent signed authority, if explicitly installed. @returns Maximum admitted region, in metres. */
export function siteAuthority(head: WorldGenesis, kit?: SiteInstallation): GenerationAuthority {
  const signed = kit?.regional && kit.metadata.lock === head.catalog;
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: siteContext,
    scope: signed
      ? {
          frame: siteFrame,
          min: [-regionalLimitM, -64, -regionalLimitM],
          max: [regionalLimitM, 256, regionalLimitM],
        }
      : { frame: siteFrame, min: [0, -64, 0], max: [480, 256, 480] },
    allowPartial: false,
    allowLocalRules: true,
  };
}
/** @param head - Independent root.
 * @param authored - Editor data. Pixel centres specify pins, cell edges delimit inclusive regions.
 * @returns An editable public command, still requiring normal admission and constructive search. */
export function siteDraft(head: WorldGenesis, authored: SiteSketch): GenerationDraft {
  const sketch = projectRoadside(authored);
  const { size, cellSize: step, style, items } = sketch;
  const shapes: Record<string, ShapeDraft> = {};
  const constraints: ConstraintDraft[] = [
    author.require("ground", siteNeed("surface")),
    author.require("spacing", "site:resolution", step),
    author.require(
      "land",
      "site:land",
      sketch.relief,
      sketch.vegetation,
      sketch.rivers,
      sketch.lakes,
    ),
    author.require("style", "site:palette", style.period, style.richness, style.hue),
  ];
  // Retain reusable shape identities in the command, even before any role references
  // them. A polygon is data: only an explicit site:inside predicate constrains placement.
  for (const zone of sketch.zones ?? []) {
    const key = "zone." + zone.id;
    if (Object.hasOwn(shapes, key)) throw RangeError("Duplicate zone name");
    shapes[key] = siteVectorShape(zone, step);
  }
  // Keep the geometry reference live. A later edit can move the outline
  // without deleting hand-painted exceptions or freezing old cell indices.
  if (
    sketch.zoneFields &&
    (!sketch.zoneFields.length || sketch.zoneFields.length > 16 * siteLayers.length)
  )
    throw RangeError("Invalid regional field count");
  for (const [i, rule] of (sketch.zoneFields ?? []).entries()) {
    const target = "zone." + rule.zone;
    if (!Object.hasOwn(shapes, target) || !siteLayers.includes(rule.layer))
      throw RangeError("A local field requires an existing region and a known channel");
    constraints.push(
      author.require(
        "stratum." + String(i),
        "strata:field",
        author.shape(target),
        rule.layer,
        rule.value,
      ),
    );
  }
  for (const course of sketch.courses ?? []) {
    const key = "course." + course.id;
    if (Object.hasOwn(shapes, key)) throw RangeError("Duplicate course name");
    // The site specialist traverses cell boundaries from the first to the last station.
    // Do not flatten this to anonymous samples: editing a bend must retain the path.
    shapes[key] = siteVectorShape(course, step);
    constraints.push(author.require(key, "site:course", author.shape(key), course.layer));
  }
  if (sketch.samples.some((sample) => !siteLayers.includes(sample.layer)))
    throw RangeError("Unknown paint layer");
  for (const layer of siteLayers) {
    const samples = sketch.samples
      .filter((s) => s.layer === layer)
      .map((s) => [...s.at, s.value] as const);
    if (!samples.length) continue;
    shapes[layer] = {
      kind: "field",
      channel: "site:paint." + layer,
      unit: "1",
      origin: [0, 0],
      cellSize: step,
      samples,
      interpolation: "cellConstant",
      bounds: [0, 0, size, size],
    };
    constraints.push(author.require("field." + layer, "site:paint", author.shape(layer)));
  }
  for (const [i, l] of (sketch.limits ?? []).entries())
    constraints.push(author.require("limit." + String(i), "site:limit", l.form, l.max));
  for (const [index, f] of (sketch.features ?? []).entries()) {
    const id = "feature." + String(index);
    constraints.push(author.require(id, "site:feature", f.id, f.kind));
    if (f.crossing && (!f.zones?.length || f.kind !== "river"))
      throw RangeError("A bridge requires a named river and at least one region");
    for (const [i, zone] of (f.zones ?? []).entries()) {
      const op =
        f.kind !== "river"
          ? "district:contains"
          : f.crossing
            ? "district:cross"
            : "district:through";
      constraints.push(
        author.require(id + ".zone." + String(i), op, f.id, author.shape("zone." + zone)),
      );
    }
    if (f.area !== undefined)
      constraints.push(author.require(id + ".area", "site:area", f.id, f.area));
    if (f.near)
      constraints.push(
        author.require(id + ".near", "site:featureNear", f.id, f.near.feature, f.near.distance),
      );
  }
  if (Object.hasOwn(sketch, "crossings"))
    throw RangeError("Supply deck zones, not a projected crossing mask");
  const decks = new Set<string>();
  if (sketch.decks && (!sketch.decks.length || sketch.decks.length > 16))
    throw RangeError("Expected between one and sixteen independent decks");
  for (const [index, deck] of (sketch.decks ?? []).entries()) {
    if (
      !deck.zones.length ||
      decks.has(deck.id) ||
      sketch.features?.some((f) => f.id === deck.id) ||
      !sketch.features?.some((f) => f.id === deck.river && f.kind === "river")
    )
      throw RangeError("Each deck needs a distinct name, a declared river and a region");
    decks.add(deck.id);
    for (const [i, zone] of deck.zones.entries()) {
      const shape = "zone." + zone;
      if (!Object.hasOwn(shapes, shape)) throw RangeError("Unknown crossing region");
      constraints.push(
        author.require(
          "reach." + String(index) + "." + String(i),
          "reach:cross",
          deck.id,
          deck.river,
          author.shape(shape),
        ),
      );
    }
  }
  for (const [index, item] of items.entries()) {
    const role = author.ref(item.id),
      suffix = String(index);
    if (item.amount)
      constraints.push(author.require("count." + suffix, "site:count", role, ...item.amount));
    if (item.coverage)
      constraints.push(
        author.require("coverage." + suffix, "site:coverage", role, ...item.coverage),
      );
    if (item.density)
      constraints.push(author.require("density." + suffix, "site:density", role, ...item.density));
    for (const [i, member] of (item.include ?? []).entries())
      constraints.push(
        author.require(
          "include." + suffix + "." + String(i),
          "site:include",
          role,
          author.ref(member),
        ),
      );
    for (const [i, l] of (item.terrain ?? []).entries()) {
      const op = l.kind === "near" ? "site:by" : l.kind === "apart" ? "site:away" : "site:within";
      constraints.push(
        author.require(
          "coverage." + suffix + "." + String(i),
          op,
          role,
          l.feature,
          ...(l.kind === "inside" ? [] : [l.distance]),
        ),
      );
    }
    for (const [i, use] of (item.uses ?? []).entries()) {
      // Keep existing semantic hashes for the historical short names. An external operation
      // is already qualified and cannot be embedded literally in a command-local ID.
      const external = use.includes(":");
      constraints.push(
        author.require(
          "use." + suffix + "." + (external ? String(i) : use),
          external ? use : "site:use." + use,
          role,
        ),
      );
    }
    if (item.pin) {
      const key = "pin" + suffix;
      shapes[key] = {
        kind: "point",
        position: [(item.pin[0] + 0.5) * step, 0, (item.pin[1] + 0.5) * step],
      };
      constraints.push(author.require(key, "site:at", role, author.shape(key)));
    }
    if (item.facing !== undefined)
      constraints.push(author.require("facing" + suffix, siteFacingOperation, role, item.facing));
    for (const [i, zone] of (item.zones ?? []).entries())
      constraints.push(
        author.require(
          "inside." + suffix + "." + String(i),
          "site:inside",
          role,
          author.shape("zone." + zone),
        ),
      );
    if (item.region) {
      const key = "area" + suffix,
        [x, z, right, bottom] = item.region;
      shapes[key] = {
        kind: "volume",
        min: [x * step, -64, z * step],
        max: [(right + 1) * step, 256, (bottom + 1) * step],
      };
      constraints.push(author.require(key, "site:inside", role, author.shape(key)));
    }
    if (item.floors !== undefined)
      constraints.push(author.require("floors" + suffix, "site:floors", role, item.floors));
    if (item.style)
      constraints.push(
        author.require(
          "style" + suffix,
          "site:finish",
          role,
          item.style.period,
          item.style.richness,
          item.style.hue,
        ),
      );
  }
  for (const [index, link] of sketch.links.entries()) {
    if (link.terminals !== undefined) {
      if (
        link.kind !== "connect" ||
        link.distance !== 1 ||
        link.from === link.to ||
        link.via !== undefined ||
        link.along !== undefined ||
        !namedPair(link.terminals)
      )
        throw RangeError("Select two named terminals on a plain road");
      constraints.push(
        author.require(
          "link" + String(index),
          portalOperation,
          author.ref(link.from),
          author.ref(link.to),
          ...link.terminals,
        ),
      );
      continue;
    }
    if (link.via !== undefined) {
      if (
        link.kind !== "connect" ||
        link.distance !== 1 ||
        link.from === link.to ||
        (!decks.has(link.via) &&
          !sketch.features?.some((f) => f.id === link.via && f.kind === "river" && f.crossing))
      )
        throw RangeError("A crossing route needs two roles and a declared regional bridge");
      constraints.push(
        author.require(
          "link" + String(index),
          decks.has(link.via) ? "reach:via" : "traverse:via",
          author.ref(link.from),
          author.ref(link.to),
          link.via,
        ),
      );
      continue;
    }
    constraints.push(
      author.require(
        "link" + String(index),
        link.kind === "servedBy" ? supportRelation : "site:" + link.kind,
        author.ref(link.from),
        author.ref(link.to),
        ...(link.kind === "servedBy" ? [] : [link.distance]),
      ),
    );
  }
  // A hard journey augments its paired link; it never replaces it. A
  // course painted without this explicit request keeps the legacy meaning.
  const journey = sketchPassage(sketch);
  if (journey)
    constraints.push(
      author.require(
        "journey",
        "promenade:along",
        author.ref(journey.from),
        author.ref(journey.to),
        author.shape("course." + journey.course),
        journey.first,
        journey.last,
      ),
    );
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId: "site:generate",
    seed: head.seed,
    context: siteContext,
    scope: {
      frame: siteFrame,
      unit: "m",
      ...regionalDraft(size, step, sketch.frontages ?? [], shapes, constraints),
    },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: items.map(({ id, form }) => ({ id, type: siteType(form), reuse: "new" })),
    shapes,
    constraints,
  };
}
export {
  basinSitePack,
  habitatSitePack,
  headwaterSitePack,
  riparianSitePack,
  evergreenSitePack,
  foothillSitePack,
  highlandSitePack,
  subalpineSitePack,
  cascadeSitePack,
  plumeSitePack,
  contourSitePack,
  seatedSitePack,
  hillsideSitePack,
  shoulderSitePack,
  runnelSitePack,
  beddedSitePack,
  rootedSitePack,
  shoreSitePack,
  bendSitePack,
  screenedBankSitePack,
  thicketSitePack,
  valleySitePack,
} from "./habitat";
export {
  avenueSitePack,
  urbanBlocksSitePack,
  parcelInfillSitePack,
  streetSectionSitePack,
  streetRibbonSitePack,
  streetFrontSitePack,
  streetLaneSitePack,
  streetJunctionSitePack,
  collectorBankSitePack,
  urbanGradeSitePack,
  urbanSeamSitePack,
  urbanLateralSitePack,
  urbanPairSitePack,
  urbanRimSitePack,
  urbanAxisSitePack,
  urbanWalkSitePack,
  urbanContinuitySitePack,
  urbanSupportSitePack,
  urbanLeadSitePack,
  urbanCapacitySitePack,
  urbanSpacingSitePack,
  urbanWallShareSitePack,
  urbanBearingSitePack,
  urbanGapSitePack,
  urbanLinkSitePack,
  urbanContactSitePack,
  urbanFootprintSitePack,
  blockStreetSitePack,
  connectorSitePack,
  densePageAuthorSitePack,
  densePageSitePack,
  feederSitePack,
  mixedFrontageSitePack,
  regionalSitePack,
} from "./regional";
export { tributarySitePack, type TributaryGrant } from "./tributary";
// Worker readers need the exact stock registration, not the World writer.
export { layeredRoadSitePack } from "./roads";
