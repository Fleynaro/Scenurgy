import { describe, expect, it } from "vitest";
import { checkedGalleryValues, rotateVector, type GalleryMesh } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint, profiles } from "@scenurgy/levels-pack";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import {
  bridgeMount,
  bridgeWalkableSpan,
  bridgeShellCards,
  bridgeShellDefaults,
  bridgeShellFields,
  bridgeShellSymbols,
  buildCommandBridge,
  buildBridgeShellPart,
  checkBridgeCartridge,
  planCommandBridge,
  verifyCommandBridge,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge";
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

describe("Invisible Hand forward command bridge", () => {
  it("admits all editable Models recipes and executes each real LOD", async () => {
    expect(new Set(bridgeShellCards.map((c) => c.id)).size).toBe(3);
    expect(new Set(bridgeShellSymbols.map((s) => s.id)).size).toBe(bridgeShellSymbols.length);
    expect(checkedGalleryValues({ fields: bridgeShellFields }, bridgeShellDefaults)).toEqual(
      bridgeShellDefaults,
    );
    for (const card of bridgeShellCards)
      for (const sample of card.presets) {
        expect(checkedGalleryValues(card, sample.values)).toEqual(sample.values);
        let faces = Infinity;
        for (const lod of detail) {
          const m = await card.build({ ...sample.values, lod });
          const count = m.meshes.reduce((s, b) => s + (b.background ? 0 : b.indices.length / 3), 0);
          expect(count).toBeLessThan(faces);
          expect(m.meshes.some((b) => !!b.background)).toBe(
            !!sample.values.spaceView && !sample.values.cutaway,
          );
          faces = count;
        }
      }
  });
  it.each(["shell", "visor", "bulkhead"] as const)(
    "keeps %s contact and sockets invariant under real SDK LOD",
    async (kind) => {
      const near = await buildBridgeShellPart(kind, 0);
      let faces = Infinity,
        cost = Infinity;
      for (const lod of detail) {
        const r = lod ? await buildBridgeShellPart(kind, lod) : near;
        const report = await verifyCommandBridge(r);
        expect(report.triangles).toBe(r.triangles);
        expect(report.triangles).toBeLessThan(faces);
        expect(r.bytes).toBeLessThan(cost);
        faces = r.triangles;
        cost = r.bytes;
        expect(r.ports).toEqual(near.ports);
        expect(r.construction.colliders).toEqual(near.construction.colliders);
        expect(bytes(r.contact).equals(bytes(near.contact))).toBe(true);
        const slots = new Map(r.construction.slots.map((s) => [s.id, s.part]));
        for (const draw of r.complete) {
          expect(draw.metallic).toBeGreaterThanOrEqual(0);
          expect(draw.roughness).toBeGreaterThan(0);
          expect(draw.surfaces?.every((t) => slots.get(t.slot) === t.part)).toBe(true);
          expect(draw.surfaces?.reduce((n, t) => n + t.indexCount, 0)).toBe(draw.indices.length);
        }
      }
    },
  );
  it.each(["visor", "bulkhead"] as const)(
    "engages the %s only on the right contour, stock and face",
    async (kind) => {
      const host = planCommandBridge();
      const part = await buildBridgeShellPart(kind, 1, {
        forward: 5,
        locks: 7,
        lightMetal: 0xd8c360,
      });
      const seat = checkBridgeCartridge(host, part);
      const [x, y, z] = seat.pose.position;
      for (const g of [part.complete, part.contact])
        expect(probe(2, x, y, g).some((h) => Math.abs(h.x - z) < 0.00001)).toBe(true);
      const plug = part.ports.find((p) => p.id.endsWith(".plug"));
      if (!plug) throw Error("No structural plug");
      expect(() =>
        checkBridgeCartridge(host, { ...part, ports: [{ ...plug, pose: seat.pose }] }),
      ).toThrow(/mounting/);
      expect(() =>
        checkBridgeCartridge(host, {
          ...part,
          ports: [{ ...plug, pose: { ...plug.pose, position: [x + 0.001, y, z] } }],
        }),
      ).toThrow(/mounting/);
      expect(() => checkBridgeCartridge(planCommandBridge({ flaring: 0.17 }), part)).toThrow(
        /contour/,
      );
      expect(() =>
        checkBridgeCartridge(
          planCommandBridge(kind === "visor" ? { nose: 0.71 } : { profile: "arch" }),
          part,
        ),
      ).toThrow(/contour/);
    },
  );
  it.each(profiles)(
    "cuts a real %s contour, matches a native transfer and blocks only a sealed gate",
    async (profile) => {
      const w = 4.2,
        h = 3.7;
      const edits = { profile, doorWidth: w, doorHeight: h, depth: 20.5, width: 26 };
      const room = await buildCommandBridge(1, edits);
      if (!room.door) throw Error("Missing crew opening");
      const socket = room.door.socket;
      const passage = await buildTransferCorridor(
        2,
        { endWidth: 4.6, endProfile: "round", length: 8.4 },
        socket,
      );
      expect(matchPassageEndpoint(socket, passage.run)).toBe(0);
      expect(passage.ports[0]?.pose.position).toEqual(socket.at);
      expect(() => matchPassageEndpoint({ ...socket, width: w + 0.01 }, passage.run)).toThrow();
      const crown =
        ({ square: 1, round: 0.47, vault: 0.22, chamfer: 0.76, arch: 0.577 }[profile] * w) / 2;
      for (const g of [room.complete, room.contact]) {
        // The only positive-Z hit is the glazed bow, not a doorway decal.
        for (const [x, y] of [
          [0.031, 1.21],
          [crown * 0.64, h * 0.963],
        ] as const)
          expect(probe(2, x, y, g).some((hit) => hit.x < 0)).toBe(false);
        expect(probe(2, crown + 0.108, h * 0.96, g).some((hit) => hit.x < 0)).toBe(true);
        expect(probe(1, room.aft + 0.001, -0.06, g).some((h) => Math.abs(h.x) < 0.0001)).toBe(true);
      }
      for (const g of [passage.contact, passage.intact]) {
        expect(probe(2, 0.1, 1.21, g)).toEqual([]);
        expect(probe(1, room.aft - 0.001, -0.06, g).some((h) => Math.abs(h.x) < 0.0001)).toBe(true);
      }
      const shut = await buildCommandBridge(2, { ...edits, sealed: true });
      // Regression: triangulating collinear square jamb points from a corner
      // produced zero-area triangles and NaN normals in the pressure backing.
      await verifyCommandBridge(shut);
      expect(shut.door).toBeUndefined();
      expect(shut.ports.some((s) => s.contract === "levels:Passage")).toBe(false);
      for (const g of [shut.complete, shut.contact])
        expect(probe(2, 0.038, 1.208, g).some((hit) => hit.x < 0)).toBe(true);
      expect(probe(2, 0.038, 1.208, shut.complete)[0]?.part).toBe("bridge.aft.shutter.back");
    },
  );
  it("attests floor and ceiling stock, opposed support normals and diagonal shoulder setbacks", async () => {
    const r = await buildCommandBridge(0, {
      nose: 0.55,
      taper: 0.115,
      shoulder: 0.25,
      width: 30.5,
      depth: 27.25,
    });
    expect(bridgeWalkableSpan(r, r.fore - 0.5)).toBeLessThan(bridgeWalkableSpan(r, 0));
    for (const above of [true, false])
      for (const z of [-5.7, 0.18, 9.2]) {
        const a = bridgeMount(r, "probe", -4.8, z, above);
        const [x, y] = a.pose.position;
        expect(rotateVector([0, 0, 1], a.pose.rotation)[1]).toBeCloseTo(above ? -1 : 1);
        expect(a.contract).toBe(
          above ? "star-wars:bridgeFit.ceilingMount" : "star-wars:hand.deckMount",
        );
        for (const g of [r.complete, r.contact])
          expect(probe(1, z, x, g).some((v) => Math.abs(v.x - y) < 1e-5)).toBe(true);
      }
    expect(bridgeWalkableSpan(r, r.aft + 0.02)).toBe(0);
    expect(() => bridgeMount(r, "bad", r.x - 0.45, r.fore - 0.5)).toThrow();
    expect(() => bridgeMount(r, "bad", 0, r.roofNose, true)).toThrow();
    expect(() => bridgeMount(r, "bad", NaN, 0)).toThrow();
  });
  it("keeps opaque and transmissive hits distinct; cutaway never edits the physical shell", async () => {
    const a = await buildCommandBridge(0, { opacity: 0.27 });
    const b = await buildCommandBridge(0, { opacity: 0.27, cutaway: true });
    const target = probe(2, 0.81, 1.68, a.complete).find((h) => h.x > 0);
    expect(target?.part).toMatch(/^bridge\.glass\.2\.bay\.1\.lower$/);
    expect(a.construction.slots.find((s) => s.part === target?.part)?.optical).toEqual({
      kind: "transmissive",
      transmittance: 0.73,
    });
    expect(probe(2, 0.81, 1.68, a.contact).some((h) => h.x > 0)).toBe(true);
    expect(probe(2, 0.81, 1.68, b.meshes).some((h) => h.x > 0)).toBe(false);
    const rail = probe(2, 0.81, a.roofMountY * a.c.belt, b.complete).find((h) => h.x > 0);
    expect(rail?.part).toMatch(/\.belt$/);
    expect(b.construction.slots.find((s) => s.part === rail?.part)?.optical.kind).toBe("opaque");
    expect(bytes(a.contact).equals(bytes(b.contact))).toBe(true);
    expect(b.construction.attachments).toEqual(a.construction.attachments);
    for (const [i, m] of b.complete.entries()) {
      const orig = a.complete[i];
      if (!orig) throw Error("Missing draw");
      expect(bytes(m.positions).equals(bytes(orig.positions))).toBe(true);
      expect(m.surfaces?.map((s) => s.part)).toEqual(orig.surfaces?.map((s) => s.part));
    }
  });
  it("validates an unseen maximum-detail all-up envelope and rejects contradictory component dimensions", async () => {
    const high = Object.fromEntries(
      bridgeShellFields.flatMap((f) => (f.kind === "range" ? [[f.key, f.max]] : [])),
    );
    const r = await buildCommandBridge(0, { ...high, sealed: true, profile: "arch" });
    await verifyCommandBridge(r);
    expect(r.triangles).toBeLessThan(32000);
    expect(() => planCommandBridge({ height: 4.6, doorHeight: 5 })).toThrow(/headroom/);
    expect(() =>
      planCommandBridge({
        width: 18,
        nose: 0.82,
        depth: 14,
        shoulder: 0.33,
        mullion: 0.48,
        corners: 4,
      }),
    ).toThrow(/pinches/);
    expect(() => planCommandBridge({ shoulder: 0.216 })).toThrow(/step/);
    expect(() => planCommandBridge({ depth: Number.POSITIVE_INFINITY })).toThrow();
  });
});
