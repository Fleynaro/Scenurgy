import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  parcelCells,
  sitePathLiftM,
  sitePose,
  siteRangeBehavior,
  stockExtents,
  type SiteGeometry,
  type SiteItem,
  type SiteStockRecipe,
  siteStockRegistry,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteFitOut, SiteOpenSlab } from "@scenurgy/settlement-pack/fit-out";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";

import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";

const stop = new AbortController().signal;

/** The director asks for a type, a functional qualification, a dependent
 * use and a through path, not a preselected builder or its child modules. */
async function home(guest = partitions, period = 0.13, pitch = 2.4, seed = 171461) {
  const kit = await installSiteProviders([fitDwelling(guest), furniture]);
  const root = {
    world: parseDurableId("test:threshold", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 23,
    cellSize: pitch,
    style: { period, richness: 0.79, hue: 247 },
    relief: 0.1,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      { id: "tenant", form: "built:Housing", uses: ["built:use.Habitable"], pin: [7, 12] },
      { id: "bench", form: "furnish:WritingDesk" },
      { id: "fountain", form: "well", pin: [19, 8] },
    ],
    links: [{ from: "tenant", to: "fountain", kind: "connect", distance: 1 }],
  });
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      author.require("bind", "site:servedBy", author.ref("tenant"), author.ref("bench")),
    ],
  };
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const result = await host.handle(canonicalJson(command), stop);
  return { journal, root, result };
}

it("preserves a dry approach through the real folded façade and Levels walls to furnished rooms on cold readback", async () => {
  const { journal, root, result } = await home();
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const kit = await installSiteProviders([furniture, fitDwelling(partitions)]);
  const counts: number[] = [];
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: 8 * 1024 * 1024,
      signal: stop,
    });
    const host = plan.placed.find((p) => p.id === "tenant"),
      desk = plan.placed.find((p) => p.id === "bench");
    if (!host || !desk) throw Error("Missing placed owner");
    expect(host.form).toBe("built:OpenHouse");
    expect(desk.bay?.owner).toBe(host.id);
    expect(desk.y - host.y).toBeCloseTo(sitePathLiftM, 6);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, stop);
    if (!proof) throw Error("No terminal proof");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const parts = mesh.batches.flatMap((b) =>
      b.parts.filter((r) => r.owner === host.id).map((r) => ({ ...r, ...siteRangeBehavior(b, r) })),
    );
    // The same cold, indexed packet goes to Babylon/Havok. Enter on a dry
    // street tile and walk through both fitted partitions without teleporting,
    // then reverse across the entrance. Stale owner metadata cannot move a body.
    // The native player only accepts the near LOD; the far proof above
    // still consumes the independently fitted geometry and all its contacts.
    if (detail === "near") {
      const walked = await withGalleryGround(plan, mesh, (ground, surfaces) => {
        const pose = sitePose(host, plan.cellSize),
          angle = (pose.turn * Math.PI) / 2,
          dx = Math.round(Math.sin(angle)),
          dz = Math.round(Math.cos(angle));
        const edge = ((host.depth + 1) * plan.cellSize) / 2,
          origin = (plan.size * plan.cellSize) / 2;
        const x = pose.x + dx * edge - origin,
          z = pose.z + dz * edge - origin;
        expect(ground.controller.reset(ground.current(), [x, host.y + 1.15, z]).kind).toBe(
          "Placed",
        );
        const steps = Math.round((edge + 4) / siteWalker.stepMetres);
        for (const sign of [-1, 1]) {
          for (let step = 0; step < steps; step++) {
            ground.advance();
            const moved = ground.controller.step(ground.current(), [dx * sign, dz * sign]);
            if (moved.kind !== "Moved")
              throw Error([detail, "step", step, sign, JSON.stringify(moved)].join(" "));
          }
          const end = ground.controller.snapshot();
          if (!end) throw Error("Lost controller");
          if (sign < 0) {
            expect(end.support).toBe("site:" + host.id);
            expect(surfaces.inspect(end.centre, [0, -1, 0], 4)).toMatchObject({
              owner: host.id,
              part: "cell.bay0.floor.deck",
            });
          } else {
            expect(Math.hypot(end.centre[0] - x, end.centre[2] - z)).toBeLessThan(0.001);
          }
        }
        return steps * 2;
      });
      expect(walked).toBeGreaterThan(0);
    }
    counts.push(parts.reduce((sum, p) => sum + p.faceCount, 0));
    for (const part of [
      "frontage.walk",
      "base.stone",
      "porch.deck.stone",
      "cell.bay0.floor.deck",
      "cell.core.floor.deck",
      "cell.bay2.floor.deck",
      "cell.bay2.socket.join1.transom.wall",
      "cell.core.socket.join0.jamb.left.wall",
    ]) {
      expect(
        parts.find((p) => p.part === part),
        part,
      ).toMatchObject({ opaque: true, solid: true });
    }
    expect(parts.filter((p) => p.part.startsWith("inside."))).toHaveLength(0);
    expect(parts.find((p) => p.part.startsWith("front.f0.door.leaf."))).toMatchObject({
      opaque: true,
      solid: true,
    });
    expect(parts.find((p) => p.part.includes(".pane") && p.part.endsWith(".glass"))).toMatchObject({
      opaque: false,
      solid: true,
    });
    expect(parts.filter((p) => p.part.startsWith("outer.cell.")).every((p) => !p.solid)).toBe(true);
  }
  expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
}, 30000);

/** @param supply - Installed one-owner shell. @param pitch - Cell span.
 * @param period - Local construction context. @param richness - Independent axes.
 * @returns The same lot dimensions the authoritative resolver checks. */
function lot(supply: SiteStockRecipe, pitch: number, period = 0.44, richness = 0.38): SiteItem {
  return {
    id: "sample",
    form: supply.form,
    style: { period, richness, hue: 181 },
    support: "land",
    floors: 1,
    entrance: true,
    ...parcelCells(supply, pitch),
  };
}

it("refuses the whole transaction if only the distant supplier closes the through doorway", async () => {
  const blocked: SiteFitOut = {
    ...partitions,
    provider: "test:sealed",
    build(frame, h, style, seed) {
      partitions.build(frame, h, style, seed);
      if (frame.fine) return;
      const [, y, z] = h.entry.pose.position;
      frame.face(
        "blocked",
        "metal",
        0x444444,
        [-1, y, z],
        [1, y, z],
        [1, y + 2.1, z],
        [-1, y + 2.1, z],
      );
    },
  };
  const { journal, result } = await home(blocked);
  expect(result.kind).toBe("Unresolved");
  expect(journal.head().revision).toBe(0);
});

it("rejects a duplicate centre floor, moved native leaf or misregistered socket even when labels survive", async () => {
  const repeated: SiteFitOut = {
    ...partitions,
    provider: "test:overprint",
    build(frame, h, style, seed) {
      partitions.build(frame, h, style, seed);
      const y = h.entry.pose.position[1];
      frame.face("extra", "stone", 0x555555, [-1, y, -1], [-1, y, 1], [1, y, 1], [1, y, -1]);
    },
  };
  const pitch = 2.4;
  const { stock } = await installSiteProviders([fitDwelling(repeated)]);
  const offer = stock.form("built:OpenHouse");
  if (!offer) throw Error("No fitted dwelling");
  const item = lot(offer, pitch);
  expect(stockExtents(item, pitch, 441, undefined, stock)).toBeUndefined();
  const captured: { h: SiteOpenSlab; mesh: SiteGeometry }[] = [];
  const inspect: SiteFitOut = {
    ...partitions,
    provider: "test:inspect",
    verify(h, mesh) {
      captured.push({ h, mesh: structuredClone(mesh) });
      return partitions.verify(h, mesh);
    },
  };
  const linked = await installSiteProviders([fitDwelling(inspect)]);
  const house = linked.stock.form(item.form);
  if (!house?.verify) throw Error("No measured dwelling");
  expect(stockExtents(item, pitch, 441, undefined, linked.stock)).toBeDefined();
  expect(captured).toHaveLength(2);
  for (const { h, mesh } of captured) {
    expect(h.entry.contract).toBe("buildings:entry");
    const [, y, z] = h.entry.pose.position;
    const shifted: SiteOpenSlab = {
      ...h,
      entry: { ...h.entry, pose: { ...h.entry.pose, position: [0, y, z + 0.1] } },
    };
    expect(() => partitions.verify(shifted, mesh)).toThrow();
    expect(() =>
      partitions.verify(
        { ...h, entry: { ...h.entry, contract: parseSymbol("test:latch", "") } },
        mesh,
      ),
    ).toThrow();
    // Change only indexed vertices of the real folded panel. Counts,
    // ownership, envelope, slot ids and every declared SDK port survive.
    for (const batch of mesh.batches) {
      const moved = new Set<number>();
      for (const run of batch.parts) {
        if (!/^front\.f0\.door\.leaf\.(?:wood|worn|dark)$/u.test(run.part)) continue;
        for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
          const index = batch.indices[i];
          if (index === undefined || moved.has(index)) continue;
          moved.add(index);
          const x = batch.positions[index * 3];
          if (x === undefined) throw Error("Missing door leaf vertex");
          batch.positions[index * 3] = x - 1.15 - 0.4 * item.style.richness;
        }
      }
    }
    expect(house.verify(item, mesh)).toBe(false);
    expect(partitions.verify(h, mesh)).toBe(false);
  }
});

it("keeps previous offers and locks and rejects cold restore under a substituted partition pin", async () => {
  const retained = await installSiteProviders([siteBuildings, furniture]);
  const current = fitDwelling(partitions);
  expect(retained.stock.form("built:OpenHouse")).toBeUndefined();
  expect(current.recipes.slice(0, -1).every((r, i) => r === siteBuildings.recipes[i])).toBe(true);
  expect((await installSiteProviders([furniture, siteBuildings])).metadata.lock).toBe(
    retained.metadata.lock,
  );
  const { journal, root, result } = await home(partitions, 0.94, 3.1, 14631);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  for (const changed of [
    { ...partitions, version: "1.0.1" },
    { ...partitions, provider: "other:partition" },
  ]) {
    const kit = await installSiteProviders([fitDwelling(changed), furniture]);
    expect(kit.metadata.lock).not.toBe(root.catalog);
    await expect(restoreSite(cold, undefined, kit)).rejects.toThrow();
  }
}, 20000);

it("fits unrelated pitches and independent period and cost limits at both distances", async () => {
  const { stock } = await installSiteProviders([fitDwelling(partitions)]);
  const row = stock.form("built:OpenHouse");
  if (!row) throw Error("No dwelling");
  for (const pitch of [1.8, 2.85, 4.5, 6]) {
    for (const period of [0, 1]) {
      for (const richness of [0, 1]) {
        const item = lot(row, pitch, period, richness);
        expect(
          stockExtents(item, pitch, Math.round(pitch * 257), undefined, stock),
          JSON.stringify(item),
        ).toBeDefined();
      }
    }
  }
});

it("reuses the partition supplier unchanged in a foreign five-bay host with no Buildings slots", () => {
  const y = sitePathLiftM;
  // A deliberately different fixture: 2 m outer doorway, four distinct
  // support lines, single exterior runway and an unrelated SDK namespace.
  const port = parseSymbol("spec:passage", "");
  const h: SiteOpenSlab = {
    socket: port,
    entry: {
      id: parseLocalId("entrance", ""),
      part: parseLocalId("unit", ""),
      contract: port,
      version: 1,
      required: true,
      tolerance: 0.001,
      pose: { position: [0, y, 7.25], rotation: [0, 0, 0, 1] },
      clearance: { min: [-1, 0, -0.25], max: [1, 2.5, 0.25] },
    },
    halfWidth: 3,
    halfDepth: 7,
    height: 3.5,
    stations: [-4.6, -1.1, 1.1, 3.4],
    approach: [["runway", 7, 9]],
  };
  const inspected: string[] = [];
  const fixture: SiteStockRecipe = {
    provider: "spec:fit",
    type: "spec:Unit",
    form: "spec:Unit",
    services: [],
    width: 5,
    depth: 9,
    water: false,
    entrance: true,
    useApproach: false,
    floors: 1,
    maxFloors: 1,
    build(frame, item, _w, _d, seed) {
      frame.face("runway", "stone", 0x444444, [-2, y, 7], [-2, y, 9], [2, y, 9], [2, y, 7]);
      for (const side of [-1, 1]) {
        frame.face(
          "side",
          "stone",
          0x444444,
          [side * 3, y, -7],
          [side * 3, y + 3.5, -7],
          [side * 3, y + 3.5, 7],
          [side * 3, y, 7],
        );
        frame.face(
          "jamb",
          "stone",
          0x444444,
          [side, y, 7],
          [3 * side, y, 7],
          [3 * side, y + 3.5, 7],
          [side, y + 3.5, 7],
        );
      }
      frame.face(
        "back",
        "stone",
        0x444444,
        [-3, y, -7],
        [3, y, -7],
        [3, y + 3.5, -7],
        [-3, y + 3.5, -7],
      );
      frame.face(
        "head",
        "stone",
        0x444444,
        [-1, y + 2.5, 7],
        [1, y + 2.5, 7],
        [1, y + 3.5, 7],
        [-1, y + 3.5, 7],
      );
      partitions.build(frame, h, item.style, seed);
    },
    verify(_item, mesh) {
      inspected.push(mesh.detail);
      return (
        partitions.verify(h, mesh) &&
        mesh.batches.some((b) => b.parts.some((p) => p.part === "cell.bay4.floor.deck"))
      );
    },
  };
  const stock = siteStockRegistry([fixture]);
  expect(stockExtents(lot(fixture, 2), 2, 173, undefined, stock)).toBeDefined();
  expect(inspected).toEqual(["near", "far"]);
});

it("keeps the same native dwelling and furniture with a separately measured open-plan supplier", async () => {
  // Independent test fixture: no Levels code, slot names or catalog symbols.
  // A legal guest need not populate every available masonry seat.
  const alternative: SiteFitOut = {
    provider: "spec:studio",
    contract: "open-slab/v1",
    version: "2.0.0",
    interior: { surface: "studio.floor", aisle: 1.36, headroom: 2.32, margin: 0.64 },
    build(frame, { halfWidth: x, halfDepth: z, height, entry }) {
      const y = entry.pose.position[1],
        top = y + height;
      frame.face("studio.floor", "stone", 0xb4ad8a, [-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]);
      frame.face(
        "studio.soffit",
        "stone",
        0xb4ad8a,
        [-x, top, -z],
        [x, top, -z],
        [x, top, z],
        [-x, top, z],
      );
    },
    verify({ halfWidth: x, halfDepth: z, height, entry }, mesh) {
      const y = entry.pose.position[1],
        corners = new Set<string>();
      let triangles = 0;
      for (const batch of mesh.batches) {
        for (const run of batch.parts) {
          if (!run.part.startsWith("studio.")) continue;
          const floor = run.part === "studio.floor";
          if (!floor && run.part !== "studio.soffit") return false;
          triangles += run.faceCount;
          for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
            const j = batch.indices[i];
            if (j === undefined) return false;
            const a = batch.positions[j * 3],
              b = batch.positions[j * 3 + 1],
              c = batch.positions[j * 3 + 2];
            if (
              a === undefined ||
              b === undefined ||
              c === undefined ||
              Math.abs(Math.abs(a) - x) > 0.00003 ||
              Math.abs(Math.abs(c) - z) > 0.00003 ||
              Math.abs(b - y - (floor ? 0 : height)) > 0.00003
            )
              return false;
            corners.add([run.part, Math.sign(a), Math.sign(c)].join("/"));
          }
        }
      }
      return triangles === 4 && corners.size === 8;
    },
  };
  const { journal, root, result } = await home(alternative);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const stock = await installSiteProviders([fitDwelling(alternative), furniture]);
  const { plan } = await restoreSite(cold, undefined, stock);
  expect(plan.placed.find((p) => p.id === "bench")?.bay?.owner).toBe("tenant");
  const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, stock.stock);
  const own = mesh.batches.flatMap((b) =>
    b.parts.filter((p) => p.owner === "tenant").map((p) => p.part),
  );
  expect(own).toContain("studio.floor");
  expect(own.some((p) => p.startsWith("front.f0.door.leaf."))).toBe(true);
  expect(own.some((p) => p.startsWith("cell."))).toBe(false);
}, 15000);
