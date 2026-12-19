import {
  GallerySurfaceMapBudget,
  type LocalPose,
  type AssetBounds,
  type AssetConstruction,
  type AttachmentPort,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { fixed, LevelAssembly } from "../../shared/assembly";
import { buildHangarDeck, type HangarDeckControls } from "../main-hangar-deck";
import { planMainHangar, checkMainSeat, back, floorNormal, type MainPlan } from "./plan";
import { key, local, need } from "./identity";
import { Foundry } from "./metal";
import { wallBay } from "./wall-bay";
import { flightGate } from "./flight-gate";
import { roofTruss } from "./roof-truss";
import type { HangarLod, MainEdits, MainKind } from "./controls";

export const mainBudget = {
  maxTriangles: 260000,
  maxBytes: 36 * 1024 * 1024,
  maxRecords: 48000,
  maxDraws: 88,
};
/** @param m - Full semantic draw. @returns A survey-only projection. Peel
 * the starboard side and ceiling by range, never by camera, renderer names
 * or triangle numbers. Packed positions and normals remain intact. */
export function mainHangarSurvey(m: GalleryMesh): GalleryMesh | undefined {
  if (!m.surfaces?.length) return m;
  const visible = m.surfaces.filter(
    (s) => !/(?:^|\.)main\.(?:roof|side\.starboard)(?:\.|$)/u.test(s.part),
  );
  if (!visible.length) return;
  if (visible.length === m.surfaces.length) return m;
  const indices = new Uint16Array(visible.reduce((n, r) => n + r.indexCount, 0));
  let cursor = 0;
  const surfaces = visible.map((s) => {
    indices.set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), cursor);
    const result = { ...s, firstIndex: cursor };
    cursor += s.indexCount;
    return result;
  });
  return { ...m, indices, surfaces };
}
/** Every resident bounds both its actual collision stream and all optical
 * vertices. Isolated pieces keep their own extents, not a room-sized proxy. */
function measure(complete: GalleryMesh[], contact: Float32Array) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const atlas = new GallerySurfaceMapBudget();
  let bytes = 0,
    triangles = 0;
  for (const points of [contact, ...complete.map((m) => m.positions)]) {
    for (let i = 0; i < points.length; i += 3)
      for (const a of [0, 1, 2] as const) {
        const v = points[i + a] ?? NaN;
        if (!Number.isFinite(v)) throw RangeError("Non-finite hangar stock");
        min[a] = Math.min(min[a], v);
        max[a] = Math.max(max[a], v);
      }
  }
  for (const m of complete) {
    triangles += m.indices.length / 3;
    bytes +=
      m.positions.byteLength +
      m.indices.byteLength +
      (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) +
      atlas.bytes(m.surfaceMap, m.positions.length / 3);
  }
  return { bounds: { min, max } satisfies AssetBounds, bytes, triangles };
}
/** @param p - Shared room plan. Select one of the real side plates, leaving its original transform intact.
 * All controller-facing sockets refer to the same metre-space points used
 * to cut openings and mount hardware. No preview-only star is registered. */
function sampleBay(p: MainPlan) {
  return need(
    p.bays[
      (p.c.sampleStarboard ? p.c.bays : 0) +
        Math.min(p.c.bays - 1, Math.floor(p.c.bayAt * p.c.bays))
    ],
  );
}
/** Retain the receiving envelope even when the plug faces back at it. */
function sockets(p: MainPlan, kind: MainKind): AttachmentPort[] {
  const plug = (
    face: AttachmentPort,
    name: string,
    rotation: LocalPose["rotation"],
  ): AttachmentPort => ({
    ...face,
    id: local("main." + name + ".back"),
    pose: { ...face.pose, rotation },
    required: true,
  });
  const outlet = p.flight.open ? [p.flight.mouth] : [];
  const upper = [...p.craneSeats, ...p.fanSeats, ...p.cableSeats];
  if (kind === "gate") return [...outlet, plug(p.gateSeat, "gate", back)];
  if (kind === "truss") return [...upper, plug(p.trussSeat, "truss", floorNormal)];
  if (kind === "wall") {
    const b = sampleBay(p),
      q = Math.SQRT1_2;
    return [
      ...(b.door ? [b.door.port] : []),
      plug(b.bearing, "bay", [0, b.side * q, 0, q]),
      ...p.wallSeats.filter((s) => s.id === "main." + b.name + ".tank"),
    ];
  }
  return [
    ...p.doors.map((d) => d.port),
    ...upper,
    ...p.wallSeats,
    p.deckSeat,
    p.trussSeat,
    p.gateSeat,
    ...outlet,
    ...(p.c.throughFlight && p.flight.open ? [p.aftMouth] : []),
    ...p.bays.map((b) => b.bearing),
  ];
}
/** @param kind - Independent fixture or complete superstructure.
 * @param lod - Only one requested LOD is generated.
 * @param edits - Physical layout and material controls.
 * @returns A signed physical shell. It deliberately omits the floor so
 * another compatible deck may own its contacts, support and markings. */
async function fabricate(kind: MainKind, lod: HangarLod, p: MainPlan) {
  const w = new Foundry(p, lod);
  const complete = w.pour(() => {
    if (kind === "room" || kind === "gate") flightGate(w, true);
    if (kind === "room") flightGate(w, false);
    if (kind === "room") for (const b of p.bays) wallBay(w, b);
    if (kind === "wall") wallBay(w, sampleBay(p));
    if (kind === "room" || kind === "truss") roofTruss(w);
  });
  const contact = new Float32Array(w.contact),
    ports = sockets(p, kind);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const { bounds, bytes, triangles } = measure(complete, contact),
    exact = [...new Set(w.slots.map((s) => s.part))];
  if (
    !contact.length ||
    bytes > mainBudget.maxBytes ||
    triangles > mainBudget.maxTriangles ||
    w.parts.length + w.slots.length + ports.length > mainBudget.maxRecords
  )
    throw RangeError("Main hangar architecture budget exceeded");
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: w.parts,
    slots: w.slots,
    attachments: ports,
    supports: [],
    bounds,
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("rigid") },
    colliders: [
      {
        id: local("main.shell"),
        part: local("main"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.19, 0.53].map((deviation, level) => ({
      level,
      deviation,
      maxBytes: mainBudget.maxBytes,
      maxTriangles: mainBudget.maxTriangles,
      exactParts: level === lod ? exact : [],
      ports: ports.map((r) => r.id),
    })),
  };
  const meshes =
    p.c.cutaway && kind === "room" ? complete.flatMap((m) => mainHangarSurvey(m) ?? []) : complete;
  const facts = {
    LOD: lod,
    Triangles: triangles,
    "Resident bytes": bytes,
    "Contact faces": contact.length / 9,
    "Actual crew exits": ports.filter((s) => s.contract === "levels:Passage").length,
    "Semantic parts": w.parts.length,
  };
  return { meshes, complete, contact, construction, ports, facts };
}
/** @param kind - Reusable gate, side plate or roof cartridge. Each is
 * authored in the same frame as the entire bay, so its plug and bearing
 * can be compared directly without an inferred centre-of-bounds offset.
 * @param lod - Desired rendering level, not a request to build every level.
 * @param edits - Changes to the parameter controls shown by Models. */
export const buildMainHangarPart = (
  kind: Exclude<MainKind, "room">,
  lod: HangarLod = 0,
  edits: MainEdits = {},
) => fabricate(kind, lod, planMainHangar({ ...edits, lod }, kind));
/** @returns Asymmetric physical walls and actual fittings, without a deck. */
export async function buildMainHangarShell(lod: HangarLod = 0, edits: MainEdits = {}) {
  const p = planMainHangar({ ...edits, lod });
  return { ...p, plan: p, ...(await fabricate("room", lod, p)) };
}
/** @returns Complete room in the shared ship-local frame. Append the
 * independent shell and floor only once. The actual floor mount and whole
 * footprint must both agree before they are eligible for composition. */
export async function buildMainHangar(
  lod: HangarLod = 0,
  edits: MainEdits = {},
  floor: Partial<HangarDeckControls> = {},
) {
  const shell = await buildMainHangarShell(lod, edits),
    p = shell.plan;
  const deck = await buildHangarDeck(lod, floor, {
    width: p.c.width,
    depth: p.c.depth,
    sockets: p.sockets,
  });
  checkMainSeat(p.deckSeat, deck.seat);
  if (deck.plan.w !== p.x || deck.plan.d !== p.z)
    throw RangeError("Flight deck footprint does not fit");
  const b = new LevelAssembly({
    label: "Main hangar",
    path: "/main-hangar",
    fixedReason: key("rigid"),
    accuracy: "conservative",
    budget: mainBudget,
    survey: mainHangarSurvey,
  });
  b.append("shell", fixed, { ...shell, meshes: shell.complete }, p.limits);
  b.append("deck", fixed, deck);
  const assembly = b.finish(lod, p.c.cutaway);
  const facts = {
    LOD: lod,
    Triangles: assembly.triangles,
    "Resident bytes": assembly.bytes,
    "Contact faces": assembly.contact.length / 9,
    "Crew passages": p.sockets.length,
    "Landing pads": deck.plan.pads.length,
    "Semantic parts": assembly.construction.parts.length,
  };
  return {
    ...p,
    plan: p,
    ...assembly,
    ports: assembly.construction.attachments,
    facts,
    shell,
    deck,
  };
}
