import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { canonicalHash, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { LocalId } from "@scenurgy/contracts";
import type { WorldJournal } from "@scenurgy/world";
import { address, buildModule, fingerprint } from "../shell/assembly";
import { levelsWorldForCatalog } from "./catalog";
import { restoreLevels } from "./recovery";

/** A deliberately bounded reference projection, not a whole-world sensor. */
const maxMembers = 16;
const maxTriangles = 50_000;

function bytes(array: Float32Array | Uint16Array | Uint32Array): Promise<string> {
  if (!(array.buffer instanceof ArrayBuffer)) throw new RangeError("Shared optical buffer");
  return fingerprint(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
}

interface IndexedSurfaceSource {
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly surfaces?: readonly GeometryBatch["surfaces"][number][];
}

function opticalFingerprint(draw: IndexedSurfaceSource) {
  return Promise.all([bytes(draw.positions), bytes(draw.indices), canonicalHash(draw.surfaces)]);
}

/** Obtain exact optical geometry for named live members of an interactive
 * Levels binding. The cold reader rechecks the original assembly/materialization
 * and the interaction suffix. Per-member meshes are then checked to have the
 * same indexed faces and slot/part ownership as that verified World output.
 *
 * The result does not claim coverage for omitted rooms or external objects.
 * The receiving sensor must certify complete cells separately. Glass slots
 * remain unknown to the thin-sheet reference tracer until explicitly proved. */
export async function restoreLevelsOpticalMembers(
  journal: WorldJournal,
  demand: readonly LocalId[],
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const ids = new Set(demand);
  if (ids.size !== demand.length || !ids.size || ids.size > maxMembers)
    throw new RangeError("Invalid Levels optical member scope");

  if ((await levelsWorldForCatalog(head.catalog))?.kind !== "interactive") return;
  const verified = await restoreLevels(journal, signal);
  if (!verified || journal.head() !== head || journal.read() !== view) return;
  const asset = view.asset(verified.owner);
  if (!asset || asset.recipe.digest !== verified.recipeDigest) return;

  const measured = verified.measurements.filter(({ id }) => ids.has(id));
  if (
    measured.length !== ids.size ||
    measured.reduce((n, { triangles }) => n + triangles, 0) > maxTriangles
  )
    return;

  const original = new Map<string, IndexedSurfaceSource[]>();
  for (const draw of verified.model.meshes) {
    if (!ids.has(parseLocalId(draw.part, "/levels/optics/module"))) continue;
    const rows = original.get(draw.part) ?? [];
    rows.push(draw);
    original.set(draw.part, rows);
  }

  const controls = new Map(
    verified.model.mechanisms?.controls.map((control) => [mechanismAddressKey(control), control]),
  );
  const instances = [];
  for (const member of [...verified.plan.rooms, ...verified.plan.links]) {
    const key = parseLocalId(address(member), "/levels/optics/module");
    if (!ids.has(key)) continue;
    signal.throwIfAborted();
    const retained = original.get(key);
    const exact = await buildModule(member, verified.plan.seed, 0, signal, true);
    if (!retained || retained.length !== exact.mesh.length) return;
    for (const [index, draw] of exact.mesh.entries()) {
      const saved = retained[index];
      if (!saved || !draw.surfaces || !saved.surfaces) return;
      const [source, recovered] = await Promise.all([
        opticalFingerprint(saved),
        opticalFingerprint(draw),
      ]);
      if (source.some((value, i) => recovered[i] !== value)) return;
    }
    const geometry: GeometryBatch[] = exact.mesh.map((draw, index) => {
      if (!draw.normals || !draw.surfaces) throw TypeError("Missing exact optical surface");
      return {
        id: parseLocalId(`optics.${String(index)}`, ""),
        positions: draw.positions,
        normals: draw.normals,
        indices: draw.indices,
        surfaces: draw.surfaces,
        mapping: { kind: "triplanar", metresPerUnit: 1 },
      };
    });
    if (exact.mechanism) {
      // Addresses are not rewritten to the optical member IDs. Both the
      // render and the journal retain the same real child occurrence path.
      const match = controls.get(mechanismAddressKey(exact.mechanism));
      if (!match || (await canonicalHash(match)) !== (await canonicalHash(exact.mechanism))) return;
    }
    instances.push({
      id: parseDurableId(verified.owner + ":" + key, "/levels/optics/instance"),
      member: key,
      owner: verified.owner,
      pose: asset.pose,
      prepared: exact.recipe,
      built: { schemaVersion: 1 as const, recipe: exact.recipe.digest, level: 0, geometry },
      thinSheets: [] as readonly LocalId[],
      ...(exact.mechanism && {
        mechanisms: { schemaVersion: 1 as const, controls: [exact.mechanism] },
      }),
    });
  }
  signal.throwIfAborted();
  if (journal.head() !== head || journal.read() !== view) return;
  return {
    world: head.world,
    timeline: head.timeline,
    revision: head.revision,
    frame: verified.frame,
    recipeDigest: verified.recipeDigest,
    witness: verified.witness,
    instances,
  };
}
