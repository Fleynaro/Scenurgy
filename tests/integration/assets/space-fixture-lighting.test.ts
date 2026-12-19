import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { buildFlight, retainedFlightDrives } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { emissionRating } from "@scenurgy/asset-sdk";
import { sliceDrawRanges } from "../../../apps/client/gallery/interactions/partition";
import { failedDriveMask } from "../../../apps/client/games/space/drive-smoke/policy";
import { drawContact, type Hull } from "../../../apps/client/games/space/fleet";
import { lightDrawing } from "../../../apps/client/games/space/fixtures/lights";
import { sampling } from "../../../apps/client/gallery/rendering/quality";
import { mountHull } from "../../../apps/client/games/space/mount";
import type { SpacePose } from "../../../apps/client/games/space/physics";

const origin = { x: 0, y: 0, z: 0 };
const pristine: SpacePose = {
  id: "flight-1",
  position: origin,
  velocity: origin,
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  integrity: 0.8,
  speed: 0,
  disabled: false,
};

it.each(["near", "mid", "far"] as const)(
  "dims exactly the named material and plume on a real %s draw, even at unchanged power",
  async (lod) => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const ship = await buildFlight("venator", { lod, geometry: "eco", damage: false });
      const visual = await drawContact({
        selection: { model: "star-wars/venator" }, quality: "eco", lod, namedDrives: true,
      });
      const quality = sampling("eco", engine.getCaps(), 640, 480, 1);
      const roots = ship.fixtures?.filter((f) => f.kind === "drive").map((f) => f.id) ?? [];
      const emit = (slot = 1) => roots.filter((id) =>
        scene.meshes.some((m) => m.parent?.parent?.name === "flight." + slot && m.name === id && m.material instanceof PBRMaterial &&
          m.material.emissiveColor.asArray().some((channel) => channel > 0.1)),
      );
      const draw = (asset: Hull, slot: number) => {
        const rig = mountHull(scene, quality, asset, slot, undefined, false);
        let ready = rig.next();
        while (!ready.done) ready = rig.next();
        return ready.value;
      };
      const drawing = { ...ship, ...visual, lod };
      const mount = draw(drawing, 1);
      const sibling = draw(drawing, 2);
      sibling.frame(pristine, origin, 0.7, 0);
      const swatches = (slot: number) => new Set(scene.meshes
        .filter((m) => m.parent?.parent?.name === "flight." + slot && roots.includes(m.name))
        .flatMap((m) => m.material instanceof PBRMaterial ? [m.material] : []));
      const first = swatches(1);
      expect(first.size).toBeGreaterThanOrEqual(8);
      expect([...swatches(2)].some((paint) => first.has(paint))).toBe(false);
      const frame = (offline: readonly string[]) =>
        mount.frame({ ...pristine, offline }, origin, 0.7, 0);
      frame([]);
      expect(emit()).toEqual(roots);
      expect(mount.exhausts).toHaveLength(8);
      for (const owner of roots) {
        frame([owner]);
        expect(emit()).toEqual(roots.filter((name) => name !== owner));
        expect(mount.exhausts).toHaveLength(7);
        expect(emit(2)).toEqual(roots);
        expect(sibling.exhausts).toHaveLength(8);
        expect(mount.exhausts?.some((e) => e.owner === owner)).toBe(false);
      }
      frame(roots);
      expect(emit()).toEqual([]);
      expect(mount.exhausts).toEqual([]);
      frame([]);
      expect(emit()).toEqual(roots);
      expect(mount.exhausts).toHaveLength(8);
      mount.dispose();
      const kept = retainedFlightDrives(ship.model.meshes, ship.engines, ship.exhaustShape);
      const rebound = lightDrawing(ship.model.meshes, kept.engines, ship.fixtures);
      expect(rebound.engines.map((c) => c.parts)).toEqual(visual.engines.map((c) => c.parts));
      expect(lightDrawing(ship.model.meshes, ship.engines).engines).toBe(ship.engines);

      // Remove only the rated indexed triangles of this real outlet. Keep
      // its casing, the other seven lenses and all unrelated stock intact.
      const missing = "starboardMainDrive", cold = "portMainDrive";
      const circuit = ship.engines.find((c) => c.parts.includes(missing));
      if (!circuit) throw Error("Missing grouped drive circuit");
      let casing = 0, removed = 0;
      const source = ship.model.meshes.flatMap((mesh) => {
        function keep(owner: string, count: number, slot?: string) {
          if (owner !== missing) return true;
          if (emissionRating(circuit!, mesh, slot)) {
            removed += count;
            return false;
          }
          casing += count;
          return true;
        }
        if (!mesh.surfaces?.length) return keep(mesh.part, mesh.indices.length) ? [mesh] : [];
        const ranges = mesh.surfaces.filter((s) => keep(s.sourcePart ?? s.part, s.indexCount, s.slot));
        if (ranges.length === mesh.surfaces.length) return [mesh];
        return ranges.length ? [sliceDrawRanges(mesh, ranges, mesh.part)] : [];
      });
      expect(casing).toBeGreaterThan(0);
      expect(removed).toBeGreaterThan(0);
      const cut = retainedFlightDrives(source, ship.engines, ship.exhaustShape);
      const repair = draw({ ...ship, ...cut, ...lightDrawing(source, cut.engines, ship.fixtures), lod }, 1);
      for (const offline of [[cold], []]) {
        repair.frame({ ...pristine, offline }, origin, 0.7, 0);
        const expected = roots.filter((id) => id !== missing && !offline.includes(id));
        expect(emit()).toEqual(expected);
        expect(new Set(repair.exhausts?.map((e) => e.owner))).toEqual(new Set(expected));
      }
      expect(emit(2)).toEqual(roots);
      if (lod === "far") {
        // The positional lens mask stays local to a fighter. No capital
        // circuits may consume that mask or alias its paint.
        const fighter = await buildFlight("x-wing", { lod, geometry: "eco", damage: false });
        const body = await drawContact({ selection: { model: "star-wars/x-wing" }, quality: "eco", lod });
        const wing = draw({ ...fighter, ...body, lod }, 3);
        const weak = { ...pristine, id: "wing-1", integrity: 0.31 };
        const mask = failedDriveMask(fighter.profile, weak, wing.exhausts, 859);
        expect(mask).toBeGreaterThan(0);
        wing.frame(weak, origin, 0.7, 0);
        const lit = () => scene.meshes.filter((m) => m.parent?.parent?.name === "flight.3" &&
          m.material instanceof PBRMaterial && m.material.emissiveColor.asArray().some((v) => v > 0)).length;
        const count = lit();
        wing.frame(weak, origin, 0.7, 0, mask);
        expect(wing.darkLensMask).toBe(mask);
        expect(wing.exhausts).toBe(body.exhausts);
        expect(lit()).toBeGreaterThan(0);
        expect(lit()).toBeLessThan(count);
        expect(emit(2)).toEqual(roots);
        wing.frame(weak, origin, 0.7, 0);
        expect(wing.darkLensMask).toBe(0);
        expect(lit()).toBe(count);
        wing.dispose();
      }
      repair.dispose();
      sibling.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  },
  20000,
);
