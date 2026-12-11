import {
  canonicalHash,
  canonicalJson,
  freezeData,
  GenerationGateway,
  loadCatalog,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type { GenerationAuthority, GenerationDraft, PackPin } from "@scenurgy/contracts";
import {
  floorPolicy as p,
  floorRules,
  interiorManifest,
  layoutSymbols,
} from "@scenurgy/interior-pack";
import type { WorldGenesis } from "@scenurgy/world";

/** One finite flat-floor observation shared by public generation and independent readback. */
export const support = freezeData({
  frame: parseDurableId("layout:floor", ""),
  min: [-4, -4],
  max: [4, 4],
  height: 0,
} as const);
export const floorContext = freezeData({
  setting: p.setting,
  continuity: parseDurableId("layout:local", ""),
});
export const roomScope = freezeData({
  frame: support.frame,
  min: [-4, 0, -4],
  max: [4, 3, 4],
} as const);
export const capacity = 8;

/** @param head - Independently selected writer and lock. @returns Host-owned admission envelope. */
export function floorAuthority(head: WorldGenesis): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: floorContext,
    scope: roomScope,
    allowPartial: false,
    // Local requirements may narrow fresh stock. They cannot authorize any World writes.
    allowLocalRules: true,
    replaceableEffects: [{ rule: p.useRule, effect: "orientation" }],
  };
}

/** @param manifest - Trusted installed data. @returns Exact bytes and the digest to send to a worker. */
async function entry(manifest: {
  readonly namespace: string;
  readonly version: string;
  readonly schemaVersion: number;
  readonly dependencies: readonly PackPin[];
  readonly symbols: readonly unknown[];
}) {
  const pin: PackPin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  return { text: canonicalJson(manifest), pin };
}

/** @returns Only the authenticated, versioned data used by this finite installation. */
async function install() {
  const objects = await entry(interiorManifest);
  const policyPin = await canonicalHash([p, floorRules, roomScope, capacity]);
  const layout = await entry({
    schemaVersion: 1,
    namespace: "layout",
    // Pin executable rule data without inventing a new discoverable symbol per version.
    version: "1.0.0-" + policyPin,
    dependencies: [objects.pin],
    symbols: layoutSymbols,
  });
  const manifests = freezeData([objects, layout]);
  const metadata = await loadCatalog(
    manifests.map((m) => m.pin),
    {
      read: (pin) => {
        const source = manifests.find((m) => m.pin.digest === pin.digest);
        return Promise.resolve(source && new TextEncoder().encode(source.text));
      },
    },
  );
  return { metadata, manifests, pin: objects.pin };
}
let installed: ReturnType<typeof install> | undefined;
/** @returns Shared installation with immutable manifest bytes. No writer or viewer is initialized. */
export const installedFurnishing = () => (installed ??= install());

/** @param head - Independent root address. @returns Public command envelope for this installation. */
export function emptyFloorDraft(head: WorldGenesis): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId: "layout:generate",
    seed: head.seed,
    context: floorContext,
    scope: { ...roomScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [],
    constraints: [],
  };
}

/** Compile ordinary pack data against formal roles, never against a player's role names.
 * @param head - Host-selected World with the installed metadata. @returns Trusted rule projection. */
export async function floorPrograms(head: WorldGenesis) {
  const { metadata } = await installedFurnishing();
  const auth = floorAuthority(head);
  const admitted = await new GenerationGateway(metadata, auth).admitDraft({
    ...emptyFloorDraft(head),
    entities: [{ id: "station", type: p.station, reuse: "new" }],
    rules: floorRules,
  });
  if (admitted.kind !== "Admitted") throw Error("Missing floor rule IR");
  return {
    catalog: metadata.lock,
    complete: true,
    programRoles: admitted.ir.entities,
    programs: admitted.ir.rules.map((rule) => ({
      ...rule,
      id: rule.id.replace(/^local:/u, "layout:"),
    })),
    defaultAssumption: { rule: p.useRule, effect: "orientation" },
    relationTriggers: [{ rule: p.useRule, effect: parseLocalId("access", "") }],
  };
}
