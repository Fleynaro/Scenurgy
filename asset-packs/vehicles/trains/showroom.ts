import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { parseLocalId, ContractFault } from "@scenurgy/contracts";
import { planTrain, type TrainRequest, type Member } from "./formation";
import { trainsManifest, linkTrain } from "./index";
import { palette } from "./materials";
import { batch } from "./batch";

/** @param car - Solved member. @param level - Effective car detail.
 * @returns Geometry key for straight track repeats. Curves and numbered
 * cars require their own meshes. Ignore a serial only when it is invisible.
 * The intermodal palette deliberately cycles with the occurrence index. */
function template(car: Member, level: number) {
  const { p } = car;
  if (
    car.yaw !== 0 ||
    car.trucks.some((b) => b.yaw !== 0) ||
    ["container", "autorack", "hopper", "gondola", "flatbed", "log"].includes(p.kind) ||
    (p.numbering && level !== 2)
  )
    return;
  return JSON.stringify(
    [
      { ...p, serial: 0 },
      car.cab,
      car.first,
      car.length,
      car.width,
      car.deck,
      car.height,
      car.next,
      level,
    ],
    (_, v: unknown) => (typeof v === "number" ? Math.round(v * 1e9) / 1e9 : v),
  );
}
/** @param source - Validated exemplar with the same section and orientation.
 * @param from - Original member. @param to - Equivalent translated member.
 * @returns New occurrence positions and labels. Normals and index views
 * are shared read-only up to the final material merge. No cache survives a job. */
function repeat(source: GalleryModel, from: Member, to: Member): GalleryModel {
  const rename = (name: string) =>
    name === from.id || name.startsWith(from.id + ".") ? to.id + name.slice(from.id.length) : name;
  return {
    ...source,
    meshes: source.meshes.map((mesh) => {
      const positions = mesh.positions.slice();
      for (let i = 0; i < positions.length; i += 3)
        for (const ax of [0, 1, 2] as const)
          positions[i + ax] = (positions[i + ax] ?? 0) + (to.origin[ax] - from.origin[ax]);
      return {
        ...mesh,
        positions,
        part: rename(mesh.part),
        ...(mesh.surfaces
          ? {
              surfaces: mesh.surfaces.map((s) => ({
                ...s,
                slot: parseLocalId(rename(s.slot), "/trains/slot"),
                part: rename(s.part),
              })),
            }
          : {}),
      };
    }),
  };
}
/** @param request - Validated by the formation and every opened SDK provider.
 * @param level - Requested base level. @param seed - Stable visual variation.
 * @param near - How many leading cars to keep at requested detail. Following
 * cars use one step less then far. Explicit per-member choices win.
 * @returns A single measured gallery model with exact semantic ranges. */
export async function buildTrain(
  request: TrainRequest,
  level: number,
  seed: number,
  near = 64,
): Promise<GalleryModel> {
  if (![0, 1, 2].includes(level) || !Number.isInteger(near) || near < 1 || near > 64)
    throw new ContractFault("InvalidRequirement", "/trains/detail", "Invalid car detail");
  const cars = planTrain(request),
    models: GalleryModel[] = [];
  const templates = new Map<string, { source: GalleryModel; car: Member }>();
  let bytes = 0,
    reused = 0;
  for (const car of cars) {
    const detail =
      car.level ?? Math.min(2, level + (car.index < near ? 0 : car.index < near * 2 ? 1 : 2));
    const k = template(car, detail),
      hit = k ? templates.get(k) : undefined;
    const model = hit
      ? repeat(hit.source, hit.car, car)
      : await buildGalleryProvider(
          trainsManifest,
          linkTrain,
          { ...request, member: car.index },
          detail,
          seed,
          palette(car.p),
          { min: [-10016, -1, -10016], max: [10016, 12, 10016] },
          "assembly",
        );
    if (hit) reused++;
    if (k && !hit) templates.set(k, { source: model, car });
    for (const m of model.meshes)
      bytes += m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength;
    if (bytes > 64 * 1024 * 1024)
      throw new ContractFault(
        "BudgetExceeded",
        "/trains/preview",
        "Reduce the near range or use a coarser level",
      );
    models.push(model);
  }
  const merged = batch(models);
  return { ...merged, facts: { ...merged.facts, Reused: reused } };
}
