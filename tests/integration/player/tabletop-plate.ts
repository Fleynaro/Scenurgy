import { strict as assert } from "node:assert";
import { writeFile } from "node:fs/promises";
import { crc32, deflateSync } from "node:zlib";
import {
  applyPose,
  rotateVector,
  validatePreparedAsset,
  type GalleryMesh,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import type { JoinedFloorDisplayProof } from "../../../apps/client/composition/site/floor-recipient";
import { createThumbnail } from "../../../apps/client/gallery/rendering/thumbnail";
import { projectPreview } from "../../../apps/client/rendering/preview-projection";

interface MeasuredView {
  readonly proof: JoinedFloorDisplayProof;
  readonly geometry: SiteGeometry;
  readonly triangles: number;
  readonly benchTriangles: number;
}
interface Ink {
  readonly model: GalleryModel;
  readonly counterMeshes: number;
}

/** @param view - Existing independently verified, indexed near draw and actual receiver.
 * @returns Exactly the registered Workbench and its committed kettle, in the same
 * centred metres as the Player. The room is deliberately not in the CPU cutaway. */
function readModel({ proof, geometry, triangles, benchTriangles }: MeasuredView): Ink {
  const { site, asset, edge, finishes } = proof;
  const counter = site.plan.placed.find(({ id }) => "site:" + id === edge.from)?.id;
  assert(counter && finishes && geometry.detail === "near");
  const middle = (site.plan.size * site.plan.cellSize) / 2;
  const position = (p: ArrayLike<number>, i: number): Vec3 => [
    Number(p[3 * i]),
    Number(p[3 * i + 1]),
    Number(p[3 * i + 2]),
  ];
  const bench: GalleryMesh[] = [];
  for (const batch of geometry.batches) {
    const ranges = batch.parts.filter(({ owner }) => owner === counter);
    if (!ranges.length) continue;
    const p: number[] = [],
      n: number[] = [],
      color: number[] = [];
    // Copy only the selected owner's actual triangle corners, not every
    // vertex in the scene-wide material buffers. No altered geometry is drawn.
    for (const { firstFace, faceCount } of ranges)
      for (let i = firstFace * 3; i < (firstFace + faceCount) * 3; i++) {
        const j = Number(batch.indices[i]);
        p.push(...position(batch.positions, j));
        n.push(...position(batch.normals, j));
        color.push(...batch.colors.subarray(4 * j, 4 * j + 4));
      }
    bench.push({
      part: counter,
      material: batch.material,
      color: [1, 1, 1],
      positions: new Float32Array(p),
      normals: new Float32Array(n),
      colors: new Float32Array(color),
      indices: Uint32Array.from({ length: p.length / 3 }, (_, i) => i),
    });
  }
  const kettle: GalleryMesh[] = [];
  const { output } = projectPreview(
    validatePreparedAsset(asset.recipe),
    proof.geometry,
    "tabletop-plate",
  );
  const srgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
  for (const batch of output.meshes) {
    const p = new Float32Array(batch.positions.length);
    const n = new Float32Array(batch.normals.length);
    for (let i = 0; i < p.length / 3; i++) {
      const [x, y, z] = applyPose(position(batch.positions, i), asset.pose);
      p.set([x - middle, y, z - middle], i * 3);
      n.set(rotateVector(position(batch.normals, i), asset.pose.rotation), i * 3);
    }
    for (const surface of batch.surfaces) {
      const material = finishes.factors(surface.appearance);
      assert(material);
      const {
        albedo: [r, g, b],
        emission: [er, eg, eb],
      } = material;
      const opacity = finishes.opacity(surface.appearance);
      kettle.push({
        part: surface.part,
        material: surface.appearance,
        color: [srgb(r), srgb(g), srgb(b)],
        positions: p,
        normals: n,
        indices: batch.indices.subarray(
          surface.firstIndex,
          surface.firstIndex + surface.indexCount,
        ),
        // The existing CPU card light uses one colour-independent multiplier.
        // The native finish palette was already checked by the joined reader.
        emission: (er + eg + eb) / (r + g + b || 1),
        ...(opacity === undefined ? {} : { opacity }),
      });
    }
  }
  const faces = (meshes: readonly GalleryMesh[]) =>
    meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  assert.equal(faces(bench), benchTriangles);
  assert.equal(faces(kettle), triangles);
  return { model: { meshes: [...bench, ...kettle] }, counterMeshes: bench.length };
}

type Bounds = readonly [left: number, top: number, right: number, bottom: number];
const W = 880,
  H = 626,
  azimuth = 0.52;
/** @param source - Real checked draw streams in one common frame.
 * @returns Full native CPU card and the subject footprint used only to choose a zoom.
 * The separately masked bench cannot alter the shared camera fit. */
function draw(source: Ink) {
  const rgba = createThumbnail(source.model)(azimuth, W, H);
  const mask = createThumbnail({
    meshes: source.model.meshes.map((m, i) =>
      i < source.counterMeshes ? { ...m, opacity: 0 } : m,
    ),
  })(azimuth, W, H);
  let left = W,
    right = 0,
    top = H,
    bottom = 0;
  for (let i = 0; i < W * H; i++) {
    if (Number(mask[i * 4 + 3]) < 200) continue;
    left = Math.min(left, i % W);
    right = Math.max(right, (i % W) + 1);
    top = Math.min(top, Math.floor(i / W));
    bottom = Math.max(bottom, Math.floor(i / W) + 1);
  }
  assert(right - left > 25 && bottom - top > 25, "empty native kettle crop");
  return { rgba, bounds: [left, top, right, bottom] as const satisfies Bounds };
}

/** @param rgba - Native card pixels. @param bounds - Half-open image rectangle.
 * @returns A local lossless PNG embedded into the evidence plate, not a GPU screenshot. */
function png(rgba: Uint8ClampedArray, [left, top, right, bottom]: Bounds) {
  const w = right - left,
    h = bottom - top;
  const rows = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    const i = ((y + top) * W + left) * 4;
    rows.set(rgba.subarray(i, i + w * 4), y * (w * 4 + 1) + 1);
  }
  const u32 = (value: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(value);
    return b;
  };
  const chunk = (id: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(id), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", Buffer.concat([u32(w), u32(h), Buffer.from([8, 6, 0, 0, 0])])),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

/** @param views - Live committed and ordinary cold draw, interleaved for each original power state.
 * @returns A deterministic, self-contained two-column CPU plate. Its image is
 * evidence of recovered shapes and pose only, not lighting or viewport performance. */
export async function writeTabletopPlate(views: readonly MeasuredView[]) {
  const [electricLive, electricCold, hearthLive, hearthCold] = views;
  assert(electricLive && electricCold && hearthLive && hearthCold && views.length === 4);
  const powered = readModel(electricCold),
    hearth = readModel(hearthCold);
  assert.deepEqual(powered, readModel(electricLive));
  assert.deepEqual(hearth, readModel(hearthLive));
  const a = draw(powered),
    b = draw(hearth);
  const crop: Bounds = [
    Math.max(0, Math.min(a.bounds[0], b.bounds[0]) - 30),
    Math.max(0, Math.min(a.bounds[1], b.bounds[1]) - 17),
    Math.min(W, Math.max(a.bounds[2], b.bounds[2]) + 30),
    Math.min(H, Math.max(a.bounds[3], b.bounds[3]) + 38),
  ];
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1420" height="1000" viewBox="0 0 1420 1000" font-family="DejaVu Sans,sans-serif" fill="#e9eff2">',
    "<title>Actual accepted native kettles and Workbench after ordinary cold Continue; CPU mesh projection</title>",
    '<rect width="1420" height="1000" fill="#141d25"/>',
    '<text x="48" y="51" font-size="20" fill="#72d9d2">SCENURGY · VERIFIED NATIVE STOCK</text>',
    '<text x="48" y="108" font-size="45" font-weight="bold">One worktop, two native kettles</text>',
    '<text x="48" y="150" font-size="22" fill="#b8c9d4">Same authored room and vessel request. The original local electric-supply fact selects the mount.</text>',
  ];
  for (const [i, [picture, evidence]] of (
    [
      [a, electricCold],
      [b, hearthCold],
    ] as const
  ).entries()) {
    const x = 46 + 675 * i;
    const at = (offset: number) => String(x + offset);
    const pictureTag = (pixels: string, y: number, h: number) =>
      '<image x="' +
      at(22) +
      '" y="' +
      String(y) +
      '" width="610" height="' +
      String(h) +
      '" href="data:image/png;base64,' +
      pixels +
      '"/>';
    svg.push(
      '<rect x="' + at(0) + '" y="188" width="653" height="715" rx="18" fill="#24323b"/>',
      '<text x="' +
        at(27) +
        '" y="235" font-size="29" font-weight="bold">' +
        (i ? "Unpowered · hearth feet" : "Powered · electric dock") +
        "</text>",
      pictureTag(png(picture.rgba, [0, 0, W, H]), 244, 361),
      '<line x1="' + at(28) + '" x2="' + at(625) + '" y1="609" y2="609" stroke="#526671"/>',
      pictureTag(png(picture.rgba, crop), 616, 224),
      '<text x="' +
        at(27) +
        '" y="875" font-size="21" fill="#b5c6cf">' +
        String(evidence.proof.contacts.length) +
        (i ? " verified soles" : " verified dock contact") +
        " · " +
        evidence.triangles.toLocaleString("en-US") +
        " kettle triangles" +
        "</text>",
    );
  }
  svg.push(
    '<text x="48" y="950" font-size="21" fill="#72d9d2">CPU RASTER OF VERIFIED COLD MESHES</text>',
    '<text x="530" y="950" font-size="20" fill="#b8c9d4">Room omitted for inspection · not a Player screenshot · no collision or heat simulation</text>',
    "</svg>",
  );
  const file = svg.join("\n") + "\n";
  assert(Buffer.byteLength(file) < 750_000, "comparison plate outgrew its evidence budget");
  await writeFile("tests/integration/player/tabletop-plate.svg", file);
}
