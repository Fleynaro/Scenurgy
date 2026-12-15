import { describe, it, expect } from "vitest";
import { openVectorGeneration, LIMITS } from "@scenurgy/generation-pack";
import { relative } from "@scenurgy/generation-pack/urban";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { construction } from "@scenurgy/buildings-pack/commercial/construction";
import { survey } from "@scenurgy/buildings-pack/commercial/survey";
import { gymPlan } from "@scenurgy/buildings-pack/commercial/gym";
import { ResidentGround } from "../../apps/client/games/drive/ground";
import { obstacles } from "../../apps/client/games/drive/obstacles";
import { urbanExamples } from "../../apps/client/generation/urban-examples";
import { packetBytes } from "../../apps/client/generation/packet";

/** @param name - Editable drawing. @param seed - Independent layout seed.
 * @returns A live city layout, without injecting a tower or pinning a provider.
 */
function drawing(name: string, seed: number) {
  const row = urbanExamples.find((x) => x.name === name);
  if (!row) throw Error("Missing drawing " + name);
  return { ...row.map, seed };
}

describe("indoor courts adjoining a public walk", () => {
  it("keeps the same double-height shell, cut floor and paired doorway at either offset limit", () => {
    for (const sportRoof of ["vault", "northlight"])
      for (const clubOffset of [-1, 1]) {
        const p = decodeCommercial({
          purpose: "sports",
          groundUse: "lobby",
          floors: 1,
          width: 22,
          depth: 18,
          clubOffset,
          clubInset: 0.5,
          sportRoof,
          sportRise: 1,
          storeyHeight: 3.2,
          highLights: 1,
          interior: true,
          doorWidth: 3.2,
          signage: 1,
          wallThickness: 0.48,
        });
        const g = gymPlan(p);
        if (!g) throw Error("No court");
        expect(construction(p, 47).attachments).toHaveLength(1);
        expect(g.lobby.width / 2 - Math.abs(g.lobby.x)).toBeGreaterThan(3.25);
        const charges: number[] = [];
        for (const level of [0, 1, 2]) {
          const { entries, d } = survey(p, 47, level, 0, undefined, undefined, true);
          expect(entries[0]?.position).toEqual([0, 0, 9]);
          expect(d.galleryControls).toHaveLength(1);
          const windows = Array.from(d.groups.values()).filter((g) => g.type === "Window");
          expect(windows.length).toBeGreaterThan(2);
          expect(new Set(windows.map((w) => w.windowUse)).size).toBeGreaterThan(1);
          const crests = Array.from(d.groups.values()).filter((g) => g.type === "ClubCrest");
          expect(crests).toHaveLength(1);
          expect(d.shapes.some((s) => s.type === "BasketballHoop")).toBe(level === 0);
          expect(d.shapes.filter((s) => s.type === "VaultEnd")).toHaveLength(
            (level ? 2 : 4) * (g.section.length - 1),
          );
          expect(new Set(d.shapes.filter((s) => s.type === "DoorLeaf").map((s) => s.id)).size).toBe(
            2,
          );
          expect(d.shapes.some((s) => s.size.some((n) => !Number.isFinite(n)))).toBe(false);
          charges.push(d.shapes.length);
        }
        expect(charges).toEqual([...new Set(charges)].sort((a, b) => b - a));
        const { d } = survey(p, 47, 0, 1);
        expect(d.shapes.some((s) => s.type === "CourtMarking")).toBe(true);
        expect(d.shapes.some((s) => s.type === "VaultEnd")).toBe(false);
      }
  });
  it.each([
    ["Tram boulevard", 273, 2, 0, "vault", "walk"],
    ["Tram boulevard", 273, 0, 2, "northlight", "walk"],
    ["Market tram ring", 2927, 0, -2, "northlight", "play"],
  ] as const)(
    "keeps an actual adjoining public court in %s (%i)",
    async (name, seed, x, z, roof, use) => {
      const map = drawing(name, seed),
        gen = openVectorGeneration(map),
        page = { x, z };
      const annotations = [];
      for (const lod of [0, 2] as const) {
        const result = await gen.page({ page, lod });
        expect(result.issues).toEqual([]);
        expect(
          packetBytes({ stamp: { page, lod, revision: 1, epoch: 1 }, result, elapsedMs: 0 }),
        ).toBeLessThanOrEqual(LIMITS.pageBytes);
        const clubs = result.instances.filter((i) => i.params?.purpose === "sports");
        expect(clubs).toHaveLength(1);
        const club = clubs[0];
        if (!club?.params) throw Error("No court");
        const plan = gymPlan(club.params);
        if (!plan) throw Error("No section");
        annotations.push({ id: club.id, at: club.at, yaw: club.yaw, params: club.params });
        expect(club.params.sportRoof).toBe(roof);
        const walls = Array.from(obstacles(club, new WeakMap())).filter((b) => !!b);
        expect(walls).toHaveLength(2);
        const wing = walls[1];
        if (!wing) throw Error("Missing club");
        const side = relative(club.at, club.yaw, wing);
        expect(side.x).toBeCloseTo(plan.lobby.x);
        expect(wing.halfWidth * 2).toBeCloseTo(plan.lobby.width);
        // On a page boundary, a garden may belong to the NEXT physical owner.
        const items = [...result.instances];
        if (x === 0 && z === 2)
          items.push(...(await gen.page({ page: { x: x + 1, z }, lod })).instances);
        const path = items.find((i) => i.id === club.id + ":paving");
        if (!path?.params) throw Error("No path at the entrance");
        const other = items.find((i) => {
          if (i.classId !== "public-paving" || i.params?.layout !== use) return false;
          const pt = relative(path.at, path.yaw, i.at);
          return (
            Math.abs(i.yaw - path.yaw) < 1e-5 &&
            Math.abs(Math.abs(pt.x) - (Number(path.params?.width) + Number(i.params.width)) * 0.5) <
              0.0001
          );
        });
        if (!other) throw Error("No continuous path to the garden");
        const direction = Math.sign(relative(path.at, path.yaw, other.at).x);
        expect(direction * side.x).toBeLessThan(0);
        // Do not infer that two touching paving bounds make a usable route.
        // Walk from the canopy to the adjoining public plot. The slab, local
        // street furniture, building obstacles and their yaw are all native.
        const ground = new ResidentGround({ center: page, radius: 1, instances: items });
        const reach = Number(path.params.width) / 2 + 0.45,
          c = Math.cos(club.yaw),
          s = Math.sin(club.yaw);
        for (let step = 0; step <= Math.ceil(reach * 4); step++) {
          const u = Math.min(step * 0.25, reach) * direction,
            v = plan.lobby.z + plan.lobby.depth / 2 + 1.35;
          const x = club.at.x + u * c + v * s,
            z = club.at.z - u * s + v * c;
          const floor = ground.sample(x, z, club.at.y);
          if (!floor || floor.kind !== "walk" || Math.abs(floor.y - club.at.y) > 0.025)
            throw Error("Unsupported apron " + JSON.stringify({ u, v, floor, x, z, at: club.at }));
          ground.nearby(x, z, 0.32, (b) => {
            if (b.yMin >= club.at.y + 2.1 || b.yMax <= club.at.y + 0.01) return;
            const d = relative(b, b.yaw, { x, z });
            if (Math.abs(d.x) < b.halfWidth + 0.32 && Math.abs(d.z) < b.halfLength + 0.32)
              throw Error(
                "Obstacle between the lobby and park " + JSON.stringify({ u, v, b, x, z }),
              );
          });
        }
        ground.dispose();
      }
      expect(annotations[0]).toEqual(annotations[1]);
      const sector = { x: 2 * Math.floor(x / 2), z: 2 * Math.floor(z / 2) };
      const far = await gen.page({ page: sector, lod: 2, horizon: true });
      expect(far.issues).toEqual([]);
      const courtId = annotations[0]?.id;
      const record = far.instances
        .flatMap((i) => i.meshes.flatMap((m) => m.surfaces ?? []))
        .filter((r) => r.part === courtId);
      expect(record).toHaveLength(1);
      // 3 prisms, followed by two closure faces and one roof for each fold.
      expect(record[0]?.indexCount).toBe(3 * 30 + (roof === "vault" ? 12 : 4) * 18);
    },
    65000,
  );
  it("does not requisition an isolated walk when its adjoining lot has gone", async () => {
    // This street had both lots in the prior rectangular plan. The curved
    // street layout retains just the path; a stale programme cannot use it.
    const map = drawing("Mixed-use metro", 1807);
    const result = await openVectorGeneration(map).page({ page: { x: 1, z: -2 }, lod: 2 });
    expect(result.issues).toEqual([]);
    const lot = (k: number) =>
      JSON.stringify(["streets", "Central-metro", "parcel", 2, -3, "s", k]);
    const walk = result.instances.find((i) => i.id === lot(0) + ":paving");
    expect(walk?.params?.layout).toBe("walk");
    expect(result.instances.some((i) => i.id === lot(1) || i.id === lot(1) + ":paving")).toBe(
      false,
    );
  }, 45000);
  it("does not upgrade a disabled parcel, or borrow its walk", async () => {
    const map = drawing("Market tram ring", 2927);
    for (const context of [{ urbanDetail: 0 }, { density: 0 }]) {
      const g = openVectorGeneration({
        ...map,
        context,
        features: map.features.map((f) => ({ ...f, context })),
      });
      const result = await g.page({ page: { x: 0, z: -2 }, lod: 2 });
      expect(result.issues).toEqual([]);
      expect(result.instances.some((i) => i.params?.purpose === "sports")).toBe(false);
    }
  }, 45000);
});
