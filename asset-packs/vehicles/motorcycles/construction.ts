import type {
  AssetConstruction,
  AttachmentPort,
  SupportPort,
  ColliderRecipe,
  LocalPose,
  AssetPart,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Bike } from "./assembly";
import { slot, type V } from "../fabrication/panels";
import { finishID, substance, transmission } from "./materials";
import { key } from "./parameters";

/** @param level - Requested detail. @returns Upper bound before caller
 * caps. The panel writer also checks actual byte cost before allocation. */
export const triangleLimit = (level: number) =>
  level === 0 ? 125000 : level === 1 ? 67000 : 33000;
/** @param path - Owner-relative feature address. @returns Stable checked local ID. */
const id = (path: string) => parseLocalId("bike." + path, "/motorcycles/parts");
/** @param t - Complete plan for the requested vehicle.
 * @returns Independent, structured-clone-safe construction. Surface and
 * contact identity come from the actual fabrication ledger; no mesh-index
 * convention is exposed to the picker. Supports never follow visual LOD. */
export function inventory(t: Bike): AssetConstruction {
  const { d, p } = t,
    k = p.scale;
  const scale = (v: V): V => [v[0] * k, v[1] * k, v[2] * k];
  const origin: V = [0, 0, 0];
  /** @param at - Unscaled datum. @param parent - Origin of its parent frame.
   * @returns Parent-space transform. Every local axis is parallel to the
   * asset axes; angled stock already has the correct endpoints in the mesh. */
  const pose = (at: V, parent: V = origin): LocalPose => ({
    position: scale([at[0] - parent[0], at[1] - parent[1], at[2] - parent[2]]),
    rotation: [0, 0, 0, 1],
  });
  const root = parseLocalId("bike", ""),
    parts: AssetPart[] = [{ id: root, type: key("Motorcycle"), pose: pose(origin) }];
  const datums = new Map(t.parts.map((part) => [part.id, part.at]));
  const datum = (name: string): V => {
    const value = datums.get(name);
    if (!value) throw Error("Orphan motorcycle part: " + name);
    return value;
  };
  const slots: SurfaceSlot[] = [],
    colliders: ColliderRecipe[] = [],
    attachments: AttachmentPort[] = [],
    supports: SupportPort[] = [];
  for (const f of t.parts) {
    const dot = f.id.lastIndexOf("."),
      parent = f.id.slice(0, dot),
      owner = id(f.id);
    parts.push({
      id: owner,
      type: key(f.type),
      parent: dot < 0 ? root : id(parent),
      pose: pose(f.at, dot < 0 ? origin : datum(parent)),
    });
    for (const paint of f.paints)
      slots.push({
        id: slot(owner, paint),
        part: owner,
        substance: key(substance[paint]),
        appearance: finishID(paint),
        optical:
          paint === "glass"
            ? { kind: "transmissive", transmittance: transmission(p) }
            : { kind: "opaque" },
      });
  }
  for (const c of t.proxies)
    colliders.push({
      id: id(c.id + ".proxy"),
      part: id(c.id),
      pose: pose(c.at, datum(c.id)),
      response: "solid",
      shape: { kind: "box", size: scale(c.size) },
    });
  for (const a of t.sockets)
    attachments.push({
      id: id(a.id + ".socket"),
      part: id(a.id),
      pose: pose(a.at, datum(a.id)),
      contract: key(a.role),
      version: 1,
      required: true,
      tolerance: 0.001,
    });
  // 1.8 kN is a placement allowance per tyre, not a mass simulation.
  // Scale it with patch area; millimetre tolerance accommodates Float32.
  for (const wheel of [d.front, d.rear, d.third])
    if (wheel)
      supports.push({
        id: id(wheel.id + ".road"),
        part: id(wheel.id + ".tyre"),
        contract: key("roadContact"),
        pose: pose([0, -wheel.r, 0]),
        version: 1,
        required: true,
        tolerance: 0.001,
        mode: "requiresSupport",
        loadNewtons: 1800 * k * k,
      });
  const ports = [...supports, ...attachments].map((x) => x.id);
  // Covers the maximum swept handlebar, backrest, fairing and side pod
  // without allocating a mesh during prepare. Collider boxes stay tighter.
  const half = d.pitch / 2,
    third = d.third?.at[0] ?? 0;
  // 820 mm covers maximum half-grip, stalk and mirror. The extra 71
  // mm beyond a luggage case includes lid, latch and modelling tolerance.
  // The rear reserve includes the optional carrier and its trunk, while
  // the vertical reserve includes the tallest raised bars and mirrors.
  const extent = Math.max(0.82, d.luggage + p.caseWidth + 0.071, d.pipe + 0.12);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    parts,
    slots,
    supports,
    attachments,
    colliders,
    bounds: {
      min: scale([Math.min(-extent, third - 0.32), 0, -half - 1.02]),
      max: scale([
        Math.max(extent, third + 0.32),
        Math.max(d.crown + 1.04, d.tailTop + 0.56),
        half + 0.72,
      ]),
    },
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: key("rigidAssembly") },
    // A completely unwelded triangle stores three position/normal
    // vectors (3 × 24 bytes) plus three Uint32 indices (12 bytes).
    // Thus 84 bytes per triangle bounds the transferable mesh payload;
    // slot metadata is measured and reported separately in the guide.
    lods: [0, 1, 2].map((level) => ({
      level,
      ports,
      exactParts: t.parts.filter((part) => part.last >= level).map((part) => id(part.id)),
      deviation: k * (level === 0 ? 0 : level === 1 ? 0.046 : 0.24),
      maxTriangles: triangleLimit(level),
      maxBytes: 84 * triangleLimit(level),
    })),
  };
}
