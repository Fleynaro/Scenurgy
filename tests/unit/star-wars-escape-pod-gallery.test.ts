import { describe, expect, it } from "vitest";
import {
  checkedGalleryValues,
  rotateVector,
  composePoses,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { matchPassageEndpoint, profiles, section, type Socket } from "@scenurgy/levels-pack";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { verifyRouteJoin } from "@scenurgy/star-wars-pack/levels/invisible-hand/observation-route/placement";
import {
  buildEscapeGallery,
  planEscapeGallery,
  escapeGalleryCards,
  escapeGallerySymbols,
  verifyEscapeGallery,
  escapeGalleryBudget,
  type EscapeEdits,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/escape-pod-gallery";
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

describe("Escape pod rescue gallery", () => {
  it("validates the independent Models card, vocabulary and editable recipes", async () => {
    const card = escapeGalleryCards[0];
    if (!card) throw Error("No structural gallery card");
    expect(new Set(escapeGallerySymbols.map((s) => s.id)).size).toBe(escapeGallerySymbols.length);
    expect(escapeGallerySymbols.some((s) => s.id === "star-wars:escapePod.wallMount")).toBe(false);
    expect(card.fields.length).toBeGreaterThan(30);
    for (const p of card.presets) {
      expect(checkedGalleryValues(card, p.values)).toEqual(p.values);
      const projection = await card.build(p.values);
      expect(projection.meshes.length).toBeGreaterThan(4);
    }
  });
  it("proves actual optical and collision bores, liners, stairs and connected floor", async () => {
    for (const lod of detail) {
      const g = await buildEscapeGallery(lod);
      expect(g.stations).toHaveLength(8);
      expect(g.stations.map((s) => s.id)).toEqual([
        "port-1",
        "starboard-1",
        "port-2",
        "starboard-2",
        "port-3",
        "starboard-3",
        "port-4",
        "starboard-4",
      ]);
      expect(g.exit).toBeUndefined();
      for (const source of [g.complete, g.contact]) {
        for (const s of g.stations) {
          const [x, y, z] = s.at;
          // Probe THROUGH the mounting plate, not its frame's bounding box.
          // A centre-only probe would miss a fake square hole with corner leaks.
          const at = (u: number, v: number) =>
            probe(0, y + u, z + v, source).filter((a) => Math.abs(a.x - x) < 0.195);
          for (const [a, b] of [
            [0, 0.002],
            [0.51, 0.48],
            [-0.41, 0.59],
            [0.751, 0.02],
          ] as const)
            expect(at(a, b)).toEqual([]);
          for (const [a, b] of [
            [-0.67, 0.68],
            [0.727, -0.557],
            [0.93, 0.01],
          ] as const)
            expect(at(a, b).length).toBeGreaterThan(0);
          for (let i = 0; i < 3; i++) {
            const u = x - s.side * (0.2 + (2.5 - i) * g.c.tread);
            const contact = probe(1, z + 0.027, u, source);
            expect(
              contact.some((h) => Math.abs(h.x - (g.c.lift + ((i + 1) * 0.445) / 3)) < 0.00002),
            ).toBe(true);
          }
        }
        const middle = probe(2, 0.073, 1.61, source);
        expect(middle.some((h) => Math.abs(h.x + g.length) < 0.2)).toBe(true);
        expect(middle.some((h) => h.x > -g.length + 0.22)).toBe(false);
        for (const f of [0.038, 0.21, 0.442, 0.906, 0.978]) {
          expect(probe(1, -g.length * f, 0.023, source).some((h) => Math.abs(h.x) < 0.0001)).toBe(
            true,
          );
        }
      }
      const station = g.stations[0];
      if (!station) throw Error("Missing station");
      const tags = probe(0, station.at[1] + 0.935, station.at[2] + 0.01, g.complete).map(
        (h) => h.part,
      );
      expect(tags).toContain("escape.port-1");
      expect(tags).toContain("escape.starboard-1");
    }
  });
  it.each(profiles)(
    "retains a real %s opening and supports continuation from the opposite end",
    async (profile) => {
      const g = await buildEscapeGallery(0, {
        profile,
        sealed: false,
        bays: 1,
        mouthWidth: 3.9,
        mouthHeight: 3.6,
      });
      if (!g.exit) throw Error("No continuation socket");
      expect(g.ports.filter((p) => p.contract === "levels:Passage")).toHaveLength(2);
      const forward = await buildTransferCorridor(
        2,
        { length: 6.12, endProfile: "round" },
        g.exit.socket,
      );
      expect(
        verifyRouteJoin("aft", g.exit.socket, forward.run, 0, g.exit.port, forward.construction)
          .name,
      ).toBe("aft");
      // Test each sample halfway along its edge to avoid numerical ambiguity
      // at exact vertices or treads. Probe beyond both jambs as well.
      const curve = section(g.run.a);
      for (let i = 0; i < 10; i++) {
        const a = curve[i],
          b = curve[i + 1];
        if (!a || !b) throw Error("Incomplete native section");
        const span = -(a[0] + b[0]) / 2,
          y = (a[1] + b[1]) / 2;
        for (const side of [-1, 1])
          for (const source of [g.complete, g.contact]) {
            const inner = probe(2, side * (span - 0.022), y, source);
            expect(
              inner.filter((v) => Math.abs(v.x) < 0.18 || Math.abs(v.x + g.length) < 0.18),
            ).toEqual([]);
            const outer = probe(2, side * (span + 0.022), y, source);
            expect(outer.some((v) => Math.abs(v.x) < 0.18)).toBe(true);
            expect(outer.some((v) => Math.abs(v.x + g.length) < 0.18)).toBe(true);
          }
      }
    },
  );
  it("orients a rotated native bridge socket, all saddles and vertical crown bearings", async () => {
    const source: Socket = {
      at: [-15.6, 7.3, 42],
      yaw: 0.483,
      width: 3.185,
      height: 3.045,
      profile: "arch",
      via: "bridge",
    };
    const g = await buildEscapeGallery(2, { bays: 2 }, source);
    expect(matchPassageEndpoint(source, g.run)).toBe(0);
    expect(g.run.a.at).toEqual(source.at);
    for (const site of g.stations) {
      const actual = g.construction.parts.find((part) => part.id === site.port.part);
      if (!actual) throw Error("Missing station pose");
      const mount = composePoses(actual.pose, site.port.pose);
      expect(mount.position).toEqual(site.at);
      const normal = rotateVector([0, 0, 1], mount.rotation);
      expect(normal[0]).toBeCloseTo(site.side * Math.sin(source.yaw), 8);
      expect(normal[2]).toBeCloseTo(-site.side * Math.cos(source.yaw), 8);
      const vertical = rotateVector([0, 0, 1], site.crown.pose.rotation);
      expect(vertical[1]).toBeCloseTo(-1, 8);
      expect(site.crown.pose.position[1]).toBeCloseTo(site.diameter / 2 + 0.525, 8);
    }
    expect(() => planEscapeGallery({ profile: "square" }, source)).toThrow(/fit|incompatible/i);
    expect(() => planEscapeGallery({ mouthHeight: 3 }, source)).toThrow(/fit|incompatible/i);
  });
  it("validates actual SDK ranges, determinism, stable contact and lower residency across LODs", async () => {
    for (const edits of [
      {},
      {
        bays: 1,
        pitch: 4.2,
        lift: 0,
        diameter: 1.2,
        arms: 1,
        vents: 0,
        wash: 0,
        wear: 0,
        sealed: false,
        cutaway: true,
      },
      {
        bays: 6,
        width: 11,
        height: 5.4,
        arms: 3,
        diameter: 1.6,
        vents: 8,
        grating: 30,
        planks: 9,
        marks: 4,
        panelSpan: 0.68,
        panelReach: 0.85,
        lampPeriod: 4,
        margin: 2,
        pitch: 4.2,
      },
    ] satisfies EscapeEdits[]) {
      let triangles = Infinity,
        cost = Infinity;
      const original = await buildEscapeGallery(0, edits);
      for (const lod of detail) {
        const r = await buildEscapeGallery(lod, edits);
        const report = await verifyEscapeGallery(r);
        expect(report.triangles).toBeLessThan(triangles);
        expect(r.facts["Resident bytes"]).toBeLessThan(cost);
        expect(r.complete.length).toBeLessThanOrEqual(escapeGalleryBudget.maxDraws);
        expect(bytes(original.contact).equals(bytes(r.contact))).toBe(true);
        expect(original.ports).toEqual(r.ports);
        expect(original.construction.colliders).toEqual(r.construction.colliders);
        if (lod === 0)
          for (const [i, m] of r.complete.entries()) {
            const other = original.complete[i];
            if (!other) throw Error("Lost draw during rebuild");
            expect(bytes(m.positions).equals(bytes(other.positions))).toBe(true);
          }
        triangles = report.triangles;
        cost = r.facts["Resident bytes"];
      }
    }
  });
  it("separates paint from actual emitters and keeps lighting out of contacts", async () => {
    const a = await buildEscapeGallery(0, { lampPeriod: 2 });
    const b = await buildEscapeGallery(0, {
      lampPeriod: 1,
      gain: 0,
      signal: 0xedd2a9,
      wash: 0,
      cutaway: true,
    });
    expect(bytes(a.contact).equals(bytes(b.contact))).toBe(true);
    const light = (geometry: readonly GalleryMesh[]) =>
      geometry.flatMap((m) => m.surfaces ?? []).filter((s) => s.part.endsWith(".lamp"));
    expect(light(a.complete)).toHaveLength(4);
    expect(light(b.complete)).toHaveLength(8);
    expect(light(b.meshes)).toHaveLength(0);
    expect(a.complete.find((m) => m.material.endsWith(".stripe"))?.emission).toBe(0);
    expect(a.complete.find((m) => m.material.endsWith(".ice"))?.emission).toBeGreaterThan(1);
    expect(b.complete.every((m) => !m.emission)).toBe(true);
  });
  it("rejects bad counts and incompatible dimensions before allocating buffers", () => {
    for (const e of [
      { bays: 0 },
      { bays: 3.2 },
      { diameter: 1.75 },
      { pitch: NaN },
      { lift: -1 },
      { lampPeriod: 0 },
      { lod: 4 },
      { gain: Infinity },
      { unknown: 2 } as EscapeEdits,
    ]) {
      expect(() => planEscapeGallery(e)).toThrow();
    }
  });
});
