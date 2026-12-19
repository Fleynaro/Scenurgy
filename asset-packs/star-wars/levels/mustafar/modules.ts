import { cast } from "../death-star/shared/casting";
import type { Socket } from "@scenurgy/levels-pack";
import { validateMechanismManifest, type MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { shop, Frame, type Shop } from "./craft";
import { read, type Detail, type Component, type Edits, type Settings } from "./recipe";
import { instruments, chair, councilTable, light, viewport } from "./fixtures";
import { conference, operations, portal, corridor } from "./rooms";
import { courtyard, dispatch, separator, plant } from "./plant";
import { walkway, collector, landing, balcony } from "./transit";

/** A fixture uses the exact same emitter as an installed occurrence. A
 * separate catalogue entry never needs a second, merely similar, model. */
const emitters: Record<Component, (w: Shop, c: Settings) => Socket[]> = {
  chair: (w, c) => {
    chair(w, "chair", new Frame(), c.backHeight);
    return [];
  },
  table: (w, c) => {
    councilTable(w, "table", new Frame(), c);
    return [];
  },
  console: (w, c) => {
    instruments(w, "desk", new Frame(), c);
    return [];
  },
  light: (w, c) => {
    light(w, "lamp", new Frame(), c.lampLength, c.lampWidth, "warm", true);
    return [];
  },
  window: (w, c) => {
    viewport(w, "window", new Frame(), c, c.paneWidth);
    return [];
  },
  conference,
  operations,
  portal,
  corridor,
  landing,
  balcony,
  collector,
  courtyard,
  dispatch,
  separator,
  plant,
  liftway: (w, c) => walkway(w, c, false, c.gantryRise),
  slope: (w, c) => walkway(w, c, false, 2),
  bridge: (w, c) => walkway(w, c),
  conduit: (w, c) => walkway(w, c, true),
};

/** @param c - Already checked settings. Derived spans are not quantized:
 * rounding a chord to the slider step would open seams at the pad.
 * @returns The complete geometry, dry contacts and single-owner ports. */
export async function castModule(kind: Component, lod: Detail, c: Settings) {
  const w = shop(lod, c),
    sockets: Socket[] = [];
  let first = true;
  const model = await cast(
    w,
    () => {
      const mouths = emitters[kind](w, c);
      if (first) {
        sockets.push(...mouths);
        first = false;
      }
    },
    sockets,
    [],
    c.cutaway,
  );
  if (kind !== "portal") return { ...model, mechanisms: undefined };
  const parts = new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
  const mechanisms: MechanismManifest = {
    schemaVersion: 1,
    controls: [
      {
        id: "open",
        label: "Sliding hatch",
        initial: 1,
        durationTicks: 54,
        outputs: [...parts]
          .filter((id) => id.startsWith("leaf."))
          .map((part) => ({
            kind: "translate",
            part,
            delta: [(part.startsWith("leaf.port") ? -1 : 1) * (c.gateWidth / 2 + 0.047), 0, 0],
          })),
      },
    ],
  };
  validateMechanismManifest(mechanisms, parts);
  return { ...model, mechanisms };
}

/** @param kind - One reusable room, connection or furnishing.
 * @param lod - Geometric detail, from 0 (near) to 2 (far).
 * @param edits - Physical and finish changes, in metres where applicable. */
export function buildMustafarPart(kind: Component, lod: Detail = 1, edits: Edits = {}) {
  return castModule(kind, lod, read(lod, edits));
}
