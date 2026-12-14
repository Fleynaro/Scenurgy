import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { VehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { drawScraps, drop, extract, type Section } from "./damage-scraps";
import { scuff, reveal, type Chip, type Scraps } from "./damage-scuffs";
import type { DriveGround } from "./contact";
import type { DriveDamageHit } from "./physics-damage";

type Finish = NonNullable<VehicleChassis["finishDamage"]>;
interface Group {
  spec: Finish["assemblies"][number];
  outward: Vector3;
  sections: Section[];
  dose: number;
  lamp?: Mesh;
  liner?: Mesh;
  debris?: ReturnType<typeof drop>;
}

interface Sheet {
  source: GalleryMesh;
  mesh: Mesh;
  spans: { firstIndex: number; indexCount: number }[];
  chips: Chip[];
  layer?: Mesh;
  loose?: Group;
}

/** @param rig - Authored contact groups installed at this LOD.
 * @param parent - Moving chassis reference.
 * @returns Session-local damage. Use bind on the prepared draw partition,
 * dent immediately after plastic deformation and frame after setting the
 * chassis pose. With no collisions this owns no extra Babylon resource. */
export function damageParts(rig: VehicleChassis, parent: TransformNode) {
  const finish = rig.finishDamage;
  const state = { paint: 0, lamps: 0, bumpers: 0 };
  const owners = new Map<string, Group>();
  const skirts = new Map<string, Group>();
  const panels = new Set(rig.deformation?.panels);
  const groups: Group[] = [];
  const sheets: Sheet[] = [];
  // Do not stack coplanar paint marks when the same point is hit
  // twice. Bent sheets still resample their clips on every new strike.
  const contacts: { at: Vector3; axis: Vector3; radius: number }[] = [];
  const hidden = new Map<Mesh, { source: GalleryMesh; visible: GalleryMesh["indices"] }>();
  for (const spec of finish?.assemblies ?? []) {
    const group = {
      spec,
      outward: Vector3.FromArray(spec.outward).normalize(),
      sections: [],
      dose: 0,
    };
    for (const key of spec.parts) {
      if (owners.has(key)) throw Error("Duplicate contact stock: " + key);
      owners.set(key, group);
    }
    if (spec.skirt) skirts.set(spec.skirt.part, group);
    groups.push(group);
  }
  let fragments: PBRMaterial | undefined, primer: PBRMaterial | undefined;
  function material(paint = false) {
    const known = paint ? primer : fragments;
    if (known) return known;
    const next = new PBRMaterial(paint ? "drive.exposed" : "drive.scraps", parent.getScene());
    next.roughness = paint ? 0.58 : 0.48;
    next.metallic = paint ? 0.53 : 0.19;
    next.backFaceCulling = false;
    next.twoSidedLighting = true;
    // Bare primer is exactly coplanar with its substrate. Bias only the
    // cut-out, never the shell or the post-impact world-space debris.
    if (paint) {
      next.zOffset = -1.5;
      primer = next;
    } else fragments = next;
    return next;
  }
  function bind(source: GalleryMesh, mesh: Mesh) {
    if (!finish) return;
    const spans: Sheet["spans"] = [];
    const released = new Map<Group, Sheet["spans"]>();
    function loose(group: Group, firstIndex: number, indexCount: number) {
      if (!painted) return;
      const bank = released.get(group) ?? [];
      bank.push({ firstIndex, indexCount });
      released.set(group, bank);
    }
    const painted = finish.paint.materials.includes(source.material);
    const add = (part: string, firstIndex: number, indexCount: number) => {
      const skirt = skirts.get(part);
      const aperture = skirt?.spec.skirt;
      // Split at authored stock boundaries BEFORE paint admission. Thus
      // even a scuff from *before* release cannot float over missing trim.
      if (skirt && aperture) {
        const y = (i: number) => Number(source.positions[Number(source.indices[i]) * 3 + 1]);
        const low = (i: number) => Math.max(y(i), y(i + 1), y(i + 2)) <= aperture.ceiling;
        const end = firstIndex + indexCount;
        while (firstIndex < end) {
          const start = firstIndex,
            lower = low(start);
          do {
            firstIndex += 3;
          } while (firstIndex < end && low(firstIndex) === lower);
          if (lower) {
            loose(skirt, start, firstIndex - start);
            skirt.sections.push({
              source,
              mesh,
              firstIndex: start,
              indexCount: firstIndex - start,
              brittle: false,
              skirt: true,
            });
          } else if (painted && panels.has(part))
            spans.push({ firstIndex: start, indexCount: firstIndex - start });
        }
        return;
      }
      const group = owners.get(part);
      if (group) {
        if (group.spec.kind === "bumper") loose(group, firstIndex, indexCount);
        group.sections.push({
          source,
          mesh,
          firstIndex,
          indexCount,
          brittle: group.spec.lenses?.includes(source.material) ?? false,
        });
      } else if (painted && panels.has(part)) spans.push({ firstIndex, indexCount });
    };
    if (source.surfaces?.length)
      for (const range of source.surfaces)
        add(range.sourcePart ?? range.part, range.firstIndex, range.indexCount);
    else add(source.part, 0, source.indices.length);
    if (spans.length) sheets.push({ source, mesh, spans, chips: [] });
    for (const [loose, spans] of released) sheets.push({ source, mesh, spans, loose, chips: [] });
  }
  // Never re-index the source: an unrelated plate, the other lamp and
  // possibly a closure share this finish. Degenerate just the released
  // ranges, preserving every other index and every semantic offset.
  function conceal(group: Group, dirty: Set<Mesh>) {
    for (const { source, mesh, firstIndex, indexCount } of group.sections) {
      const data = hidden.get(mesh) ?? { source, visible: source.indices.slice() };
      data.visible.fill(Number(source.indices[firstIndex]), firstIndex, firstIndex + indexCount);
      hidden.set(mesh, data);
      dirty.add(mesh);
    }
  }
  const impact = new Vector3(),
    inward = new Vector3(),
    q = new Vector3(),
    n = new Vector3(),
    v = new Vector3();
  const inverse = Quaternion.Identity();
  function local(mesh: Mesh) {
    impact.subtractToRef(mesh.position, q);
    n.copyFrom(inward);
    if (mesh.rotationQuaternion) {
      mesh.rotationQuaternion.conjugateToRef(inverse);
      q.rotateByQuaternionToRef(inverse, q);
      n.rotateByQuaternionToRef(inverse, n);
    }
  }
  // Evaluate actual installed corners. A diagonal light's bounding box
  // includes empty air. The damaged lens and its aperture act as one unit.
  function pulse(group: Group, hit: DriveDamageHit) {
    const rr = hit.radius * hit.radius;
    let best = rr;
    for (const { source, mesh, firstIndex, indexCount } of group.sections) {
      local(mesh);
      const p = mesh.getVerticesData("position") ?? source.positions;
      for (let i = firstIndex; i < firstIndex + indexCount; i++) {
        const offset = Number(source.indices[i]) * 3;
        Vector3.FromArrayToRef(p, offset, v);
        best = Math.min(best, Vector3.DistanceSquared(v, q));
        // Impact coordinates refer to the pre-crush exterior. A deep first
        // hit should not spare the very stock it has just pushed inward.
        if (p !== source.positions) {
          Vector3.FromArrayToRef(source.positions, offset, v);
          best = Math.min(best, Vector3.DistanceSquared(v, q));
        }
      }
    }
    const incidence = Math.max(0, -Vector3.Dot(inward, group.outward));
    return hit.severity * (1 - best / rr) * (0.55 + 0.45 * incidence);
  }
  function dent(hit: DriveDamageHit) {
    if (
      !finish ||
      !(hit.radius > 0 && hit.depth > 0 && hit.severity > 0) ||
      !Number.isFinite(
        hit.x + hit.y + hit.z + hit.radius + hit.depth + hit.severity + hit.nx + hit.ny + hit.nz,
      )
    )
      return;
    inward.set(hit.nx, hit.ny, hit.nz);
    if (inward.lengthSquared() < 1e-12) return;
    inward.normalize();
    impact.set(hit.x, hit.y, hit.z);
    const dirty = new Set<Mesh>();
    for (const group of groups) {
      if (!group.sections.length) continue;
      if (group.debris) {
        if (group.liner)
          drawScraps(
            extract(group.sections, false, true),
            parent,
            material(),
            "drive.undertray",
            group.liner,
          );
        continue;
      }
      const load = pulse(group, hit);
      if (!load) continue;
      if (!group.lamp) {
        group.dose += load;
        if (group.dose < group.spec.yield) continue;
        conceal(group, dirty);
      }
      if (group.spec.kind === "lamp") {
        if (!group.lamp) state.lamps++;
        group.lamp = drawScraps(
          extract(group.sections, true),
          parent,
          material(),
          "drive.broken-lamp",
          group.lamp,
        );
      } else {
        state.bumpers++;
        // A sealed dull backing follows all later crushes, but never
        // the loose skin. The plate is bolted to this fixed structure.
        if (group.sections.some((s) => s.skirt))
          group.liner = drawScraps(
            extract(group.sections, false, true),
            parent,
            material(),
            "drive.undertray",
          );
        // Do not leave a ghost decal on the new inner backing.
        for (const sheet of sheets) {
          if (sheet.loose !== group) continue;
          for (const chip of sheet.chips) state.paint -= chip.points.length - 2;
          sheet.chips.length = 0;
          sheet.layer?.dispose();
          delete sheet.layer;
        }
        group.debris = drop(extract(group.sections, false), parent, material(), group.outward, hit);
      }
    }
    for (const mesh of dirty) {
      const data = hidden.get(mesh);
      if (data) mesh.setIndices(data.visible);
    }
    // Per-contact and per-vehicle triangle ceilings bound both a large
    // first collision and long sessions with repeated grazes.
    const radius = hit.radius * (0.26 + 0.33 * Math.min(1, hit.severity));
    const repeat = contacts.some(
      (p) =>
        radius < p.radius * 1.08 &&
        Vector3.DistanceSquared(p.at, impact) < (0.16 * p.radius) ** 2 &&
        Vector3.Dot(p.axis, inward) > 0.95,
    );
    let available = repeat ? 0 : Math.min(640, 2400 - state.paint);
    const before = state.paint;
    const tint = Color3.FromInts(
      (finish.paint.exposed >> 16) & 255,
      (finish.paint.exposed >> 8) & 255,
      finish.paint.exposed & 255,
    ).toLinearSpace();
    for (const sheet of sheets) {
      if (sheet.loose?.debris) continue;
      const { source, mesh, spans, chips } = sheet;
      if (hit.severity >= finish.paint.yield && available > 0) {
        local(mesh);
        const count = scuff(source, spans, q, n, radius, available, chips, hit.severity);
        state.paint += count;
        available -= count;
      }
      if (!chips.length) continue;
      const data: Scraps = { positions: [], indices: [], colors: [] };
      reveal(data, chips, mesh.getVerticesData("position") ?? source.positions, tint);
      sheet.layer = drawScraps(data, mesh, material(true), "drive.paint-loss", sheet.layer);
    }
    if (state.paint > before) {
      if (contacts.length >= 16) contacts.shift();
      contacts.push({ at: impact.clone(), axis: inward.clone(), radius });
    }
  }
  function repair() {
    for (const [mesh, { source }] of hidden)
      if (!mesh.isDisposed()) mesh.setIndices(source.indices);
    hidden.clear();
    contacts.length = 0;
    for (const group of groups) {
      group.dose = 0;
      group.lamp?.dispose();
      group.liner?.dispose();
      delete group.liner;
      group.debris?.mesh.dispose();
      delete group.lamp;
      delete group.debris;
    }
    for (const sheet of sheets) {
      sheet.chips.length = 0;
      sheet.layer?.dispose();
      delete sheet.layer;
    }
    primer?.dispose();
    fragments?.dispose();
    primer = fragments = undefined;
    state.lamps = state.bumpers = state.paint = 0;
  }
  return {
    bind,
    dent,
    repair,
    state,
    frame(ox: number, oz: number, dt: number, ground?: Pick<DriveGround, "sample">) {
      if (!state.bumpers) return;
      for (const group of groups) group.debris?.frame(ox, oz, dt, ground);
    },
    dispose() {
      repair();
      owners.clear();
      skirts.clear();
      groups.length = sheets.length = 0;
    },
  };
}
