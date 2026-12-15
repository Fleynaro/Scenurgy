import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { rigBuffers, type AssetRig, type JointTrack, type GalleryModel } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { RigPlayer } from "../../apps/client/gallery/rendering/rig";
import {
  buildAtSt,
  buildAtStInstance,
  atStGallery,
  cabinControls,
  atStAccess,
  atStSource,
  roundHatch,
} from "@scenurgy/star-wars-pack/vehicles/at-st";

const { sourceRig, originalWalk, jointTable, units } = await atStSource();
const { createAtStAccess, doorPart } = await atStAccess();

function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing required AT-ST fixture");
  return value;
}

/** Independent ray/triangle crossing, no metadata shortcuts. */
function shaft(model: GalleryModel, x: number, z: number) {
  const hits: string[] = [];
  for (const m of model.meshes) {
    const { positions: a, indices } = m;
    for (let i = 0; i < indices.length; i += 3) {
      const p = Number(indices[i]) * 3,
        q = Number(indices[i + 1]) * 3,
        r = Number(indices[i + 2]) * 3;
      const xo = x - Number(a[p]),
        zo = z - Number(a[p + 2]);
      const x1 = Number(a[q]) - Number(a[p]),
        z1 = Number(a[q + 2]) - Number(a[p + 2]);
      const x2 = Number(a[r]) - Number(a[p]),
        z2 = Number(a[r + 2]) - Number(a[p + 2]);
      const d = x1 * z2 - x2 * z1;
      if (Math.abs(d) < 1e-10) continue;
      const u = (xo * z2 - zo * x2) / d,
        v = (x1 * zo - z1 * xo) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const h = Number(a[p + 1]) * (1 - u - v) + Number(a[q + 1]) * u + Number(a[r + 1]) * v;
      if (h > 7.22)
        hits.push(
          m.surfaces?.find((s) => s.firstIndex <= i && s.firstIndex + s.indexCount > i)?.part ??
            m.part,
        );
    }
  }
  return hits;
}
describe("AT-ST native walk and cabin", () => {
  it("keeps the 29 clocks and values modulo an orthogonal change of basis", () => {
    const stock = originalWalk();
    expect(stock).toHaveLength(29);
    const rig = sourceRig(1),
      clip = required(rig.clips[0]);
    expect(clip.duration).toBe(2.1666667461395264);
    expect(rig.joints).toHaveLength(27);
    expect(clip.tracks).toHaveLength(25);
    const compare = { rot: 0, trans: 0 };
    for (const raw of stock) {
      const t = required(clip.tracks.find((it) => it.joint === raw.joint));
      const [, , , , u, q, origin] = jointTable[raw.joint];
      const isTurn = raw.path === "rotation";
      expect(isTurn ? t.rotationTimes : t.translationTimes).toEqual(raw.times);
      const basis = Quaternion.FromArray(u);
      for (let i = 0; i < raw.times.length; i++) {
        if (isTurn) {
          const restored = basis
            .conjugate()
            .multiply(Quaternion.FromArray(t.rotations, i * 4))
            .multiply(Quaternion.FromArray(q));
          const authored = Quaternion.FromArray(raw.values, i * 4);
          compare.rot = Math.max(
            compare.rot,
            ...restored.subtract(authored).asArray().map(Math.abs),
          );
        } else {
          const restored = Vector3.FromArray(required(t.translations), i * 3)
            .scale(units)
            .applyRotationQuaternion(basis.conjugate())
            .add(Vector3.FromArray(origin));
          compare.trans = Math.max(
            compare.trans,
            Vector3.Distance(restored, Vector3.FromArray(raw.values, i * 3)),
          );
        }
      }
    }
    expect(compare.rot).toBeLessThan(1e-6);
    expect(compare.trans).toBeLessThan(1e-6);
  });
  it("checks clock admission and transferable storage without changing uniform clips", () => {
    const rig = sourceRig(1),
      track = required(required(rig.clips[0]).tracks[0]);
    const rotations = Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1);
    const test = (t: Partial<JointTrack>) => {
      const x: AssetRig = {
        ...rig,
        clips: [
          { id: "step", label: "Step", duration: 1, tracks: [{ joint: 1, rotations, ...t }] },
        ],
      };
      return rigBuffers(x, [], 1_000_000);
    };
    expect(test({}).size).toBe(1);
    expect(test({ rotationTimes: Float32Array.of(0, 0.23, 1) }).size).toBe(2);
    for (const t of [
      [0, 0.4],
      [0, 0, 1],
      [0, 0.5, 0.93],
      [-0.01, 0.1, 1],
      [0, NaN, 1],
      [0, 1.2, 1],
    ])
      expect(() => test({ rotationTimes: Float32Array.from(t) })).toThrow();
    expect(() => test({ translationTimes: Float32Array.of(0, 1) })).toThrow();
    const buffers = rigBuffers(rig, [], 2_000_000);
    expect(buffers.has(required(track.rotationTimes).buffer as ArrayBuffer)).toBe(true);
    expect(() => rigBuffers(rig, [], 128)).toThrow();
  });
  it("uses irregular keys on the actual Babylon player, not a uniform rewrite", () => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const rig: AssetRig = {
      joints: [{ id: "r", parent: -1, at: [0, 0, 0] }],
      focus: { joint: 0, at: [0, 0, 1], radius: 1 },
      channels: [],
      expressions: [],
      clips: [
        {
          id: "t",
          label: "Timing",
          duration: 1,
          tracks: [
            {
              joint: 0,
              rotationTimes: Float32Array.of(0, 0.25, 1),
              rotations: Float32Array.of(0, 0, 0, 1, 0, Math.SQRT1_2, 0, Math.SQRT1_2, 0, 1, 0, 0),
              translations: Float32Array.of(0, 0, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0),
              translationTimes: Float32Array.of(0, 0.125, 0.5, 1),
            },
          ],
        },
      ],
    };
    const player = new RigPlayer(scene, rig, [], () => {});
    try {
      const v = Vector3.Zero();
      player.set({ clip: "t", phase: 0.25, playing: false });
      player.focusToRef(v);
      expect(v.x).toBeCloseTo(1, 5);
      expect(v.y).toBeCloseTo(2 + 1 / 3, 5);
      expect(v.z).toBeCloseTo(0, 5);
    } finally {
      player.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
  it("keeps source skins rigid on three levels, no maps and a smaller distant draw", async () => {
    const costs: number[] = [];
    for (const lod of [0, 1, 2]) {
      const model = await buildAtSt({ lod });
      const rig = required(model.rig);
      expect(rigBuffers(rig, model.meshes, 20_000_000).size).toBeGreaterThan(30);
      expect(model.mechanisms).toBeUndefined();
      expect(
        model.meshes.every(
          (m) =>
            !m.surfaceMap &&
            m.skin &&
            m.positions.every(Number.isFinite) &&
            m.normals?.every(Number.isFinite) &&
            m.indices.every((i) => i < m.positions.length / 3),
        ),
      ).toBe(true);
      const owners = new Set(model.meshes.map((m) => required(m.skin).indices[0]));
      for (const i of [2, 6, 7, 8, 9, 11, 22, 23, 24, 25]) expect(owners.has(i)).toBe(true);
      costs.push(Number(model.facts?.Triangles));
    }
    expect(costs[0]).toBeGreaterThan(required(costs[1]));
    expect(costs[1]).toBeGreaterThan(required(costs[2]));
  });
  it("head motion carries the liner and does not split off the rim", async () => {
    const model = await buildAtSt();
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const source = required(model.meshes.find((m) => m.part === "at-st.cabin"));
    const mesh = new Mesh("liner", scene);
    const player = new RigPlayer(scene, required(model.rig), [{ source, mesh }], () => {});
    try {
      const v = Vector3.Zero(),
        seen = new Set<string>();
      for (const phase of [0, 0.2, 0.55, 0.92, 1]) {
        player.set({ clip: "walk", phase, playing: false });
        player.focusToRef(v);
        expect(v.y).toBeGreaterThan(6);
        expect(v.y).toBeLessThan(10);
        seen.add(v.toString());
      }
      expect(seen.size).toBeGreaterThan(3);
      expect(source.skin?.indices[0]).toBe(11);
    } finally {
      player.dispose();
      scene.dispose();
      engine.dispose();
    }
  });

  it("opens the measured circular plate without moving the rear ventilation grille", async () => {
    const closed = await buildAtSt({ view: 1 });
    const [x, , z] = roundHatch.center;
    const fixed = (m: GalleryModel) =>
      required(m.meshes.find((item) => item.part.startsWith("at-st.roof-grille.")));
    const lid = (m: GalleryModel) => required(m.meshes.find((item) => item.part === doorPart));
    expect(shaft(closed, x + 0.02, z)).toContain(doorPart);
    for (const lod of [0, 1, 2]) {
      const model = await buildAtSt({ view: 2, hatch: 1, lod });
      const parts = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
      );
      validateMechanismManifest(required(model.mechanisms), parts);
      expect(parts.has("at-st.cabin.station.left.seat")).toBe(true);
      expect(parts.has("at-st.cabin.station.right.seat")).toBe(true);
      expect(fixed(model).positions).toEqual(fixed(closed).positions);
      expect(fixed(model).indices).toEqual(fixed(closed).indices);
      expect(lid(model).positions).not.toEqual(lid(closed).positions);
      expect(shaft(model, 0.03, -0.37)).not.toContain(doorPart);
      for (const dx of [-0.16, 0.02, 0.16])
        for (const dz of [-0.14, 0, 0.14]) expect(shaft(model, x + dx, z + dz)).toEqual([]);
      // Directly compare the tread stations to the bore, instead of giving
      // an off-axis ladder and a separately animated camera passing marks.
      const rung = "at-st.cabin.ladder.rung.1";
      const row = required(
        model.meshes.find((batch) => batch.surfaces?.some((s) => s.part === rung)),
      );
      const range = required(row.surfaces?.find((s) => s.part === rung));
      const xyz = Array.from(
        row.indices.slice(range.firstIndex, range.firstIndex + range.indexCount),
        (i) => [Number(row.positions[i * 3]), Number(row.positions[i * 3 + 2])] as const,
      );
      const midX = (Math.max(...xyz.map((p) => p[0])) + Math.min(...xyz.map((p) => p[0]))) / 2;
      const midZ = (Math.max(...xyz.map((p) => p[1])) + Math.min(...xyz.map((p) => p[1]))) / 2;
      expect(midX).toBeCloseTo(x, 5);
      expect(midZ).toBeCloseTo(z - roundHatch.rungSetback, 5);
    }
  });

  it("preserves a clear climbing volume above the tread, including the physical liner", async () => {
    let contact: Float32Array | undefined;
    for (const lod of [0, 1, 2]) {
      const { model, entrance, linerContact, seats } = await buildAtStInstance({
        view: 1,
        hatch: 1,
        lod,
      });
      if (contact) expect(linerContact).toEqual(contact);
      contact = linerContact;
      expect(required(seats[0]).contact[0]).toBeLessThan(0);
      expect(required(seats[1]).contact[0]).toBeGreaterThan(0);
      expect(entrance.threshold[0]).toBe(entrance.landing[0]);
      expect(entrance.threshold[2]).toBe(entrance.landing[2]);
      const [x, y, z] = entrance.landing,
        { width, depth } = entrance.clear;
      // Convex clipping rather than a handful of rays: a single triangle
      // crossing any portion of this rectangular shaft fails the check.
      const planes = [
        [0, -1, x - width / 2],
        [0, 1, x + width / 2],
        [2, -1, z - depth / 2],
        [2, 1, z + depth / 2],
        [1, -1, y + 0.012],
      ] as const;
      function enters(a: Float32Array, r: number, s: number, t: number) {
        const triangle = [r, s, t].map((i) => [Number(a[i]), Number(a[i + 1]), Number(a[i + 2])]);
        let poly = triangle;
        for (const [axis, dir, bound] of planes) {
          const outside = (p: number[]) => (Number(p[axis]) - bound) * dir;
          const next: number[][] = [];
          let prev = required(poly.at(-1));
          for (const p of poly) {
            const a = outside(prev),
              b = outside(p);
            if (a < 0 !== b < 0)
              next.push(prev.map((u, k) => u + ((Number(p[k]) - u) * a) / (a - b)));
            if (b < 0) next.push(p);
            prev = p;
          }
          if (!next.length) return false;
          poly = next;
        }
        return true;
      }
      const blocked = new Set<string>();
      for (const m of model.meshes)
        for (let i = 0; i < m.indices.length; i += 3) {
          const at = (j: number) => Number(m.indices[i + j]) * 3;
          if (enters(m.positions, at(0), at(1), at(2)))
            blocked.add(
              m.surfaces?.find((s) => s.firstIndex <= i && s.firstIndex + s.indexCount > i)?.part ??
                m.part,
            );
        }
      for (let j = 0; j < linerContact.length; j += 9)
        if (enters(linerContact, j, j + 3, j + 6)) blocked.add("liner contact");
      expect([...blocked]).toEqual([]);
    }
  });
  it("interlocks climbing, closing and leaving, with both seats available", () => {
    expect(() => createAtStAccess(cabinControls.decode(), "left")).toThrow();
    for (const side of ["left", "right"] as const) {
      const state = createAtStAccess(cabinControls.decode({ view: 1 }), side);
      expect(() => state.move(0.1, 0)).toThrow();
      state.hatch(1, 0);
      expect(() => state.move(0.5, 50)).toThrow();
      const onLadder = state.move(0.5, 78).feet;
      expect(onLadder[1]).toBeLessThan(9);
      expect(onLadder[0]).toBe(roundHatch.center[0]);
      expect(onLadder[2]).toBe(roundHatch.center[2]);
      expect(() => state.hatch(0, 79)).toThrow();
      expect(Math.sign(state.move(1, 82).eye[0])).toBe(side === "left" ? -1 : 1);
      state.hatch(0, 90);
      expect(state.read(171).lid.current).toBe(0);
      expect(() => state.move(0, 172)).toThrow();
      state.hatch(1, 181);
      state.move(0, 265);
      expect(state.read(266).phase).toBe(0);
    }
  });
  it("supports all presets with the two cabin view points", async () => {
    for (const row of atStGallery.presets) {
      if (!atStGallery.buildGeometry) throw Error("Missing geometry controls");
      const result = await atStGallery.buildGeometry(row.values, { geometryQuality: "ultra" });
      expect(result.stage?.camera?.every(Number.isFinite)).toBe(true);
    }
  });
});
