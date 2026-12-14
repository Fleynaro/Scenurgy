import { buildModule, type Cell, type Run } from "@scenurgy/levels-pack";
import type { Instance, PageInput, XZ } from "../contracts";
import { fail, type Chamber, type Passage } from "./geometry";

/** @param r - Solved chamber in Director space. @returns Native local
 * polygon and ports. Keep metre floats near zero even in distant pages:
 * rounding the world transform into each vertex would reopen hairline seams.
 * Levels headings run from +X to +Z, the presentation yaw the reverse. */
export function localCell(r: Chamber): Cell {
  const { cell, point, yaw } = r;
  const u = Math.cos(yaw),
    v = Math.sin(yaw);
  function local(x: number, z: number): readonly [number, number] {
    const dx = x - point.x,
      dz = z - point.z;
    return [dx * u - dz * v, dx * v + dz * u];
  }
  return {
    ...cell,
    at: [0, 0, 0],
    outline: cell.outline.map(([x, z]) => local(x, z)),
    ports: cell.ports.map((s) => {
      const [x, z] = local(s.at[0], s.at[2]);
      return { ...s, at: [x, 0, z], yaw: s.yaw + yaw };
    }),
  };
}

export function centre(run: Run): XZ {
  return { x: (run.a.at[0] + run.b.at[0]) / 2, z: (run.a.at[2] + run.b.at[2]) / 2 };
}

async function checked(job: PageInput, module: Cell | Run, source: string) {
  try {
    const { mesh } = await buildModule(module, job.map.seed, job.lod, job.signal);
    return mesh;
  } catch (e) {
    if (job.signal?.aborted) fail(source, "Interior construction cancelled", "cancelled");
    fail(
      source,
      "Native shell verification: " + (e instanceof Error ? e.message : "failed"),
      "failed",
    );
  }
}

/** @param job - Immutable worker request. @param r - A solved cell.
 * @returns Fully checked Levels meshes, not a Gallery preview. */
export async function chamber(job: PageInput, r: Chamber): Promise<Instance> {
  const { source, kind, context, yaw, floor } = r;
  const cell = localCell(r);
  const meshes = await checked(job, cell, source);
  const entrance = r.markers.find((p) => p.role === "entry");
  return {
    id: "cell/" + r.id,
    classId: "room",
    providerId: "levels.cell",
    at: { ...r.point, y: r.cell.at[1] },
    yaw,
    source,
    context,
    meshes,
    params: {
      kind: r.markers.some((p) => p.role === "exit") ? "exit" : kind,
      ...(entrance
        ? { entryX: entrance.at.x, entryZ: entrance.at.z, entryYaw: entrance.yaw ?? 0 }
        : {}),
      ...(r.markers.length ? { markers: r.markers.map((p) => p.id).join(",") } : {}),
      ...(r.adjacent.length ? { adjacent: r.adjacent.map((id) => "cell/" + id).join(",") } : {}),
      width: cell.width,
      depth: cell.depth,
      height: cell.height,
      floor,
      ports: cell.ports.length,
      entries: cell.ports.filter((p) => p.via.startsWith("entry")).length,
    },
  };
}

/** @param job - Immutable worker request. @param p - Directed run.
 * @returns Local corridor with +/- half length endpoints and actual
 * vertical travel (possibly descending). Landings are separate rooms. */
export async function passage(job: PageInput, p: Passage): Promise<Instance> {
  const { source, context, run } = p;
  const { a, b, length, steps, from, to } = run;
  const rise = b.at[1] - a.at[1],
    yaw = Math.PI / 2 - a.yaw;
  const local: Run = {
    ...run,
    a: { ...a, at: [0, 0, -length / 2], yaw: Math.PI / 2 },
    b: { ...b, at: [0, rise, length / 2], yaw: -Math.PI / 2 },
  };
  const meshes = await checked(job, local, source);
  return {
    id: "link/" + run.id,
    classId: "corridor",
    providerId: "levels.run",
    at: { ...centre(run), y: a.at[1] },
    yaw,
    source,
    context,
    meshes,
    params: {
      width: a.width,
      height: a.height,
      length,
      steps,
      rise,
      from: "cell/" + from,
      to: "cell/" + to,
    },
  };
}
