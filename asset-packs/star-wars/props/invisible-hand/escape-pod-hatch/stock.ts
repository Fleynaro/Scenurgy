import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { CutList } from "../../shared/stock";
import { arc } from "../../shared/profiles";
import { type Finish, type PodKind, type Role, podType, substances, symbol } from "./identity";
const id = (name: string) => parseLocalId(name, "/escapePod");
const unit = [0, 0, 0, 1] as const;
const mating = [0, 1, 0, 0] as const;
/** Local +Z faces the corridor. Use exactly the same centre for eye rays,
 * sockets, and the sample points the corridor uses to cut its wall. */
export function podMount(kind: PodKind): AttachmentPort {
  const hatch = kind === "escape-pod-hatch";
  return {
    id: id(hatch ? "wall" : "capsule"),
    part: id(kind),
    contract: symbol(hatch ? "wallMount" : "capsuleMount"),
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose: { position: [0, 0, 0], rotation: hatch ? mating : unit },
  };
}

/** Back face of the door cassette measured from the gallery wall plane. */
export const cabinZ = -0.3;

export class PodStock extends CutList<PodKind, Role, Finish> {
  private readonly bodies: Exclude<ColliderRecipe, { response: "none" }>[] = [];
  private readonly sockets: AttachmentPort[] = [];
  constructor(kind: PodKind) {
    super(kind, [1, 1, 1], { symbol, substances, mount: podMount, type: podType });
  }
  /** Endpoints are specified in the root datum. At describe time resolve the
   * actual measured origin of their owning part, not a guessed ring centre. */
  socket(
    name: string,
    owner: string,
    at: Vec3,
    rotation: LocalPose["rotation"],
    contract: string,
    required: boolean,
  ) {
    this.sockets.push({
      id: id(name),
      part: id(this.kind + "." + owner),
      contract: symbol(contract),
      version: 1,
      pose: { position: at, rotation },
      tolerance: 0.0001,
      required,
    });
  }
  /** Keep collision IDs independent of detail, material and optional trim. */
  box(
    owner: string,
    index: number,
    position: Vec3,
    size: Vec3,
    rotation: LocalPose["rotation"] = unit,
  ) {
    this.bodies.push({
      id: id(this.kind + "." + owner + ".cell" + String(index)),
      part: id(this.kind + "." + owner),
      pose: { position, rotation },
      shape: { kind: "box", size },
      response: "solid",
    });
  }
  /** A filled cylinder, or an AABB around one, would defeat the port. These
   * short tangent boxes hug the circle instead. Inner faces ride the near
   * polygon apothem; adjacent spans meet without a radial collision gap. */
  tube(
    owner: string,
    role: Role,
    finish: Finish,
    inner: number,
    outer: number,
    lo: number,
    hi: number,
  ) {
    this.add(
      owner,
      role,
      finish,
      arc("front", [0, 0], [outer, outer], [0, 2 * Math.PI], inner / outer, lo, hi, 80),
    );
    const count = 24,
      half = Math.PI / count,
      r = inner * Math.cos(half);
    for (let i = 0; i < count; i++) {
      const theta = (2 * i + 1) * half,
        mid = (r + outer) * 0.5;
      this.box(
        owner,
        i,
        [mid * Math.cos(theta), mid * Math.sin(theta), (lo + hi) * 0.5],
        [outer - r, 2 * outer * Math.tan(half), hi - lo],
        [0, 0, Math.sin(theta / 2), Math.cos(theta / 2)],
      );
    }
  }
  override describe(): AssetConstruction {
    const base = super.describe();
    const centres = new Map(base.parts.map((p) => [p.id, p.pose.position]));
    function local<T extends Pick<AttachmentPort, "part" | "pose">>(item: T) {
      const centre = centres.get(item.part);
      if (!centre) throw Error("Missing pod owner " + item.part);
      const [x, y, z] = item.pose.position;
      const position: Vec3 = [x - centre[0], y - centre[1], z - centre[2]];
      return { ...item, pose: { ...item.pose, position } };
    }
    // The part and socket records from CutList are initially in root metres.
    // Name a material boundary by its owning assembly rather than by draw order:
    // a moving score line is a child of its leaf, a lamp of its pressure shell.
    const parts = base.parts.map((part) => {
      if (!part.parent) return part;
      const key = part.id.slice(this.kind.length + 1);
      const [family] = key.split(".");
      let parent: string | undefined;
      if (key.endsWith(".joint")) parent = key.slice(0, -6);
      else if (family === "rim" || family === "sill" || family === "shoe" || family === "clevis")
        parent = family;
      else if (family === "cabin") parent = "cabin.shell";
      else if (family === "top" || family === "bottom") parent = family + ".keeper";
      else if (key.startsWith("strap")) parent = "shoe";
      else if (key === "marker") parent = "marker.rail";
      if (!parent || parent === key) return part;
      const owner = id(this.kind + "." + parent),
        centre = centres.get(owner);
      if (!centre) throw Error("Missing assembly " + owner);
      const [x, y, z] = part.pose.position;
      const position: Vec3 = [x - centre[0], y - centre[1], z - centre[2]];
      return { ...part, parent: owner, pose: { ...part.pose, position } };
    });
    const attachments = [...base.attachments, ...this.sockets.map(local)];
    return {
      ...base,
      parts,
      attachments,
      colliders: [...base.colliders, ...this.bodies.map(local)],
      lods: base.lods.map((l) => ({ ...l, ports: attachments.map((p) => p.id) })),
    };
  }
}
