import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { VehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { damageClosures } from "./damage-closures";
import { wheelToe, type DriveDamage, type DriveDamageHit } from "./physics-damage";

interface Sheet {
  mesh: Mesh;
  rest: Float32Array;
  normals: Float32Array;
  mask?: Uint8Array;
  tags?: Uint16Array;
  live?: { positions: Float32Array; normals: Float32Array };
}

/** @param skin - Authored deformation group. Bind after motion partitioning.
 * @returns One event-driven plastic field, no integration loop or damage log.
 * Measured in chassis metres, not the current world/streaming origin.
 * Painted seams, trim and closure edges at the same point sample the same
 * dent, even when they belong to different draws and have different normals. */
export function damageSkin(skin: VehicleChassis["deformation"]) {
  const keys = new Set(skin?.panels);
  const closures = damageClosures(skin?.closures);
  const sheets: Sheet[] = [];
  const limit = skin?.maxDepth ?? 0;
  const pads =
    skin?.pads?.map(({ centre: [x, y, z], half: [w, h, d] }) => ({
      x,
      y,
      z,
      w,
      h,
      d,
      reach: Math.hypot(w, h, d),
    })) ?? [];
  // A bonded patch samples one displacement at its centre. Blend this
  // constraint into the surrounding metal over one mount span: otherwise
  // an embossed glyph could shear through its coarsely triangulated plate.
  const reach = pads.reduce((r, pad) => Math.max(r, pad.reach), 0);
  const centre = new Vector3(),
    inward = new Vector3(),
    crease = new Vector3();
  const p = new Vector3(),
    n = new Vector3(),
    t = new Vector3();
  const inverse = Quaternion.Identity();

  /** @param source - Native rigid draw. @param mesh - Its occurrence.
   * Cabin fittings may share a finish with the shell. Protect any corner
   * also used by a rigid range, without splitting the batch or its indices. */
  function bind(source: GalleryMesh, mesh: Mesh) {
    if (!(limit > 0 && Number.isFinite(limit))) return;
    let mask: Uint8Array | undefined;
    if (source.surfaces?.length) {
      const moving = (s: NonNullable<GalleryMesh["surfaces"]>[number]) =>
        keys.has(s.sourcePart ?? s.part);
      if (!source.surfaces.some(moving)) return;
      if (!source.surfaces.every(moving)) {
        mask = new Uint8Array(source.positions.length / 3);
        for (const range of source.surfaces) {
          const tag = moving(range) ? 1 : 2;
          for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
            const j = Number(source.indices[i]);
            mask[j] = Number(mask[j]) | tag;
          }
        }
      }
    } else if (!keys.has(source.part)) return;
    const tags = closures.bind(source);
    const normals = source.normals ?? mesh.getVerticesData("normal");
    if (normals)
      sheets.push({
        mesh,
        rest: source.positions,
        normals: normals instanceof Float32Array ? normals : Float32Array.from(normals),
        ...(mask && { mask }),
        ...(tags && { tags }),
      });
  }

  function dent(hit: DriveDamageHit) {
    const { x, y, z, nx, ny, nz, severity } = hit;
    // The physical footprint still governs mechanics. A crumple zone
    // folds back from the contact and spreads load over adjoining panels.
    const gain = skin?.crushScale ?? 1;
    const radius = hit.radius * (1 + 0.23 * (gain - 1));
    const length = Math.hypot(nx, ny, nz);
    if (
      !(
        severity > 0 &&
        radius > 0 &&
        hit.depth > 0 &&
        length > 1e-7 &&
        Number.isFinite(x + y + z + length + radius + severity + hit.depth)
      )
    )
      return;
    centre.set(x, y, z);
    inward.set(nx, ny, nz).scaleInPlace(1 / length);
    const release = closures.contact(hit, inward);
    // Offset the crease diagonally, but keep it tangent. A small sideways
    // buckle also breaks the silhouette on grazing hood and roof surfaces.
    crease.set(0.43, Math.abs(inward.y) < 0.9 ? 1 : 0, 0.28);
    inward.scaleAndAddToRef(-Vector3.Dot(crease, inward), crease);
    crease.normalize();
    inward.addInPlaceFromFloats(0.15 * crease.x, 0.15 * crease.y, 0.15 * crease.z).normalize();
    const depth = Math.min(hit.depth * gain, limit, 0.5 * radius);
    const rr = radius * radius,
      frequency = 14 / radius;
    const ripple = 0.045 + 0.1 * Math.min(1, severity);
    for (const sheet of sheets) {
      const { mesh, mask, rest, tags } = sheet;
      const released = tags && release && tags.includes(release.tag);
      // Undo only this moving panel's rigid delta: an open door must
      // collect its own dent rather than dent the place it used to be.
      centre.subtractToRef(mesh.position, p);
      n.copyFrom(inward);
      t.copyFrom(crease);
      if (mesh.rotationQuaternion) {
        mesh.rotationQuaternion.conjugateToRef(inverse);
        p.rotateByQuaternionToRef(inverse, p);
        inward.rotateByQuaternionToRef(inverse, n);
        crease.rotateByQuaternionToRef(inverse, t);
      }
      // A wide batch can span the car, but lamps and other local draws
      // often miss entirely. Babylon maintains these local extents on upload.
      const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
      // The blended lookup can move slightly farther than the half-diagonal.
      const span = radius + 1.25 * reach;
      if (
        !released &&
        (p.x + span <= minimum.x ||
          p.x - span >= maximum.x ||
          p.y + span <= minimum.y ||
          p.y - span >= maximum.y ||
          p.z + span <= minimum.z ||
          p.z - span >= maximum.z)
      )
        continue;
      const current = sheet.live?.positions ?? rest;
      const initial = !sheet.live;
      let dirty = false;
      for (let i = 0; i < current.length; i += 3) {
        if (mask && mask[i / 3] !== 1) continue;
        const a = Number(current[i]),
          b = Number(current[i + 1]),
          c = Number(current[i + 2]);
        let dx = a - p.x,
          dy = b - p.y,
          dz = c - p.z;
        if (dx * dx + dy * dy + dz * dz >= span * span) continue;
        let flex = 1;
        for (const pad of pads) {
          const rz = pad.z - Number(rest[i + 2]);
          if (Math.abs(rz) >= pad.d + pad.reach) continue;
          const rx = pad.x - Number(rest[i]),
            ry = pad.y - Number(rest[i + 1]);
          const gap = Math.max(0, Math.abs(rx) - pad.w, Math.abs(ry) - pad.h, Math.abs(rz) - pad.d);
          if (gap >= pad.reach) continue;
          const u = gap / pad.reach;
          flex = u * u * (3 - 2 * u);
          dx += (1 - flex) * rx;
          dy += (1 - flex) * ry;
          dz += (1 - flex) * rz;
          break;
        }
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= rr) continue;
        let room = initial
          ? 1
          : 1 -
            Math.hypot(a - Number(rest[i]), b - Number(rest[i + 1]), c - Number(rest[i + 2])) /
              limit;
        const tag = tags?.[i / 3];
        if (tag || release) room *= closures.compliance(tag ?? 0, rest, i);
        if (room <= 0.0001) continue;
        // Smooth compact support: both the stroke and the slope vanish
        // exactly at its edge. Repeated hits consume remaining travel.
        const edge = 1 - d2 / rr;
        const phase = (dx * t.x + dy * t.y + dz * t.z) * frequency;
        const fold = 1 - ripple * (1 - Math.cos(phase));
        const stroke = depth * room * edge * edge * fold;
        const { positions, normals } = (sheet.live ??= {
          positions: rest.slice(),
          normals: sheet.normals.slice(),
        });
        positions[i] = a + n.x * stroke;
        positions[i + 1] = b + n.y * stroke;
        positions[i + 2] = c + n.z * stroke;
        // Inverse transpose of I + n*gradient^T at fixed capacity. Preserve authored
        // smoothing islands and untouched normals without scanning faces.
        const radial = (-4 * flex * depth * room * edge * fold) / rr;
        const across = -flex * depth * room * edge * edge * ripple * frequency * Math.sin(phase);
        const gx = dx * radial + t.x * across,
          gy = dy * radial + t.y * across,
          gz = dz * radial + t.z * across;
        let u = Number(normals[i]),
          v = Number(normals[i + 1]),
          w = Number(normals[i + 2]);
        const k = (u * n.x + v * n.y + w * n.z) / (1 + gx * n.x + gy * n.y + gz * n.z);
        u -= k * gx;
        v -= k * gy;
        w -= k * gz;
        const scale = 1 / Math.max(1e-8, Math.sqrt(u * u + v * v + w * w));
        normals[i] = u * scale;
        normals[i + 1] = v * scale;
        normals[i + 2] = w * scale;
        dirty = true;
      }
      // Keep rotated glass, handle and liner in the same paint batches.
      // Rotate even distant travel of that particular leaf, never the
      // neighbouring leaf or the rails that share its finish.
      if (released) {
        const data = (sheet.live ??= { positions: rest.slice(), normals: sheet.normals.slice() });
        release.apply(rest, tags, data.positions, data.normals);
        dirty = true;
      }
      if (!dirty || !sheet.live) continue;
      if (initial) {
        mesh.setVerticesData("position", sheet.live.positions, true);
        mesh.setVerticesData("normal", sheet.live.normals, true);
      } else {
        mesh.updateVerticesData("position", sheet.live.positions, true);
        mesh.updateVerticesData("normal", sheet.live.normals);
      }
    }
  }

  return {
    bind,
    dent,
    repair() {
      closures.repair();
      for (const sheet of sheets)
        if (sheet.live) {
          sheet.mesh.setVerticesData("position", sheet.rest, false);
          sheet.mesh.setVerticesData("normal", sheet.normals, false);
          delete sheet.live;
        }
    },
    dispose() {
      sheets.length = 0;
    },
  };
}

export type WheelWear = Pick<DriveDamage, "wheels">;

/** @param wheels - Real hub-side parts and camber limits.
 * @returns A post-rotation about each already-steered and sprung hub.
 * Never add to a previous tick's bend or move the stationary hinge. */
export function wheelCamber(wheels: VehicleChassis["wheels"]) {
  const hubs = wheels.flatMap((w) =>
    w.camber
      ? [
          {
            station: w.station,
            parts: w.camber.parts,
            centre: new Vector3(w.x, w.radius, w.z),
            limit: w.camber.radians,
            wear: 0,
            toe: Quaternion.Identity(),
            sine: 0,
            cosine: 1,
          },
        ]
      : [],
  );
  const owners = new Map<string, (typeof hubs)[number]>();
  for (const hub of hubs) for (const part of hub.parts) owners.set(part, hub);
  const axle = Vector3.Right(),
    tilt = Quaternion.Identity();
  const old = new Vector3(),
    next = new Vector3();
  return {
    update(wear?: WheelWear) {
      let changed = false;
      for (const h of hubs) {
        const fraction = Math.min(1, Math.max(0, wear?.wheels[h.station] ?? 0));
        if (h.wear === fraction) continue;
        changed = true;
        h.wear = fraction;
        const toe = wheelToe(h.centre.x, h.centre.z, fraction);
        h.toe.set(0, Math.sin(toe / 2), 0, Math.cos(toe / 2));
        h.sine = Math.sin((fraction * h.limit) / 2);
        h.cosine = Math.cos((fraction * h.limit) / 2);
      }
      return changed;
    },
    apply(owner: string, mesh: Mesh) {
      const h = owners.get(owner),
        rotation = mesh.rotationQuaternion;
      if (!h?.wear || !rotation) return;
      h.centre.rotateByQuaternionToRef(rotation, old);
      // Rolling leaves the axle direction unchanged. Tilt about the
      // steered forward, not chassis +Z, to keep projected toe exactly
      // aligned with the contact model even on full steering lock.
      axle.rotateByQuaternionToRef(rotation, next);
      tilt.set(-next.z * h.sine, 0, next.x * h.sine, h.cosine).normalize();
      h.toe.multiplyToRef(tilt, tilt);
      tilt.multiplyToRef(rotation, rotation);
      h.centre.rotateByQuaternionToRef(rotation, next);
      mesh.position.addInPlaceFromFloats(old.x - next.x, old.y - next.y, old.z - next.z);
    },
  };
}
