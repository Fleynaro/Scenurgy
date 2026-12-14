import { sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction, LocalPose, PreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalHash, freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { coverForms, coverParts } from "./parts";
import type { CoverForm, CoverShell } from "./parts";
import { coverRadius } from "./geometry";

export const coverVersion = "nature:ground-cover/v1";
const local = (name: string) => parseLocalId(name, "/cover/slot");
const symbol = (name: string) => parseSymbol("nature:" + name, "/cover/type");
const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param kind - Semantic part class. @returns Real material, then distinct
 * visual treatment. A spent flower is not the green tubular stem below it. */
function material(kind: CoverShell["kind"]) {
  switch (kind) {
    case "Crown":
      return ["root", "rootBark"] as const;
    case "Blade":
      return ["foliage", "blade"] as const;
    case "Culm":
      return ["stalk", "greenStem"] as const;
    case "Spike":
      return ["seed", "spikelet"] as const;
    case "Stem":
      return ["wood", "bark"] as const;
    case "Sprig":
      return ["foliage", "leaves"] as const;
    case "Shoot":
      return ["foliage", "newGrowth"] as const;
    case "Boulder":
      return ["stone", "weatheredRock"] as const;
    case "Flake":
      return ["stone", "splitRock"] as const;
  }
}

/** @param form - One ground-cover family. @returns Immutable SDK schedule.
 * Exact byte costs follow from each ring's shared vertices plus two poles,
 * 40 bytes per XYZ / normal / linear RGBA tuple and three 16-bit indices
 * per triangle. Tier omission never creates optical hits for missing parts.
 * The single anchor describes placement alone, not a mechanical support. */
function construction(form: CoverForm): AssetConstruction {
  const reference = coverParts(form, 0),
    base = reference[0];
  if (!base) throw Error("Empty cover");
  const root = local("root");
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    // All ellipsoids and bending blades use stock metres. Rooting and
    // the tallest rush spike both fit this closed local envelope.
    bounds: { min: [-coverRadius, -0.25, -coverRadius], max: [coverRadius, 1.11, coverRadius] },
    parts: reference.map(({ key, kind, parent }) => ({
      id: local(key),
      type: symbol(kind),
      pose,
      ...(parent && { parent: local(parent) }),
    })),
    slots: reference.map(({ key, kind }) => {
      const [substance, appearance] = material(kind);
      const id = local(key);
      return {
        id,
        part: id,
        substance: symbol(substance),
        appearance: symbol(appearance),
        optical: { kind: "opaque" as const },
      };
    }),
    attachments: [
      {
        id: root,
        part: local(base.key),
        contract: symbol("coverOrigin"),
        version: 1,
        required: true,
        pose,
        tolerance: 0.001,
      },
    ],
    supports: [],
    colliders: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("visualOnly") },
    lods: ([0, 1, 2] as const).map((level) => {
      const parts = coverParts(form, level);
      const vertices = parts.reduce((n, p) => n + p.rays * p.rings + 2, 0);
      const maxTriangles = 2 * (vertices - 2 * parts.length);
      return {
        level,
        ports: [root],
        exactParts: parts.map((p) => local(p.key)),
        maxTriangles,
        maxBytes: vertices * 40 + maxTriangles * 6,
        // Every shell connects inside the local envelope. The longest
        // distance to another root-adjacent point bounds coarse deviation.
        deviation: level === 0 ? 0 : 1.56,
      };
    }),
  };
}

/** @param form - Stock class, not an arbitrary part ID. @param catalog -
 * Parent's exact installation. @returns Cosmetic, directly buildable
 * recipe. No cell coordinates or player state enter the reusable stock. */
export async function prepareCover(form: CoverForm, catalog: string): Promise<PreparedAsset> {
  if (!coverForms.includes(form)) throw Error("Unknown ground cover");
  const recipe = await sealAssetRecipe({
    provider: symbol("groundStock"),
    catalog,
    recipeVersion: 1,
    form,
    packageDigest: await canonicalHash([coverVersion, coverForms, coverRadius]),
    dependencyFingerprint: await canonicalHash([coverVersion, form, catalog]),
    construction: construction(form),
  });
  return freezeData(validatePreparedAsset(recipe));
}
