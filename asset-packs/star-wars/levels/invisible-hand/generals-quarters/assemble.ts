import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildModule } from "@scenurgy/levels-pack";
import { buildObservationDeck } from "../kit";
import { deckInput, type Detail, type QuartersControls } from "./controls";
import { local } from "./identity";
import { appendObservationBay, appendMullion, bayStations, verifyBayJoin } from "./observation-bay";
import { appendAftBulkhead } from "./bulkhead";
import { appendCeiling } from "./roof";
import { inherit, install, type FittingEdits } from "./install";
import { planGeneralsQuarters } from "./plan";
import { finish } from "./resident";
import { temperDeck } from "./patina";
import { Shell, origin } from "./stock";
import { appendStrut } from "./strut";
import { appendCatwalks } from "./catwalk";

/** @param draw - A batched room mesh. @returns Whether it belongs to the common exterior skin. */
export function isQuartersEnvelopePart(draw: GalleryMesh): boolean {
  return /^quarters\.(cut|hull|roof|aft)$/.test(draw.part);
}

/** @param lod - Render level. @param input - Fitted room controls.
 * @returns Only the common pressure envelope, without floor or furniture.
 * Both ship variants use the exact same glazing, partitions and roof. */
export function buildGeneralsQuartersEnvelope(lod: Detail, input: Partial<QuartersControls>) {
  const plan = planGeneralsQuarters({ ...input, lod });
  const shell = new Shell(plan.c, lod);
  appendPressureEnvelope(shell, plan);
  return shell.finish();
}

/** @param lod - Render level. @param input - Low-level editor patch.
 * @param fittings - Optional per-occurrence parameters. @returns The complete
 * architecture, optional presentation, actual contact and fitted interfaces.
 * There is no hidden copy of a ship exterior, World or other room in here. */
export async function buildGeneralsQuarters(
  lod: Detail = 0,
  input: Partial<QuartersControls> = {},
  fittings: FittingEdits = {},
) {
  const plan = planGeneralsQuarters({ ...input, lod }),
    { c, layout, port, socket } = plan;
  const k = new Shell(c, lod),
    draws: GalleryMesh[] = [],
    solids: Float32Array[] = [];
  const deck = await buildObservationDeck(lod, deckInput(c), layout);
  inherit(k, deck.construction);
  draws.push(...temperDeck(plan, deck.meshes));
  solids.push(deck.contact);
  k.attachments.push(port, {
    ...deck.threshold,
    id: local("quarters.landing"),
    part: local("quarters"),
    pose: { ...origin, position: socket.at },
  });
  const { bays, wall } = appendPressureEnvelope(k, plan);
  appendCatwalks(k, plan);
  const fitted = install(k, plan, draws, solids, deck.contact, fittings);
  if (c.approach) {
    const { mesh, construction, contact } = await buildModule(plan.run, c.seed, lod);
    inherit(k, construction);
    draws.push(...mesh);
    solids.push(contact);
  }
  const result = await finish(k, draws, solids);
  return {
    ...result,
    plan,
    bays,
    wall,
    ports: [port],
    mounts: deck.mounts,
    joints: fitted.joints,
    facts: {
      ...result.facts,
      "Levels openings": 1,
      "Window bays": bays.length,
      "Fitted props": fitted.installed,
      "Deck mounts": Object.keys(deck.mounts).length,
    },
  };
}
/** @param k - Target shell. @param plan - Agreed room envelope and sockets.
 * @returns Joined room bays and aft wall. The layout is reused by both LOD variants. */
function appendPressureEnvelope(k: Shell, plan: ReturnType<typeof planGeneralsQuarters>) {
  const { c } = plan;
  const stations = bayStations(plan),
    bays: ReturnType<typeof appendObservationBay>[] = [];
  for (const [i, r] of stations.entries()) {
    const next = stations[i + 1];
    k.layer = i < c.sideBays ? "quarters.cut" : "quarters.hull";
    appendMullion(k, "riser." + String(i), r);
    if (!next) break;
    const q = appendObservationBay(k, "bay." + String(i), r, next);
    const prev = bays.at(-1);
    if (prev) verifyBayJoin({ port: prev.exit, pose: prev.pose }, { port: q.entry, pose: q.pose });
    bays.push(q);
  }
  const wall = appendAftBulkhead(k, plan);
  const first = bays[0],
    last = bays.at(-1);
  if (!first || !last) throw RangeError("Missing side panels");
  verifyBayJoin({ port: wall.right, pose: wall.pose }, { port: first.entry, pose: first.pose });
  verifyBayJoin({ port: last.exit, pose: last.pose }, { port: wall.left, pose: wall.pose });
  appendCeiling(k, plan);
  return { bays, wall };
}

export type QuartersComponent = "observation-bay" | "support-strut" | "aft-bulkhead";
/** @param kind - A reusable architectural element. @param lod - Representation.
 * @param input - Same controls as in the room. These are fresh assemblies with
 * their own contacts and datums, not hidden subsets of an instantiated room. */
export async function buildQuartersComponent(
  kind: QuartersComponent,
  lod: Detail = 0,
  input: Partial<QuartersControls> = {},
) {
  const plan = planGeneralsQuarters({ ...input, lod, cutaway: false, approach: false }),
    { c } = plan;
  const k = new Shell(c, lod);
  if (kind === "observation-bay") {
    const ribs = bayStations(plan),
      j = c.sideBays + Math.floor(c.bays / 2);
    const a = ribs[j],
      b = ribs[j + 1];
    if (!a || !b) throw RangeError("Missing central observation bay");
    appendObservationBay(k, "bay.central", a, b);
    appendMullion(k, "riser.left", a);
    appendMullion(k, "riser.right", b);
  } else if (kind === "support-strut") {
    if (!Number.isFinite(c.postHeight) || c.postHeight < 6 || c.postHeight > 15)
      throw RangeError("Post height outside domain");
    appendStrut(k, "post.single", [0, 0, 0], c.postHeight);
  } else {
    if (String(kind) !== "aft-bulkhead") throw RangeError("Unknown quarters component");
    appendAftBulkhead(k, plan);
    k.attachments.push(plan.port);
  }
  return finish(k, [], []);
}
