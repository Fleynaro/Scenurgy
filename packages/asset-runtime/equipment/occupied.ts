import { ContractFault } from "@scenurgy/contracts";
import type {
  EquipmentBody,
  GalleryMesh,
  WearableProvider,
  WearablePoint,
} from "@scenurgy/asset-sdk";

type Declaration = NonNullable<WearableProvider["occupied"]>;
type Mount = NonNullable<Declaration["mount"]>;

/** A single directional attachment per set of overlapping owner IDs.
 * Repeated unrelated contacts must not force N-by-M triangle queries. */
interface Job {
  /** Direction in the undeformed rig frame. */ readonly mount: Mount;
  /** Most outward occupied point on the wearer and optional appendages. */ skin: number;
  /** Actual indexed point on the outermost hard barrier, if present. */ support?: WearablePoint;
  /** An unseen later obstacle cannot invalidate an already fitted load. */ finished: boolean;
}

/**
 * @param body - Actual body owners, not slot labels.
 * @param ordered - All admitted pins in physical order.
 * @param meshes - Compacted indexed body regions for the current detail level.
 * @returns A prepare/verify pair for participating providers only. The
 * separating plane is deliberately stronger than triangle intersection:
 * every point of a triangle (and every enclosed volume) is a convex
 * combination of vertices on the same side. Reject ambiguous placement;
 * an overlapping interval is not evidence that a load is safely outside.
 */
export function rigidMounts(
  body: EquipmentBody,
  ordered: readonly { provider: WearableProvider }[],
  meshes: (region: string) => readonly GalleryMesh[],
) {
  const owners = new Map<string, Job>();
  // Bound repeated geometry queries separately from the job's draw cap.
  // 384k references allow 128k triangle visits across all active mounts.
  let budget = 384000;
  function charge(count: number) {
    budget -= count;
    if (budget < 0)
      throw new ContractFault("BudgetExceeded", "/equipment", "Rigid mount index budget exceeded");
  }
  for (const { provider } of ordered) {
    const spec = provider.occupied;
    if (!spec?.mount) continue;
    const mount = spec.mount;
    const { axis, sign, reserve = [], seating = 0 } = mount;
    if (
      ![0, 1, 2].includes(axis) ||
      ![-1, 1].includes(sign) ||
      !(seating >= 0 && seating <= 0.005) ||
      reserve.length > 8 ||
      !provider.coverage.includes(spec.region) ||
      !(provider.clearance > 0)
    )
      throw Error("Invalid rigid mount " + provider.id);
    const job: Job = { mount, skin: -sign * Infinity, finished: false };
    for (const part of body.regions[spec.region] ?? []) {
      if (owners.has(part)) throw Error("Ambiguous rigid mount " + spec.region);
      owners.set(part, job);
    }
    for (const region of [spec.region, ...reserve]) {
      if (!Object.hasOwn(body.regions, region)) continue;
      for (const draw of meshes(region)) {
        charge(draw.indices.length);
        for (const i of draw.indices) {
          const p = draw.positions[3 * i + axis] ?? NaN;
          if (sign * p > sign * job.skin) job.skin = p;
        }
      }
    }
    if (!Number.isFinite(job.skin)) throw Error("Missing rigid mount surface " + spec.region);
  }
  return (provider: WearableProvider, id: string) => {
    const spec = provider.occupied;
    if (!spec || !owners.size) return;
    if (!provider.coverage.includes(spec.region))
      throw Error("Undeclared rigid mount region " + id);
    let match: Job | undefined;
    for (const part of body.regions[spec.region] ?? []) {
      const candidate = owners.get(part);
      if (!candidate) continue;
      if (match && match !== candidate) throw Error("Ambiguous rigid support " + id);
      match = candidate;
    }
    if (!match) return;
    const job = match;
    if (job.finished || !spec.required.length || spec.required.length > 64)
      throw Error("Invalid rigid support order or evidence " + id);
    const { axis, sign, seating = 0 } = job.mount;
    const support = job.support;
    const plane = support?.[axis] ?? job.skin;
    if (spec.mount && sign * plane < sign * job.skin)
      throw Error("Rigid support obstructed by anatomy " + id);
    return {
      context: spec.mount ? { mount: { plane, ...(support ? { support } : {}) } } : {},
      /** @param draws - Only visible, checked output. Never trust reported
       * bounds, material names, unreferenced points or a proposed transform. */
      verify(draws: readonly GalleryMesh[]) {
        const missing = new Set(spec.required);
        for (const draw of draws) {
          const { positions: p, indices: t } = draw;
          for (const s of draw.surfaces ?? [
            { part: draw.part, firstIndex: 0, indexCount: t.length },
          ]) {
            const role =
              spec.roles && Object.hasOwn(spec.roles, s.part) ? spec.roles[s.part] : undefined;
            if (role === "detail") continue;
            if (!role) missing.delete(s.part);
            if (role === "webbing" && !support && spec.mount) continue;
            charge(s.indexCount);
            for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k++) {
              const i = 3 * (t[k] ?? NaN);
              const d = p[i + axis] ?? NaN;
              if (spec.mount) {
                // Only declared soft seats may cross the supporting plane
                // by the allowed overlap. The load still needs a real gap.
                const limit =
                  role === "seat" ? -seating : role === "webbing" ? 0 : provider.clearance;
                if (!(sign * (d - plane) >= limit))
                  throw Error("Rigid clearance violation " + id + "/" + s.part);
              } else if (!job.support || sign * d > sign * job.support[axis]) {
                job.support = [p[i] ?? NaN, p[i + 1] ?? NaN, p[i + 2] ?? NaN];
              }
            }
          }
        }
        if (missing.size)
          throw Error("Missing rigid evidence " + id + "/" + [...missing].join(","));
        if (spec.mount) job.finished = true;
      },
    };
  };
}
