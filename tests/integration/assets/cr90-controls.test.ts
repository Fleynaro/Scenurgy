import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import cards from "@scenurgy/star-wars-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer, ownerOf } from "../../../apps/client/gallery/interactions/player";

it.each(["near", "mid", "far"])(
  "CR90 %s keeps display hinges nested, returns the trim and re-lights a cold ship",
  async (lod) => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine),
        card = cards.find((item) => item.id === "cr90");
      if (!card) throw Error("Missing CR90");
      // Non-default beam on purpose: shoulder axes must be transformed
      // with the actual stretched skin, not a baked world-space heading.
      const model = bindMechanisms(
        await card.build({
          ...card.presets[1]?.values,
          lod,
          beam: 110,
          length: 12118,
        }),
      );
      const draws = model.meshes.map((source) => ({
        source,
        mesh: new Mesh(source.part, scene),
      }));
      let level = -1;
      const player = createInteractionPlayer(
        model.mechanisms,
        draws,
        () => undefined,
        undefined,
        model.lightControls,
        undefined,
        model,
        (_, power) => {
          level = power;
        },
      );
      const matrix = (id: string) => {
        const draw = draws.find(({ source }) => ownerOf(source) === id);
        if (!draw) throw Error("Expected draw " + id);
        return Array.from(draw.mesh.computeWorldMatrix(true).asArray());
      };
      const power = player.controlForPart("upper0.aperture");
      if (!power) throw Error("Missing dimmer");
      expect(level).toBe(0);
      expect(model.emissionControls?.[0]?.parts).toHaveLength(22);
      for (const owner of model.emissionControls?.[0]?.parts ?? [])
        expect(player.controlForPart(owner)).toBe(power);
      for (const value of [1, 0.25, 0]) {
        player.target(power, value);
        player.advance(1);
        expect(level).toBe(value);
      }
      const groups = player.controls.filter((c) => c.id === "yaw");
      expect(groups).toHaveLength(lod === "far" ? 2 : 6);
      expect(model.motionParents).toHaveLength(lod === "far" ? 8 : 16);
      const untouched = matrix("ventral.drum.trimport.tip");
      for (const yaw of groups) {
        const group = yaw.path?.[0];
        if (!group) throw Error("Unaddressed pose");
        const base = group + (group.endsWith(".drum") ? ".cup" : ".cap"),
          grip = group + (group.endsWith(".drum") ? ".trimport" : ".pin"),
          rod = grip + ".tip",
          pitch = player.controlForPart(grip),
          stroke = player.controlForPart(rod);
        if (!pitch || !stroke) throw Error("Missing nested control");
        expect(pitch.id).toBe("pitch");
        expect(stroke.id).toBe("stroke");
        const parked = matrix(rod);
        player.target(yaw, 0.8);
        player.advance(2);
        const turned = matrix(base);
        expect(matrix(rod)).toEqual(turned);
        expect(turned).not.toEqual(parked);
        player.target(pitch, 0.75);
        player.advance(1);
        const raised = matrix(rod);
        expect(raised).toEqual(matrix(grip));
        expect(raised).not.toEqual(turned);
        expect(matrix(base)).toEqual(turned);
        player.target(stroke, 1);
        player.advance(0.1);
        expect(matrix(rod)).not.toEqual(raised);
        expect(matrix(grip)).toEqual(raised);
        player.advance(1);
        expect(matrix(rod)).toEqual(raised);
        if (group === "dorsal.drum") expect(matrix("ventral.drum.trimport.tip")).toEqual(untouched);
        player.initial();
        player.advance(3);
        expect(player.atRest()).toBe(true);
      }
      player.dispose();
    } finally {
      engine.dispose();
    }
  },
  15000,
);
