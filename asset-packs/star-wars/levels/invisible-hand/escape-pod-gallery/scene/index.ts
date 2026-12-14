import {
  applyPose,
  composePoses,
  rotateVector,
  type AssetBounds,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { type Vec3 } from "@scenurgy/contracts";
import { buildEscapePodHatch } from "../../../../props/invisible-hand/escape-pod-hatch";
import { fixed, LevelAssembly, scopedLevelId } from "../../../shared/assembly";
import { bridgeShellSurvey } from "../../command-bridge";
import { buildCommandBridgeScene } from "../../command-bridge/scene";
import { poseAt } from "../../command-bridge/scene/rail";
import { framesFor, modulePort } from "../../contact";
import { verifyRouteJoin } from "../../observation-route/placement";
import { buildEscapeGallery } from "../index";
import { chooseHatchStates, type HatchStates } from "./plan";
import { escapePodRouteReason } from "./identity";

type Detail = 0 | 1 | 2;
type GalleryEdits = NonNullable<Parameters<typeof buildEscapeGallery>[1]>;
type HatchEdits = NonNullable<Parameters<typeof buildEscapePodHatch>[1]>;
type BridgeEdits = Omit<NonNullable<Parameters<typeof buildCommandBridgeScene>[1]>, "approach">;
type Corridor = Awaited<ReturnType<typeof buildEscapeGallery>>;
type Station = Corridor["stations"][number];

export interface EscapePodSceneEdits {
  readonly corridor?: GalleryEdits;
  readonly hatch?: Omit<HatchEdits, "diameter" | "openFraction">;
  /** Independently configurable yaw-independent states; unspecified bays use defaultOpening. */
  readonly openings?: HatchStates;
  readonly defaultOpening?: number;
  /** True or custom bridge controls. An independently anchored gallery need not create a bridge. */
  readonly bridge?: true | BridgeEdits;
  readonly entrance?: Socket;
  readonly cutaway?: boolean;
}

const path = "/invisible-hand/escape-pod-route";
/** The semantic namespace passed to LevelAssembly for a fitted pod. */
export const escapePodOccurrencePart = (station: string, local: string) =>
  scopedLevelId("pod." + station, local, path);
const budget = {
  maxTriangles: 270_000,
  maxBytes: 32 * 1024 ** 2,
  maxRecords: 34_000,
  maxDraws: 1120,
};

function boundsAt(local: AssetBounds, pose: ReturnType<typeof poseAt>): AssetBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let bits = 0; bits < 8; bits++) {
    const vertex: Vec3 = [
      (bits & 1 ? local.max : local.min)[0],
      (bits & 2 ? local.max : local.min)[1],
      (bits & 4 ? local.max : local.min)[2],
    ];
    const q = applyPose(vertex, pose);
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], q[axis]);
      max[axis] = Math.max(max[axis], q[axis]);
    }
  }
  return { min, max };
}
function overlap(a: AssetBounds, b: AssetBounds) {
  const gap = 1e-4;
  return ([0, 1, 2] as const).every(
    (axis) => a.min[axis] < b.max[axis] - gap && a.max[axis] > b.min[axis] + gap,
  );
}

/** Peel optical ranges rather than mixed finish draws. Otherwise a panel
 * in the roof sharing its material with a floor would erase both. */
function survey(draw: GalleryMesh) {
  if (draw.part.startsWith("bridge.")) return bridgeShellSurvey(draw);
  if (draw.part.startsWith("pod.starboard-")) return undefined;
  if (!draw.part.startsWith("gallery.") || !draw.surfaces?.length) return draw;
  const visible = draw.surfaces.filter(
    (r) => !/^gallery\.escape\.(?:roof\.|starboard-)/u.test(r.part),
  );
  if (visible.length === draw.surfaces.length) return draw;
  if (!visible.length) return undefined;
  const indices = new Uint16Array(visible.reduce((n, r) => n + r.indexCount, 0));
  let next = 0;
  const surfaces = visible.map((r) => {
    const firstIndex = next;
    indices.set(draw.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), firstIndex);
    next += r.indexCount;
    return { ...r, firstIndex };
  });
  return { ...draw, indices, surfaces };
}

/** Stage one installed moving leaf and its capsule independently inside the
 * actual corridor bay. Mount centres and normal directions follow physical
 * door frames, even when a different bridge anchors and rotates the gallery. */
function install(
  room: Corridor,
  site: Station,
  model: ReturnType<typeof buildEscapePodHatch>,
  occupied: AssetBounds[],
  galleryYaw: number,
  roomFrames: ReturnType<typeof framesFor>,
) {
  const host = modulePort(room.construction, site.port, roomFrames);
  const modelFrames = framesFor(model.construction);
  const plug = modulePort(model.construction, model.mount, modelFrames);
  const yaw = poseAt(fixed.position, site.yaw);
  const local = rotateVector(plug.pose.position, yaw.rotation);
  const [x, y, z] = host.pose.position;
  const placement = poseAt([x - local[0], y - local[1], z - local[2]], site.yaw);
  const worldPlug = composePoses(placement, plug.pose);
  const u = rotateVector([0, 0, 1], host.pose.rotation);
  const v = rotateVector([0, 0, 1], worldPlug.rotation);
  if (
    host.contract !== plug.contract ||
    host.version !== plug.version ||
    u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > -0.9999 ||
    Math.hypot(x - worldPlug.position[0], y - worldPlug.position[1], z - worldPlug.position[2]) >
      Math.min(host.tolerance, plug.tolerance)
  )
    throw RangeError("Escape pod does not fit its physical saddle: " + site.id);
  // Reserve in the corridor's own frame, not an arbitrary world-axis AABB.
  const crown = model.construction.attachments.find((p) => p.contract === site.crown.contract);
  if (!crown) throw RangeError("Missing escape pod crown support: " + site.id);
  const up = modulePort(room.construction, site.crown, roomFrames);
  const crownPose = composePoses(
    placement,
    modulePort(model.construction, crown, modelFrames).pose,
  );
  const a = rotateVector([0, 0, 1], crownPose.rotation);
  const b = rotateVector([0, 0, 1], up.pose.rotation);
  if (
    crown.version !== up.version ||
    Math.hypot(...crownPose.position.map((value, i) => value - (up.pose.position[i] ?? NaN))) >
      0.0001 ||
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > -0.9999
  ) {
    throw RangeError("Escape pod crown does not align: " + site.id);
  }
  const reserve = boundsAt(
    model.bounds,
    composePoses(poseAt(fixed.position, -galleryYaw), placement),
  );
  if (occupied.some((other) => overlap(reserve, other))) {
    throw RangeError("Escape pod overlaps another capsule: " + site.id);
  }
  occupied.push(reserve);
  return { placement, host, plug, crown };
}

/** Assemble at the deck datum of the actual bridge port or a supplied
 * external Levels socket. Openings change the hatch collision as well as
 * the visible leaf. The bridge receives no decorative fake passage. */
export async function buildEscapePodScene(lod: Detail = 0, edits: EscapePodSceneEdits = {}) {
  if (edits.bridge && edits.entrance)
    throw RangeError("Use the bridge seam or an external anchor, not both");
  const bridge = edits.bridge
    ? await buildCommandBridgeScene(lod, {
        ...(edits.bridge === true ? {} : edits.bridge),
        shell: {
          ...(edits.bridge === true ? {} : edits.bridge.shell),
          ...(edits.cutaway ? { cutaway: true } : {}),
          spaceView: false,
        },
      })
    : undefined;
  if (bridge && !bridge.aft) throw RangeError("The forward bridge is sealed");
  const corridor = await buildEscapeGallery(
    lod,
    { ...edits.corridor, ...(edits.cutaway ? { cutaway: true } : {}) },
    bridge?.aft?.socket ?? edits.entrance,
  );
  const seam =
    bridge?.aft &&
    verifyRouteJoin(
      "command-bridge.escape-gallery",
      bridge.aft.socket,
      corridor.run,
      0,
      bridge.aft.port,
      corridor.construction,
    );
  const apertures = chooseHatchStates(
    corridor.stations.map((station) => station.id),
    edits.openings ?? {},
    edits.defaultOpening,
  );
  const assembly = new LevelAssembly({
    label: "Invisible Hand escape pod access",
    path,
    fixedReason: escapePodRouteReason,
    budget,
    accuracy: "conservative",
    survey,
  });
  if (bridge) assembly.append("bridge", fixed, { ...bridge, meshes: bridge.complete });
  assembly.append("gallery", fixed, { ...corridor, meshes: corridor.complete });

  const profiles = new Map<string, ReturnType<typeof buildEscapePodHatch>>();
  const reserved: AssetBounds[] = [];
  const mounts = [];
  const roomFrames = framesFor(corridor.construction);
  const first = corridor.stations[0];
  const galleryYaw = first ? first.yaw + first.side * (Math.PI / 2) : 0;
  for (const station of corridor.stations) {
    const openFraction = apertures.get(station.id);
    if (openFraction === undefined) throw RangeError("Missing addressed escape hatch state");
    // At most one resident model per exact aperture and installation state.
    // LevelAssembly applies the occurrence transform without mutating a source.
    const profile = String(station.diameter) + "/" + String(openFraction);
    let fitted = profiles.get(profile);
    if (!fitted) {
      fitted = buildEscapePodHatch(lod, {
        ...edits.hatch,
        diameter: station.diameter,
        openFraction,
      });
      profiles.set(profile, fitted);
    }
    const mount = install(corridor, station, fitted, reserved, galleryYaw, roomFrames);
    assembly.append("pod." + station.id, mount.placement, fitted);
    mounts.push({ ...mount, id: station.id, diameter: station.diameter, openFraction });
  }
  const result = assembly.finish(lod, edits.cutaway ?? false);
  const routeFrames = framesFor(result.construction);
  const published = (end: typeof corridor.entry) => {
    const id = scopedLevelId("gallery", end.port.id, path);
    const port = result.construction.attachments.find((p) => p.id === id);
    if (!port) throw RangeError("Escape route lost its Levels port " + id);
    return { socket: end.socket, port: modulePort(result.construction, port, routeFrames) };
  };
  const entry = published(corridor.entry);
  const exit = corridor.exit && published(corridor.exit);
  return {
    ...result,
    entry,
    run: corridor.run,
    exit,
    seam,
    mounts,
    apertures,
    facts: {
      LOD: lod,
      "Capsule hatches": mounts.length,
      "Fully open hatches": mounts.filter((m) => m.openFraction === 1).length,
      "Forward bridge seam": seam ? "Fitted" : "Not attached",
      "Physical faces": result.contact.length / 9,
      "Triangles (intact)": result.triangles,
    },
  };
}
