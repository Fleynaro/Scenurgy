import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildHangarEquipment,
  equipmentMount,
} from "../../../props/invisible-hand/hangar-equipment";
import { attestFloor, modulePort } from "../../invisible-hand/contact";
import { LevelAssembly, fixed } from "../../shared/assembly";
import { controls, type Detail, type Edits } from "./controls";
import { key, local } from "./identity";
import { mate, plan, position } from "./plan";
import { Jig } from "./stock";
import { deckChart } from "./lighting";
import { deck } from "./deck";
import { envelope } from "./architecture";
import { buildTempleFlightAperture } from "./flight-aperture";
import { buildTemplePendant } from "./pendant";
import { parkedLaat, verifyParking } from "./parking";

export const templeHangarBudget = {
  maxTriangles: 200000,
  maxDraws: 260,
  maxBytes: 24 * 1024 * 1024,
  maxRecords: 24000,
};

/** Omit just the selected ranges. No camera overrides or second recipe;
 * collision, visible IDs and construction are retained across inspection. */
function survey(draw: GalleryMesh) {
  const keep = draw.surfaces?.filter((s) => !/^hall\.(?:east|roof)(?:\.|$)/u.test(s.part));
  if (!keep?.length) return;
  if (keep.length === draw.surfaces?.length) return draw;
  const indices = new Uint16Array(keep.reduce((n, r) => n + r.indexCount, 0));
  let at = 0;
  const surfaces = keep.map((r) => {
    const firstIndex = at;
    indices.set(draw.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), at);
    at += r.indexCount;
    return { ...r, firstIndex };
  });
  return { ...draw, indices, surfaces };
}

/** Independent deck, rim, repeated lighting cartridges and parked stock.
 * Modes control occupancy, never replace a removed craft with a proxy.
 * Returns a complete building in local metres, not an assembled Temple. */
export async function buildTempleHangar(lod: Detail = 0, edits: Edits = {}) {
  const c = controls({ ...edits, lod }),
    p = plan(c);
  const w = new Jig(c, lod, "room"),
    ships = p.berths.filter((b) => b.occupied);
  const sockets = c.canisters
    ? p.berths.map((b) => ({
        ...equipmentMount("utility-cylinder"),
        id: local("drums." + b.name),
        part: local("root"),
        pose: position(Math.sign(b.at[0]) * (c.aisle / 2 + 9.6), 0, p.d - 4),
        required: false,
      }))
    : [];
  const [hall, rim, lamp, craft] = await Promise.all([
    w.make(() => {
      deck(w, p);
      envelope(w, p);
    }, [...p.attachments, ...sockets]),
    buildTempleFlightAperture(lod, c),
    p.lamps.length ? buildTemplePendant(lod, c) : undefined,
    ships.length ? parkedLaat(c, lod) : undefined,
  ]);
  const assembly = new LevelAssembly({
    path: "/temple-hangar",
    label: "Jedi Temple Hangar",
    budget: templeHangarBudget,
    fixedReason: key("static"),
    accuracy: "conservative",
    survey,
  });
  const chart = lod === 2 ? undefined : deckChart(p, lod);
  hall.meshes = hall.meshes.map((m) => {
    if (m.material !== key("finish.deck") && m.material !== key("finish.inlay")) return m;
    if (chart) return { ...m, surfaceMap: chart(m.positions) };
    // At distance the average albedo replaces the spatial chart. Keep the
    // authored deck luminance stable across this projection-only transition.
    const [r, g, b] = m.color;
    return { ...m, color: [r * 0.62, g * 0.62, b * 0.62] as const };
  });
  assembly.append("hall", fixed, hall);
  const gate = position(...p.gate.pose.position);
  mate(p.gate, rim.construction.attachments[0], gate);
  assembly.append("gate", gate, rim);
  if (lamp)
    for (const seat of p.lamps) {
      const pose = position(...seat.pose.position);
      mate(seat, lamp.construction.attachments[0], pose);
      assembly.append("lamp." + seat.id, pose, lamp, undefined, () => false);
    }
  if (craft)
    for (const b of ships) {
      const pose = position(...b.at);
      verifyParking(hall.contact, craft.construction, pose);
      assembly.append("laat." + b.name, pose, craft);
    }
  if (sockets.length) {
    const group = buildHangarEquipment("utility-cylinder", lod, {
      count: 3,
      columns: 2,
      radius: 0.36,
    });
    const plug = modulePort(group.construction, group.mount);
    // This stock predates opposing face normals. It requires an aligned
    // station frame centred on the deck, opposite to a pendant connection.
    for (const seat of sockets) {
      if (
        plug.contract !== seat.contract ||
        plug.version !== seat.version ||
        Math.hypot(...plug.pose.position) > seat.tolerance ||
        Math.abs(plug.pose.rotation[3]) < 0.99999
      )
        throw Error("Mismatched deck receiver");
      attestFloor(hall.contact, group.construction, seat.pose);
      assembly.append(seat.id, seat.pose, group);
    }
  }
  const built = assembly.finish(lod, c.cutaway);
  const facts = {
    LOD: lod,
    Triangles: built.triangles,
    "Drawing bytes": built.bytes,
    "Contact triangles": built.contact.length / 9,
    "Semantic parts": built.construction.parts.length,
    "Levels mouths": p.sockets.length,
    "Republic Attack Gunships (LAAT/i)": ships.length,
    "Ceiling pendants": p.lamps.length,
  };
  return { ...built, facts, plan: p, sockets: p.sockets, ports: built.construction.attachments };
}
