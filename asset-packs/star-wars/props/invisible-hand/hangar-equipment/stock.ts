import {
  applyPose,
  composePoses,
  type AssetBounds,
  type AssetConstruction,
  type AssetPart,
  type AttachmentPort,
  type ColliderRecipe,
  type LocalPose,
  type SupportPort,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { CutList } from "../../shared/stock";
import {
  type EquipmentKind,
  type Role,
  type Finish,
  equipmentType,
  substances,
  symbol,
} from "./identity";

/** Uniform normalization retains authored angles during scale changes. */
const local = (s: string) => parseLocalId(s, "/handling");
const zero: Vec3 = [0, 0, 0];
const unit: LocalPose["rotation"] = [0, 0, 0, 1];
const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const pitch = (angle: number): LocalPose["rotation"] => [
  Math.sin(angle / 2),
  0,
  0,
  Math.cos(angle / 2),
];
export const swivel = (angle: number): LocalPose["rotation"] => [
  0,
  Math.sin(angle / 2),
  0,
  Math.cos(angle / 2),
];

/** Ceiling flange normal is +Y, opposite the rail's -Y. A wall plate grows
 * along +Z, hence its contact face looks along -Z. For a deck item the
 * existing Hand furniture contract uses aligned station frames instead. */
export function equipmentMount(kind: EquipmentKind): AttachmentPort {
  const deck = kind === "utility-cylinder" || kind === "ground-arm",
    wall = kind === "wall-tanks";
  const name = deck ? "hand.deckMount" : wall ? "main.wall-seat" : "main.crane-seat";
  return {
    id: local(deck ? "deck" : wall ? "wall" : "ceiling"),
    part: local(kind),
    contract: parseSymbol("star-wars:" + name, "/handling"),
    version: 1,
    required: true,
    tolerance: deck ? 0.001 : 0.0001,
    pose: {
      position: zero,
      rotation: deck ? unit : wall ? [0, 1, 0, 0] : [-Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    },
  };
}

/** Additional source-frame records. The shared writer centres each leaf
 * after measuring its actual profile; convert these records to part-local
 * poses only once that measured centre is available. */
interface Interface {
  readonly name: string;
  readonly owner: string;
  readonly at: Vec3;
  readonly rotation: LocalPose["rotation"];
}
interface Proxy {
  readonly owner: string;
  readonly at: Vec3;
  readonly size: Vec3;
  readonly rotation: LocalPose["rotation"];
}

/** Each instance is a short-lived recipe draft, never a mutable singleton.
 * Reuse the public pack stock pass for all counted faces, semantic slots
 * and transfers. Keep directional proxies separate from optical geometry. */
export class EquipmentStock extends CutList<EquipmentKind, Role, Finish> {
  private readonly groups = new Map<string, AssetPart>();
  private readonly interfaces: Interface[] = [];
  private readonly proxies: Proxy[] = [];
  private readonly hangers: { name: string; at: Vec3; kg: number }[] = [];
  constructor(
    kind: EquipmentKind,
    private readonly scale: number,
  ) {
    super(kind, [scale, scale, scale], {
      type: equipmentType,
      symbol,
      substances,
      mount: equipmentMount,
    });
  }
  /** Convert a drawing-space length or point, never a quaternion. */
  private metres([x, y, z]: Vec3): Vec3 {
    return [this.scale * x, this.scale * y, this.scale * z];
  }
  /** Give repeated occurrences their own parent. A child starts with
   * "name." and is subsequently recentered relative to the declared datum. */
  group(name: string, role: Role, at: Vec3) {
    const id = local(this.kind + "." + name);
    this.groups.set(id, {
      id,
      parent: local(this.kind),
      type: symbol("part." + role),
      pose: { position: this.metres(at), rotation: unit },
    });
  }
  /** OBB around a particular stock part. Angled booms and the two fingers
   * must not be replaced with a single solid box across their opening. */
  box(owner: string, at: Vec3, size: Vec3, rotation: LocalPose["rotation"] = unit) {
    this.proxies.push({ owner, at: this.metres(at), size: this.metres(size), rotation });
  }
  /** Attachment at a serving face; decorative details are never sockets. */
  socket(name: string, owner: string, at: Vec3, rotation: LocalPose["rotation"]) {
    this.interfaces.push({ name, owner, at: this.metres(at), rotation });
  }
  /** Load witness for a wall or ceiling boundary, in contrast to the floor
   * contact supported directly by the common CutList. Masses are nominal
   * modelling inputs, not engineering ratings. */
  hanger(name: string, at: Vec3, kg: number) {
    this.hangers.push({ name, at: this.metres(at), kg });
  }
  override describe(): AssetConstruction {
    const base = super.describe();
    const frames = new Map(base.parts.map((p) => [p.id, p.pose.position]));
    const relative = (owner: string, at: Vec3, rotation: LocalPose["rotation"]) => {
      const part = local(this.kind + "." + owner),
        centre = frames.get(part);
      if (!centre) throw Error("Missing physical equipment part: " + part);
      return { part, pose: { position: subtract(at, centre), rotation } };
    };
    const parts: AssetPart[] = [
      ...base.parts.slice(0, 1),
      ...this.groups.values(),
      ...base.parts.slice(1).map((p) => {
        const group = this.groups.get(p.id.slice(0, p.id.lastIndexOf(".")));
        return group
          ? {
              ...p,
              parent: group.id,
              pose: { ...p.pose, position: subtract(p.pose.position, group.pose.position) },
            }
          : p;
      }),
    ];
    const mount = equipmentMount(this.kind);
    const attachments = [
      mount,
      ...this.interfaces.map(
        (b): AttachmentPort => ({
          ...relative(b.owner, b.at, b.rotation),
          id: local(b.name),
          contract: symbol("toolFace"),
          version: 1,
          tolerance: 0.0001,
          required: true,
        }),
      ),
    ];
    const supports: SupportPort[] = [
      ...base.supports,
      ...this.hangers.map(
        ({ name, at, kg }): SupportPort => ({
          ...mount,
          ...relative(name, at, mount.pose.rotation),
          id: local(name + ".load"),
          mode: "requiresSupport",
          loadNewtons: kg * 9.81,
        }),
      ),
    ].map((p) => ({ ...p, loadNewtons: p.loadNewtons * this.scale ** 3 }));
    // A local ordinal only varies along the same cable. Removing a neighbouring
    // strand or switching a fork must not renumber other collider identities.
    const segments = new Map<string, number>();
    const segment = (owner: string) => {
      const n = segments.get(owner) ?? 0;
      segments.set(owner, n + 1);
      return local(this.kind + "." + owner + ".body" + String(n));
    };
    const colliders = [
      ...base.colliders,
      ...this.proxies.map(
        ({ owner, at, size, rotation }): ColliderRecipe => ({
          ...relative(owner, at, rotation),
          id: segment(owner),
          response: "solid",
          shape: { kind: "box", size },
        }),
      ),
    ];
    const ports = [...attachments, ...supports].map((p) => p.id);
    const { min, max } = base.bounds,
      extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    return {
      ...base,
      parts,
      attachments,
      supports,
      colliders,
      lods: base.lods.map((l) => ({
        ...l,
        ports,
        deviation: extent * ([0, 0.06, 0.18][l.level] ?? 0),
      })),
    };
  }
}

/** Project the *same* oriented boxes used by the SDK into assembly-space
 * collision triangles. Walkable voids and inter-drum gaps must survive
 * insertion into a room. No visual triangles participate in this path. */
export function compound(c: AssetConstruction, pose: LocalPose): Float32Array {
  const frames = new Map<string, LocalPose>(),
    index = new Map(c.parts.map((p) => [p.id, p]));
  const frame = (id: AssetPart["id"]): LocalPose => {
    const seen = frames.get(id);
    if (seen) return seen;
    const p = index.get(id);
    if (!p) throw Error("Missing equipment envelope owner");
    const value = composePoses(p.parent ? frame(p.parent) : pose, p.pose);
    frames.set(id, value);
    return value;
  };
  const result = new Float32Array(108 * c.colliders.length);
  let cursor = 0;
  for (const body of c.colliders) {
    if (body.response !== "solid" || body.shape.kind !== "box")
      throw Error("Unsupported handling contact");
    const t = composePoses(frame(body.part), body.pose),
      [w, h, d] = body.shape.size;
    // Corner bits are signs along local x, y, z. Rotate all eight once;
    // proper rotations preserve the outward winding on every side.
    const pt = Array.from({ length: 8 }, (_, i) =>
      applyPose([(i & 1 ? 0.5 : -0.5) * w, (i & 2 ? 0.5 : -0.5) * h, (i & 4 ? 0.5 : -0.5) * d], t),
    );
    for (const quad of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
      [0, 1, 5, 4],
      [2, 6, 7, 3],
    ] as const)
      for (const j of [0, 1, 2, 0, 2, 3] as const) {
        const point = pt[quad[j]];
        if (!point) throw Error("Invalid equipment corner");
        result.set(point, cursor);
        cursor += 3;
      }
  }
  return result;
}

/** Transform a source reservation, not an LOD-dependent mesh extent. */
export function orientBounds(bounds: AssetBounds, pose: LocalPose): AssetBounds {
  const { min, max } = bounds;
  const vertices = Array.from({ length: 8 }, (_, i) =>
    applyPose([i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]], pose),
  );
  const axis = (op: typeof Math.min, k: 0 | 1 | 2) => op(...vertices.map((p) => p[k]));
  return {
    min: [axis(Math.min, 0), axis(Math.min, 1), axis(Math.min, 2)],
    max: [axis(Math.max, 0), axis(Math.max, 1), axis(Math.max, 2)],
  };
}

/** Refit a local or mounted appliance from fully resolved runtime poses.
 * @param source - Unchanged contact soup from build/placeHangarEquipment,
 * one 36-vertex block per oriented box, in construction collider order.
 * @param poses - Model-space deltas after parent composition. A host may
 * pass the complete room's sample, but never the local deltas twice.
 * @param prefix - Same occurrence prefix as the surface owner, including
 * its final dot. Omit for a standalone assembly.
 * @param target - Optional scratch buffer, never a view of the bind pose.
 * @returns Refitted soup. The caller updates its own spatial index. */
export function poseEquipmentContacts(
  source: { readonly construction: AssetConstruction; readonly contact: Float32Array },
  poses: readonly {
    readonly part: string;
    readonly translation: Vec3;
    readonly rotation: LocalPose["rotation"];
  }[],
  prefix = "",
  target = new Float32Array(source.contact.length),
) {
  const { construction, contact } = source;
  if (
    target.buffer === contact.buffer ||
    target.length !== contact.length ||
    contact.length !== construction.colliders.length * 108
  )
    throw RangeError("Use a separate matching equipment contact buffer");
  target.set(contact);
  const deltas = new Map(poses.map((delta) => [delta.part, delta]));
  for (const [index, body] of construction.colliders.entries()) {
    const delta = deltas.get(prefix + body.part);
    if (!delta) continue;
    const frame = { position: delta.translation, rotation: delta.rotation };
    for (let at = index * 108; at < (index + 1) * 108; at += 3)
      target.set(
        applyPose([Number(contact[at]), Number(contact[at + 1]), Number(contact[at + 2])], frame),
        at,
      );
  }
  return target;
}
