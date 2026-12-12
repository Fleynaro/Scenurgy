import { expect, it } from "vitest";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import { terrainFrame } from "@scenurgy/nature-pack/elevation/terrain-design";
import { landscapeFixture } from "./landscape-fixture";
import { range, settle } from "./flight-fixture";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";

const W = surfaceCellMetres;
const westShore = { x: -8, z: 1 },
  eastShore = { x: -7, z: 1 };
const eye = { position: [-288, 70, 96] satisfies Vec3, yaw: 0, pitch: -0.5 };

/** @returns Two actual signed wet/wooded owners and a different retained
 * feature namespace. Both roots come from the installed worker, not a custom provider. */
async function habitat() {
  const f = await landscapeFixture();
  try {
    const rootAt = async (cell: SurfaceCell) => {
      const { forest, water } = await f.tile(cell);
      const binding = f.land.forest(cell)?.expected(cell);
      if (!binding || !water?.areaM2) throw Error("Missing real wet habitat fixture");
      const root = decodeTreeTile(forest, binding).candidates[0];
      if (!root) throw Error("Missing actual mixed root");
      return { key: root.key, point: [root.xM, root.heightMm / 1000, root.zM] satisfies Vec3 };
    };
    const west = await rootAt(westShore);
    const east = await rootAt(eastShore);
    const prior = await rootAt({ x: 1, z: 0 });
    const saved: GroundViewpoint = {
      frame: terrainFrame,
      witness: f.land.canopyRecipe,
      centre: eye.position,
      focus: { x: -5, z: 1 },
      yaw: eye.yaw,
      pitch: eye.pitch,
    };
    const foreign = prior.key.slice(0, 64);
    expect(foreign).not.toBe(west.key.slice(0, 64));
    return { saved, east, west, foreign };
  } finally {
    await f.close();
  }
}

type View = Awaited<ReturnType<typeof range>>;
/** @param view - Active native Babylon display. @param cell - Signed tile owner.
 * @returns The real enabled wet surface, not a ground classification. */
function water(view: View, cell: SurfaceCell) {
  const name = ["flight", "Surface water", cell.x, cell.z].join(":");
  const mesh = view.scene.meshes.find((m): m is Mesh => m instanceof Mesh && m.name === name);
  if (!mesh?.isEnabled()) throw Error("Missing visible water mesh");
  return mesh;
}

/** @param water - Enabled actual wet mesh. @param x - Tile-local edge metres.
 * @returns Exact displayed seam ordinates and stage normals, independent of vertex IDs. */
function wetEdge(water: Mesh, x: number) {
  const p = water.getVerticesData("position"),
    n = water.getVerticesData("normal");
  if (!p || !n) throw Error("Unbacked water mesh");
  const out: number[][] = [];
  for (let k = 0; k < p.length; k += 3)
    if (p[k] === x) out.push([Number(p[k + 2]), Number(p[k + 1]), ...n.slice(k, k + 3)]);
  return out.sort((a, b) => Number(a[0]) - Number(b[0]));
}

it("keeps checked forest roots and a real wet seam on overlapping signed cells and cold replay", async () => {
  const a = await habitat();
  const view = await range("compact", a.saved);
  let saved: GroundViewpoint | undefined;
  try {
    expect(await settle(view.flight)).toBe("streaming");
    expect(view.dataset["flightCanopy"]).toBe("compact");
    const origin = view.host.visibleOrigin;
    if (!origin) throw Error("Missing initial signed view");
    const before = water(view, eastShore);
    expect(view.hit(a.east.point, origin).Feature).toBe(a.east.key);
    view.flight.project(eye.position, [-1, 0]);
    expect(await settle(view.flight)).toBe("streaming");
    expect(view.host.visibleOrigin).toEqual({ x: -6, z: 1 });
    if (!view.host.visibleOrigin) throw Error("Missing completed signed view");
    expect(water(view, eastShore)).toBe(before);
    const edge = wetEdge(water(view, westShore), W);
    expect(edge).toHaveLength(14);
    expect(edge).toEqual(wetEdge(before, 0));
    expect(view.hit(a.east.point, view.host.visibleOrigin).Feature).toBe(a.east.key);
    expect(view.hit(a.west.point, view.host.visibleOrigin).Feature).toBe(a.west.key);
  } finally {
    saved = await view.close(eye);
  }
  if (!saved) throw Error("Missing verified bookmark");
  const restored = await range("full", saved);
  try {
    expect(await settle(restored.flight)).toBe("streaming");
    expect(restored.dataset["flightCanopy"]).toBe("full");
    expect(restored.host.visibleOrigin).toEqual({ x: -6, z: 1 });
    if (!restored.host.visibleOrigin) throw Error("Missing cold signed view");
    expect(restored.hit(a.west.point, restored.host.visibleOrigin).Feature).toBe(a.west.key);
    expect(wetEdge(water(restored, westShore), W)).toEqual(wetEdge(water(restored, eastShore), 0));
  } finally {
    await restored.close(eye);
  }
}, 30000);

it("refuses a correctly shaped shoreline canopy with a foreign feature namespace", async () => {
  const a = await habitat();
  const view = await range("compact", a.saved, undefined, false, ({ x, z }) =>
    Promise.resolve(x === westShore.x && z === westShore.z ? "scope:" + a.foreign : undefined),
  );
  const isWestDraw = (name: string) => name.endsWith(":-8:1");
  const premature: string[] = [];
  const allocated = view.scene.onNewMeshAddedObservable.add((mesh) => {
    if (isWestDraw(mesh.name)) premature.push(mesh.name);
  });
  try {
    expect(await settle(view.flight)).toBe("streaming");
    const live = view.host.visibleOrigin;
    if (!live) throw Error("Missing prior safe view");
    const shore = water(view, eastShore),
      visible = () => view.scene.meshes.filter((mesh) => mesh.isEnabled()),
      installed = visible();
    view.flight.project(eye.position, [-1, 0]);
    const status = await settle(view.flight);
    if (status === "streaming" && view.host.visibleOrigin)
      // Old clients really selected the foreign ID in an ordinary Babylon ray.
      expect(view.hit(a.west.point, view.host.visibleOrigin).Feature).toBe(a.west.key);
    expect(status).toBe("blocked");
    expect(view.host.visibleOrigin).toBe(live);
    expect(visible()).toEqual(installed);
    expect(water(view, eastShore)).toBe(shore);
    expect(view.hit(a.east.point, live).Feature).toBe(a.east.key);
    expect(view.dataset["flightWindows"]).toBe("1");
    expect(premature).toEqual([]);
    expect(view.scene.meshes.every((m) => !isWestDraw(m.name))).toBe(true);
  } finally {
    view.scene.onNewMeshAddedObservable.remove(allocated);
    await view.close(eye);
  }
}, 30000);
