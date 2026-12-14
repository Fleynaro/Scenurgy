import type { AssetBounds, GalleryMesh, GalleryModel, LocalPose } from "@scenurgy/asset-sdk";
import {
  mountMechanismControl,
  validateMechanismManifest,
  type MechanismControl,
} from "@scenurgy/asset-sdk/mechanisms";
import type { Socket } from "@scenurgy/levels-pack";
import { fixed, LevelAssembly, scopedLevelId, type LevelOccurrence } from "../../shared/assembly";
import { parkedBounds } from "../main-hangar-scene/placement";
import { buildTransferCorridor, continueTransfer } from "../transfer-corridors";
import type { readShipControls } from "./controls";
import { shipLayoutReason } from "./identity";
import { assertClearance, attestShipJoints, type Connection } from "./joints";
import { placeSocket, type Door } from "./frames";

/** The Models host admits 64 MiB and 4096 draws. Charge **intact** batches,
 * including vertex colours and unique texture storage, before any survey. */
export const shipLayoutBudget = {
  maxTriangles: 900_000,
  maxBytes: 64 * 1024 ** 2,
  maxDraws: 2400,
  maxRecords: 160_000,
};
const path = "/invisible-hand/ship-layout";
type Complete = LevelOccurrence & { readonly complete: readonly GalleryMesh[] };
type Mask = boolean | Pick<GalleryMesh, "surfaces" | "indices">;

/** @param id - Stable installation scope. @param source - Authentic survey
 * and intact streams of one child module. Reuse the child's own index mask
 * on the moved vertices. Owner-specific cropping stays inside the provider;
 * the ship must never infer a ceiling from a colour or triangle height. */
function surveyMask(id: string, source: Complete): Mask[] {
  const preview = new Map(source.meshes.map((m) => [m.positions, m]));
  return source.complete.map((draw) => {
    const selected = preview.get(draw.positions);
    if (!selected) return false;
    if (selected === draw) return true;
    if (!selected.surfaces?.length) throw RangeError("Unbound cutaway: " + id);
    return {
      indices: selected.indices,
      surfaces: selected.surfaces.map((s) => ({
        ...s,
        part: scopedLevelId(id, s.part, path),
        slot: scopedLevelId(id, s.slot, path),
      })),
    };
  });
}

/** Per-build rigid placement writer. No provider, renderer or World state
 * is shared between assemblies. Greedy installation order never displaces
 * an earlier room: an invalid final seam fails the whole preview. */
export class DeckAssembly {
  readonly connections: Connection[] = [];
  private readonly masks: Mask[] = [];
  private readonly controls: MechanismControl[] = [];
  private readonly bounds = new Map<string, AssetBounds>();
  private readonly stock = new LevelAssembly({
    label: "Invisible Hand",
    path,
    budget: shipLayoutBudget,
    accuracy: "conservative",
    fixedReason: shipLayoutReason,
  });
  constructor(readonly c: ReturnType<typeof readShipControls>) {}

  /** @returns A projector for this occurrence’s native local door sockets. */
  install(
    id: string,
    source: Complete,
    pose: LocalPose = fixed,
    controls?: readonly MechanismControl[],
  ) {
    if (id.includes(".")) throw RangeError("Expected atomic ship occurrence ID");
    this.bounds.set(id, parkedBounds(source.construction.bounds, pose));
    this.stock.append(id, pose, { ...source, meshes: source.complete });
    if (this.c.cutaway) this.masks.push(...surveyMask(id, source));
    // Use the deck's *same* rigid placement and semantic IDs as the draws.
    // Installed sibling modules can have the same child IDs without collisions.
    for (const control of controls ?? [])
      this.controls.push(
        mountMechanismControl(control, {
          pose,
          path: [id],
          part: (local) => scopedLevelId(id, local, path),
        }),
      );
    return (socket: Socket): Door => ({ owner: id, socket: placeSocket(socket, pose) });
  }

  /** @param from - Previously installed room or continued sweep.
   * @param length - Arc length, metres. @param turn - Signed degrees.
   * @param target - Only its finished cross-section; never rescale the room.
   * @returns An outlet for either a mounted destination or an extension. */
  async passage(id: string, from: Door, length: number, turn = 0, target = from.socket) {
    const { pitch, wear, light, cutaway, lod } = this.c;
    const span = await buildTransferCorridor(
      lod,
      {
        length,
        turn,
        pitch,
        wear,
        light,
        cutaway,
        endWidth: target.width,
        endHeight: target.height,
        endProfile: target.profile,
      },
      from.socket,
    );
    this.install(id, { ...span, complete: span.intact });
    const { run, exit } = span;
    this.connections.push({ door: from, via: id, run, end: 0 });
    return {
      exit,
      next: { owner: id, socket: continueTransfer(exit) },
      join: (door: Door) => {
        this.connections.push({ door, via: id, run, end: 1 });
      },
    };
  }

  /** @returns Full optical/contact truth, an optional display-only view and
   * a one-to-one accounting of every published Levels aperture on the ship. */
  finish() {
    const full = this.stock.finish(this.c.lod, false);
    const joins = attestShipJoints(full, this.connections);
    assertClearance(this.bounds, joins);
    const meshes = this.c.cutaway
      ? full.complete.flatMap((m, i) => {
          const mask = this.masks[i];
          return mask === true ? [m] : mask ? [{ ...m, ...mask }] : [];
        })
      : full.complete;
    let mechanisms: GalleryModel["mechanisms"];
    if (this.controls.length) {
      mechanisms = { schemaVersion: 1, controls: this.controls };
      const owners = new Set(
        meshes.flatMap((draw) => draw.surfaces?.map(({ part }) => part) ?? [draw.part]),
      );
      validateMechanismManifest(mechanisms, owners);
    }
    return { ...full, meshes, joins, ...(mechanisms && { mechanisms }) };
  }
}
