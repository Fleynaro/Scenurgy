import {
  rotateVector,
  type AssetBounds,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { admitMain, type MainEdits, type MainKind } from "./controls";
import { key, local } from "./identity";

const q = Math.SQRT1_2;
type Rotation = LocalPose["rotation"];
export const ceilingNormal: Rotation = [q, 0, 0, q],
  floorNormal: Rotation = [-q, 0, 0, q];
export type Side = -1 | 1;
const inward = (side: Side): Rotation => [0, -side * q, 0, q];
export const front: Rotation = [0, 0, 0, 1],
  back: Rotation = [0, 1, 0, 0];
/** All architectural seats are in the aligned parent frame, +Z out.
 * Levels room bearings are different: they start at +X and increase toward
 * +Z, so those ports must use passageAttachment rather than this helper. */
export function seat(
  id: string,
  suffix: string,
  position: Vec3,
  rotation: Rotation,
  required = false,
): AttachmentPort {
  return {
    id: local("main." + id),
    part: local("main"),
    contract: key(suffix),
    version: 1,
    required,
    tolerance: 0.0001,
    pose: { position, rotation },
  };
}
/** @param face - Architectural plate in room space.
 * @param plug - Already placed attachment in that same frame.
 * @param spin - Only a round crane bearing may turn about its seat normal.
 * Rectangular decks retain local +X, and wall components retain +Y. */
export function checkMainSeat(face: AttachmentPort, plug: AttachmentPort, spin = false) {
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const difference = face.pose.position.map((v, i) => v - (plug.pose.position[i] ?? NaN));
  const axis = (v: Vec3, p: AttachmentPort) => rotateVector(v, p.pose.rotation);
  // For structural cartridges the clear receiving envelope is part of
  // the public standard. A differently pitched plate can share a centre and
  // normal without being interchangeable. A plate without dimensions may
  // never satisfy a dimensioned seat, even at the correct pose.
  const extents = (b: AssetBounds | undefined) => (b ? [...b.min, ...b.max] : []);
  const a = extents(face.clearance),
    b = extents(plug.clearance);
  if (a.length !== b.length || a.some((x, i) => !(Math.abs(x - (b[i] ?? NaN)) <= 0.0001)))
    throw RangeError("Main hangar stock size mismatch");
  const z: Vec3 = [0, 0, 1],
    clock: Vec3 = ["wall-seat", "bay-seat", "gate-seat", "flight-mouth"].some(
      (s) => face.contract === key(s),
    )
      ? [0, 1, 0]
      : [1, 0, 0];
  if (
    face.contract !== plug.contract ||
    face.version !== 1 ||
    plug.version !== 1 ||
    ![face, plug].every(
      (p) =>
        p.tolerance > 0 &&
        Number.isFinite(p.tolerance) &&
        Math.abs(Math.hypot(...p.pose.rotation) - 1) < 1e-7,
    ) ||
    !(Math.hypot(...difference) <= Math.min(0.0001, face.tolerance, plug.tolerance)) ||
    !(dot(axis(z, face), axis(z, plug)) < -1 + 1e-8) ||
    (!(spin && face.contract === key("crane-seat")) &&
      !(dot(axis(clock, face), axis(clock, plug)) > 1 - 1e-8))
  )
    throw RangeError("Main hangar seat mismatch");
}
/** @param edits - Structural and surface choices. @returns Local mounting
 * chart of the rectangular room, datum at the centre of the finished deck.
 * Every approach is disjoint from adjacent ribs and their hardware. */
export function planMainHangar(edits: MainEdits = {}, kind: MainKind = "room") {
  const c = admitMain(edits);
  const x = c.width / 2,
    z = c.depth / 2,
    h = c.height,
    pitch = c.depth / c.bays,
    band = c.band * h,
    top = h - c.drop,
    beamY = top + 0.6,
    railX = (c.width * c.track) / 2;
  const fh = c.head * h,
    fw = c.aperture * c.width,
    cut = c.bevel * fh;
  // A standalone truss need not accommodate an absent gate. The complete
  // room, on the other hand, must meet all three sets of constraints.
  const walls = kind === "room" || kind === "wall";
  if (kind === "room" && !c.port && !c.starboard)
    throw RangeError("A hangar must have a crew passage");
  if (
    walls &&
    (pitch < 6.5 ||
      band < c.doorHeight + 1.26 ||
      c.doorWidth + 2 * Math.abs(c.doorShift) * pitch + 1.85 > pitch)
  )
    throw RangeError("Increase the wall bay or reduce the crew aperture");
  if (
    ((kind === "room" || kind === "gate") &&
      (x - fw / 2 < c.lip + 0.19 || fh + c.lip + 0.54 > top || 2 * cut + 0.4 > fw)) ||
    (walls && top - band < 3.9)
  )
    throw RangeError("Flight gate or upper galleries would hit the truss");
  if (
    (kind === "room" || kind === "truss") &&
    (railX - c.girder / 2 < 2.1 || railX + c.girder / 2 > x * 0.69)
  )
    throw RangeError("Crane track separation");
  // Positive Z is measured inward from each receiving plate. A plug
  // reports the same stock size; its reference normal is the opposite.
  const plate = (halfSpan: number): AssetBounds => ({
    min: [-halfSpan, 0, 0],
    max: [halfSpan, h, Math.max(c.reveal + 0.07, c.foot + 0.04, 1.5)],
  });
  // The clear mounting envelope excludes both the 10.2% stripe and
  // the downward wall shoulder. Omit unsupported seats on low mezzanines.
  const ySeat = band + 0.102 * (h - band) + 1.965;
  const canMount = ySeat + 1.96 <= Math.min(top + 0.23, h - 0.215 * (h - band));
  const slots = new Set(
    Array.from({ length: c.doorCount }, (_, i) =>
      Math.min(c.bays - 1, Math.floor(((i + 0.5) * c.bays) / c.doorCount)),
    ),
  );
  const sides = [-1, 1] as const;
  const bays = sides.flatMap((side) =>
    Array.from({ length: c.bays }, (_, i) => {
      const name = "side." + (side === 1 ? "starboard" : "port") + "." + String(i);
      const centre = -z + pitch * (i + 0.5),
        at = centre + c.doorShift * pitch;
      const open = (side === 1 ? c.starboard : c.port) && slots.has(i);
      const socket: Socket = {
        at: [x * side, 0, at],
        yaw: side === 1 ? 0 : Math.PI,
        via: "main-" + (side === 1 ? "s" : "p") + String(i),
        width: c.doorWidth,
        height: c.doorHeight,
        profile: c.profile,
      };
      const door = open
        ? { socket, port: passageAttachment("main", "main." + name + ".entry", socket) }
        : undefined;
      return {
        name,
        side,
        i,
        centre,
        door,
        tank: canMount && i === Math.floor(c.bays / 2),
        bearing: {
          ...seat(name + ".plate", "bay-seat", [x * side, 0, centre], inward(side)),
          clearance: plate(pitch / 2),
        },
      };
    }),
  );
  const doors = bays.flatMap((b) => (b.door ? [b.door] : [])),
    sockets = doors.map((d) => d.socket);
  // One fan on each outside portion of the transverse girder. The cable
  // anchors lie between the two carriage tracks. Both use the actual flange
  // elevation, not the upper hull surface hidden behind it.
  const cross = Array.from(
    { length: c.beamPairs * 2 },
    (_, i) => ((i + 0.5 - c.beamPairs) * c.depth) / (2 * c.beamPairs),
  );
  const craneSeats = sides.flatMap((s) =>
    sides.map((t) =>
      seat(
        "rail." + String(s + 1) + "." + String(t + 1),
        "crane-seat",
        [s * railX, top, t * c.depth * (12.6 / 78)],
        ceilingNormal,
      ),
    ),
  );
  // Register the hardware against the bare plate, not the raised green
  // stripe at its bottom edge. The mating twin cylinder has a 1.92 m
  // half-height, and needs a few centimetres of tolerance under the web.
  const wallSeats = bays
    .filter((b) => b.tank)
    .map((b) => seat(b.name + ".tank", "wall-seat", [b.side * x, ySeat, b.centre], inward(b.side)));
  const fanSeats = cross.flatMap((v, i) =>
    sides.map((s) =>
      seat(
        "fan." + String(i) + "." + String(s + 1),
        "crane-seat",
        [s * x * 0.57, beamY, v],
        ceilingNormal,
      ),
    ),
  );
  const cableSeats = (railX - c.girder * 0.5 > 4.74 ? cross : []).map((v, i) =>
    seat("cable." + String(i), "crane-seat", [0, beamY, v], ceilingNormal),
  );
  const deckSeat = seat("deck", "deck-seat", [0, 0, 0], floorNormal, true);
  const gateSeat: AttachmentPort = {
    ...seat("gate", "gate-seat", [0, 0, -z], front),
    clearance: { min: [-x, 0, 0], max: [x, h, 0.51] },
  };
  const trussSeat: AttachmentPort = {
    ...seat("truss", "truss-seat", [0, h, 0], ceilingNormal),
    clearance: { min: [-x, -z, 0], max: [x, z, c.drop + 0.063] },
  };
  const flight = {
    at: [0, 0, -z] as Vec3,
    width: fw,
    height: fh,
    cut,
    open: !c.flightClosed,
    mouth: seat("flight", "flight-mouth", [0, 0, -z], back),
  };
  const limits = { min: [-x, 0, -z] as Vec3, max: [x, h, z] as Vec3 };
  return {
    c,
    x,
    z,
    h,
    pitch,
    band,
    top,
    beamY,
    railX,
    cross,
    bays,
    doors,
    sockets,
    deckSeat,
    aftMouth: seat("aft.flight", "flight-mouth", [0, 0, z], front),
    gateSeat,
    trussSeat,
    flight,
    limits,
    craneSeats,
    wallSeats,
    fanSeats,
    cableSeats,
  };
}
export type MainPlan = ReturnType<typeof planMainHangar>;
export type BayPlan = MainPlan["bays"][number];
