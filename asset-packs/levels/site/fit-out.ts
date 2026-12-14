import type { SiteFitOut, SiteOpenSlab } from "@scenurgy/settlement-pack/fit-out";
import { sitePathLiftM, sitePedestrian } from "@scenurgy/settlement-pack";
import { cell, epsilon, type Socket } from "../plan/spatial";
import { fraction } from "../plan/search";
import { Skin } from "../shell/surface";
import { chamber } from "../shell/room";
import { lining, clearWidth, serviceFloor } from "./plan";
import { project } from "./project";
import { radius } from "./readback";
import { bayId, verifyInfill } from "./read-infill";

/** @param h - Contracted open, axial slab.
 * @param shifted - Accept a lateral station only when the full central
 * aisle still fits and there is real material on both sides of the cut.
 * @returns Its aperture in the Levels +X bearing convention. The host
 * attachment uses +Z at the exterior plane. Move along its local normal
 * to the *rear* of its clearance, never to the building's bounding box.
 * An unrecognised frame requires another adapter, not a best guess. */
export function slabPort(h: SiteOpenSlab, shifted = false): Socket {
  const { pose, version, required, clearance, tolerance } = h.entry;
  const [x, y, z] = pose.position;
  if (
    !clearance ||
    !required ||
    version !== 1 ||
    !(tolerance > 0 && tolerance <= 0.001) ||
    (!shifted && x !== 0) ||
    y !== sitePathLiftM ||
    h.entry.contract !== h.socket ||
    pose.rotation.some((v, i) => v !== (i === 3 ? 1 : 0)) ||
    ![
      ...pose.position,
      ...clearance.min,
      ...clearance.max,
      h.halfWidth,
      h.halfDepth,
      h.height,
    ].every(Number.isFinite) ||
    clearance.min[0] !== -clearance.max[0] ||
    clearance.min[1] !== 0 ||
    clearance.min[2] >= 0 ||
    clearance.max[2] <= 0 ||
    clearance.max[0] < radius + Math.abs(x) ||
    clearance.max[1] < sitePedestrian.height + sitePedestrian.skinMetres ||
    Math.abs(z + clearance.min[2] - h.halfDepth) > epsilon ||
    h.halfWidth <= clearance.max[0] + Math.abs(x) ||
    h.height < clearance.max[1] ||
    h.halfDepth < 3 ||
    h.halfWidth > 32 ||
    h.halfDepth > 32 ||
    h.height > 8 ||
    h.approach.length < 1 ||
    h.approach.length > 8
  )
    throw RangeError("Not an open rectangular slab");
  return {
    at: [x, y, h.halfDepth],
    yaw: Math.PI / 2,
    profile: "square",
    width: 2 * clearance.max[0],
    height: clearance.max[1],
    via: "entry",
  };
}

/** @param h - Single plate. @param shifted - Accept a non-centred native entry.
 * @returns Entry, only with the transverse
 * backing the original partition edition requires. */
function mouth(h: SiteOpenSlab, shifted: boolean): Socket {
  const port = slabPort(h, shifted);
  if (
    h.stations.length < 2 ||
    h.stations.length > 14 ||
    h.stations.length % 2 ||
    h.stations.some(
      (station, i) =>
        !Number.isFinite(station) ||
        station - (h.stations[i - 1] ?? -h.halfDepth) < 2 ||
        station > h.halfDepth - 2,
    ) ||
    h.stations[h.stations.length / 2] !== -(h.stations[h.stations.length / 2 - 1] ?? 0)
  )
    throw RangeError("Not an open rectangular slab");
  return port;
}

/** Native fitted floor, ceiling, lighting, liners and aligned openings.
 * Only the positive-Z cell at each boundary emits the physical partition.
 * Opposed sockets share one complete edge, not two coincident walls or
 * a zero-length corridor. The supplied facade already owns every outside wall.
 * @param shifted - Whether to honour the native offset on the front cell.
 * @returns An independent composer: the stored edition pins its admitted domain. */
function fit(shifted: boolean): SiteFitOut {
  return {
    contract: "open-slab/v1",
    provider: "levels:partitions",
    version: shifted ? "1.1.0" : "1.0.0",
    interior: { surface: serviceFloor, margin: 0.48, headroom: 2.26, aisle: clearWidth },
    build(frame, h, style, seed) {
      const entry = mouth(h, shifted),
        y = entry.at[1];
      const stations = [-h.halfDepth, ...h.stations, h.halfDepth];
      // Windows are provided by the shell. Never cut a blind decorative
      // pane into the shared cross wall or leave a hole by lowering the roof.
      const finish = { ...lining(style, seed), windows: 0, trim: 0.065 };
      let first: Socket | undefined;
      for (let i = 0; i <= h.stations.length; i++) {
        const rear = stations[i],
          front = stations[i + 1];
        if (rear === undefined || front === undefined) throw RangeError("Invalid wall seat");
        const via = "join" + String(i);
        // Use a wider inner section than the exterior door. Both the frame
        // projection and the shoulder taper must stay outside the walk prism.
        const next: Socket =
          i === h.stations.length
            ? entry
            : {
                via,
                yaw: Math.PI / 2,
                at: [0, y, front],
                height: 2.42,
                width: 1.66 + 0.48 * fraction(seed, via),
                profile: fraction(seed, via + ".profile") > style.period ? "arch" : "chamfer",
              };
        const ports = first ? [{ ...first, yaw: -first.yaw }, next] : [next];
        const section = cell(
          [0, y, (front + rear) / 2],
          {
            id: bayId(i, h.stations.length),
            shape: "box",
            width: h.halfWidth * 2,
            depth: front - rear,
            height: h.height,
            finish,
          },
          ports,
        );
        if (!section) throw RangeError("Room cannot retain its portals");
        const skin = new Skin("cell." + section.id, finish, frame.fine ? 1 : 2, seed);
        chamber(
          skin,
          section,
          (a, b) => i > 0 && Math.abs(a[2] - rear) < epsilon && Math.abs(b[2] - rear) < epsilon,
        );
        project(frame, skin);
        first = next;
      }
    },
    verify(h, mesh) {
      mouth(h, shifted);
      return verifyInfill(h, mesh);
    },
  };
}

/** Original coaxial plate reader; older recipes retain their domain and pin. */
export const partitions = fit(false);
/** Fits a signed ground socket within the central circulation tolerance. */
export const offsetPartitions = fit(true);
