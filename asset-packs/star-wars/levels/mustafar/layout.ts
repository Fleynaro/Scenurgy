import { applyPose, type GalleryTextureQuality, type LocalPose } from "@scenurgy/asset-sdk";
import {
  mountMechanismControl,
  validateMechanismManifest,
  type MechanismControl,
  type MechanismManifest,
} from "@scenurgy/asset-sdk/mechanisms";
import type { Socket } from "@scenurgy/levels-pack";
import { fixed, LevelAssembly, scopedLevelId } from "../shared/assembly";
import { key } from "../death-star/station/identity";
import { cut } from "../death-star/shared/casting";
import { read, type Component, type Detail, type Edits, type Settings } from "./recipe";
import { castModule } from "./modules";
import { dockingEdge, half } from "./transit";
import { apronHalf, plantHalf } from "./plant";
import { bankSocket, buildTerrain } from "./terrain";
import { councilDepth } from "./rooms";
import { rightAngle } from "./craft";

type Opening = { readonly id: string; readonly socket: Socket };
const path = "/mustafar";
export const budget = {
  maxTriangles: 350000,
  maxBytes: 48 * 1024 ** 2,
  maxRecords: 65000,
  maxDraws: 600,
};

/** Compare *cast* socket transforms, never just the proposed floor plan.
 * An orphan, a tee with a sealed leg and a coincident double join all fail.
 * Each walking threshold owns exactly one edge in the connected graph. */
function connect(openings: Opening[], modules: number) {
  const joins: { a: Opening; b: Opening }[] = [];
  const pending = new Set(openings);
  for (const a of openings) {
    if (!pending.delete(a)) continue;
    const p = a.socket;
    const candidates = [...pending].filter((b) => {
      const q = b.socket;
      return (
        a.id !== b.id &&
        p.width === q.width &&
        p.height === q.height &&
        p.profile === q.profile &&
        Math.cos(p.yaw - q.yaw) < -0.9999999 &&
        Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1], p.at[2] - q.at[2]) < 1e-5
      );
    });
    const [b] = candidates;
    if (!b || candidates.length !== 1)
      throw RangeError("Ambiguous or loose passage: " + a.id + "." + p.via);
    pending.delete(b);
    joins.push({ a, b });
  }
  const reached = new Set(["valley"]);
  for (let before = -1; before !== reached.size; ) {
    before = reached.size;
    for (const { a, b } of joins)
      if (reached.has(a.id) || reached.has(b.id)) {
        reached.add(a.id);
        reached.add(b.id);
      }
  }
  if (reached.size !== modules) throw RangeError("Disconnected Mustafar installation");
  return joins;
}

/** @param c - Resolved controls. Both framing and docking derive from this
 * survey. The short bank adapter is an explicit accessibility connection,
 * not a claim that a particular offscreen corridor exists in the film. */
export function survey(c: Settings) {
  const east = c.chamberWidth / 2,
    north = c.chamberDepth / 2,
    d = c.gateDepth;
  const entry = -north - d,
    conference = north + d + councilDepth(c) * 0.5;
  return {
    east,
    north,
    d,
    entry,
    conference,
    pad: -71,
    landingZ: -38,
    controlX: -17,
    plantX: 63.5,
    upperX: 24,
    dropZ: -4,
    apron: entry - c.passageDepth,
    gallery: 19.2,
    branch: 18,
    returnZ: 35,
    bankX: bankSocket.at[0],
    bankZ: bankSocket.at[2],
  };
}

/** @param lod - Intact visual tier; does not move a single threshold.
 * @param edits - Configuration for all children, not a second layout DSL.
 * @param quality - Gallery's optical budget for the lava and basalt.
 * @returns Static open-door collision survey and independent wet probes.
 * Render actions are deliberately not a simulated moving physics scene. */
export async function buildMustafar(
  lod: Detail = 1,
  edits: Edits = {},
  quality: GalleryTextureQuality = "standard",
) {
  const c = read(lod, edits),
    s = survey(c);
  const result = new LevelAssembly({
    label: "Mustafar",
    path,
    budget,
    fixedReason: key("rigid"),
    accuracy: "conservative",
    survey: (m) => (m.surfaces ? cut(m)[0] : m),
  });
  const controls: MechanismControl[] = [],
    openings: Opening[] = [];
  const terrain = await buildTerrain(
    lod,
    { lavaDrop: c.lavaDrop, relief: c.relief, flowHeat: c.flowHeat, rockSeed: c.rockSeed },
    quality,
  );
  result.append("valley", fixed, terrain);
  openings.push({ id: "valley", socket: bankSocket });
  // Resolve spans directly from socket faces. Child contacts stay local for
  // the canonical collider digest, while the assembly also exposes a world
  // soup for lightweight offline traversal checks.
  async function add(
    id: string,
    kind: Component,
    x: number,
    z: number,
    angle = 0,
    tweak: Edits = {},
    y = 0,
  ) {
    const child = await castModule(kind, lod, { ...c, ...tweak, cutaway: false });
    const pose: LocalPose = {
      position: [x, y, z],
      rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)],
    };
    result.append(id, pose, child);
    for (const socket of child.sockets)
      openings.push({
        id,
        socket: { ...socket, at: applyPose(socket.at, pose), yaw: socket.yaw - angle },
      });
    for (const ctl of child.mechanisms?.controls ?? [])
      controls.push(
        mountMechanismControl(ctl, { pose, path: [id], part: (p) => scopedLevelId(id, p, path) }),
      );
  }
  function link(
    id: string,
    kind: "bridge" | "slope" | "conduit",
    alongX: boolean,
    across: number,
    start: number,
    end: number,
    height = 0,
  ) {
    const mid = (start + end) / 2;
    if (end - start < 2 || end - start > 40) throw RangeError("Invalid Mustafar span: " + id);
    return add(
      id,
      kind,
      alongX ? mid : across,
      alongX ? across : mid,
      alongX ? rightAngle : 0,
      { length: end - start },
      height,
    );
  }
  await add("pad", "landing", 0, s.pad);
  await link(
    "causeway",
    "bridge",
    false,
    0,
    s.pad + dockingEdge(c.padRadius),
    s.landingZ - apronHalf,
  );
  await add("court", "courtyard", 0, s.landingZ);
  await link("entryWalk", "bridge", false, 0, s.landingZ + apronHalf, s.apron);
  const dispatchEdge = s.controlX + c.observation;
  await link("launchWalk", "bridge", true, s.landingZ, dispatchEdge + s.d, -apronHalf);
  await add("lookoutDoor", "portal", dispatchEdge + s.d / 2, s.landingZ, rightAngle);
  await add("lookout", "dispatch", s.controlX, s.landingZ, -rightAngle);
  // Walk an actual circuit. The uphill side is a reversed traversal of
  // the same grade generator as the downward run on the opposite bank.
  await add(
    "rise",
    "liftway",
    (apronHalf + s.upperX) / 2,
    s.landingZ,
    -rightAngle,
    { length: s.upperX - apronHalf },
    c.gantryRise,
  );
  await link("upper", "conduit", true, s.landingZ, s.upperX, s.plantX - plantHalf, c.gantryRise);
  await add("extraction", "plant", s.plantX, s.landingZ, 0, {}, c.gantryRise);
  const landing = s.landingZ + plantHalf;
  await add(
    "drop",
    "liftway",
    s.plantX,
    (landing + s.dropZ) / 2,
    0,
    { length: s.dropZ - landing },
    c.gantryRise,
  );
  await link("eastSpur", "bridge", false, s.plantX, s.dropZ, s.branch - half);
  await add("eastPier", "balcony", s.plantX, s.branch, 0, { tee: false, turnLeft: true });
  await link("littlePipe", "conduit", true, s.branch, c.reach + 5, s.plantX - half);
  await add("approach", "corridor", 0, s.entry - c.passageDepth / 2);
  await add("entry", "portal", 0, -s.north - s.d / 2);
  await add("war", "operations", 0, 0);
  await add("councilDoor", "portal", 0, s.north + s.d / 2);
  await add("council", "conference", 0, s.conference);
  await add("riverDoor", "portal", s.east + s.d / 2, 0, rightAngle);
  await link("balcony", "bridge", true, 0, s.east + s.d, s.gallery - half);
  await add("elbow", "balcony", s.gallery, 0, rightAngle, { tee: false, turnLeft: true });
  await link("rail", "bridge", false, s.gallery, half, s.branch - half);
  await add("fork", "balcony", s.gallery, s.branch, 0, { tee: true, turnLeft: false });
  await link("duct", "conduit", true, s.branch, s.gallery + half, c.reach - 5);
  await add("arm", "collector", c.reach, s.branch, rightAngle);
  await link("return", "bridge", false, s.gallery, s.branch + half, s.returnZ - half);
  await add("corner", "balcony", s.gallery, s.returnZ, 0, { tee: false, turnLeft: true });
  await link("foot", "bridge", true, s.returnZ, s.bankX + half, s.gallery - half);
  await add("descent", "balcony", s.bankX, s.returnZ, -rightAngle, { tee: false, turnLeft: false });
  await link("ramp", "slope", false, s.bankX, s.returnZ + half, s.bankZ);
  const full = result.finish(lod, c.cutaway);
  const joins = connect(openings, full.occurrences.length);
  const mechanisms: MechanismManifest = { schemaVersion: 1, controls };
  validateMechanismManifest(
    mechanisms,
    new Set(full.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part])),
  );
  return {
    ...full,
    settings: c,
    joins,
    mechanisms,
    hazard: terrain.hazard,
    facts: {
      "Connected modules": full.occurrences.length,
      "Mated passages": joins.length,
      Hatches: controls.length,
      "Intact triangles": full.triangles,
      "Intact draws": full.complete.length,
      "Contact faces": full.contact.length / 9,
      "Lava faces": terrain.hazard.length / 9,
      "Intact bytes": full.bytes,
    },
  };
}
