import { expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { type GalleryMesh, emissionRating } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/star-wars-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

function points(meshes: readonly GalleryMesh[], part: string) {
  return meshes.flatMap((mesh) =>
    (
      mesh.surfaces ?? [
        { part: mesh.part, sourcePart: undefined, firstIndex: 0, indexCount: mesh.indices.length },
      ]
    )
      .filter((s) => (s.sourcePart ?? s.part) === part)
      .flatMap((s) =>
        Array.from(
          mesh.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount),
          (i) =>
            [
              Number(mesh.positions[3 * i]),
              Number(mesh.positions[3 * i + 1]),
              Number(mesh.positions[3 * i + 2]),
            ] as const,
        ),
      ),
  );
}

it.each(["near", "mid", "far"])(
  "retains two independent LAAT/i tracks and an aft-only emission aperture at %s",
  async (lod) => {
    const card = gallery.find((c) => c.id === "laat-gunship");
    if (!card) throw Error("Missing transport");
    const install = async (doorOpening: number) =>
      bindMechanisms(
        await card.build({
          ...card.presets[0]?.values,
          lod,
          doorOpening,
          length: 21.31,
          destructible: true,
          sidePods: false,
        }),
      );
    const model = await install(38),
      closed = await install(0),
      open = await install(100);
    const manifest = model.mechanisms;
    if (!manifest || !model.fracture) throw Error("Missing inspection state");
    const state = createMechanismState(manifest);
    for (const side of ["port", "starboard"]) {
      const joint = manifest.controls.find((c) => c.path?.[0] === side && c.id === "troop-door");
      if (!joint) throw Error("Missing side control");
      expect(joint.outputs.map((o) => o.part)).toEqual(
        [0, 1, 2].map((i) => side + ".door" + String(i)),
      );
      const target = side === "port" ? 1 : 0;
      state.setTarget(joint, target, 0);
    }
    const poses = state.poses(100);
    for (const [side, expected] of [
      ["port", open],
      ["starboard", closed],
    ] as const) {
      for (let i = 0; i < 3; i++) {
        const part = side + ".door" + String(i);
        const delta = poses.find((p) => p.part === part)?.translation;
        if (!delta) throw Error("No travel");
        const a = points(model.meshes, part),
          b = points(expected.meshes, part);
        expect(a.length).toBeGreaterThan(15);
        expect(a.length).toBe(b.length);
        let err = 0;
        for (const [index, p] of a.entries()) {
          const q = b[index];
          if (!q) throw Error("Missing panel");
          err = Math.max(
            err,
            Math.hypot(p[0] + delta[0] - q[0], p[1] + delta[1] - q[1], p[2] + delta[2] - q[2]),
          );
        }
        expect(err).toBeLessThan(0.00002);
      }
      const owner = side + ".aftLens";
      const cap = points(model.meshes, owner);
      expect(cap.length).toBeGreaterThan(9);
      expect(cap.every((p) => p[2] < -8)).toBe(true);
      const lens = model.fracture.components.find((c) => c.part === owner);
      expect(lens?.supports).toEqual(["nacelles"]);
      expect(lens?.coreKind).toBe("glass");
    }
    expect(points(model.meshes, "doors")).toEqual(points(open.meshes, "doors"));
    const engine = model.emissionControls?.find((c) => c.path?.[0] === "engines");
    if (!engine) throw Error("Missing engine dimmer");
    expect(engine.initial).toBe(0);
    expect(engine.parts).toEqual(["port.aftLens", "starboard.aftLens"]);
    for (const m of model.meshes) {
      if (!emissionRating(engine, m)) continue;
      expect(
        m.surfaces?.every((r) => engine.parts.includes(r.sourcePart ?? r.part)) ??
          engine.parts.includes(m.part),
      ).toBe(true);
    }
    expect(model.emissionControls?.length).toBe(lod === "far" ? 1 : 2);
  },
  15000,
);
