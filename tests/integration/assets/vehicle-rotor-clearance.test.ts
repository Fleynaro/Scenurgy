import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { mechanismAddressKey, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { parameters } from "@scenurgy/vehicles-pack/motorcycles/parameters";
import { layout } from "@scenurgy/vehicles-pack/motorcycles/layout";
import { compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { expect, it } from "vitest";
import { interval } from "./live-geometry";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

function must<T>(v: T | undefined): T {
  if (v === undefined) throw Error("Missing wheel or guard");
  return v;
}

/** The wheel turns in YZ. A guard chord can intrude on its envelope even
 * when both endpoints are clear; use the nearest point on each edge. */
function closest([, y, z]: Vec3, [, qy, qz]: Vec3) {
  const dy = qy - y,
    dz = qz - z;
  const t = Math.max(0, Math.min(1, -(y * dy + z * dz) / (dy * dy + dz * dz || 1)));
  return Math.hypot(y + t * dy, z + t * dz);
}

/** Compute a continuous sweep certificate directly from referenced geometry.
 * The moving triangle's maximum radius occurs at a vertex. A projected
 * guard face which lies in a half-plane away from the centre reaches its
 * minimum radius on an edge. Disjoint radii thus prove every phase, not
 * just a hand-picked rotation. Outside wheel skirts can't touch the tyre. */
function clearance(model: GalleryModel, rotor: string, guard: string, pivot: Vec3) {
  let radius = 0,
    lo = Infinity,
    hi = -Infinity;
  let inside = Infinity;
  for (const moving of [true, false])
    for (const mesh of model.meshes)
      for (const range of mesh.surfaces ?? [
        { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
      ]) {
        if (moving ? !range.part.startsWith(rotor) : range.part !== guard) continue;
        const point = (k: number): Vec3 => {
          const j = 3 * must(mesh.indices[k]);
          return [
            must(mesh.positions[j]),
            must(mesh.positions[j + 1]) - pivot[1],
            must(mesh.positions[j + 2]) - pivot[2],
          ];
        };
        for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
          const a = point(i),
            b = point(i + 1),
            c = point(i + 2);
          if (moving) {
            for (const p of [a, b, c]) {
              lo = Math.min(lo, p[0]);
              hi = Math.max(hi, p[0]);
              radius = Math.max(radius, Math.hypot(p[1], p[2]));
            }
          } else if (Math.min(a[0], b[0], c[0]) <= hi && Math.max(a[0], b[0], c[0]) >= lo) {
            if (a[1] * b[1] + a[2] * b[2] <= 0 || a[1] * c[1] + a[2] * c[2] <= 0)
              throw Error("Guard triangle straddles shaft");
            inside = Math.min(inside, closest(a, b), closest(b, c), closest(c, a));
          }
        }
      }
  expect(radius).toBeGreaterThan(0);
  expect(Number.isFinite(inside)).toBe(true);
  expect(inside - radius, rotor).toBeGreaterThan(0);
}

it.each(["near", "mid", "far"])(
  "rolls bike and sidecar spindles with continuous guard clearance at %s",
  async (lod) => {
    const p = parameters({
      frontRadius: 0.43,
      rearRadius: 0.37,
      frontGuard: "deep",
      rearGuard: "deep",
      guardGap: 12,
      tread: "blocks",
      sidecar: "left",
      drive: "chain",
      scale: 1.25,
    });
    const card = must(gallery.find((c) => c.id === "motorcycle"));
    const model = bindMechanisms(await card.build({ ...p, seed: 58, lod }));
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    const rig = compileDirectMechanismRig(manifest, model.motionParents);
    const drive = compileVehicleDrive(manifest);
    const frame = layout(p);
    const map = drive.sample({ distanceMetres: (p.scale * Math.PI * p.frontRadius) / 2 });
    // Three spindles, three independently suspended hubs, one stem.
    expect(map.size).toBe(7);
    for (const wheel of [frame.front, frame.rear, must(frame.third)]) {
      const key = "bike." + wheel.id;
      const c = must(manifest.controls.find((c) => c.path?.[0] === wheel.id && c.id === "turn"));
      const addr = mechanismAddressKey(c);
      expect(map.get(addr)).toBeCloseTo(p.frontRadius / (4 * wheel.r), 9);
      expect(
        c.outputs.some(
          (o) => o.part.endsWith(".pin") || o.part.includes("guard") || o.part.endsWith("caliper"),
        ),
      ).toBe(false);
      if (wheel === frame.rear)
        expect(c.outputs.filter((o) => o.part.startsWith("bike.transmission.gear"))).toHaveLength(
          2,
        );
      const at: Vec3 = [wheel.at[0] * p.scale, wheel.at[1] * p.scale, wheel.at[2] * p.scale];
      clearance(model, key + ".tyre", key + ".guard", at);
      let worst = 0;
      for (let percent = 0; percent <= 100; percent++) {
        const pose = must(
          rig.sample(new Map([[addr, percent / 100]])).find((o) => o.part === key + ".tyre"),
        );
        const point = applyPose([at[0], 2 * at[1], at[2]], {
          position: pose.translation,
          rotation: pose.rotation,
        });
        const theta = (Math.PI * percent) / 50;
        worst = Math.max(
          worst,
          Math.hypot(
            point[0] - at[0],
            point[1] - at[1] * (1 + Math.cos(theta)),
            point[2] - at[2] - at[1] * Math.sin(theta),
          ),
        );
      }
      expect(worst).toBeLessThan(1e-6);
    }
  },
);

it.each(["near", "mid"])(
  "proves complete paddle sweep against actual guard chords at %s",
  async (lod) => {
    const card = must(gallery.find((c) => c.id === "procedural-ships"));
    const preset = must(card.presets.find((p) => p.name === "Delta paddle saloon"));
    for (const [r, n] of [
      [0.4, 6],
      [8, 32],
    ] as const) {
      const model = bindMechanisms(
        await card.build({ ...preset.values, lod, paddleRadius: r, paddleBlades: n }),
      );
      for (const root of ["vessel.wheelport", "vessel.wheelstarboard"])
        clearance(model, root + ".blade", root + ".guard", [0, 0.73 * r, 0]);
      const manifest = model.mechanisms;
      validateMechanismManifest(manifest);
      const c = must(manifest.controls.find((c) => c.id === "turn"));
      expect(c.outputs.every((o) => o.kind === "hinge" && o.radians === 2 * Math.PI)).toBe(true);
      expect(c.endpointLabels).toEqual(["0°", "360°"]);
    }
  },
);

it.each(["inverted", "telescopic"])(
  "keeps the %s stanchion inside its sliding sleeve at full travel",
  async (fork) => {
    const card = must(gallery.find((c) => c.id === "motorcycle"));
    const p = parameters({ fork, rake: 35 });
    const model = bindMechanisms(await card.build({ ...p, seed: 52, lod: "mid" }));
    const manifest = must(model.mechanisms);
    const links = compileDirectMechanismRig(manifest, model.motionParents);
    const gear = compileVehicleDrive(manifest);
    const owners = ["bike.fork.left", "bike.fork.left.slider"] as const;
    const [bottom, top] = fork === "inverted" ? owners : ([owners[1], owners[0]] as const);
    const full = links.sample(gear.sample({ distanceMetres: 0, compressionMetres: { front: 1 } }));
    const [lo, hi] = interval(model, bottom, full, 1);
    const [a, b] = interval(model, top, full, 1);
    expect(lo).toBeGreaterThan(interval(model, bottom, [], 1)[0] + 0.05);
    expect(b).toBeCloseTo(interval(model, top, [], 1)[1], 6);
    expect(lo).toBeLessThan(a);
    expect(hi).toBeGreaterThan(a);
    expect(hi).toBeLessThan(b);
  },
);
