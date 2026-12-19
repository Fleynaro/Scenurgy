import { russianStreets } from "@scenurgy/streetscape-pack/russian";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { buildHallApron } from "@scenurgy/settlement-pack/entry-apron";
import civic from "@scenurgy/public-space-pack/gallery";
import rural from "@scenurgy/rural-stock-pack/gallery";
import street from "@scenurgy/streetscape-pack/gallery";
import transit from "@scenurgy/transit-fixtures-pack/gallery";
import service from "@scenurgy/utilities-pack/gallery";
import { dice } from "../core/geometry";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { assetResult, rejection } from "./assets";
import { streetFinish } from "./streetside";

/**
 * @param card - A registered physical component with its own complete schema.
 * @param r - Scoped stock request. @returns One complete set of native dials.
 *
 * A seeded recipe supplies a mutually compatible starting shape (e.g. railing
 * span and picket pitch); context is projected onto independent controls.
 * Do not invent a "gothic" parameter on a drain grate or a stateful fixture.
 */
function fixtureValues(card: GalleryBuilder, r: ResolveRequest): Values {
  const key = card.id;
  // Public-space layout uses the neutral construction baseline, never an
  // independently chosen showcase variant (quay, ruin, orbital terminal...).
  const regional =
    r.streetside && r.streetDistrict && r.context?.region === "russia"
      ? russianStreets({
          region: "russia",
          era: r.context.era ?? "modern",
          districtId: r.streetDistrict,
          seed: r.seed,
          role: r.streetside === "avenue" ? "arterial" : r.streetside === "junction" ? "junction" : "local",
          ...(r.streetCrossingMirror && { walkDirection: "mirrored" as const }),
        }, { classId: r.classId, ...(r.params && { params: r.params }) }).params
      : undefined;
  // Courtyard lights reuse all of the native street-light controls. The
  // application type selects the night circuit, never a second mesher.
  const site = r.classId === "entry-path-light"
    ? { ...r, classId: "street-light", streetside: "square" as const }
    : r;
  const profile = { ...streetFinish(site), ...regional };
  // Show cast panels and factory portals in Models, but never roll them
  // into ordinary garden, civic or medieval fences. A factory explicitly
  // configures its surveyed span and cast stock instead.
  const presets = key === "fence"
    ? card.presets.filter(({ values }) =>
        values.panelPattern === "standard" && values.gatewayMode === "none")
    : card.presets;
  const initial = Object.keys(profile).length
    ? presets[0]
    : presets[Math.floor(dice(r.seed, key + ":profile") * presets.length)];
  if (!initial) throw Error("No compatible stock recipe");
  const c = r.context ?? {};
  const cost = c.cost ?? 0.24 + 0.55 * dice(r.seed, key + ":craft"),
    royal = c.royal ?? 0,
    gothic = c.gothic ?? 0,
    tech = c.scifi ?? (c.era === "scifi" ? 0.86 : 0);
  const style: Record<string, number> = {
    polish: 0.12 + 0.53 * cost + 0.22 * royal,
    gloss: 0.16 + 0.5 * cost + 0.25 * tech,
    wear: 0.06 + (1 - cost) * 0.36,
    pointed: 0.12 + 0.79 * gothic,
    arch: 0.15 + 0.42 * royal + 0.27 * gothic,
    emission: 0.3 + 0.45 * tech + 0.2 * cost,
  };
  const values = {
    ...initial.values,
    lod: (["near", "mid", "far"] as const)[r.lod],
  };
  for (const field of card.fields) {
    if (field.kind !== "range") continue;
    const x = field.key === "seed" ? dice(r.seed, key + ":detail") : style[field.key];
    if (x === undefined || (field.key !== "seed" && (field.min !== 0 || field.max !== 1))) continue;
    const n = Math.floor((field.max - field.min) / field.step + 1e-6);
    Object.assign(values, {
      [field.key]: Number((field.min + Math.round(x * n) * field.step).toFixed(8)),
    });
  }
  return checkedGalleryValues(card, { ...values, ...profile, ...r.params });
}

/** @param namespace - Producer namespace. @param cards - Native ground fixtures.
 * @returns Registration-only adapters. Reusing stock does not invoke another layout. */
function register(namespace: string, cards: readonly GalleryBuilder[]): Provider[] {
  return cards.map((card) => {
    const id = namespace + "." + card.id;
    const period: Values | undefined =
      id === "rural-stock.draw-well"
        ? { stock: "wood", cover: "tile" }
        : id === "rural-stock.stock-trough"
          ? { basin: "stone", base: "stone", plumbing: false, plug: false, lip: false }
          : undefined;
    return {
      id,
      ...(period && { eras: ["medieval"] }),
      classes: card.id === "waiting-seats" ? ["bench", card.id]
        : card.id === "street-light" ? [card.id, "entry-path-light"] : [card.id],
      async build(r) {
        let values: Values;
        try {
          if (period && r.strictEra === "medieval") {
            // Keep a hard conflict visible instead of snapping the Director's
            // metal tank or inlet to the period-friendly baseline.
            const p: Values = { ...period, ...r.params };
            if (
              p.stock === "metal" ||
              p.cover === "metal" ||
              p.basin === "metal" ||
              p.base === "metal" ||
              p.plumbing ||
              p.plug ||
              p.lip
            )
              return rejection(r, "conflict", id + ": incompatible medieval fittings.");
            values = fixtureValues(card, { ...r, params: p });
          } else values = fixtureValues(card, r);
        } catch (error) {
          return rejection(
            r,
            "unsupported",
            id + ": " + (error instanceof Error ? error.message : "invalid controls"),
          );
        }
        const model = await card.build(values);
        // The extra dormant controls must not change normal fence packets
        // or their signed stock estimates. Active cast stock keeps its full recipe.
        const projected = card.id === "fence" && values.panelPattern === "standard" &&
            values.gatewayMode === "none"
          ? Object.fromEntries(Object.entries(values).filter(([k]) =>
                !(k.startsWith("panel") ||
                  k === "reverseRelief" || k === "concrete" || k.startsWith("gateway"))))
          : values;
        return assetResult(r, id, projected, model.meshes, 0, undefined, card.contact);
      },
    };
  });
}

/** Build a single accessible landing from the existing two-metre settlement
 * slab and a bevelled low marker at the back edge. Never request a hall plan.
 * Its y=0 corresponds to the underside. The top is 125 mm above the datum. */
const landing: Provider = {
  id: "settlement.entry-apron",
  classes: ["entry-apron"],
  build: (r) => Promise.resolve(apron(r)),
};

/** @param r - Admitted stock request. @returns One checked, worker-local representation. */
function apron(r: ResolveRequest) {
  if (Object.keys(r.params ?? {}).length)
    return rejection(r, "unsupported", "Landing dimensions are fixed by the settlement apron");
  const slab = buildHallApron({
    frame: parseDurableId("vector.apron", "/frame"),
    westMm: 1000,
    centerZmm: 0,
    floorMm: 125,
  }).geometry;
  const part = parseLocalId("nosing", "/nosing");
  const trim = makeBeveledBox({
    id: part,
    slot: part,
    size: [0.06, 0.008, 2.9],
    radius: 0.004,
    steps: 3 - r.lod,
    pose: { position: [-0.96, 0.129, 0], rotation: [0, 0, 0, 1] },
    materialScale: 1,
  });
  const meshes = [slab, trim].map((b, i) => ({
    part: b.id,
    material: i ? "nosing" : "stone",
    stock: i ? ("metal" as const) : ("stone" as const),
    positions: b.positions,
    normals: b.normals,
    indices: b.indices,
    surfaces: b.surfaces.map((s) => ({ ...s, part: b.id })),
    color: i ? ([0.31, 0.29, 0.24] as const) : ([0.57, 0.54, 0.5] as const),
    roughness: i ? 0.41 : 0.84,
    metallic: i ? 0.74 : 0,
  }));
  return assetResult(r, "settlement.entry-apron", {}, meshes, -Math.PI / 2);
}

export const furnishingProviders: readonly Provider[] = [
  ...register("streetscape", street),
  ...register("public-space", civic),
  ...register("rural-stock", rural),
  ...register("utilities", service),
  ...register("transit-fixtures", transit),
  landing,
];
