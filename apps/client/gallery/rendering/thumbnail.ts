import { beamAt, beamCurve } from "./beam-profile";
import type { GalleryMesh, GalleryModel, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { scatteringOpacity } from "./scattering-profile";
import { measureModel, reviewAzimuth, reviewElevation } from "./bounds";

/** Camera-space position and three lit, display-space color components per projected vertex. */
const stride = 6;

/** Read a packed worker stream. The admitted topology fixes slot bounds, and a malformed
 * frame fails explicitly rather than choosing an unrelated vertex.
 * @param data - Immutable numeric source. @param offset - Zero-based component index.
 * @returns The component, throwing for missing data.
 */
function component(data: ArrayLike<number>, offset: number): number {
  const value = data[offset];
  if (value === undefined) throw new RangeError("Missing gallery geometry component");
  return value;
}

/** @param value - Linear radiance. @returns Clipped sRGB channel in byte units. */
function encode(value: number): number {
  return (
    255 *
    (value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(Math.min(value, 1), 1 / 2.4) - 0.055)
  );
}

/** @param value - Authored sRGB fraction. @returns Corresponding scene-linear albedo. */
function linear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

/** Decode sRGB bytes once, shared by all accepted card pixels. */
const srgbBytes = Float32Array.from({ length: 256 }, (_, i) => linear(i / 255));

/**
 * @param map - Validated north-first texture.
 * @param u - Interpolated periodic longitude. @param v - Clamped latitude or a signed stock tile.
 * @param rgba - Owned scratch for linear RGB plus independent raster alpha.
 */
function sampleMap(map: GallerySurfaceMap, u: number, v: number, rgba: Float32Array): void {
  const { width, height, rgba: p } = map;
  const x = u * width - 0.5,
    y = v * height - 0.5;
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const sx = x - x0,
    sy = y - y0;
  const a = (x0 & (width - 1)) * 4,
    b = ((x0 + 1) & (width - 1)) * 4;
  const first =
    (map.repeatV ? y0 & (height - 1) : Math.max(0, Math.min(height - 1, y0))) * width * 4;
  const next =
    (map.repeatV ? (y0 + 1) & (height - 1) : Math.max(0, Math.min(height - 1, y0 + 1))) * width * 4;
  const aa = (1 - sx) * (1 - sy),
    ba = sx * (1 - sy),
    ab = (1 - sx) * sy,
    bb = sx * sy;
  for (let c = 0; c < 3; c++) {
    rgba[c] =
      aa * component(srgbBytes, component(p, first + a + c)) +
      ba * component(srgbBytes, component(p, first + b + c)) +
      ab * component(srgbBytes, component(p, next + a + c)) +
      bb * component(srgbBytes, component(p, next + b + c));
  }
  rgba[3] =
    map.alpha || map.emissionMask
      ? (aa * component(p, first + a + 3) +
          ba * component(p, first + b + 3) +
          ab * component(p, next + a + 3) +
          bb * component(p, next + b + 3)) /
        255
      : 1;
}

/** @param mesh - One indexed draw in the original part frame.
 * @returns Vertex normals; meshes without authored normals use area-weighted outward CCW normals.
 */
function normalsFor(mesh: GalleryMesh): Float32Array {
  if (mesh.normals) return mesh.normals;
  const normals = new Float32Array(mesh.positions.length),
    p = mesh.positions;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = component(mesh.indices, i) * 3,
      b = component(mesh.indices, i + 1) * 3,
      c = component(mesh.indices, i + 2) * 3;
    const ux = component(p, b) - component(p, a),
      uy = component(p, b + 1) - component(p, a + 1),
      uz = component(p, b + 2) - component(p, a + 2);
    const vx = component(p, c) - component(p, a),
      vy = component(p, c + 1) - component(p, a + 1),
      vz = component(p, c + 2) - component(p, a + 2);
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      normals[k] = component(normals, k) + nx;
      normals[k + 1] = component(normals, k + 1) + ny;
      normals[k + 2] = component(normals, k + 2) + nz;
    }
  }
  return normals;
}

/** Projected data remain local to a single preparation and are reused across all card angles. */
interface Draw {
  readonly mesh: GalleryMesh;
  readonly vertices: Float32Array;
  readonly alpha: number;
  /** Linear self-light before the per-texel aperture mask. */
  readonly lamp?: readonly number[];
  /** Interleaved view/key cosines, only for opt-in scattering shells. */
  readonly angles?: Float32Array;
}

/** @param mesh - Authored material and topology. @returns Cached diffuse lighting per vertex.
 * Key and soft sky lights stay fixed in object space as the camera circles it.
 */
function prepare(mesh: GalleryMesh): Draw {
  const normals = normalsFor(mesh),
    base = mesh.color.map(linear);
  const vertices = new Float32Array((mesh.positions.length / 3) * stride);
  const lamp = mesh.surfaceMap?.emissionMask
    ? base.map((channel) => channel * (mesh.emission ?? 0))
    : undefined;
  const angles = mesh.scatteringShell
    ? new Float32Array((mesh.positions.length / 3) * 2)
    : undefined;
  for (let i = 0; i < normals.length / 3; i++) {
    const x = component(normals, i * 3),
      y = component(normals, i * 3 + 1),
      z = component(normals, i * 3 + 2);
    const length = Math.hypot(x, y, z) || 1;
    const incidence = (-0.32 * x + 0.77 * y + 0.55 * z) / length;
    if (angles) angles[i * 2 + 1] = incidence / Math.hypot(0.32, 0.77, 0.55);
    const key = Math.max(0, incidence);
    const fill = Math.max(0, (0.75 * x + 0.48 * y - 0.45 * z) / length);
    // Ordinary cards retain their fixed diffuse rig. An optical shell instead
    // modulates coverage from its signed incidence at each projected sample.
    const light = angles ? 1.18 : 0.34 + (0.17 * (y / length + 1)) / 2 + 0.87 * key + 0.3 * fill;
    for (let channel = 0; channel < 3; channel++) {
      const radiance =
        component(base, channel) *
        ((mesh.colors?.[i * 4 + channel] ?? 1) * (mesh.unlit ? 1 : light) +
          (lamp ? 0 : (mesh.emission ?? 0)));
      vertices[i * stride + 3 + channel] = mesh.surfaceMap ? radiance : encode(radiance);
    }
  }
  return {
    mesh,
    vertices,
    ...(lamp && { lamp }),
    alpha: mesh.opacity ?? 1,
    ...(angles ? { angles } : {}),
  };
}

/** Target for one transparent, orthographic card. Larger depth is nearer to the camera. */
interface Frame {
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  depth: Float32Array;
  texel: Float32Array;
}

/** @param frame - Owned RGBA and depth buffers.
 * @param draw - Projected vertices and actual material.
 * @param face - Offset into the original index buffer.
 * Rasterize at pixel centers with interpolated colors, real depth testing and source-over transparency.
 */
function triangle(frame: Frame, draw: Draw, face: number): void {
  const { vertices: v, mesh } = draw,
    { width, height, rgba, depth, texel } = frame;
  const ia = component(mesh.indices, face),
    ib = component(mesh.indices, face + 1),
    ic = component(mesh.indices, face + 2);
  const a = ia * stride,
    b = ib * stride,
    c = ic * stride;
  const ax = component(v, a),
    ay = component(v, a + 1),
    bx = component(v, b),
    by = component(v, b + 1),
    cx = component(v, c),
    cy = component(v, c + 1);
  const dx1 = bx - ax,
    dy1 = by - ay,
    dx2 = cx - ax,
    dy2 = cy - ay,
    area = dx1 * dy2 - dy1 * dx2;
  // Screen Y is downward, so a front-facing CCW triangle has negative area.
  // An analytic column already represents both intersections of the optical volume.
  if (Math.abs(area) < 1e-7 || ((draw.angles || mesh.frontFacesOnly) && area >= 0)) return;
  const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
    x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
    y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  const du = dy2 / area,
    dv = -dy1 / area;
  const map = mesh.surfaceMap;
  const aa = draw.alpha * (mesh.colors?.[ia * 4 + 3] ?? 1),
    ab = draw.alpha * (mesh.colors?.[ib * 4 + 3] ?? 1),
    ac = draw.alpha * (mesh.colors?.[ic * 4 + 3] ?? 1);
  for (let y = y0; y <= y1; y++) {
    let u = ((x0 + 0.5 - ax) * dy2 - (y + 0.5 - ay) * dx2) / area,
      w = (dx1 * (y + 0.5 - ay) - dy1 * (x0 + 0.5 - ax)) / area;
    for (let x = x0; x <= x1; x++, u += du, w += dv) {
      const t = 1 - u - w;
      if (Math.min(t, u, w) < -1e-6) continue;
      const pixel = y * width + x,
        offset = pixel * 4,
        z = t * component(v, a + 2) + u * component(v, b + 2) + w * component(v, c + 2);
      if (z <= component(depth, pixel)) continue;
      if (map) {
        const { uv } = map;
        sampleMap(
          map,
          t * component(uv, ia * 2) + u * component(uv, ib * 2) + w * component(uv, ic * 2),
          t * component(uv, ia * 2 + 1) +
            u * component(uv, ib * 2 + 1) +
            w * component(uv, ic * 2 + 1),
          texel,
        );
      }
      if (map?.alphaCutoff !== undefined) {
        if (component(texel, 3) < map.alphaCutoff) continue;
        texel[3] = 1;
      }
      const optical = draw.angles;
      const opacity =
        mesh.scatteringShell && optical
          ? scatteringOpacity(
              mesh.scatteringShell,
              t * component(optical, ia * 2) +
                u * component(optical, ib * 2) +
                w * component(optical, ic * 2),
              t * component(optical, ia * 2 + 1) +
                u * component(optical, ib * 2 + 1) +
                w * component(optical, ic * 2 + 1),
            )
          : Math.min(1, Math.max(0, t * aa + u * ab + w * ac)) *
            (map && !draw.lamp ? component(texel, 3) : 1);
      if (opacity <= 0) continue;
      if (!mesh.scatteringShell && opacity >= 0.999) depth[pixel] = z;
      const behind = ((1 - opacity) * component(rgba, offset + 3)) / 255,
        combined = opacity + behind;
      for (let j = 0; j < 3; j++) {
        const color =
          t * component(v, a + 3 + j) + u * component(v, b + 3 + j) + w * component(v, c + 3 + j);
        const emission = draw.lamp ? component(draw.lamp, j) * component(texel, 3) : 0;
        const radiance = map ? encode(color * component(texel, j) + emission) : color;
        rgba[offset + j] = (radiance * opacity + component(rgba, offset + j) * behind) / combined;
      }
      rgba[offset + 3] = 255 * combined;
    }
  }
}

/** @param frame - Transparent card and its opaque Z pass. @param mesh - Authored beam draw.
 * @param project - Same orthographic projection as the hilt. @param scale - Pixels/metre.
 * This is display-only coverage; the enclosing faces never enter thumbnail sorting. */
function filament(
  frame: Frame,
  mesh: GalleryMesh,
  project: (point: NonNullable<GalleryMesh["opticalBeam"]>["start"]) => readonly [number, number, number],
  scale: number,
): void {
  const p = mesh.opticalBeam;
  if (!p) return;
  const [x0, y0, z0] = project(p.start), [x1, y1, z1] = project(p.end);
  const ux = x1 - x0, uy = y1 - y0, len = Math.hypot(ux, uy);
  const r = p.radius * scale;
  const gap = Math.max(1, (beamCurve.extentBase + beamCurve.extentGrow * p.bloom) * r);
  const w = frame.width, h = frame.height;
  for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - gap)); y < Math.min(h, Math.ceil(Math.max(y0, y1) + gap)); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - gap)); x < Math.min(w, Math.ceil(Math.max(x0, x1) + gap)); x++) {
      const dx = x + 0.5 - x0, dy = y + 0.5 - y0;
      const along = len > 0.0001 ? (dx * ux + dy * uy) / len : 0;
      const t = len > 0.0001 ? Math.max(0, Math.min(1, along / len)) : z1 > z0 ? 1 : 0;
      const i = y * w + x;
      if (z0 + t * (z1 - z0) <= component(frame.depth, i)) continue;
      const tail = (len - along) / r;
      if (len > 0.5 && p.tip === "flat" && tail < -0.24) continue;
      const taper = p.tip === "needle" ? 0.16 + 0.84 * Math.max(0, Math.min(1, tail / 3)) : 1;
      const d = Math.hypot(dx - t * ux, dy - t * uy) / (r * taper);
      const light = beamAt(d, p.bloom, p.white);
      if (light.alpha < 0.001) continue;
      const at = i * 4;
      const under = component(frame.rgba, at + 3) / 255;
      const alpha = light.alpha + under * (1 - light.alpha);
      for (let j = 0; j < 3; j++) {
        const glow = 255 * (light.white + (1 - light.white) * component(mesh.color, j));
        frame.rgba[at + j] = Math.min(255, (glow * light.alpha + component(frame.rgba, at + j) * under) / alpha);
      }
      frame.rgba[at + 3] = 255 * alpha;
    }
  }
}

/** @param model - Immutable worker-owned geometry. The closure borrows the arrays until the sheet is complete.
 * @returns A synchronous frame renderer. Angle is azimuth offset in radians; dimensions are pixels
 * (1–1024 per axis). Every call returns new tightly packed, unpremultiplied RGBA bytes for transfer.
 */
export function createThumbnail(
  model: GalleryModel,
): (angle: number, width: number, height: number) => Uint8ClampedArray<ArrayBuffer> {
  const { center, size, span } = measureModel(model);
  const elevation = reviewElevation(size),
    sky = Math.sin(elevation),
    horizon = Math.cos(elevation);
  const draws = model.meshes.map(prepare);
  // A single fit across all azimuths prevents breathing as the mouse scrubs. Tight swept
  // bounds from actual vertices avoid wasting the corners of a box around a tapered crown.
  let radius = 0,
    top = -Infinity,
    bottom = Infinity;
  for (const { mesh } of draws)
    for (const i of mesh.indices) {
      const p = mesh.positions,
        r = Math.hypot(component(p, i * 3) - center[0], component(p, i * 3 + 2) - center[2]),
        h = component(p, i * 3 + 1) - center[1];
      radius = Math.max(radius, r);
      top = Math.max(top, h * horizon + r * sky);
      bottom = Math.min(bottom, h * horizon - r * sky);
    }
  return (angle, width, height) => {
    if (
      !Number.isFinite(angle) ||
      ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 1024)
    )
      throw new RangeError("Invalid turntable frame");
    const frame: Frame = {
      width,
      height,
      rgba: new Uint8ClampedArray(width * height * 4),
      depth: new Float32Array(width * height).fill(-Infinity),
      texel: new Float32Array(4),
    };
    const sin = Math.sin(reviewAzimuth + angle),
      cos = Math.cos(reviewAzimuth + angle);
    const scale = Math.min(
      (0.89 * width) / Math.max(2 * radius, span * 0.001),
      (0.86 * height) / Math.max(top - bottom, span * 0.001),
    );
    const ox = width / 2,
      oy = height * 0.495 + ((top + bottom) / 2) * scale;
    // An elliptical contact falloff keeps the transparent card legible over either theme.
    const footY = oy + ((size[1] * horizon) / 2) * scale,
      rx = Math.max(2, scale * Math.hypot(size[0] * sin, size[2] * cos) * 0.57),
      ry = Math.max(1.4, sky * scale * Math.hypot(size[0] * cos, size[2] * sin) * 0.47);
    for (let y = Math.max(0, Math.floor(footY - ry)); y < Math.min(height, footY + ry); y++) {
      for (let x = Math.max(0, Math.floor(ox - rx)); x < Math.min(width, ox + rx); x++) {
        const d = ((x - ox) / rx) ** 2 + ((y - footY) / ry) ** 2;
        if (d < 1) frame.rgba[(y * width + x) * 4 + 3] = 48 * (1 - d) ** 2;
      }
    }
    const translucent: { draw: Draw; face: number; depth: number }[] = [];
    for (const draw of draws) {
      const { mesh, vertices: v } = draw;
      if (mesh.opticalBeam) continue;
      for (let i = 0; i < mesh.positions.length / 3; i++) {
        const x = component(mesh.positions, 3 * i) - center[0],
          y = component(mesh.positions, 3 * i + 1) - center[1],
          z = component(mesh.positions, 3 * i + 2) - center[2];
        const radial = x * cos + z * sin,
          k = i * stride;
        v[k] = ox + (x * sin - z * cos) * scale;
        v[k + 1] = oy - (y * horizon - radial * sky) * scale;
        v[k + 2] = radial * horizon + y * sky;
        if (draw.angles && mesh.normals) {
          const n = mesh.normals;
          draw.angles[i * 2] =
            (component(n, i * 3) * cos + component(n, i * 3 + 2) * sin) * horizon +
            component(n, i * 3 + 1) * sky;
        }
      }
      for (let face = 0; face < mesh.indices.length; face += 3) {
        const a = component(mesh.indices, face),
          b = component(mesh.indices, face + 1),
          c = component(mesh.indices, face + 2);
        if (
          draw.angles ||
          draw.alpha < 0.999 ||
          (mesh.surfaceMap?.alpha && mesh.surfaceMap.alphaCutoff === undefined) ||
          (mesh.colors &&
            Math.min(
              component(mesh.colors, a * 4 + 3),
              component(mesh.colors, b * 4 + 3),
              component(mesh.colors, c * 4 + 3),
            ) < 0.999)
        ) {
          translucent.push({
            draw,
            face,
            depth:
              component(v, a * stride + 2) +
              component(v, b * stride + 2) +
              component(v, c * stride + 2),
          });
        } else triangle(frame, draw, face);
      }
    }
    translucent.sort((a, b) => a.depth - b.depth);
    for (const { draw, face } of translucent) triangle(frame, draw, face);
    for (const { mesh } of draws) {
      if (!mesh.opticalBeam) continue;
      filament(frame, mesh, ([px, py, pz]) => {
        const x = px - center[0], y = py - center[1], z = pz - center[2];
        const radial = x * cos + z * sin;
        return [ox + (x * sin - z * cos) * scale, oy - (y * horizon - radial * sky) * scale, radial * horizon + y * sky];
      }, scale);
    }
    return frame.rgba;
  };
}
