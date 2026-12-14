import { assert, expect, it } from "vitest";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  buildModule,
  address,
  decodeLevel,
  planLevel,
  levelModel,
  type LevelIntent,
} from "@scenurgy/levels-pack";
import { levelsCapability, type LevelsMaterializer } from "@scenurgy/levels-pack/world";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { levels } from "../../../apps/client/player/capabilities/levels.player";
import { layoutField } from "../../../apps/client/player/capabilities/levels/form";
import {
  receiveLevels,
  type ReceivedLevels,
} from "../../../apps/client/player/capabilities/levels/receive";
import { withNativeContacts } from "../physics/native-contact-chamber";

// Surveyed centres on two decks, not a hint for the tangent. Only
// the two side passages specify where to depart the lower junction.
const shaft = {
  id: "ascent",
  from: "west",
  to: "tower",
  turn: 64,
  width: 3.4,
  endWidth: 2.6,
  height: 2.88,
  endHeight: 3.33,
  profile: "square",
  endProfile: "round",
  rise: 2.7,
  stairs: true,
  run: 10.7,
} as const;
const graph: LevelIntent = {
  seed: 41,
  decks: 2,
  rooms: [
    { id: "west", shape: "box", width: 12, depth: 6, at: [0, 0, 0] },
    {
      id: "tower",
      shape: "box",
      width: 6,
      depth: 14,
      at: [14.217965685921062, 2.7, 14.38880469069767],
    },
    { id: "entry", shape: "round", width: 7.3 },
    { id: "annex", shape: "box", width: 8, depth: 6 },
  ],
  links: [
    shaft,
    { id: "approach", from: "west", to: "entry", bearing: 180, run: 4.9, profile: "arch" },
    {
      id: "branch",
      from: "west",
      to: "annex",
      bearing: -90,
      width: 2.4,
      endWidth: 3.2,
      run: 5.8,
      profile: "vault",
      endProfile: "chamfer",
    },
  ],
  finish: { deckJoints: 0, overhead: 0, pipes: 0, rings: 0 },
};
const signal = new AbortController().signal;
const submit = (data: LevelIntent) =>
  levels.author(
    "650803",
    "fa790666-f6ab-4a5e-9889-d13320cf4e23",
    new Map([[layoutField.id, JSON.stringify(data)]]),
  );
const build: LevelsMaterializer = async (v, cancel) =>
  structuredClone(await levelModel(planLevel(decodeLevel(String(v.layout))), 0, undefined, cancel));

/** The cold display owns one assembly. Cook only the exact contact streams
 * authenticated by its journal, not a hull or the render-only decorations.
 * The native Player remains an inspection surface; these are detached probes. */
async function measure(
  { plan, owner, frame, measurements, model }: ReceivedLevels["system"],
  lod: 0 | 2,
) {
  const modules = await Promise.all(
    [...plan.rooms, ...plan.links].map(async (item) => {
      const out = await buildModule(item, plan.seed, lod);
      expect(out.digest).toBe(measurements.find((row) => row.id === address(item))?.contact);
      return out;
    }),
  );
  const link = plan.links.find((r) => r.id === shaft.id);
  assert(link);
  expect((link.a.yaw * 180) / Math.PI).toBeCloseTo(12, 6);
  expect(link.steps).toBe(16);
  await withNativeContacts(
    {
      frame,
      covered: { min: [-32, -3, -32], max: [32, 12, 32] },
      profile: { radius: 0.35, height: 1.8, maxDistance: 2, endpointError: 0.00001 },
      bodies: modules.map(({ contact }) => ({
        owner,
        contact: {
          positions: contact,
          indices: Uint32Array.from({ length: contact.length / 3 }, (_, i) => i),
        },
      })),
    },
    (physics, { scene }) => {
      // Without an actual triangle material Babylon can report a bounds-only
      // hit. Reuse one here: we are testing visible surfaces, not shading.
      const material = new StandardMaterial("triangles", scene);
      // Chamber meshes retain the original Float32 contact surfaces even
      // when the native rigid-body cooker quantizes vertex positions.
      for (const body of scene.meshes) if (body.name === owner) body.material = material;
      const draws = new Map<Mesh, GalleryMesh>();
      for (const draw of lod ? modules.flatMap((m) => m.mesh) : model.meshes) {
        const mesh = new Mesh(draw.part, scene);
        mesh.setVerticesData(VertexBuffer.PositionKind, draw.positions, false, 3);
        mesh.setIndices(draw.indices);
        mesh.material = material;
        mesh.computeWorldMatrix(true);
        draws.set(mesh, draw);
      }
      function visible(from: Vec3, to: Vec3, rawContact = false) {
        const origin = new Vector3(...from),
          delta = new Vector3(...to).subtract(origin);
        const hit = scene.pickWithRay(
          new Ray(origin, delta.normalizeToNew(), delta.length()),
          (m) => m instanceof Mesh && (rawContact ? m.name === owner : draws.has(m)),
        );
        if (!hit?.hit) return;
        assert(hit.pickedMesh instanceof Mesh && hit.pickedPoint);
        const part = draws
          .get(hit.pickedMesh)
          ?.surfaces?.find(
            (s) => 3 * hit.faceId >= s.firstIndex && 3 * hit.faceId < s.firstIndex + s.indexCount,
          )?.part;
        return { part, y: hit.pickedPoint.y };
      }
      // Check both profiled mouths independently: the last riser may
      // support the higher floor, but it must not become a wall at eye level.
      for (const port of [link.a, link.b]) {
        const c = Math.cos(port.yaw),
          s = Math.sin(port.yaw);
        const p = (d: number, u: number): Vec3 => [
          port.at[0] + c * d - s * u,
          port.at[1] + 1.13,
          port.at[2] + s * d + c * u,
        ];
        for (const side of [-1, 1]) {
          const from = p(-0.24, 0.32 * side),
            to = p(0.24, 0.32 * side);
          expect(visible(from, to)).toBeUndefined();
          expect(physics.ray(from, to).kind).toBe("Miss");
          expect(physics.sweep(p(-0.3 * side, 0), p(0.3 * side, 0)).kind).toBe("Clear");
          const lip = side * (port.width / 2 + 0.11);
          // Look inward: optional lighting trims sit inside the wall.
          expect(visible(p(0.025, lip), p(-0.025, lip))?.part).toContain(".socket.ascent.jamb.");
          expect(physics.ray(p(-0.1, lip), p(0.1, lip)).kind).toBe("Hit");
        }
      }
      // Sample each real horizontal tread between independently integrated
      // arc stations, not from a riser name or a nominal inclined plane.
      const a = (12 * Math.PI) / 180,
        turn = (shaft.turn * Math.PI) / 180,
        r = shaft.run / turn;
      for (let i = 0; i < link.steps; i++) {
        const v = a + (turn * (i + 0.5)) / link.steps;
        const x = link.a.at[0] + r * (Math.sin(v) - Math.sin(a)),
          z = link.a.at[2] + r * (Math.cos(a) - Math.cos(v)),
          y = (shaft.rise * i) / link.steps;
        const from: Vec3 = [x, y + 0.54, z],
          to: Vec3 = [x, y - 0.19, z];
        const solid = physics.ray(from, to),
          draw = visible(from, to);
        assert(solid.kind === "Hit" && solid.owner === owner && draw);
        expect(draw.part).toBe("link.ascent.bay." + String(i) + ".tread");
        expect(visible(from, to, true)?.y).toBeCloseTo(y, 6);
        expect(Math.abs(solid.position[1] - y)).toBeLessThan(0.002);
        expect(draw.y).toBeCloseTo(y, 5);
      }
    },
  );
}

it("continues a rising splayed transition between two exact floors at a three-way junction", async () => {
  const telemetry = new Telemetry("levels.turn", false),
    observe = (phase: string) => telemetry.observe(phase);
  try {
    const request = await submit(graph);
    const saved = await receiveLevels({ kind: "fresh", request }, signal, observe, build);
    const origin = await levels.genesis(request);
    const cold = WorldJournal.recover(
      origin,
      structuredClone(saved.journal.captureRootCheckpoint()),
    ).fork(parseDurableId("test:pinRestore", ""));
    const before = cold.head();
    const { system } = await receiveLevels(
      { kind: "restored", journal: cold },
      signal,
      observe,
      build,
    );
    expect(system.recipeDigest).toBe(saved.system.recipeDigest);
    expect(system.layout).toEqual(graph);
    expect(system.plan.rooms.find((room) => room.id === "west")?.ports).toHaveLength(3);
    for (const lod of [0, 2] as const) await measure(system, lod);
    expect(cold.head()).toBe(before);
    const wrong = await submit({
      ...graph,
      links:
        graph.links?.map((e) => (e.id === shaft.id ? { ...e, run: shaft.run + 0.01 } : e)) ?? [],
    });
    const refused = new WorldJournal(await levels.genesis(wrong));
    const result = await new InstalledLayoutRegistry([await levelsCapability(build)]).handle(
      refused,
      wrong.command,
      signal,
    );
    expect(result.kind).not.toBe("Committed");
    expect(refused.head().revision).toBe(0);
  } finally {
    await telemetry.shutdown();
  }
}, 30000);
