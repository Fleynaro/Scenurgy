import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Ray } from "@babylonjs/core/Culling/ray";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { Cell } from "@scenurgy/settlement-pack";
import { occupiedAssetBounds, type WorldJournal } from "@scenurgy/world";
import { expect } from "vitest";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import {
  createSolidRayQuery,
  type SolidRayDomain,
} from "../../../apps/client/physics/physical-ray";
import { bakeSiteShape } from "../../../apps/client/rendering/site/native-ground";
import type { PreparedRoadPage } from "../../../apps/client/rendering/site/transport/runtime";
import { climb, landing } from "./frontier-road-demand";
import { id, type Survey } from "./frontier-road-source";

/** @param scene - Dedicated native chamber. @param physics - Live Havok backend.
 * @param survey - Independently read actual pavement, signed earth and retained block.
 * @param land - Issued owner's label. @param offset - Page centre in this display frame.
 * @returns A test-only host for both complete layers. It neither guesses a
 * deck from occupancy nor recooks the road stocks it is supposed to test. */
export function chamber(
  scene: Scene,
  physics: PhysicsEngine,
  survey: Survey,
  land: DurableId,
  offset: Cell,
) {
  const move = ([x, y, z]: Vec3): Vec3 => [x + offset[0], y, z + offset[1]];
  const at = (x: number, y: number, z: number) => move(survey.at(x, y, z));
  const hosts: TransformNode[] = [],
    terrain: ReturnType<typeof bakeSiteShape>[] = [];
  // Babylon falls back to a bounding-box pick when no submesh has a
  // triangle material. Require a real face ID even on the terrain.
  const material = new StandardMaterial("indexed pavement probe", scene);
  const owners = new Map<PhysicsBody, DurableId>();
  type Draw = PreparedRoadPage["members"][number];
  const draws = new Map<number, { owner: DurableId; stock?: Draw }>();
  const mount = (owner: DurableId, geometry: RouteMesh, shape: Draw["shape"], stock?: Draw) => {
    const draw = new Mesh("visible " + owner, scene);
    hosts.push(draw);
    draw.material = material;
    draw.setVerticesData(VertexBuffer.PositionKind, geometry.positions, false, 3);
    draw.setIndices(geometry.indices);
    draw.position.set(offset[0], 0, offset[1]);
    draw.computeWorldMatrix(true);
    draws.set(draw.uniqueId, { owner, ...(stock && { stock }) });
    // The body has a distinct transform node, never a generated mesh collider.
    const node = new TransformNode("physical " + owner, scene);
    hosts.push(node);
    node.position.set(offset[0], 0, offset[1]);
    node.computeWorldMatrix(true);
    const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
    body.shape = shape;
    owners.set(body, owner);
    return { body, draw };
  };
  function dispose() {
    for (const body of owners.keys()) body.dispose();
    for (const node of hosts) node.dispose();
    for (const shape of terrain) shape.dispose();
    material.dispose();
    owners.clear();
  }
  try {
    for (const [owner, layer] of [
      [land, survey.land],
      [survey.retained.id, survey.retained],
    ] as const) {
      const shape = bakeSiteShape(scene, { ...layer.collision, owner });
      terrain.push(shape);
      mount(owner, layer.geometry, shape);
    }
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    dispose,
    /** @param journal - Independent source of each SDK occupancy envelope.
     * @param page - Staged drawings and actual native shapes.
     * @param alternate - Whether the shifted footing was originally selected. */
    inspect(journal: WorldJournal, page: PreparedRoadPage, alternate: boolean) {
      for (const stock of page.members) {
        const row = journal.read().asset(stock.owner);
        if (!row) throw Error("Missing real binding");
        const bounds = occupiedAssetBounds(row);
        const { body, draw } = mount(stock.owner, stock.geometry, stock.shape, stock);
        expect(body.shape).toBe(stock.shape);
        for (const end of ["min", "max"] as const) {
          const local = end === "min" ? "minimum" : "maximum";
          const bound = end === "min" ? "minimumWorld" : "maximumWorld";
          expect(stock.shape.getBoundingBox()[local].asArray()).toEqual(bounds[end]);
          expect(draw.getBoundingInfo().boundingBox[bound].asArray()).toEqual(move(bounds[end]));
          expect(body.getBoundingBox()[bound].asArray()).toEqual(move(bounds[end]));
        }
      }
      expect(physics.getBodies()).toHaveLength(7);
      // Independently enclose only the fully populated strip under test.
      // This stops inside the measured exterior on one side of the page
      // cut and inside the older survey on the other. Both quarter-turns
      // preserve axis alignment, so two opposite corners suffice.
      const a = at(-15.375, -0.25, -2.75),
        b = at(22.75, 10, 6.625);
      const state: SolidRayDomain = {
        frame: offset[0] || offset[1] ? id("survey-chamber") : page.frame,
        epoch: 1,
        tick: 1,
        owners,
        covered: {
          min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
          max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
        },
      };
      const ray = createSolidRayQuery(scene, () => state, 12, 1e-5);
      const check = (
        owner: DurableId,
        part: string | undefined,
        from: Vec3,
        to: Vec3,
        target: Vec3,
      ) => {
        const native = ray({ ...state, from, to });
        const a = new Vector3(...from),
          d = new Vector3(...to).subtract(a);
        const optical = scene.pickWithRay(new Ray(a, d.normalizeToNew(), d.length()));
        if (
          native.kind !== "Hit" ||
          native.owner !== owner ||
          !optical?.hit ||
          !optical.pickedPoint ||
          !optical.pickedMesh ||
          optical.faceId < 0 ||
          native.position.some((n, k) => Math.abs(n - Number(target[k])) > 0.001) ||
          Vector3.Distance(optical.pickedPoint, new Vector3(...target)) > 0.00002
        ) {
          throw Error(
            JSON.stringify({
              owner,
              part,
              target,
              native,
              optical: optical?.pickedPoint?.asArray(),
            }),
          );
        }
        const draw = draws.get(optical.pickedMesh.uniqueId);
        expect(draw?.owner).toBe(owner);
        if (!part) return;
        const row = draw?.stock,
          i = 3 * optical.faceId;
        const range = row?.geometry.surfaces.find(
          (r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount,
        );
        const slot = row?.slots.find((s) => s.id === range?.slot);
        expect(row?.parts.find((p) => p.id === slot?.part)?.id).toBe(part);
      };
      const floor = (owner: DurableId, x: number, y: number, z: number, part?: string) => {
        check(owner, part, at(x, y + 0.2, z), at(x, y - 0.2, z), at(x, y, z));
      };
      const [left, , right] = survey.mouth.retainedRim;
      const oldHub = 5.625 - 0.5 * Math.hypot(left[0] - right[0], left[2] - right[2]);
      const grade = (x: number) => 6.25 + Math.min(15, x) / 20;
      const sweep = createUprightSweep(scene, () => state, {
        radius: 0.2,
        height: 2.7,
        endpointError: 1e-5,
        maxDistance: 40,
      });
      try {
        for (const side of [-1, 0, 1]) {
          for (const x of [
            -14.875, -11.375, -5.625, -0.75, 0, 0.625, 4.25, 11.125, 14.875, 14.998, 15.002, 18.875,
            22.375,
          ])
            floor(x < 15 ? climb : landing, x, grade(x), side, "pavement");
          // The signed half-arm ends at 3.7725 m, not at the block edge.
          for (const z of [-2.375, -0.625, 0, 0.625, 2.25, 3.71, 3.8, 6.125])
            floor(z < oldHub ? land : survey.retained.id, side, 0.125, z);
          check(climb, "road-structure", at(0, 4, side), at(0, 6, side), at(0, 5.75, side));
          const high = (x: number) => at(x, grade(x) + 1.39, side);
          for (const [a, b] of [
            [high(-14.875), high(15)],
            [high(15), high(22.375)],
            [at(side, 1.515, -2.375), at(side, 1.515, 6.125)],
          ] as const)
            for (const [from, to] of [
              [a, b],
              [b, a],
            ] as const)
              expect(sweep.check({ ...state, from, to }).kind).toBe("Clear");
        }
        // A hull would hit 25 cm early. The alternate footing is offset
        // half a metre but its unchanged cap and load-bearing role still fit.
        for (const [owner, x, side] of [
          [alternate ? "pine" : "birch", -11.125, alternate ? 0.5 : 0],
          ["larch", 11.125, 0],
          ["cairn", 18.875, 0],
        ] as const)
          check(
            id(owner),
            "column",
            at(x, 3.125, side - 1),
            at(x, 3.125, side),
            at(x, 3.125, side - 0.25),
          );
      } finally {
        sweep.dispose();
      }
    },
  };
}
