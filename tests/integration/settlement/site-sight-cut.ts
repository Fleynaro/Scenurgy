import { Ray } from "@babylonjs/core/Culling/ray";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { buildSiteGeometry, solveSite } from "@scenurgy/settlement-pack";
import { inspectResident } from "../../../apps/client/rendering/site/resident-sight";
import { rasterBudget } from "../../../apps/client/rendering/site/raster-budget";
import { signedSections } from "../../../apps/client/rendering/site/signed-sections";

/** @param raster - Require an actual split-edge upload, not a no-op.
 * @returns A real retained survey and a horizontal ray through the inside
 * of an exposed western section, below its lowest nearby surface. */
export function sightCut(raster: boolean) {
  const style = { period: 0.5, richness: 0.45, hue: 55 };
  const result = solveSite({
    seed: 127,
    cellSize: 2,
    size: 15,
    links: [],
    samples: [],
    vegetation: 0.15,
    relief: 1.3,
    rivers: 1,
    lakes: 0,
    style,
    items: [
      {
        id: "stand",
        form: "lamp",
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        style,
      },
    ],
  });
  if (result.kind !== "Witness") throw Error("Missing survey");
  const plan = result.plan,
    geometry = buildSiteGeometry(plan, "near");
  const source = geometry.batches.find((batch) => batch.material === "earth");
  if (!source) throw Error("Missing terrain");
  const draw = raster ? rasterBudget(plan).project(source) : source;
  if (raster && draw.indices.length <= source.indices.length)
    throw Error("Expected real split faces");
  // Use a real triangle centroid rather than a corner (also owned by
  // adjacent faces). The lowest candidate isolates the vertical wall
  // from terrain, shore material and placed assets above.
  let at: Vector3 | undefined;
  const west = (-plan.size * plan.cellSize) / 2;
  for (const run of source.parts)
    if (run.owner === null && run.part === "geologic-section") {
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
        const corners = [0, 1, 2].map((j) =>
          Vector3.FromArray(source.positions, 3 * Number(source.indices[i + j])),
        );
        if (!corners.every((p) => p.x === west)) continue;
        const p = corners.reduce((a, b) => a.add(b)).scale(1 / 3);
        if (!at || p.y < at.y) at = p;
      }
    }
  if (!at) throw Error("No western cut");
  const eye = at.add(new Vector3(-0.5, 0, 0));
  return { plan, geometry, source, draw, eye };
}

/** @param scene - Real Babylon host. @param input - Original and admitted draw.
 * @param observe - Independent observer of the current uploaded index stream.
 * @returns Hit sequence across join, visibility, cold section and toggles.
 * The rear upload uses exactly the same source and alias. Only the
 * **front** upload participates in the signed section switch. */
export function sectionTimeline(
  scene: Scene,
  input: ReturnType<typeof sightCut>,
  observe: (mesh: Mesh, joined: boolean) => void,
) {
  const { eye, source, draw } = input;
  const soil = new PBRMaterial("earth", scene);
  /** @param name - Babylon witness label. @param x - Translation in metres.
   * @returns Independent mesh, shared immutable source. */
  const upload = (name: string, x: number) => {
    const mesh = new Mesh(name, scene);
    const data = new VertexData();
    data.positions = draw.positions;
    data.normals = draw.normals;
    data.colors = draw.colors;
    data.indices = draw.indices;
    data.applyToMesh(mesh, false);
    mesh.material = soil;
    mesh.position.x = x;
    mesh.computeWorldMatrix(true);
    return mesh;
  };
  const front = upload("front", 0),
    rear = upload("rear", 1);
  const visible = new Map([
    [front, draw],
    [rear, draw],
  ]);
  const change = signedSections(front, draw);
  if (!change) throw Error("Missing transition");
  /** @param range - Sight length in metres. @returns The original part
   * under the ray or no opaque hit within that distance. */
  const read = (range: number) => {
    const hit = inspectResident(visible, [eye.x, eye.y, eye.z], [1, 0, 0], range);
    if (hit && !source.parts.includes(hit)) throw Error("Lost original range");
    return hit?.part ?? null;
  };
  /** @param joined - Cover only the front section. @param frontOn - Front enabled.
   * @param rearOn - Rear enabled. @returns Babylon draw pick, sight ending between
   * the two planes and sight including the rear. The ray starts 0.5 m in
   * front of the first draw; its rear therefore lies at 1.5 m. */
  const sample = (joined: boolean, frontOn = true, rearOn = true) => {
    change(joined);
    front.setEnabled(frontOn);
    rear.setEnabled(rearOn);
    observe(front, joined);
    const picked = scene.pickWithRay(
      new Ray(eye, Vector3.Right(), 2),
      (mesh) => mesh.isEnabled() && (mesh === front || mesh === rear),
    );
    return [picked?.pickedMesh?.name ?? null, read(0.8), read(2)];
  };
  try {
    return [
      sample(false),
      sample(true),
      sample(true, false),
      sample(true, true, false),
      sample(true),
      sample(false),
      sample(false, false),
      sample(true),
      sample(false),
    ];
  } finally {
    front.dispose();
    rear.dispose();
    soil.dispose();
  }
}
