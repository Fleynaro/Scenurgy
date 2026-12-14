import type { AssetRecipeRecord, GalleryValues } from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import dresser from "../storage/dresser";
import filingCabinet from "../storage/filing-cabinet";
import nightstand from "../storage/nightstand";
import wardrobe from "../storage/wardrobe";
import sideboard from "../storage/sideboard";
import linenChest from "../storage/linen-chest";
import bookcase from "../storage/bookcase";
import chinaCabinet from "../storage/china-cabinet";
import consoleTable from "../tables/console";
import writingDesk from "../tables/writing-desk";
import dressingTable from "../tables/dressing-table";
import kitchenIsland from "../fittings/kitchen-island";
import chevalMirror from "../fittings/cheval-mirror";
import draftingTable from "../tables/drafting-table";
import footstool from "../seating/footstool";
import taskChair from "../seating/task-chair";
import servingTrolley from "../fittings/serving-trolley";
import roomDivider from "../fittings/room-divider";
import rolltop from "../tables/rolltop";
import rockingChair from "../seating/rocking-chair";
import rockingCradle from "../lounge/rocking-cradle";
import leafTable from "../tables/leaf-table";
import { key } from "../catalog/stock";
import { furnitureWorldFields } from "./fields";

// These are explicit provider links; discovering an editable Gallery card
// or naming a provider in a request never installs a World capability.
type Joinery = Pick<
  typeof dresser,
  "id" | "symbols" | "interactionProfile" | "prepareInteraction" | "buildInteraction"
> & { readonly interactionParameters: (input: unknown) => GalleryValues };

const dresserRuntime = {
  namespace: "furniture",
  version: "2.0.0",
  schemaVersion: 1,
  dependencies: [],
  symbols: [
    ...dresser.symbols,
    {
      kind: "value" as const,
      id: key("runtimeDresser"),
      label: "Interactive native drawer bank, hard boxes on the loaded structural leaves",
    },
  ],
} as const;

async function install(
  item: Joinery,
  manifest: {
    readonly namespace: string;
    readonly version: string;
    readonly symbols: readonly SymbolDefinition[];
  },
) {
  const packageDigest = await canonicalHash(manifest);
  const manifestBytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest: packageDigest }],
    { read: (pin) => Promise.resolve(pin.digest === packageDigest ? manifestBytes : undefined) },
  );
  const pin = { catalog: metadata.lock, packageDigest };
  const interaction = {
    ...pin,
    provider: key("make." + item.id),
    recipeVersion: 2,
    read: (recipe: AssetRecipeRecord) => item.interactionProfile(pin, recipe),
  } as const;
  return Object.freeze({
    metadata,
    interaction,
    parameterize: item.interactionParameters,
    prepare: (edits: GalleryValues, dependencyFingerprint: string, signal: AbortSignal) =>
      item.prepareInteraction(pin, edits, dependencyFingerprint, signal),
    build: (recipe: AssetRecipeRecord, signal: AbortSignal) =>
      item.buildInteraction(pin, recipe, signal),
  });
}
let installed: ReturnType<typeof install> | undefined;

/** Opt-in native edition. Never change the original materialization manifest,
 * signed Site stock, render-only Gallery catalog, or static furniture v1. */
export function installFurnitureInteractions() {
  return (installed ??= install(dresser, dresserRuntime));
}

// The immutable v2.1 manifest predates the multi-provider editor. Its original
// labels, versions and symbols participate in saved digests, not presentation.
function edition(
  item: Joinery,
  retained?: {
    readonly version: string;
    readonly symbols: readonly SymbolDefinition[];
    readonly label: string;
  },
) {
  const info = furnitureWorldFields.find(({ id }) => id === item.id);
  if (!info) throw Error("Missing authored World fields for " + item.id);
  const stem = item.id
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
  const rules = Object.freeze({
    setting: key(item.id + "Scenario"),
    operation: key("matches" + stem + "Joinery"),
  });
  const manifest = {
    namespace: "furniture",
    schemaVersion: 1,
    dependencies: [],
    version: retained?.version ?? "2.2.0-" + item.id,
    symbols: [
      ...(retained?.symbols ?? [
        ...item.symbols,
        {
          kind: "value" as const,
          id: key("runtime" + stem),
          label: "Independent structural joinery with rigid contact boxes",
        },
      ]),
      {
        kind: "setting" as const,
        id: rules.setting,
        label: retained?.label ?? "Standalone interactive " + info.label,
      },
      {
        kind: "operation" as const,
        id: rules.operation,
        label: "The case is built to the complete admitted joinery parameters",
        signature: {
          args: [{ kind: "entity" as const }, { kind: "text" as const }],
          result: { kind: "boolean" as const },
        },
      },
    ],
  };
  let scenario: ReturnType<typeof install> | undefined;
  return Object.freeze({
    ...info,
    rules,
    stem,
    installation: () => (scenario ??= install(item, manifest)),
  });
}

const original = edition(dresser, {
  version: "2.1.0",
  symbols: dresserRuntime.symbols,
  label: "Dedicated drawer interaction scenario",
});
export const dresserScenarioRules = original.rules;
export const dresserWorldInstallation = original.installation;

/** Adding eligible joinery installs an isolated pin without changing any other
 * receiver's lock. No caller-provided executable code or pack id is resolved. */
export const furnitureWorldEditions = Object.freeze([
  original,
  ...[
    filingCabinet,
    nightstand,
    wardrobe,
    sideboard,
    linenChest,
    bookcase,
    chinaCabinet,
    consoleTable,
    writingDesk,
    dressingTable,
    kitchenIsland,
    chevalMirror,
    draftingTable,
    footstool,
    taskChair,
    servingTrolley,
    roomDivider,
    rolltop,
    rockingChair,
    rockingCradle,
    leafTable,
  ].map((item) => edition(item)),
] as const);
