import {
  galleryEmitterBanks,
  galleryPracticalSurvey,
  type GalleryEmissionControl,
  type GalleryModel,
  type GalleryStage,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { offset, station, type Cell, type Run } from "../plan/spatial";
import { mix } from "./surface";

/** @param room - Certified convex room in metres, possibly in a distant layout.
 * @returns A port-relative eye facing across the floor, never an origin-based
 * camera. Interpolating in a convex cell keeps the eye behind a clipped jamb. */
function hall(room: Cell): readonly [Vec3, Vec3] {
  const entrance = room.ports[0]?.at ?? offset(room.at, -Math.PI / 2, room.depth * 0.5);
  const eye = mix(room.at, entrance, 0.81);
  return [
    offset(eye, 0, 0, 0, Math.min(1.64, room.height * 0.43)),
    offset(
      room.at,
      0,
      0,
      0,
      Math.min(
        room.height * 0.43,
        1.64 + Math.hypot(eye[0] - room.at[0], eye[2] - room.at[2]) * 0.14,
      ),
    ),
  ];
}

/** @param run - Exact sweep including arc, portal, taper and signed grade.
 * @returns A walk-through view following the first bend. A closed gate or
 * very short collar calls for a view from the approach side instead. */
function passage(run: Run): readonly [Vec3, Vec3] {
  const { a, b, turn, length } = run;
  if ((run.door !== "none" && !run.open) || length < Math.max(a.height, a.width) * 0.68) {
    const d = Math.max(a.height, a.width * 0.75);
    return [
      offset(a.at, a.yaw, -1.07 * d, 0.18 * d, a.height * 0.54),
      offset(a.at, a.yaw, 0, 0, a.height * 0.5),
    ];
  }
  // Use arc distance rather than a chord so a sharp elbow never points
  // straight at the first sidewall. The same stations work on descending stairs.
  const look = Math.min(0.47, 0.55 / Math.max(0.01, Math.abs(turn)));
  const eye = station(run, 0.036),
    target = station(run, look);
  return [
    offset(eye.at, eye.yaw, 0, 0.056 * a.width, Math.min(1.57, a.height * 0.44)),
    offset(
      target.at,
      target.yaw,
      0,
      0,
      Math.min(1.67, (a.height + (b.height - a.height) * look) * 0.46),
    ),
  ];
}

/** @param model - The actual Gallery-only shell after any clipping.
 * @param module - Drawn module, or the entrance room for a complete graph.
 * @param cut - Visible height fraction. Preserve survey framing for cutaways.
 * @returns Shared interior data only, never a second scene or a World light.
 * Sample surviving diffusers only; a broken lamp or cut ceiling has no spill. */
export function inspectShell(model: GalleryModel, module: Cell | Run, cut: number): GalleryModel {
  const room = "outline" in module;
  const [eye, target] = room ? hall(module) : passage(module);
  const height = room ? module.height : module.a.height;
  const reach = Math.max(0.5, Math.min(12, height * 0.8));
  const survey = galleryPracticalSurvey(model, "levels:diffuser", reach, [
    mix(eye, target, 0.33),
    mix(eye, target, 1.35),
  ]);
  // Associate sampled spill with the exact surviving optical source. Owners
  // are semantic surface IDs, never mesh order or a nearest neighbouring room.
  const lights = survey.map(({ light, part }) => ({ ...light, id: part }));
  const controls: GalleryEmissionControl[] = [];
  for (const draw of model.meshes) {
    const ceiling = draw.material === "levels:diffuser";
    if (
      (!ceiling && draw.material !== "levels:light") ||
      !draw.emission ||
      !draw.color.some((c) => c > 0) ||
      !draw.surfaces?.length
    )
      continue;
    const banks = galleryEmitterBanks({
      path: [draw.part, ceiling ? "overhead" : "guides"],
      label: ceiling ? "Overhead brightness" : "Guide brightness",
      material: draw.material,
      parts: draw.surfaces.map((s) => s.sourcePart ?? s.part),
      emission: draw.emission,
    });
    for (const bank of banks) {
      const practicals = lights.filter((l) => bank.parts.includes(l.id)).map((l) => l.id);
      controls.push(practicals.length ? { ...bank, practicals } : bank);
    }
  }
  // Extremely large custom graphs may exceed the bounded overlay inventory.
  // Keep sampled lamps first, then whole remaining banks; excess strips retain
  // their authored light and never acquire a partial or dangling switch.
  if (controls.length > 128) {
    controls.sort((a, b) => Number(!!b.practicals) - Number(!!a.practicals));
    controls.length = 128;
  }
  const stage: GalleryStage = {
    profile: "interior",
    // Keep survey views ungrounded: a second depth receiver can cover
    // shallow slabs at the long camera distance used by a multi-room plan.
    ...(cut < 1 ? ({ floor: "none", intensity: 1.26 } as const) : {}),
    ...(!room && module.door !== "none" && !module.open && cut === 1
      ? ({ floor: "matte" } as const)
      : {}),
    ...(cut >= 1 ? { camera: [...eye, ...target, 1.08] as const } : {}),
    sky: cut >= 1 && model.meshes.some((mesh) => mesh.material === "levels:glass") ? "day" : "none",
    lights,
  };
  // Material stock already travels on the native batches, including
  // through a cutaway. The inspection layer owns only framing and light.
  return { ...model, stage, ...(controls.length ? { emissionControls: controls } : {}) };
}
