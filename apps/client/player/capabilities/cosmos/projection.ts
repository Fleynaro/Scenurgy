import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { CosmosMaterializer } from "@scenurgy/cosmos-pack/world";
import { cosmosPresentation } from "@scenurgy/cosmos-pack/world/input";
import { PlayerRefusal } from "@scenurgy/player-sdk";
import { measure } from "../../../gallery/catalog";
import type { Output } from "../../../gallery/jobs";
import type { GallerySession } from "../../../gallery/session";
import type { ReceivedCosmos } from "./receive";

type Build = Extract<Output, { kind: "build" }>;
type System = ReceivedCosmos["system"];

type Port = Pick<GallerySession, "request">;

/** One typed job on the session's worker. The installed pack supplies every
 * provider key. Layout bytes cannot provide a module, URL or file name.
 * @param worker - The attempt's single transport.
 * @param id - Provider from the installed pack, not the form.
 * @param values - Fully resolved provider controls.
 * @param signal - Abort this consumer while waiting on tessellation.
 * @returns A bounded build reply. Release the callback on every exit. */
async function build(
  worker: Port,
  id: string,
  values: GalleryValues,
  signal: AbortSignal,
): Promise<Build> {
  signal.throwIfAborted();
  let release: (() => void) | undefined;
  let abort: (() => void) | undefined;
  try {
    return await new Promise<Build>((resolve, reject) => {
      abort = () => {
        reject(new DOMException("Space view closed", "AbortError"));
      };
      signal.addEventListener("abort", abort, { once: true });
      // Space stock has no wearable layers, but every Gallery build carries an explicit outfit.
      release = worker.request(
        { kind: "build", key: "cosmos/" + id, values, outfit: [] },
        (output) => {
          if (output.kind === "build") resolve(output);
          else reject(new PlayerRefusal("Could not prepare the verified space view."));
        },
      );
    });
  } finally {
    if (abort) signal.removeEventListener("abort", abort);
    release?.();
  }
}

/** @param worker - One bounded Gallery transport, retired by the owning session.
 * @returns The same installed providers for two separate purposes: body-local
 * physical verification samples and the eventual composed display. */
export function projectionPort(worker: Port) {
  const prepare: CosmosMaterializer = async (id, values, signal) =>
    (await build(worker, id, values, signal)).model;
  const compose = (system: System, signal: AbortSignal) =>
    build(worker, "space-system", cosmosPresentation(system.layout), signal);
  return { prepare, compose };
}

type Mesh = Build["model"]["meshes"][number];

/** One noncollapsed triangle near a body's projected envelope is a necessary
 * display sanity check, not a physical proof. The World host verifies physical
 * samples at a separate resolution, in metres, without the sky or atlas.
 * @param mesh - Draw with validated streams and integral in-range indices.
 * @param center - Projected body origin in viewport units.
 * @param radius - Reference envelope converted to that same projection.
 * @returns False for a displaced or float32-collapsed draw. */
function visible(mesh: Mesh, center: readonly [number, number, number], radius: number) {
  const { positions: p, indices: t } = mesh;
  const [x, y, z] = center;
  // Position uploads are float32; allow a few ULPs of the absolute offset.
  const limit = radius + Math.max(Math.abs(x), Math.abs(y), Math.abs(z), radius) * 2 ** -21;
  for (let i = 0; i < t.length; i += 3) {
    const a = (t[i] ?? 0) * 3,
      b = (t[i + 1] ?? 0) * 3,
      c = (t[i + 2] ?? 0) * 3;
    const ax = p[a] ?? 0,
      ay = p[a + 1] ?? 0,
      az = p[a + 2] ?? 0;
    if ((ax - x) ** 2 + (ay - y) ** 2 + (az - z) ** 2 > limit ** 2) continue;
    const ux = (p[b] ?? 0) - ax,
      uy = (p[b + 1] ?? 0) - ay,
      uz = (p[b + 2] ?? 0) - az;
    const vx = (p[c] ?? 0) - ax,
      vy = (p[c + 1] ?? 0) - ay,
      vz = (p[c + 2] ?? 0) - az;
    if (uy * vz !== uz * vy || uz * vx !== ux * vz || ux * vy !== uy * vx) return true;
  }
  return false;
}

/** @param mesh - Transferred draw, including any batched face owners.
 * @returns Its validated namespace. A foreign, missing or overlapping range
 * cannot be attributed using the coarser batch label. */
function ownerOf(mesh: Mesh) {
  const split = mesh.part.indexOf(".");
  if (mesh.skin || split < 1 || split === mesh.part.length - 1)
    throw Error("Missing space draw ownership");
  const prefix = mesh.part.slice(0, split + 1);
  if (mesh.surfaces) {
    let start = 0;
    for (const face of mesh.surfaces) {
      if (
        !face.part.startsWith(prefix) ||
        !face.slot.startsWith(prefix) ||
        face.firstIndex !== start ||
        !Number.isSafeInteger(face.indexCount) ||
        face.indexCount <= 0 ||
        face.indexCount % 3
      )
        throw Error("Mismatched space surface range");
      start += face.indexCount;
    }
    if (start !== mesh.indices.length) throw Error("Incomplete space surface coverage");
  }
  return mesh.part.slice(0, split);
}

/** @param system - Readback, not the pre-commit form.
 * @param result - Candidate transfer. Validate actual buffers before handing any to WebGL.
 * @returns Draw owners and independently counted streams. A guide cannot satisfy a missing body. */
export function measureProjection(system: System, { model, summary }: Build) {
  const { placements, layout, measurements } = system;
  const stats = measure(model);
  const { facts } = model;
  const guides = new Set(layout.bodies.filter((body) => body.orbit).map((body) => body.id));
  if (
    model.presentation !== "space" ||
    model.rig ||
    stats.bytes !== summary.bytes ||
    stats.triangles !== summary.triangles ||
    stats.vertices !== summary.vertices ||
    stats.size.length !== summary.size.length ||
    stats.size.some((v, i) => v !== summary.size[i]) ||
    stats.triangles > 350_000 ||
    stats.bytes > 64 * 1024 * 1024 ||
    facts?.bodies !== placements.length ||
    facts.draws !== model.meshes.length ||
    facts.streamBytes !== stats.bytes ||
    facts.triangles !== stats.triangles ||
    facts.guides !== guides.size ||
    facts.metresPerUnit !== layout.metresPerUnit ||
    facts.lod !== cosmosPresentation(layout).lod ||
    model.meshes.reduce((count, mesh) => count + (mesh.surfaces?.length ?? 0), 0) > 262_144
  )
    throw Error("Space projection mismatch");

  const bodies = new Map(placements.map((p) => [p.id, p]));
  const physical = new Map(measurements.map((m) => [m.id, m]));
  const visibleBodies = new Set<string>();
  const owners = model.meshes.map((mesh) => {
    const id = ownerOf(mesh);
    if (mesh.background) {
      if (id !== "backdrop" || !mesh.unlit) throw Error("Invalid star background");
      return;
    }
    const body = bodies.get(id);
    const sample = physical.get(id);
    if (!body || !sample || sample.primaryRadiusM !== body.radiusM)
      throw Error("Unbound space draw");
    if (mesh.part === id + ".orbit-guide" || mesh.material === "orbit-guide") {
      if (
        mesh.part !== id + ".orbit-guide" ||
        mesh.material !== "orbit-guide" ||
        !guides.delete(id)
      )
        throw Error("Unexpected orbit guide");
      return;
    }
    const radius = body.displayRadius * Math.max(1, sample.outerRadiusM / body.radiusM);
    if (!visibleBodies.has(id) && visible(mesh, body.displayCenter, radius)) visibleBodies.add(id);
    return body;
  });
  if (
    !model.meshes.some((mesh) => mesh.background) ||
    guides.size ||
    visibleBodies.size !== placements.length
  )
    throw Error("Incomplete space view");
  return { stats, owners };
}
