import { AssetRegistry } from "@scenurgy/asset-runtime";
import { composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  LocalPose,
  PreparedAsset,
  ProviderData,
} from "@scenurgy/asset-sdk";
import { linkIndustrial } from "@scenurgy/buildings-pack";
import { parseLocalId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { budget, fixture as district, scope } from "./apartment-fixture";

/** Products are discovered in the same independent setting as the apartment tests. */
export const output = "buildings:IndustrialBuilding";
export const provider = "buildings:industrial";
export { budget, scope };

/** @returns A fresh catalog with its own registry, job identity and typed build inputs.
 * Reuse the district lock and the host's limits. No apartment parameters, recipes
 * or providers are required by this registry. A stable feature address across
 * tests lets the negative cases change just one or two physical controls. */
export async function fixture() {
  const site = await district();
  const { catalog, pin, control } = site;
  const registry = new AssetRegistry(catalog, [linkIndustrial(pin)]);
  const operation = registry.open(output, provider, scope);
  const input = {
    ...site.input,
    feature: "district/west/transfer",
    seed: parseWorldSeed(9197),
    token: { ...site.input.token, job: parseLocalId("industrial", "") },
  };
  /** @param params - Sparse public recipe without viewer-only settings.
   * @param seed - Fixture seed, stable unless explicitly varied.
   * @returns Registry-validated witness, failing the positive case on any other outcome. */
  async function prepare(params: ProviderData, seed = 9197) {
    const result = await operation.prepare(
      { ...input, params, seed: parseWorldSeed(seed) },
      control,
    );
    if (result.kind !== "Witness")
      throw Error("Industrial preparation failed " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Original or independently restored construction.
   * @param level - Requested detail level. @returns Checked CPU geometry. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token: input.token }, control);
    if (result.kind !== "Witness") throw Error("Industrial build failed " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, input, registry, operation, control, prepare, build };
}

/**
 * @param c - Immutable public construction. No building-specific plans or
 * mesh generation helpers participate in these physical measurements.
 * @returns Semantic owner poses, collision volumes and a static clearance probe.
 * Project each oriented box's three half edges onto all three site axes. The
 * result is exact for the cardinal thresholds and flat decks tested here.
 * Oblique contact envelopes err towards identifying additional blockers.
 */
export function contacts(c: AssetConstruction) {
  const parts = new Map(c.parts.map((p) => [String(p.id), p]));
  const poses = new Map<string, LocalPose>();
  /** @param id - Owner of a port, solid, or aperture group.
   * @returns Reconstructed absolute pose after traversing semantic ancestry. */
  function frame(id: string): LocalPose {
    const cached = poses.get(id);
    if (cached) return cached;
    const part = parts.get(id);
    if (!part) throw Error("Unknown industrial owner " + id);
    const pose = part.parent ? composePoses(frame(part.parent), part.pose) : part.pose;
    poses.set(id, pose);
    return pose;
  }
  const boxes = c.colliders.flatMap((b) => {
    if (b.response !== "solid") return [];
    if (b.shape.kind !== "box") throw Error("Unsupported industrial contact");
    const {
      position: [x, y, z],
      rotation,
    } = composePoses(frame(b.part), b.pose);
    const [w, h, d] = b.shape.size;
    const u = rotateVector([w / 2, 0, 0], rotation),
      v = rotateVector([0, h / 2, 0], rotation),
      r = rotateVector([0, 0, d / 2], rotation);
    const span = (i: 0 | 1 | 2) => Math.abs(u[i]) + Math.abs(v[i]) + Math.abs(r[i]);
    const dx = span(0),
      dy = span(1),
      dz = span(2);
    return [
      {
        part: b.part,
        type: parts.get(b.part)?.type,
        x,
        y,
        z,
        x0: x - dx,
        x1: x + dx,
        y0: y - dy,
        y1: y + dy,
        z0: z - dz,
        z1: z + dz,
      },
    ];
  });
  /** @param low - Minimum X,Y,Z of the measured prism in site metres.
   * @param high - Maximum corner. @returns Owners penetrating the clear
   * volume by more than a micrometre, allowing touching floors and jambs. */
  function obstructions([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3) {
    const eps = 1e-6;
    return boxes
      .filter(
        (b) =>
          b.x0 < x1 - eps &&
          b.x1 > x0 + eps &&
          b.y0 < y1 - eps &&
          b.y1 > y0 + eps &&
          b.z0 < z1 - eps &&
          b.z1 > z0 + eps,
      )
      .map((b) => b.part);
  }
  return { frame, parts, boxes, obstructions };
}
