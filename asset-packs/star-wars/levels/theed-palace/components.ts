import type { AssetBounds, AttachmentPort } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { planPowerHall } from "../theed-power-core";
import { planNabooHangar } from "../naboo-hangar";
import { palaceDefaults, planPalaceInterior } from "../theed-palace-interiors";
import type { PalaceControls } from "./controls";

/** Only genuine pedestrian apertures belong to the graph. Installed craft,
 * lamps, glazing, the shutter and console mounts are NOT additional halls. */
export interface PalaceMouth {
  readonly socket: Socket;
  readonly port: AttachmentPort;
}
/** Footprints are local oriented boxes. Avoid clamping the 104 m hangar to
 * the 52 m maximum logical room of an ordinary Levels intent. */
export interface RoomShell {
  readonly id: string;
  readonly bounds: AssetBounds;
  readonly mouths: readonly PalaceMouth[];
}
/** @param c - Shared corridor and furniture edits. @returns Original module
 * plans and individually reusable, local sockets. Room-specific defaults live
 * only in those providers. Never instantiate a second through floor beneath a
 * native placeholder, and never allow a standalone demonstration corridor. */
export function palaceRooms(c: PalaceControls) {
  const core = planPowerHall({
    approach: false,
    departure: false,
    cutaway: false,
    portalWidth: c.coreWidth,
    portalHeight: c.height,
    consoles: c.consoles,
    beamColor: c.beamColor,
    seed: c.seed,
  });
  const hangar = planNabooHangar({
    approach: false,
    flightGate: true,
    cutaway: false,
    portalWidth: c.hangarWidth,
    portalHeight: c.height,
    portalX: c.portalX,
    pairs: c.pairs,
    bronze: c.bronzeCraft,
    royal: c.royal,
    boarding: c.royal,
  });
  const common = {
    corridor: false,
    cutaway: false,
    portalWidth: c.width,
    portalHeight: c.height,
    seed: c.seed,
    glassOpacity: c.glass,
  };
  const interiors = {
    foyer: planPalaceInterior({
      ...palaceDefaults.foyer,
      ...common,
      stairRise: c.landing,
      veinStrength: c.vein,
      floorColor: c.floor,
      inlayColor: c.inlay,
      polish: c.polish,
    }),
    northern: planPalaceInterior({ ...palaceDefaults.northern, ...common }),
    federation: planPalaceInterior({ ...palaceDefaults.federation, ...common, rearExit: true }),
    throne: planPalaceInterior({ ...palaceDefaults.throne, ...common, chairs: c.council }),
  };
  const rooms: RoomShell[] = [];
  for (const [id, interior] of Object.entries(interiors)) {
    const { width, depth, height, crown } = interior.c;
    // Half a metre reserves the shell, projecting trim and underside. The
    // handler below compares actual uncut optical bounds to this declaration.
    rooms.push({
      id,
      mouths: interior.mouths,
      bounds: {
        min: [-width / 2 - 0.5, -0.5, -depth / 2 - 0.5],
        max: [width / 2 + 0.5, height + crown + 0.5, depth / 2 + 0.5],
      },
    });
  }
  const r = core.c.radius + 0.5;
  rooms.push(
    {
      id: "core",
      mouths: core.spans,
      bounds: { min: [-r, -core.c.depth, -r], max: [r, core.c.height, r] },
    },
    {
      id: "hangar",
      mouths: [{ socket: hangar.socket, port: hangar.passage }],
      bounds: hangar.bounds,
    },
  );
  return { rooms, core, hangar, interiors };
}
