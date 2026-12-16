import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { emissionRating, type GalleryMesh } from "@scenurgy/asset-sdk";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { isMechanismAddress, mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { expect, it } from "vitest";
import { sliceDrawRanges } from "../../../apps/client/gallery/interactions/partition";
import { sampling } from "../../../apps/client/gallery/rendering/quality";
import { lightDrawing } from "../../../apps/client/games/space/fixtures/lights";
import { drawContact, type Hull } from "../../../apps/client/games/space/fleet";
import { mountHull } from "../../../apps/client/games/space/mount";
import type { SpacePose } from "../../../apps/client/games/space/physics";

const origin = { x: 0, y: 0, z: 0 };
const pose: SpacePose = {
  id: "flight-1", position: origin, velocity: origin,
  rotation: { x: 0, y: 0, z: 0, w: 1 }, speed: 0, integrity: 1, disabled: false,
};
const dark = "portTurret2", neighbour = "portTurret3", other = "starboardTurret2";

/** Measure the hardware that survives removing this exact original strip. */
function withoutIndicator(meshes: readonly GalleryMesh[],
  circuit: NonNullable<Hull["stationLights"]>[number]["circuit"]) {
  let casing = 0, removed = 0;
  const retain = (owner: string, count: number, mesh: GalleryMesh, slot?: string) => {
    if (owner !== circuit.parts[0]) return true;
    if (emissionRating(circuit, mesh, slot)) {
      removed += count;
      return false;
    }
    casing += count;
    return true;
  };
  const present = meshes.flatMap((mesh) => {
    if (!mesh.surfaces?.length)
      return retain(mesh.part, mesh.indices.length, mesh) ? [mesh] : [];
    const keep = mesh.surfaces.filter((s) =>
      retain(s.sourcePart ?? s.part, s.indexCount, mesh, s.slot));
    if (keep.length === mesh.surfaces.length) return [mesh];
    return keep.length ? [sliceDrawRanges(mesh, keep, mesh.part)] : [];
  });
  return { present, casing, removed };
}

it.each(["near", "mid", "far"] as const)(
  "dims and rebinds a single genuine Venator indicator without affecting adjacent props at %s",
  async (lod) => {
    const engine = new NullEngine(), scene = new Scene(engine);
    try {
      const ship = await buildFlight("venator", { lod, geometry: "eco", damage: false });
      const labels = ship.fixtures ?? [];
      const original = ship.model.meshes;
      const visual = await drawContact({
        selection: { model: "star-wars/venator" }, namedDrives: true, quality: "eco", lod,
      });
      expect(visual.stationLights).toHaveLength(8);
      if (!visual.stationLights) throw Error("Missing mounted Venator indicators");
      const stations = visual.stationLights;
      expect(stations.every(({ circuit }) => isMechanismAddress(circuit))).toBe(true);
      expect(new Set(stations.map(({ circuit }) => mechanismAddressKey(circuit))).size).toBe(8);
      expect(lightDrawing(original, ship.engines, [{
        id: "unbound", kind: "station", indicators: ["missingIndicator"],
      }]).stationLights).toEqual([]);
      expect(visual.meshes.reduce((total, m) => total + m.indices.length, 0))
        .toBe(original.reduce((total, m) => total + m.indices.length, 0));
      expect(lightDrawing(original, ship.engines).stationLights).toEqual([]);
      const station = stations.find((s) => s.root === dark);
      if (!station) throw Error("Missing live Venator indicator");
      const lensOwner = dark + "Tilt";
      expect(station.circuit.parts).toEqual([lensOwner]);
      expect(mechanismAddressKey(station.circuit))
        .toBe(JSON.stringify(["fixtureIndicators", dark, lensOwner, "indicator"]));
      const { present, casing, removed } = withoutIndicator(original, station.circuit);
      expect(casing).toBeGreaterThan(0);
      expect(removed).toBeGreaterThan(0);

      const lightOf = (name: string, slot = 1) => {
        const owner = stations.find((s) => s.root === name)?.circuit.parts[0];
        return scene.meshes.flatMap((mesh) => mesh.parent?.parent?.name === "flight." + slot &&
          mesh.name === owner && mesh.material instanceof PBRMaterial ? [mesh.material] : []);
      };
      const lit = (name: string, slot = 1) => lightOf(name, slot)
        .some((m) => m.emissiveColor.asArray().some((v) => v > 0.01));
      // Ordinary blue strips may still be batched under another mesh
      // display name. Find their indexed domain before checking the mount.
      const deckOwners = new Set(visual.meshes.filter((m) => (m.emission ?? 0) > 0 &&
        (m.part === "portLight2" || m.surfaces?.some((s) => (s.sourcePart ?? s.part) === "portLight2")))
        .map((m) => m.part));
      expect(deckOwners.size).toBeGreaterThan(0);
      const unrelated = () => scene.meshes.filter((m) => deckOwners.has(m.name) &&
        m.parent?.parent?.name === "flight.1" && m.material instanceof PBRMaterial &&
        m.material.emissiveColor.asArray().some((v) => v > 0.01)).length;
      const quality = sampling("eco", engine.getCaps(), 640, 480, 1);
      const mount = (appearance: Pick<Hull, "meshes" | "engines" | "stationLights">, slot: number) => {
        const work = mountHull(scene, quality, { ...ship, ...appearance, lod }, slot, undefined, false);
        let pending = work.next();
        while (!pending.done) pending = work.next();
        return pending.value;
      };
      const main = mount(visual, 1), sibling = mount(visual, 2);
      sibling.frame(pose, origin, 0.8, 0);
      const frame = (offline: readonly string[] = []) => main.frame({ ...pose, offline }, origin, 0.8, 0);
      const checkOriginal = () => {
        for (const root of [dark, neighbour, other]) expect(lit(root)).toBe(true);
      };
      frame();
      checkOriginal();
      const ordinaryLamps = unrelated();
      expect(ordinaryLamps).toBeGreaterThan(0);
      expect(lightOf(dark).some((m) => lightOf(dark, 2).includes(m))).toBe(false);
      // Feed an already-set display snapshot directly; no game rules are exercised.
      const offline = [dark] as const;
      frame(offline);
      expect(lit(dark)).toBe(false);
      expect(lit(neighbour)).toBe(true);
      expect(lit(other)).toBe(true);
      expect(lit(dark, 2)).toBe(true);
      expect(unrelated()).toBe(ordinaryLamps);
      expect(main.exhausts).toHaveLength(8);
      main.frame(pose, origin, 0.8, 0);
      checkOriginal();
      main.dispose();

      const cut = lightDrawing(present, ship.engines, labels);
      expect(cut.stationLights.map((s) => s.root)).not.toContain(dark);
      expect(cut.stationLights).toHaveLength(7);
      const replacement = mount(cut, 1);
      for (const snapshot of [offline, []]) {
        replacement.frame({ ...pose, offline: snapshot }, origin, 0.8, 0);
        expect(lit(dark)).toBe(false);
        expect(lit(neighbour)).toBe(true);
        expect(lit(dark, 2)).toBe(true);
      }
      replacement.dispose();
      sibling.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  },
  20000,
);
