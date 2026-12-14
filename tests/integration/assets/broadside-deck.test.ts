import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { composePoses, type GalleryMesh, type AssetConstruction } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";
import {
  broadsideCards,
  buildBroadsideWindow,
  buildBroadsideGunDeck,
  planBroadsideGunDeck,
  broadsideBudget,
  type BroadsideEdits,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/broadside-gun-deck";
import {
  buildBroadsideProp,
  broadsidePropCards,
  broadsideKinds,
  planBroadsideProp,
} from "@scenurgy/star-wars-pack/props/invisible-hand/broadside-deck";
import { blocked } from "./triangle-contact-fixture";

const pack = { namespace: "star-wars", version: "1.0.0" };
const details = [0, 1, 2] as const;
const names = ["near", "mid", "far"] as const;
const triangles = (meshes: readonly GalleryMesh[]) =>
  meshes.reduce((n, m) => n + m.indices.length / 3, 0);
const hash = (v: Float32Array) => createHash("sha256").update(v).digest("hex");
function digest(draws: readonly GalleryMesh[]) {
  const h = createHash("sha256");
  for (const d of draws) {
    h.update(d.positions);
    if (d.normals) h.update(d.normals);
    h.update(d.indices);
  }
  return h.digest("hex");
}

/** Compare real emitted index owners against the semantic namespace, rather than
 * accepting an id simply because a different bay has a similarly named part. */
function exact(c: AssetConstruction, draws: readonly GalleryMesh[], lod: number) {
  const slots = new Map<string, string>(c.slots.map((s) => [s.id, s.part]));
  const visible = new Set<string>();
  for (const m of draws) {
    for (const s of m.surfaces ?? []) {
      if (!s.part || slots.get(s.slot) !== s.part) throw Error("Unbound broadside face " + s.slot);
      visible.add(s.part);
    }
  }
  expect(slots.size).toBe(c.slots.length);
  expect(visible.size).toBeGreaterThan(0);
  expect(visible).toEqual(new Set(c.lods[lod]?.exactParts));
  expect(c.body.kind).toBe("static");
}

describe("Invisible Hand interior · broadside", () => {
  it.each(broadsideKinds)(
    "reuses %s from the SDK, including rested pieces and non-default finishes",
    async (kind) => {
      const card = broadsidePropCards(pack).find((x) => x.id.endsWith("-" + kind));
      if (!card) throw Error("Missing local art card");
      for (const preset of card.presets) {
        const edits: Record<string, number | boolean> = {};
        for (const [k, v] of Object.entries(preset.values)) if (typeof v !== "string") edits[k] = v;
        const plan = planBroadsideProp(kind, edits);
        let prev = Infinity,
          contact: string | undefined;
        for (const lod of details) {
          const b = buildBroadsideProp(kind, lod, edits),
            external = await card.build({ ...preset.values, lod: names[lod] });
          expect(digest(external.meshes)).toBe(digest(b.meshes));
          expect(b.bounds).toEqual(plan.bounds);
          expect(b.construction.attachments).toEqual(plan.construction.attachments);
          const h = hash(b.contact);
          expect(h).toBe(contact ?? h);
          contact = h;
          expect(b.contact.length).toBeGreaterThan(0);
          expect(triangles(b.meshes)).toBeLessThan(prev);
          prev = triangles(b.meshes);
          exact(b.construction, b.meshes, lod);
        }
      }
    },
    30000,
  );

  it.each(details)(
    "has one clear surveyed transfer and solid glazing in native LOD %d",
    async (lod) => {
      const b = await buildBroadsideGunDeck(lod, { cutaway: false, approach: true, turn: -29 });
      expect(b.socket.at).toEqual([expect.closeTo(6.8, 10), 0, -23.2]);
      expect(b.joint).toBeDefined();
      expect(b.exit.at).not.toEqual(b.socket.at);
      expect(matchPassageEndpoint(b.socket, b.plan.run)).toBe(0);
      for (const axis of details)
        expect(b.port.pose.position[axis]).toBeCloseTo(b.socket.at[axis], 10);
      expect(b.port.contract).toBe("levels:Passage");
      expect(b.joins).toHaveLength(24);
      const c = b.construction;
      expect(
        c.slots.filter((s) => s.optical.kind === "transmissive" && s.appearance.endsWith(".pane")),
      ).toHaveLength(4);
      expect(b.triangles).toBeLessThan(broadsideBudget.maxTriangles);
      expect(b.bytes).toBeLessThan(broadsideBudget.maxBytes);
      exact(c, b.complete, lod);
      for (const draws of [b.complete, [{ positions: b.contact }]]) {
        const [x, , z] = b.socket.at;
        for (const offset of [-1.7, 0, 1.7]) {
          const at = x + offset;
          expect(blocked(draws, [at, 1.22, z], [0, 0, 1], 0.46)).toBe(false);
          for (const dz of [-0.064, 0.064])
            expect(blocked(draws, [at, 0, z + dz], [0, 1, 0], 0.025)).toBe(true);
          expect(blocked(draws, [at, 1.4, 0], [0, 0, 1], -z - 0.54)).toBe(false);
          expect(blocked(draws, [at, 1.3, -z], [0, 0, 1], 0.6)).toBe(true);
        }
        for (const side of [-1, 1])
          expect(blocked(draws, [x + 2.39 * side, 1.2, z], [0, 0, 1], 0.58)).toBe(true);
        for (const bay of b.plan.bays)
          expect(blocked(draws, [-11.2, 3.55, bay.z], [1, 0, 0], 0.16)).toBe(true);
      }
    },
    30000,
  );

  it("edits the shell, bend, attachment frames and rack together without leaving the deck datum", async () => {
    const edit: BroadsideEdits = {
      bays: 2,
      width: 25.3,
      height: 10.4,
      seatX: -3.95,
      portalX: 8.25,
      portalWidth: 5.05,
      pitch: 12.7,
      scatter: 11,
      turn: 32,
      approach: true,
      loose: 3,
      markers: 9,
      columns: 4,
      crown: 4.32,
    };
    const b = await buildBroadsideGunDeck(1, edit, {
      station: { enamel: 0x856640 },
      festoon: { bands: 4 },
      storage: { radius: 0.245 },
    });
    expect(b.joins).toHaveLength(14);
    expect(b.socket.at).toEqual([8.25, 0, -12.7]);
    const c = b.construction;
    const find = (name: string) => {
      const port = c.attachments.find((p) => p.id === name);
      const owner = c.parts.find((p) => p.id === port?.part);
      if (!port || !owner || owner.parent) throw Error("Missing independent fitting frame " + name);
      return { ...port, frame: composePoses(owner.pose, port.pose) };
    };
    const ids = new Set<string>();
    for (const row of b.joins) {
      const host = find(row.host),
        child = find(row.child);
      ids.add(host.id);
      ids.add(child.id);
      expect(host.contract).toBe(child.contract);
      expect(host.version).toBe(child.version);
      for (const joint of [host, child])
        for (const k of [0, 1, 2] as const)
          expect(joint.frame.position[k]).toBeCloseTo(row.at[k], 6);
      if (row.child.endsWith(".top"))
        for (const stream of [b.complete, [{ positions: b.contact }]])
          expect(blocked(stream, row.at, [0, 1, 0], 0.002)).toBe(true);
    }
    expect(ids.size).toBe(2 * b.joins.length);
    expect(find("bay0.apron.case0").frame.rotation).toEqual(find("bay0.case0.deck").frame.rotation);
  });
  it("keeps presentation cuts out of the closed construction and its contact stream", async () => {
    const a = await buildBroadsideGunDeck(2, { cutaway: false, stars: false }),
      b = await buildBroadsideGunDeck(2, { cutaway: true, stars: true });
    expect(b.meshes.length).toBeLessThan(a.meshes.length);
    expect(hash(a.contact)).toBe(hash(b.contact));
    expect(digest(a.complete)).toBe(digest(b.complete));
    expect(a.construction.attachments).toEqual(b.construction.attachments);
    expect(a.joins).toEqual(b.joins);
    expect(a.exit).toEqual(a.socket);
    expect(a.joint).toBeUndefined();
    const unfitted = await buildBroadsideGunDeck(2, { stations: false, racks: false, loose: 0 });
    expect(unfitted.joins).toHaveLength(0);
    expect(unfitted.construction.attachments).toHaveLength(1);
    expect(unfitted.port).toEqual(a.port);
    expect(unfitted.complete.every((d) => !d.part.includes(".display."))).toBe(true);
  });
  it("keeps frame glass and collision in place for a reshaped opening", () => {
    const values = { width: 26, height: 8.2, pitch: 10.3, rake: 0.25, tint: 0.51, sill: 1.62 };
    const fresh = buildBroadsideWindow(0, values);
    for (const lod of details) {
      const b = buildBroadsideWindow(lod, values);
      expect(b.construction.attachments.length).toBe(0);
      expect(hash(b.contact)).toBe(hash(fresh.contact));
      exact(b.construction, b.meshes, lod);
      const glass = b.meshes.find((m) => m.material.endsWith(".pane"));
      if (!glass?.opacity) throw Error("Missing real pane");
      expect(1 - (1 - glass.opacity) ** 2).toBeCloseTo(values.tint, 6);
      for (const draws of [b.meshes, [{ positions: b.contact }]])
        for (const y of [0.7, 1.614, 1.636, 3.14, 6.18, 7.88])
          expect(blocked(draws, [-13, y, 0], [1, 0, 0], 0.36)).toBe(true);
    }
  });
  it("publishes every editable deck and window example at all three details", async () => {
    for (const card of broadsideCards(pack)) {
      for (const preset of card.presets) {
        let previous = Infinity;
        for (const lod of details) {
          const b = await card.build({ ...preset.values, lod: names[lod] });
          expect(triangles(b.meshes)).toBeLessThan(previous);
          previous = triangles(b.meshes);
        }
      }
    }
  }, 30000);
  it("rejects an invalid opening, mismatched ornament seat and stacked horizontal display", async () => {
    expect(() => planBroadsideGunDeck({ portalX: 9, width: 21, portalWidth: 5.75 })).toThrow(
      /jamb/,
    );
    await expect(buildBroadsideGunDeck(2, {}, { festoon: { rise: 4 } })).rejects.toThrow(/socket/);
    expect(() => buildBroadsideProp("canisters", 0, { horizontal: true, tiers: 2 })).toThrow(
      /deck contact/,
    );
    expect(() => buildBroadsideWindow(0, { tint: NaN })).toThrow();
  });
});
