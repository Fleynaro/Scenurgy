import { describe, expect, it } from "vitest";
import { checkedGalleryValues, type GalleryMesh } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint, profiles, type Socket } from "@scenurgy/levels-pack";
import {
  buildTransferCorridor,
  buildTransferJunction,
  buildTransferPart,
  buildTransferRun,
  checkTransferMate,
  checkTransferRun,
  continueTransfer,
  planTransferCorridor,
  planTransferJunction,
  serviceRun,
  transferChart,
  transferControls,
  transferCorridorCards,
  transferCorridorSymbols,
  verifyTransfer,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
const detail = [0, 1, 2] as const;

/** Independent axis probe against submitted triangles. Return actual hit
 * coordinates and owners, not overlapping bounding boxes or planned openings.
 * For X rays, (u,v) = (Y,Z); for Y rays, (Z,X); for Z rays, (X,Y). */
function probe(axis: number, u: number, v: number, source: Float32Array | readonly GalleryMesh[]) {
  const hits: { x: number; part: string }[] = [];
  const scan = (p: Float32Array, m?: GalleryMesh) => {
    const n = m?.indices.length ?? p.length / 3;
    for (let i = 0; i < n; i += 3) {
      const sample = (j: number, q: number) =>
        p[3 * (m?.indices[i + j] ?? i + j) + ((axis + q) % 3)] ?? NaN;
      const U = sample(0, 1),
        V = sample(0, 2),
        a = sample(1, 1) - U,
        b = sample(1, 2) - V,
        c = sample(2, 1) - U,
        d = sample(2, 2) - V,
        det = a * d - b * c;
      if (Math.abs(det) < 1e-10) continue;
      const t = ((u - U) * d - c * (v - V)) / det,
        s = (a * (v - V) - (u - U) * b) / det;
      if (t < -1e-7 || s < -1e-7 || s + t > 1 + 1e-7) continue;
      const part =
        m?.surfaces?.find((r) => r.firstIndex <= i && r.firstIndex + r.indexCount > i)?.part ??
        "contact";
      hits.push({ x: (1 - t - s) * sample(0, 0) + t * sample(1, 0) + s * sample(2, 0), part });
    }
  };
  if (source instanceof Float32Array) scan(source);
  else for (const m of source) scan(m.positions, m);
  return hits.sort((a, b) => a.x - b.x);
}
const bytes = (s: Float32Array) => Buffer.from(s.buffer, s.byteOffset, s.byteLength);
const eye: Socket = {
  via: "held",
  at: [0, 2.6, -14],
  yaw: -Math.PI / 2,
  width: 4.2,
  height: 3.8,
  profile: "chamfer",
};

describe("Invisible Hand transfer architecture", () => {
  it("exposes six independent editors rather than style selectors", () => {
    expect(new Set(transferCorridorCards.map((c) => c.id)).size).toBe(6);
    expect(new Set(transferCorridorSymbols.map((c) => c.id)).size).toBe(
      transferCorridorSymbols.length,
    );
    for (const card of transferCorridorCards) {
      expect(card.fields.length).toBeGreaterThan(8);
      expect(card.presets.length).toBeGreaterThanOrEqual(2);
      for (const p of card.presets) expect(checkedGalleryValues(card, p.values)).toEqual(p.values);
    }
  });
  it.each(["rib", "panel", "grille", "deck"] as const)(
    "keeps %s backing contact and keyed mount while reducing actual geometry",
    async (kind) => {
      const runs = await Promise.all(
        detail.map(async (lod) => {
          const b = await buildTransferPart(kind, lod);
          const report = await verifyTransfer(b.construction, b.intact, lod);
          expect(b.ports.every((p) => p.required)).toBe(true);
          expect(b.ports.length).toBe(kind === "rib" ? 2 : 1);
          expect(report.triangles).toBeGreaterThan(0);
          return { report, b };
        }),
      );
      for (const [i, { report, b }] of runs.entries()) {
        expect(report.triangles).toBeLessThan(runs[i - 1]?.report.triangles ?? Infinity);
        expect(b.facts["Mesh bytes"]).toBeLessThan(runs[i - 1]?.b.facts["Mesh bytes"] ?? Infinity);
        expect(b.ports).toEqual(runs[0]?.b.ports);
        expect(bytes(b.contact).equals(bytes(runs[0]?.b.contact ?? new Float32Array()))).toBe(true);
      }
    },
  );
  it("keeps both passage faces, open sightlines and the floor through two consecutive elevated sweeps", async () => {
    const a = await buildTransferCorridor(0, {}, eye),
      b = await buildTransferCorridor(1, { length: 4.8, tiles: 8 }, continueTransfer(a.exit));
    expect(a.exit.at[2]).toBeCloseTo(-24.8, 8);
    expect(b.exit.at[2]).toBeCloseTo(-29.6, 8);
    expect(a.ports.slice(0, 2).map((p) => p.id)).toEqual([
      "link.transfer.port.0",
      "link.transfer.port.1",
    ]);
    expect(matchPassageEndpoint(eye, a.run)).toBe(0);
    expect(matchPassageEndpoint(continueTransfer(a.exit), b.run)).toBe(0);
    const head = a.ports[1]?.pose,
      tail = b.ports[0]?.pose;
    if (!head || !tail) throw Error("Missing native ports");
    expect(head.position).toEqual(tail.position);
    expect(head.rotation.reduce((n, x, i) => n + x * (tail.rotation[i] ?? NaN), 0)).toBeCloseTo(
      0,
      8,
    );
    for (const r of [a, b])
      for (const g of [r.contact, r.intact]) {
        for (const x of [-0.62, 0.03, 0.62]) expect(probe(2, x, 3.91, g)).toEqual([]);
        for (const z of [r.entrance.at[2] - 0.001, r.exit.at[2] + 0.001]) {
          expect(probe(1, z, 0.081, g).some((h) => Math.abs(h.x - 2.6) < 0.001)).toBe(true);
          const edge = probe(1, z + 0.09 * (z < r.exit.at[2] + 0.006 ? 1 : -1), 1.12, r.intact);
          expect(edge.some((h) => h.part.includes(".tile."))).toBe(true);
        }
      }
  });
  it("validates the intact SDK artifact, all mounting poses and invariant contact across cutaways and LOD", async () => {
    const a = await buildTransferCorridor(0);
    let previous = Infinity;
    for (const lod of detail) {
      const b = lod ? await buildTransferCorridor(lod, { cutaway: true }) : a;
      const report = await verifyTransfer(b.construction, b.intact, lod);
      expect(report.triangles).toBeLessThan(previous);
      previous = report.triangles;
      expect(b.ports).toEqual(a.ports);
      expect(b.construction.colliders).toEqual(a.construction.colliders);
      expect(bytes(b.contact).equals(bytes(a.contact))).toBe(true);
      expect(b.mounts.length).toBe(21);
      if (lod)
        expect(b.meshes.reduce((n, m) => n + m.indices.length, 0)).toBeLessThan(
          3 * report.triangles,
        );
      for (const m of b.mounts) checkTransferMate(m.face, m.part);
    }
  });
  it("picks one real brass cylinder, a separate aperture dial and dark metal behind the emitters", async () => {
    const a = await buildTransferCorridor(0);
    const see = (y: number, z: number) =>
      probe(0, y, z, a.intact)
        .filter((r) => r.x < 0)
        .at(-1)?.part;
    expect(see(0.46 * 3.8, -1.8)).toMatch(/bay\.0\.port\.panel\.canister\.0$/);
    expect(see(0.38 * 3.8, -3.6 * (0.13 + 0.74 * 0.16))).toMatch(/cover\.0\.0\.dial/);
    expect(see(0.346 * 3.8, -3.6 * 0.064)).toMatch(/\.lens$/);
    expect(a.intact.find((m) => m.material.endsWith(".light"))?.emission).toBeGreaterThan(0.5);
    expect(a.intact.find((m) => m.material.endsWith(".frame"))?.emission).toBe(0);
    const off = await buildTransferCorridor(0, { canisters: 0, markers: 0, glow: 0 });
    expect(off.intact.every((m) => !m.emission)).toBe(true);
    expect(off.construction.parts.some((p) => p.id.includes(".canister."))).toBe(false);
    const again = await buildTransferCorridor(0);
    const tint = (m: readonly GalleryMesh[]) => m.find((g) => g.surfaceMap)?.surfaceMap?.rgba;
    const x = tint(a.intact),
      y = tint(again.intact);
    if (!x || !y) throw Error("Missing shared deterministic finish");
    expect(Buffer.from(x).equals(Buffer.from(y))).toBe(true);
  });
  it.each(profiles)(
    "inherits an oblique square source and solves a descending arc to %s",
    (endProfile) => {
      const s: Socket = {
        ...eye,
        yaw: 0.5512,
        at: [14, 12, 4],
        width: 5.349,
        height: 4.411,
        profile: "square",
      };
      const run = planTransferCorridor(
        { length: 16.23, rise: -0.93, turn: -59.239, endWidth: 3.1, endHeight: 3.43, endProfile },
        s,
      );
      expect(matchPassageEndpoint(s, run)).toBe(0);
      expect(run.b.at[1]).toBeCloseTo(11.07, 6);
      expect(run.b.profile).toBe(endProfile);
      expect(() => {
        checkTransferRun({ ...run, b: { ...run.b, yaw: run.b.yaw + 0.001 } });
      }).toThrow();
      expect(() => planTransferCorridor({ width: 5.34 }, s)).toThrow();
      expect(() => planTransferCorridor({ profile: "round" }, s)).toThrow();
    },
  );
  it("fits separate replacement hardware on a turned, tapered side and rejects wrong pose or silhouette", async () => {
    const a = await buildTransferCorridor(1, {
      ...serviceRun,
      length: 12,
      turn: 47,
      rise: 1.1,
      endWidth: 4.8,
      endProfile: "vault",
      reflect: true,
    });
    const bay = transferChart(a.run).bands[0];
    if (!bay) throw Error("Missing bay");
    const seat = a.mounts.find((m) => m.face.id.endsWith(".bay.0.port.panel.seat"))?.face;
    const spare = await buildTransferPart(
      "panel",
      2,
      { canisters: 3, ports: 2, brass: 0xa03030 },
      { bay, side: -1 },
    );
    const back = spare.mounts[0]?.part;
    if (!seat || !back) throw Error("Missing panel pair");
    checkTransferMate(seat, back);
    expect(() => {
      checkTransferMate(seat, { ...back, pose: seat.pose });
    }).toThrow();
    expect(() => {
      checkTransferMate(seat, { ...back, pose: { ...back.pose, position: [0, 0, 0] } });
    }).toThrow();
    expect(() => {
      checkTransferMate(seat, {
        ...back,
        section: back.section.map((n, i) => (i === 4 ? n + 0.03 : n)),
      });
    }).toThrow();
    expect(() => {
      checkTransferMate(seat, { ...back, section: [NaN, ...back.section.slice(1)] });
    }).toThrow();
  });
  it.each([-1, 1])(
    "puts the physical stair treads on the start datum for rise sign %i",
    async (sign) => {
      const input = { length: 8.6, rise: 1.32 * sign, stairs: true };
      const a = await buildTransferCorridor(2, input);
      expect(a.run.steps).toBeGreaterThan(6);
      for (let i = 0; i < a.run.steps; i++) {
        const expected = (input.rise * i) / a.run.steps;
        for (const t of [0.16, 0.81]) {
          const z = (-input.length * (i + t)) / a.run.steps;
          const hits = probe(1, z, 0.04, a.contact).filter((h) => h.x < 2);
          expect(hits[0]?.x).toBeCloseTo(expected, 5);
        }
      }
    },
  );
  it("passes a true lateral opening through both optical and physical walls, without punching a blind wall", async () => {
    const p = await buildTransferJunction(1, {
      ...serviceRun,
      length: 5.5,
      branchWidth: 3.3,
      branchHeight: 3.4,
      branchProfile: "round",
    });
    expect(p.ends.length).toBe(3);
    for (const s of p.cell.ports) {
      const link = p.links.find((r) => r.id === s.via);
      if (!link) throw Error("No arm");
      expect(matchPassageEndpoint(s, link)).toBe(0);
    }
    for (const g of [p.complete, p.contact]) {
      const h = probe(0, 1.55, 0.051, g);
      expect(h.some((r) => r.x < 0)).toBe(true);
      expect(h.filter((r) => r.x > 0)).toEqual([]);
    }
    const cross = await buildTransferJunction(2, {
      length: 4.5,
      right: true,
      left: true,
      cutaway: true,
    });
    expect(cross.ends.length).toBe(4);
    expect(probe(0, 1.55, 0.051, cross.contact)).toEqual([]);
    expect(probe(2, 0.035, 1.4, cross.complete)).toEqual([]);
  });
  it("refuses unknown controls, unchecked geometry, a closed exit and an invalid hub", async () => {
    const r = planTransferCorridor();
    expect(() => transferControls({ slats: 1.4 })).toThrow();
    expect(() => transferControls({ rise: NaN })).toThrow();
    expect(() => transferControls({ ...serviceRun, ...{ unauthorized: true } })).toThrow();
    expect(() => planTransferJunction({ left: false, right: false })).toThrow();
    expect(() => planTransferJunction({ turn: 25 })).toThrow();
    expect(() => {
      checkTransferRun({ ...r, steps: 120 });
    }).toThrow();
    await expect(buildTransferRun({ ...r, open: false })).rejects.toThrow();
  });
});
