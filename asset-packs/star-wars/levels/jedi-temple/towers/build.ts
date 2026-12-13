import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { planTower, type TowerLod, type TowerSettings } from "./controls";
import { drum } from "./drum";
import { marquetry, soffit, field } from "./inlay";
import { resident, seatMount } from "./resident";
import { chairAt, seatBuilder } from "./seat";
import { Frame, Stock } from "./stock";

/** @param defaults - Editable architectural defaults. @param lod - One requested
 * detail level. @param edits - Independent geometric and finish choices.
 * @param origin - Optional room-side Levels frame. @returns One connected
 * module, never a Temple layout. Contact, visible surfaces and attachment
 * mounts are transformed from the same local frame about the finished mouth. */
export async function buildTower(
  defaults: TowerSettings,
  lod: TowerLod,
  edits: Partial<TowerSettings>,
  origin?: Socket,
) {
  const p = planTower(defaults, { ...edits, lod }, origin),
    { c, socket, seats } = p;
  const frame = new Frame(socket.at, Math.PI / 2 - socket.yaw);
  const s = new Stock(c, lod, frame);
  const entry = { socket, port: passageAttachment("tower", "tower.passage", socket) };
  const mounts = seats.map(({ yaw, at }, i) =>
    seatMount("tower.mount." + String(i), new Frame(frame.point(...at), frame.angle + yaw)),
  );
  const result = await resident(s, () => {
    s.name("tower.floor", "floor", [0, 0, p.centreZ]);
    s.name("tower.ceiling", "ceiling", [0, c.height, p.centreZ]);
    drum(s, p);
    marquetry(s, p);
    soffit(s, p);
    field(s, p);
    seats.forEach(({ yaw, at }, i) => {
      seatBuilder.fabricate(s, new Frame(at, yaw), "tower.seat." + String(i), chairAt(c, i));
    });
  }, [entry.port, ...mounts]);
  return {
    ...result,
    entry,
    sockets: [socket] as const,
    mounts,
    plan: p,
    facts: {
      ...result.facts,
      "Levels passages": 1,
      "Window bays": c.bays - 1,
      Seats: seats.length,
      "Projected points": c.projection,
      Inspection: c.cutaway ? "Cutaway" : "Intact",
    },
  };
}
