import {
  type AttachmentPort,
  type AssetConstruction,
  type AssetPart,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { CutList } from "../../shared/stock";
import {
  bridgeFittingType,
  substances,
  symbol,
  type Finish,
  type Role,
  type BridgeFittingKind,
} from "./identity";

/** Building-local dimensions use metres. X is the row, Y up, Z the
 * observer side of a screen or the look direction of a seated occupant. */
const here = (s: string) => parseLocalId(s, "/bridgeFit");
const identity: LocalPose["rotation"] = [0, 0, 0, 1];
const origin: Vec3 = [0, 0, 0];
/** @param kind - The rail attaches to the deck, the pendant to a ceiling.
 * @returns A central seat: −Y for floor sockets, or +Y from
 * rotating the +Z mating normal about X by -90° for an overhead flange. */
export function bridgeFittingMount(kind: BridgeFittingKind): AttachmentPort {
  const overhead = kind === "bridge-pendant";
  return {
    part: here(kind),
    id: here(overhead ? "ceiling" : "deck"),
    contract: symbol(overhead ? "ceilingMount" : "deckMount"),
    required: true,
    tolerance: 0.001,
    version: 1,
    pose: {
      position: origin,
      rotation: [overhead ? -Math.SQRT1_2 : Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    },
  };
}
/** Profiles are normalized separately along the three physical spans. This
 * preserves the same semantic hierarchy when only one dimension changes. */
export class BridgeStock extends CutList<BridgeFittingKind, Role, Finish> {
  private readonly groups = new Map<string, AssetPart>();
  private readonly joints: AttachmentPort[] = [];
  constructor(
    kind: BridgeFittingKind,
    private readonly dimensions: Vec3,
    private readonly scale: number,
  ) {
    super(kind, dimensions, {
      type: bridgeFittingType,
      symbol,
      mount: bridgeFittingMount,
      substances,
    });
  }
  /** @param key - Stable dotted occurrence prefix. @param role - Assembly
   * type; it does not pretend to own a hittable surface. @param at - Central
   * datum expressed as fractions of width/height/depth. */
  group(key: string, role: Role, at: Vec3) {
    const id = here(this.kind + "." + key);
    const [w, h, d] = this.dimensions;
    this.groups.set(id, {
      id,
      type: symbol("part." + role),
      parent: here(this.kind),
      pose: { position: [w * at[0], h * at[1], d * at[2]], rotation: identity },
    });
  }
  /** @param side - Negative left or positive right. @param slope - End mitre
   * in radians. Here x = side·width/2 + z·tan(slope). Its normal is
   * side·(cos(slope),0,-sin(slope)); yaw from +Z follows directly. */
  end(side: -1 | 1, slope: number) {
    const [width, height] = this.dimensions;
    const yaw = (side * Math.PI) / 2 + slope;
    this.joints.push({
      id: here(side < 0 ? "left" : "right"),
      part: here(this.kind),
      contract: symbol("railJoint"),
      version: 1,
      required: false,
      tolerance: 0.001,
      pose: {
        position: [(side * width) / 2, height * 0.7, 0],
        rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
      },
    });
  }
  /** @returns A hierarchy whose local offsets reconstruct the original
   * measured centres. The ceiling load uses the flange's +Y mating basis.
   * Physical contact and port addresses are independent of render detail. */
  override describe(): AssetConstruction {
    const raw = super.describe();
    const parts = [
      ...raw.parts.slice(0, 1),
      ...this.groups.values(),
      ...raw.parts.slice(1).map((part) => {
        const group = this.groups.get(part.id.slice(0, part.id.lastIndexOf(".")));
        if (!group) return part;
        const [x, y, z] = part.pose.position,
          [a, b, c] = group.pose.position;
        return {
          ...part,
          parent: group.id,
          pose: { ...part.pose, position: [x - a, y - b, z - c] as Vec3 },
        };
      }),
    ];
    const supports = raw.supports.map((s) => ({
      ...s,
      loadNewtons: s.loadNewtons * this.scale ** 3,
      pose: { ...s.pose, rotation: bridgeFittingMount(this.kind).pose.rotation },
    }));
    const attachments = [...raw.attachments, ...this.joints];
    const ports = [...attachments, ...supports].map((s) => s.id);
    return { ...raw, parts, supports, attachments, lods: raw.lods.map((l) => ({ ...l, ports })) };
  }
}
