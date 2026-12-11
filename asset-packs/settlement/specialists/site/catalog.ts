import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
} from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  GenerationAuthority,
  GenerationDraft,
  ShapeDraft,
} from "@scenurgy/contracts";
import {
  siteLayers,
  sitePedestrian,
  siteNeed,
  siteRules,
  siteStock,
  siteUses,
  siteUsage,
  usePorts,
  siteSymbols,
  siteType,
  supportRelation,
} from "@scenurgy/settlement-pack";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import type { WorldGenesis } from "@scenurgy/world";

export const siteContext = freezeData({
  setting: "site:setting",
  continuity: parseDurableId("site:local", ""),
});
export const siteFrame = parseDurableId("site:ground", "");
/** Tie the installation to its actual policy and stock, including non-symbol envelope data.
 * @returns A package read back through normal digest and catalog validation. */
async function install() {
  const namespace = "site",
    version =
      "1.4.0-" +
      (await canonicalHash({
        rules: siteRules,
        stock: siteStock,
        uses: siteUses,
        ports: usePorts,
        pedestrian: sitePedestrian,
        construction: 4,
      }));
  const manifest = { namespace, version, schemaVersion: 1, dependencies: [], symbols: siteSymbols };
  const pin = { namespace, version, digest: await canonicalHash(manifest) };
  const metadata = await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(manifest))),
  });
  return { metadata, pin, usage: siteUsage };
}
let edition: ReturnType<typeof install> | undefined;
/** @returns The one trusted installation across form, reviewed text, JSON, examples and restore. */
export function installedSite() {
  return (edition ??= install());
}
/** @param head - Host-selected root. @returns Maximum admitted region, in metres. */
export function siteAuthority(head: WorldGenesis): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: siteContext,
    scope: { frame: siteFrame, min: [0, -64, 0], max: [480, 256, 480] },
    allowPartial: false,
    allowLocalRules: true,
  };
}
/** @param head - Independent root.
 * @param sketch - Editor data. Pixel centres specify pins, cell edges delimit inclusive regions.
 * @returns An editable public command, still requiring normal admission and constructive search. */
export function siteDraft(head: WorldGenesis, sketch: SiteSketch): GenerationDraft {
  const { size, cellSize: step, style, items } = sketch,
    width = size * step;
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
    if (f.area !== undefined)
      constraints.push(author.require(id + ".area", "site:area", f.id, f.area));
    if (f.near)
      constraints.push(
        author.require(id + ".near", "site:featureNear", f.id, f.near.feature, f.near.distance),
      );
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
    for (const goal of item.uses ?? [])
      constraints.push(author.require("use." + suffix + "." + goal, "site:use." + goal, role));
    if (item.pin) {
      const key = "pin" + suffix;
      shapes[key] = {
        kind: "point",
        position: [(item.pin[0] + 0.5) * step, 0, (item.pin[1] + 0.5) * step],
      };
      constraints.push(author.require(key, "site:at", role, author.shape(key)));
    }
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
  for (const [index, link] of sketch.links.entries())
    constraints.push(
      author.require(
        "link" + String(index),
        link.kind === "servedBy" ? supportRelation : "site:" + link.kind,
        author.ref(link.from),
        author.ref(link.to),
        ...(link.kind === "servedBy" ? [] : [link.distance]),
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
    scope: { frame: siteFrame, unit: "m", min: [0, -64, 0], max: [width, 256, width] },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: items.map(({ id, form }) => ({ id, type: siteType(form), reuse: "new" })),
    shapes,
    constraints,
  };
}
