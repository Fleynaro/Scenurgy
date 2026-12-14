import { levelView } from "../../shared/view";
import { passageStudy } from "../transfer-corridors/study";
import type { GalleryBuilder, GalleryMesh } from "@scenurgy/asset-sdk";
import { fixed, LevelAssembly } from "../../shared/assembly";
import { buildGeneralsQuarters } from "../generals-quarters";
import { buildTransferCorridor, continueTransfer } from "../transfer-corridors";
import { buildTurboliftLobby, planTurboliftLobby } from "../turbolifts";
import { routeReason } from "./identity";
import { verifyRouteJoin } from "./placement";

type Detail = 0 | 1 | 2;
export interface ObservationRouteEdits {
  readonly room?: NonNullable<Parameters<typeof buildGeneralsQuarters>[1]>;
  readonly transfer?: NonNullable<Parameters<typeof buildTransferCorridor>[1]>;
  readonly vestibule?: NonNullable<Parameters<typeof buildTransferCorridor>[1]>;
  readonly lobby?: NonNullable<Parameters<typeof buildTurboliftLobby>[1]>;
  /** One-based landing on which this route terminates; default is uppermost. */
  readonly connectedLanding?: number;
  readonly cutaway?: boolean;
}

/** Measured over the intact route, independent of inspection geometry. */
const budget = {
  maxTriangles: 360_000,
  maxBytes: 36 * 1024 * 1024,
  maxDraws: 900,
  maxRecords: 30_000,
};

/** @param lod - Shared resident LOD, never changes a pedestrian connection.
 * @param edits - Independent recipes; no fixed translations or scaling of finished geometry.
 * @returns A coherent preview with all Levels seams independently checked. The lobbies
 * and corridor remain usable outside this composition through their own exports. */
export async function buildObservationRoute(lod: Detail = 0, edits: ObservationRouteEdits = {}) {
  const quarters = await buildGeneralsQuarters(lod, {
    ...edits.room,
    approach: false,
    cutaway: false,
    stars: false,
  });
  const corridor = await buildTransferCorridor(
    lod,
    { ...edits.transfer, cutaway: false },
    quarters.plan.socket,
  );
  // The second run reuses the same aperture and material contract. Turn
  // the destination-room frame around to continue away from the first run.
  const continuation = continueTransfer(corridor.exit);
  const vestibule = await buildTransferCorridor(
    lod,
    { length: 4.8, ...edits.vestibule, cutaway: false },
    continuation,
  );
  const liftEdits = { landingCount: 2, ...edits.lobby, cutaway: edits.cutaway ?? false };
  const landing = edits.connectedLanding ?? liftEdits.landingCount;
  if (!Number.isInteger(landing) || landing < 1 || landing > liftEdits.landingCount)
    throw RangeError("Observation route landing is outside the turbolift bank");
  const liftRecipe = { dockedLevel: landing, ...liftEdits };
  // Plan both mounts on the native lift layout. Anchor the lower end only
  // after solving the selected landing's offset, rather than aligning roofs
  // or duplicating a floor pitch. The shaft then runs below the reference
  // connection when the top landing is selected.
  const probe = planTurboliftLobby(liftRecipe, vestibule.exit);
  const selected = probe.mouths[landing - 1];
  if (!selected) throw RangeError("Turbolift bank does not have the requested landing");
  const [x, y, z] = vestibule.exit.at;
  const drop = selected.socket.at[1] - probe.entry.socket.at[1];
  const foyer = await buildTurboliftLobby(lod, liftRecipe, {
    ...vestibule.exit,
    at: [x, y - drop, z],
  });
  const connected = foyer.mouths[landing - 1];
  if (!connected) throw RangeError("Turbolift landing did not materialize");
  const actualPort = quarters.construction.attachments.find(
    (port) => port.id === quarters.plan.port.id,
  );
  const lobbyPort = foyer.construction.attachments.find((port) => port.id === connected.port.id);
  const outgoing = corridor.construction.attachments.find(
    (port) => port.id === "link." + corridor.run.id + ".port.1",
  );
  if (!actualPort || !lobbyPort || !outgoing)
    throw RangeError("Observation route source does not publish its arrival mouth");
  const joins = [
    verifyRouteJoin(
      "quarters",
      quarters.plan.socket,
      corridor.run,
      0,
      actualPort,
      corridor.construction,
    ),
    verifyRouteJoin("transfer", continuation, vestibule.run, 0, outgoing, vestibule.construction),
    verifyRouteJoin(
      "turbolifts",
      connected.socket,
      vestibule.run,
      1,
      lobbyPort,
      vestibule.construction,
    ),
  ];
  // The lift provider owns the parts of the shaft to peel in a survey.
  // Keep every draw for certification, even when the renderer hides it.
  const shownLifts = new Set(foyer.meshes);
  const assembly = new LevelAssembly({
    label: "Invisible Hand observation route",
    path: "/observation-route",
    fixedReason: routeReason,
    accuracy: "conservative",
    budget,
    survey,
  });
  assembly.append("room", fixed, { ...quarters, meshes: quarters.complete });
  assembly.append("transfer", fixed, { ...corridor, meshes: corridor.intact });
  assembly.append("vestibule", fixed, { ...vestibule, meshes: vestibule.intact });
  assembly.append("lifts", fixed, { ...foyer, meshes: foyer.complete }, undefined, (draw) =>
    shownLifts.has(draw),
  );
  const built = assembly.finish(lod, edits.cutaway ?? false);
  return {
    ...built,
    transferRun: corridor.run,
    joins,
    facts: {
      "Connected modules": 4,
      "Verified Levels seams": joins.length,
      "Corridor length (m)": Number((corridor.run.length + vestibule.run.length).toFixed(2)),
      "Lobby floor (m)": Number(connected.socket.at[1].toFixed(2)),
      "Connected landing": landing,
      "Turbolift landings": foyer.mouths.length,
      Inspection: edits.cutaway ? "Cutaway" : "Intact",
    },
  };
}

/** Initial grouping boundary: only overhead covering is removed. Physical
 * attachments and the independently-built shafts are never edited by survey. */
function survey(draw: GalleryMesh): GalleryMesh | undefined {
  const hidden = (part: string) =>
    part.startsWith("room.quarters.cut") || /[.](crown|ceiling|roof)(?:[.]|$)/u.test(part);
  if (hidden(draw.part)) return;
  if (!draw.surfaces?.length) return draw;
  const kept = draw.surfaces.filter((range) => !hidden(range.part));
  if (kept.length === draw.surfaces.length) return draw;
  if (!kept.length) return;
  const sliced = draw.indices.slice(
    0,
    kept.reduce((n, s) => n + s.indexCount, 0),
  );
  let at = 0;
  const surfaces = kept.map((range) => {
    sliced.set(draw.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount), at);
    const firstIndex = at;
    at += range.indexCount;
    return { ...range, firstIndex };
  });
  return { ...draw, indices: sliced, surfaces };
}

export const observationRouteGallery: GalleryBuilder = {
  id: "invisible-hand-observation-route",
  category: "Levels",
  heavy: true,
  previewImage: new URL("./survey.jpg", import.meta.url).href,
  name: "Invisible Hand · Observation Route",
  description: "General’s Quarters to the turbolift lobby through real Levels connections.",
  tags: ["Star Wars", "Invisible Hand", "interior", "corridor", "turbolifts"],
  fields: [
    { key: "cutaway", kind: "toggle", label: "Survey cutaway", group: "Inspection" },
    {
      key: "lod",
      kind: "range",
      label: "Detail level",
      min: 0,
      max: 2,
      step: 1,
      group: "Inspection",
    },
    {
      key: "length",
      kind: "range",
      label: "Transfer length (m)",
      min: 8,
      max: 17,
      step: 0.05,
      group: "Passage",
    },
    { key: "turn", kind: "range", label: "Turn (°)", min: -45, max: 45, step: 1, group: "Passage" },
    {
      key: "approach",
      kind: "range",
      label: "Lift approach length (m)",
      min: 3.5,
      max: 12,
      step: 0.1,
      group: "Passage",
    },
    {
      key: "portalX",
      kind: "range",
      label: "Quarters entrance offset (m)",
      min: -2.5,
      max: 2.5,
      step: 0.05,
      group: "Passage",
    },
    {
      key: "landings",
      kind: "range",
      label: "Turbolift landings",
      min: 1,
      max: 3,
      step: 1,
      group: "Lifts",
    },
  ],
  presets: [
    {
      name: "Observation Deck access",
      description: "Straight approach to the multilevel turbolift shaft.",
      values: {
        cutaway: true,
        lod: 0,
        length: 10.8,
        turn: 0,
        approach: 4.8,
        portalX: 0,
        landings: 2,
      },
    },
    {
      name: "Alternate transfer",
      description: "Longer bent passage, identical Levels contracts.",
      values: {
        cutaway: true,
        lod: 1,
        length: 15,
        turn: 35,
        approach: 6.2,
        portalX: 0.8,
        landings: 3,
      },
    },
  ],
  async build({ cutaway, lod, length, turn, approach, portalX, landings }, project = levelView) {
    if (
      (lod !== 0 && lod !== 1 && lod !== 2) ||
      typeof cutaway !== "boolean" ||
      typeof length !== "number" ||
      typeof turn !== "number" ||
      typeof approach !== "number" ||
      typeof portalX !== "number" ||
      (landings !== 1 && landings !== 2 && landings !== 3)
    )
      throw RangeError("Invalid observation route controls");
    const built = await buildObservationRoute(lod, {
      cutaway,
      transfer: { length, turn },
      room: { portalX },
      vestibule: { length: approach },
      lobby: { landingCount: landings },
    });
    const { width, height } = built.transferRun.a;
    return project(
      {
        meshes: built.meshes,
        facts: built.facts,
        stage: passageStudy(built.transferRun, { width, height, cutaway }),
      },
      built,
    );
  },
};
