import { interiorStage } from "../../../shared/interior-stage";
import type { GalleryBuilder, GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildModule } from "@scenurgy/levels-pack";
export { hallSymbols } from "./identity";
import { hallPresets, hallFields, type HallDetail, type HallControls } from "./controls";
import { planPowerHall } from "./plan";
import { HallSurface } from "./surface";
import { perimeter } from "./perimeter";
import { lightColumns } from "./light-columns";
import { decks } from "./decks";
import { hallBudget, hallConstruction } from "./assembly";
export { verifyPowerHall, hallBudget } from "./assembly";

export { matchHallMouth, planPowerHall, hallIntent, type HallPlan } from "./plan";
export { admitHall, hallPresets, hallFields, type HallControls, type HallDetail } from "./controls";

/** @param chunks - Independent structural triangle soups. @returns One owned
 * Float32Array. Avoid spreading whole meshes onto the JavaScript call stack. */
function combine(chunks: readonly Float32Array[]) {
  const contact = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    if (chunk.length % 9 !== 0 || !chunk.every(Number.isFinite))
      throw new RangeError("Invalid hall contact soup");
    contact.set(chunk, at);
    at += chunk.length;
  }
  return contact;
}
/** @param lod - One resident detail level. @param overrides - Independent
 * typed controls. @returns The modular hall and only requested Levels links,
 * in one frame, with both true sockets and a separate physical surface mesh. */
export async function buildPowerHall(lod: HallDetail = 0, overrides: Partial<HallControls> = {}) {
  const plan = planPowerHall({ ...overrides, lod }),
    { c, spans } = plan,
    w = new HallSurface(c, lod);
  perimeter(w);
  lightColumns(w, plan);
  const deck = decks(w, plan);
  const { meshes, contacts, consoles, consoleMounts, bridgePorts, deckJoins, landings } = deck;
  const shell = w.draws();
  contacts.push(new Float32Array(w.contact));
  const corridors: GalleryMesh[] = [],
    runs: Awaited<ReturnType<typeof buildModule>>[] = [];
  for (const { socket, run } of spans) {
    if (socket.via === "entry" ? !c.approach : !c.departure) continue;
    const out = await buildModule(run, c.seed, lod);
    runs.push(out);
    contacts.push(out.contact);
    corridors.push(...out.mesh);
  }
  const contact = combine(contacts);
  const visible = c.cutaway
    ? shell.filter((m) => m.part !== "hall.front" && m.part !== "hall.roof")
    : shell;
  const complete = [...shell, ...meshes, ...corridors],
    output = c.cutaway ? [...visible, ...meshes, ...corridors] : complete;
  const construction = await hallConstruction(plan, shell, deck, runs, contact, complete, lod);
  const triangles = complete.reduce((n, m) => n + m.indices.length / 3, 0);
  const bytes = complete.reduce(
    (n, m) => n + m.positions.byteLength + m.indices.byteLength + (m.normals?.byteLength ?? 0),
    0,
  );
  if (
    triangles > hallBudget.maxTriangles ||
    bytes > hallBudget.maxBytes ||
    construction.parts.length + construction.slots.length > hallBudget.maxRecords
  )
    throw new RangeError("Power hall assembly budget exhausted");
  return {
    meshes: output,
    complete,
    construction,
    contact,
    plan,
    ports: spans.map((s) => s.port),
    consoleMounts,
    bearings: consoles.flatMap((v) => v.bearings),
    deckJoins,
    bridgePorts,
    landings,
    facts: {
      LOD: lod,
      "Levels ports": spans.length,
      "Connected sweeps": Number(c.approach) + Number(c.departure),
      "Ring decks": plan.tiers.length,
      "Light columns": c.beams ? plan.axes.length : 0,
      Consoles: consoles.length,
      "Contact faces": contact.length / 9,
      "Intact mesh bytes": bytes,
      Inspection: c.cutaway ? "Cutaway" : "Intact",
    },
  };
}

/** Static Models adapter only. Assembly, alignment and all geometry are owned
 * by the individual modules; the renderer never learns a Star Wars case. */
export class PowerHallBuilder implements GalleryBuilder {
  readonly id = "theed-power-core";
  readonly name = "Theed Palace Power Core";
  readonly category = "Levels";
  readonly description =
    "Modular shaft hall with luminous columns, independently built ring walks, control balconies and standard Levels mouths.";
  readonly tags = ["Star Wars", "Naboo", "Theed", "hall", "plasma", "bridge", "levels"];
  readonly heavy = true;
  readonly previewImage = new URL("./hall.jpg", import.meta.url).href;
  readonly fields = hallFields;
  readonly presets = hallPresets;
  /** @param values - Complete checked Models data. @returns Standard turntable
   * output; placement evidence and contact soups stay on the builder side. */
  async build(values: GalleryValues) {
    const c = checkedGalleryValues(this, values) as HallControls;
    const { meshes, facts } = await buildPowerHall(c.lod as HallDetail, c);
    return {
      meshes,
      facts,
      stage: interiorStage({
        width: 2 * c.radius,
        depth: 2 * c.radius,
        height: c.height,
        glow: c.glow,
        tint: c.beams ? c.beamColor : c.lightColor,
        accent: c.lightColor,
        cutaway: c.cutaway,
        camera: [
          0.788 * c.radius,
          0.5 * c.height,
          0.46 * c.radius,
          -0.2 * c.radius,
          -0.025 * c.height,
          -0.28 * c.radius,
          0.84,
        ],
      }),
    };
  }
}
export const powerHallGallery = new PowerHallBuilder();
