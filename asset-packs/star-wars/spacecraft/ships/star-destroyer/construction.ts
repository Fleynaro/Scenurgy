import type {
  AssetBounds,
  AssetConstruction,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { parseLocalId } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { components, slots } from "./materials";
import type { Part } from "./materials";
import type { ImperialParameters } from "./parameters";
import { driveStations } from "./drive-layout";
import { mb2Dock, mb2DockAir, subtractDockAir, dockSides } from "./hangar-mounts";
import { beam, doorEdge, hangar, nose, shuttle, skin, stern } from "./layout";

/** Three independent (position, normal) float triples and three 16-bit
 * indices cost at most 78 bytes per triangle, before shared corners.
 */
export const limits = [50000, 23000, 8500].map((maxTriangles, level) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
  // At distance, regroup small frames and panel strips within a service bay.
  // Keep a conservative allowance for the coarsest changes in their spacing.
  deviation: level === 0 ? 0 : level === 1 ? 12 : 35,
}));
const id = (name: string) => parseLocalId(name, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Admitted ship controls. @returns LOD-independent contacts and semantic hierarchy.
 * All parts use the hull drawing as their local frame. A name such as
 * drive.port.nozzle thus indexes real faces in ship coordinates even in a
 * batch containing all seven bells. Applying the station twice would move it.
 */
export function construction(p: ImperialParameters, fittedRooms = false): AssetConstruction {
  const s = p.length / 1600;
  const metric = ([x, y, z]: Vec3): Vec3 => [s * x, s * y, s * z];
  const colliders: ColliderRecipe[] = [];
  const rooms = fittedRooms ? mb2DockAir(1) : [];
  /** @param part - Contact owner. @param key - Name within that part.
   * @param centre - Drawing-space centre. @param size - Full extents in reference metres.
   */
  function box(part: Part, key: string, centre: Vec3, size: Vec3) {
    if (rooms.length && (part === "portDeck" || part === "starboardDeck")) {
      const [x, y, z] = centre,
        [w, h, d] = size;
      const stock: AssetBounds = {
        min: [x - w / 2, y - h / 2, z - d / 2],
        max: [x + w / 2, y + h / 2, z + d / 2],
      };
      const pieces = rooms.reduce<AssetBounds[]>(
        (blocks, air) => blocks.flatMap((b) => subtractDockAir(b, air)),
        [stock],
      );
      if (pieces.length !== 1 || pieces[0] !== stock) {
        for (const [i, piece] of pieces.entries()) {
          const [a, b, c] = piece.min,
            [e, f, g] = piece.max;
          fittedBox(
            part,
            key + ".cell" + i,
            [(a + e) / 2, (b + f) / 2, (c + g) / 2],
            [e - a, f - b, g - c],
          );
        }
        return;
      }
    }
    fittedBox(part, key, centre, size);
  }
  /** Publish one remaining positive-volume solid, scaling only at this boundary. */
  function fittedBox(part: Part, key: string, centre: Vec3, size: Vec3) {
    colliders.push({
      id: id(part + "." + key),
      part: id(part),
      response: "solid",
      pose: { position: metric(centre), rotation: origin.rotation },
      shape: { kind: "box", size: metric(size) },
    });
  }
  /** @param part - Rounded fixture. @param centre - Reference centre. @param r - Unscaled radius. */
  function sphere(part: Part, centre: Vec3, r: number) {
    colliders.push({
      id: id(part + ".shell"),
      part: id(part),
      response: "solid",
      pose: { position: metric(centre), rotation: origin.rotation },
      shape: { kind: "sphere", radius: r * s },
    });
  }
  // Trim the longitudinal hull strips at the two mouths BEFORE subdividing.
  // This keeps the open shafts free even where a side changes width with Z.
  // The 100 m pitch limits longitudinal slope error at strip ends to 3.1 m.
  const stations = [stern, hangar.aft, hangar.fore, shuttle.aft, shuttle.fore, nose];
  for (const [i, a] of stations.entries()) {
    const b = stations[i + 1];
    if (b === undefined) break;
    const well = a === hangar.aft ? hangar : a === shuttle.aft ? shuttle : undefined;
    const first = well?.half ?? 0;
    const n = Math.ceil((b - a) / 100),
      step = (b - a) / n;
    for (let j = 0; j < n; j++) {
      const key = "s" + String(i) + "." + String(j),
        z = a + (j + 0.5) * step;
      // Use more cross strips at the broad stern. Their stepped approximation
      // is for rigid contact only. Vision uses the actual sloping triangles.
      const count = Math.ceil((beam(z) - first) / 100),
        dx = (beam(z) - first) / count;
      for (const side of [-1, 1]) {
        for (let k = 0; k < count; k++) {
          const x = side * (first + (k + 0.5) * dx);
          box(
            side < 0 ? "portDeck" : "starboardDeck",
            key + "." + String(k),
            [x, 0, z],
            [dx, 2 * skin(x, z), step],
          );
        }
      }
      if (!well) continue;
      // Roof contact starts exactly at the ceiling. A ship-wide solid box
      // here would prevent a visitor entering the hangar with both doors open.
      const h = skin(first, z) - well.ceiling;
      box(
        well === hangar ? "bayRoof" : "forwardBay",
        key,
        [0, well.ceiling + h / 2, z],
        [first * 2, h, step],
      );
    }
  }
  // Split the inclined shutters into short contact strips. Their centreline
  // edges follow the same percentage as the visible leaves, including 0 and 100.
  const edge = doorEdge(p.hangarOpen),
    width = hangar.half + 5 - edge;
  for (const sign of [-1, 1]) {
    const x = sign * (edge + width / 2),
      dz = (hangar.fore - hangar.aft) / 8;
    for (let i = 0; i < 8; i++) {
      const z = hangar.aft + dz * (i + 0.5);
      box(
        sign < 0 ? "portDoor" : "starboardDoor",
        "leaf" + String(i),
        [x, -skin(x, z), z],
        [width, 3, dz],
      );
    }
    box(
      sign < 0 ? "portGantry" : "starboardGantry",
      "carrier",
      [sign * 67, -21, 93.5],
      [14, 9, 283],
    );
    sphere(sign < 0 ? "domePort" : "domeStarboard", [sign * 111, 323, -510], 17.5);
  }
  if (fittedRooms) {
    const d = mb2Dock,
      cheek = d.roomWidth / 2 - d.halfWidth,
      top = d.roomHeight - d.clearHeight;
    for (const side of dockSides) {
      const x = side * d.centerX;
      for (const wing of [-1, 1])
        box(
          "bay",
          "dock." + side + ".jamb." + wing,
          [x + wing * (d.halfWidth + cheek / 2), d.floor + d.roomHeight / 2, d.z - 0.06],
          [cheek, d.roomHeight, 0.12],
        );
      box(
        "bay",
        "dock." + side + ".lintel",
        [x, d.floor + d.clearHeight + top / 2, d.z - 0.06],
        [2 * d.halfWidth, top, 0.12],
      );
      box(
        "bay",
        "dock." + side + ".apron",
        [(side * hangar.half) / 2, d.floor - 1, d.z + 2.25],
        [hangar.half, 2, 4.5],
      );
    }
  }
  // Contacts inscribed in the main masses of the terraced island, command
  // block and the round ventral projection, all measured from the same keel.
  box("terraceBase", "lower", [0, 93, -400], [296, 59, 418]);
  box("terraceMiddle", "step", [0, 135, -445], [220, 46, 310]);
  box("terraceCrown", "upper", [0, 177, -484], [159, 52, 219]);
  box("bridgeNeck", "pylon", [0, 231, -510], [51, 68, 54]);
  box("bridgeCore", "command", [0, 278, -510], [260, 34, 54]);
  sphere("bulb", [0, -40, -388], 89);
  for (const drive of driveStations) {
    // Main bells extend 60 m aft of the transom, the smaller bells 40 m.
    const depth = drive.main ? 60 : 40,
      span = drive.main ? 78 : 43;
    box(drive.id, "shaft", [drive.x, drive.y, stern - depth / 2], [span, span, depth]);
  }
  const port = id("dock");
  // The resident bridge supplies surveyed panes after the exterior provider has
  // validated. Never promise that the removed dummy strip is emitted by that hull.
  const exactParts = components
    .filter((c) => !fittedRooms || c.id !== "bridgeWindows")
    .map((c) => id(c.id));
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    // Leave a metre at the side flange and lower pole, and space above the
    // twin domes for the sensor comb. Bow and nozzle lips set the exact length.
    bounds: { min: metric([-456, -130, -800]), max: metric([456, 355, 800]) },
    parts: components.map(({ id: name, type, parent }) => ({
      id: id(name),
      pose: origin,
      type: starKey("Imperial" + type),
      ...(parent ? { parent: id(parent) } : {}),
    })),
    slots: slots(p),
    colliders,
    body: { kind: "kinematic" },
    supports: [],
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    // The port marks the roof centre. Its 5 cm fit tolerance is in real metres
    // regardless of class scale. Closing the entrance never moves the datum.
    attachments: [
      {
        id: port,
        part: id("bayRoof"),
        contract: starKey("ventralDock"),
        pose: {
          position: metric([0, hangar.ceiling, (hangar.aft + hangar.fore) / 2]),
          rotation: origin.rotation,
        },
        required: true,
        tolerance: 0.05,
        version: 1,
      },
    ],
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: limit.deviation * s,
      ports: [port],
      exactParts,
    })),
  };
}
