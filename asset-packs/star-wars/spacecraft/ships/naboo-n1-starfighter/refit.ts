import {
  linkAssetProvider,
  type AssetConstruction,
  type AttachmentPort,
  type BuildRequest,
  type BuiltAsset,
  type ColliderRecipe,
  type LocalPose,
  type PreparedAsset,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3, type PackPin } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { decodeExterior, prepareExterior, type ExteriorRecipe } from "../../shared/exterior";
import { Metal, add, mul, sub } from "../../shared/sheet-metal";
import { construction } from "./construction";
import { nabooN1Provider } from "./identity";
import { lofts } from "./geometry";
import {
  decodeN1Refit,
  exterior,
  n1RefitDesign,
  roleKey,
  surfaceKey,
  type Coat,
  type Refit,
  type RefitParams,
} from "./refit-controls";
import { drawing, retainedSkins, refitFrame, signs } from "./refit-layout";

const local = (s: string) => parseLocalId(s, "");
const identity: LocalPose["rotation"] = [0, 0, 0, 1];
// 16-bit indices plus at most three independent XYZ+normal records per
// triangle. The shared, fluted silver loft has fewer than 1.5 vertices
// per triangle and its extra RGBA therefore fits the very same ceiling.
const limits = [22400, 11800, 5600].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
/** @param p - Airframe at nominal, unscaled drawing dimensions. @returns
 * A static, opt-in edition. The six historical hangar craft retain their
 * original v1 recipe, dependency digest, scope and projected surfaces. */
export function n1RefitConstruction(p: Refit): AssetConstruction {
  const f = refitFrame(p),
    { scale: k, seat, eye, floor, half, aft, fore, hinge, rear, sill, width } = f,
    retained = construction(exterior(p)),
    skins = retainedSkins(p),
    old = new Set(skins.map((s) => s.name)),
    parts = drawing(p, skins),
    origins = new Map(parts.map((part) => [part.name, part.centre]));
  const relative = (at: Vec3, owner?: string): Vec3 => {
    if (!owner || old.has(owner)) return mul(at, k);
    const ref = origins.get(owner);
    if (!ref) throw Error("Missing N-1 parent " + owner);
    return mul(sub(at, ref), k);
  };
  const attachments = [...retained.attachments];
  const port = (id: string, part: string, at: Vec3, contract: AttachmentPort["contract"]) =>
    attachments.push({
      id: local(id),
      part: local(part),
      contract,
      version: 1,
      required: true,
      tolerance: 0.001,
      pose: { position: relative(at, part), rotation: identity },
    });
  if (p.interior) {
    port("seat", "pilot", seat, starKey("n1.pilot"));
    port("eye", "pilot", eye, starKey("n1.eye"));
  }
  port("astromech", "socket", floor, starKey("hand.deckMount"));
  // A single former fuselage proxy would completely seal both openings.
  // Split into shoulders, sills and floors; do not report a roof over the
  // open station. Use a separate tilted roof patch as the lid rises.
  const colliders = retained.colliders.filter((c) => old.has(c.part) && c.part !== "tail");
  const box = (part: string, suffix: string, at: Vec3, size: Vec3, angle = 0) => {
    const proxy: ColliderRecipe = {
      id: local(part + "." + suffix),
      part: local(part),
      response: "solid",
      pose: {
        position: relative(at, part),
        rotation: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)],
      },
      shape: { kind: "box", size: mul(size, k) },
    };
    colliders.push(proxy);
  };
  box("tail", "taper", [0, 1.054, -3.775], [(0.23 * p.tailGauge) / 100, 0.23, 3.45]);
  box("hull", "aft", [0, 1.008, (aft - 2.05) / 2], [0.66, 0.65, aft + 2.05]);
  box("socket", "plate", add(floor, [0, -0.103, 0]), [2 * half, 0.206, fore - aft]);
  box("hull", "partition", [0, 1.04, (fore + rear) / 2], [0.97, 0.89, rear - fore]);
  box("tub", "bed", [0, 0.553, (hinge + rear) / 2], [1.2, 0.746, hinge - rear]);
  box("hull", "front", [0, 0.765, (hinge + 2.53) / 2], [1.4, 1.24, 2.53 - hinge]);
  for (const side of signs) {
    const key = side < 0 ? "port" : "starboard";
    box("socket", key, [side * (half + 0.073), 1.096, floor[2]], [0.146, 0.92, fore - aft]);
    box(
      "tub",
      key,
      [side * (width + 0.076), 1.193, (hinge + rear) / 2],
      [0.152, 0.593, hinge - rear],
    );
  }
  if (p.interior) {
    box("pilot", "pad", add(seat, [0, -0.066, 0]), [0.415, 0.132, 0.425]);
    box("panel", "face", [0, 1.342, 0.648], [1.68 * width, 0.309, 0.116]);
  }
  box("canopy", "arch", f.move([0, sill + 0.936 * f.rise, -0.042]), [width, 0.032, 0.56], f.angle);
  const maximum = Math.max(
    f.lip[1] + 0.138,
    ...f.bubble.map((r) => f.move([0, sill + r.h, r.z])[1] + 0.023),
  );
  return {
    ...retained,
    bounds: {
      min: retained.bounds.min,
      max: [retained.bounds.max[0], maximum * k, retained.bounds.max[2]],
    },
    parts: [
      ...parts.map((o) => ({
        id: local(o.name),
        type: roleKey(o.role),
        pose: { position: relative(o.centre, o.parent), rotation: identity },
        ...(o.parent ? { parent: local(o.parent) } : {}),
      })),
      ...retained.parts.filter((part) => old.has(part.id)),
    ],
    slots: [
      ...parts.map((o): AssetConstruction["slots"][number] => ({
        id: local(o.name + "." + o.coat),
        part: local(o.name),
        appearance: surfaceKey(o.coat),
        substance: starKey(
          o.coat === "seat"
            ? "hand.vinyl"
            : ["drive", "visor", "display"].includes(o.coat)
              ? "lens"
              : "alloy",
        ),
        optical:
          o.coat === "visor"
            ? { kind: "transmissive", transmittance: 1 - p.opacity / 100 }
            : { kind: "opaque" },
      })),
      ...retained.slots
        .filter((s) => old.has(s.part))
        .map((slot) => ({
          ...slot,
          appearance: slot.part.endsWith(".finial") ? surfaceKey("paint") : slot.appearance,
        })),
    ],
    attachments,
    colliders,
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: k * (level === 0 ? 0 : level === 1 ? 0.075 : 0.182),
      ports: attachments.map((a) => a.id),
      exactParts: [
        ...parts.filter((o) => o.through >= level).map((o) => local(o.name)),
        ...skins.filter((s) => level <= (s.last ?? 2)).map((s) => local(s.name)),
      ],
    })),
  };
}
const edition = {
  provider: nabooN1Provider,
  design: n1RefitDesign,
  path: "/nabooN1/refit",
  decode: decodeN1Refit,
  construction: n1RefitConstruction,
  limits,
  // Four bounded loft passes (paint, silver, bronze and recess) plus one
  // two-pass sheet writer. Do not charge per switch, rivet or dial tick.
  assemblyCount: 5,
};
type Recipe = ExteriorRecipe<RefitParams>;
/** @param saved - Authenticated envelope. @returns This exact design only. */
export const decodeN1RefitRecipe = (saved: PreparedAsset) => decodeExterior(edition, saved);
/** @param pin - Inspection edition digest. @returns Independent opt-in link.
 * The signed catalogue still installs linkNabooN1 for all v1 world jobs. */
export function linkN1Refit(pin: PackPin) {
  return linkAssetProvider({
    pin,
    id: nabooN1Provider,
    params: decodeN1Refit,
    prepared: decodeN1RefitRecipe,
    create: () => ({
      prepare(input: ProviderInput<RefitParams>, control: ProviderControl) {
        return prepareExterior(edition, pin.digest, input, control);
      },
      build(
        { prepared, level, budget, geometryQuality }: BuildRequest<Recipe>,
        { signal }: ProviderControl,
      ): ProviderResult<BuiltAsset> {
        signal.throwIfAborted();
        const limit = limits[level];
        if (!limit || (level !== 0 && level !== 1 && level !== 2))
          return { kind: "Unknown", reason: "Unsupported" };
        if (
          budget.work < edition.assemblyCount * 2 ||
          budget.bytes < limit.maxBytes ||
          budget.triangles < limit.maxTriangles
        )
          return { kind: "Unknown", reason: "BudgetExceeded" };
        const p = prepared.parameters,
          skins = retainedSkins(p),
          parts = drawing(p, skins, level === 0 ? geometryQuality : undefined);
        const geometry = lofts(exterior(p), level, skins, signal);
        const writer = new Metal<Refit, Coat>("airframe", p, level, p.length / 11);
        geometry.push(
          ...writer.build((s) => {
            for (const part of parts) {
              signal.throwIfAborted();
              s.emit(part);
            }
          }),
        );
        return {
          kind: "Witness",
          value: { schemaVersion: 1, recipe: prepared.digest, geometry, level },
        };
      },
    }),
  });
}
