import { assert, expect, it } from "vitest";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { buildSiteGeometry, siteRangeBehavior, type SiteGeometry } from "@scenurgy/settlement-pack";
import { restoreSite, type SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { furnishApartments } from "@scenurgy/buildings-pack/shared-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { gatedCells, steppedCells, type CellGate } from "@scenurgy/levels-pack/shared-fit-out";
import { install, publish } from "./private-command";
import type { DoorElevation } from "./unit-door-section";
import { apartmentWalk } from "./apartment-walk";
import { walkSteps } from "./walk-steps";
import { withGalleryGround } from "./gallery-walk";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";

const signal = new AbortController().signal;
const target = "common.f1.socket.b1u1.";
const entrance = "common.f1.socket.b0u0.";
const old = furnishApartments(partitions, vertical, steppedCells());
const chest = { id: "chest", unit: "2.left.1" };
const pairs = (open: boolean): CellGate[] => [
  { unit: chest.unit, door: "iris", open: true },
  { unit: "2.right.2", door: "shutter", open },
];
const host = (entries: readonly CellGate[]) =>
  furnishApartments(partitions, vertical, gatedCells(entries));
const generate = (
  provider: SiteProviderPack,
  items: readonly (typeof chest)[] = [],
  period = 0.81,
) => publish(items, provider, 0.34, { floors: 2, period });

/** Recover the midpoint of a real east-facing upper doorway from one
 * named structural range. Neither a guessed storey pitch nor a plate
 * bounding box can tell a shutter from its neighbour. */
function middle(mesh: SiteGeometry, part: string): Vec3 {
  let min = Infinity,
    max = -Infinity,
    y = Infinity,
    z = Infinity;
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (range.owner !== "wing" || range.part !== part) continue;
      for (let j = 3 * range.firstFace; j < 3 * (range.firstFace + range.faceCount); j++) {
        const k = 3 * Number(batch.indices[j]);
        min = Math.min(min, Number(batch.positions[k]));
        max = Math.max(max, Number(batch.positions[k]));
        y = Math.min(y, Number(batch.positions[k + 1]));
        z = Math.min(z, Number(batch.positions[k + 2]));
      }
    }
  if (!Number.isFinite(min + max + y + z)) throw Error("Absent " + part);
  return [(min + max) / 2, y, z];
}

async function read(cold: WorldJournal, provider: SiteProviderPack, detail: "near" | "far") {
  const kit = await install(provider);
  const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
    detail,
    signal,
    maxBytes: 8 * 1024 * 1024,
  });
  const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
  const proof = readback?.open(request, plan, kit.metadata.lock, detail, signal);
  assert(proof);
  proof.accept(0, mesh);
  expect(proof.finish(mesh)).toBeGreaterThan(0);
  const wing = plan.placed.find((p) => p.id === "wing");
  assert(wing);
  expect(wing).toMatchObject({ form: "built:CommonApartments", turn: 1, floors: 2 });
  return { plan, mesh, wing };
}

it("climbs, visits an independently furnished room and crosses or stops at the exact opposite upper leaf after restore", async () => {
  const grants = pairs(false);
  const locked = host(grants);
  const shut = await install(locked);
  expect((await install(host([...grants].reverse()))).metadata.lock).toBe(shut.metadata.lock);
  grants[1] = { unit: "2.right.2", door: "shutter", open: true };
  const unlocked = host(grants);
  const openPin = (await install(unlocked)).metadata.lock;
  expect(shut.metadata.lock).not.toBe(openPin);
  const historical = await install(old);
  expect(historical.metadata.lock).toBe(
    "49fce8852f0b0532a77fa832e900fd0aa4f9c6373146edced4c659d83571d72e",
  );
  const figure: DoorElevation[] | undefined =
    process.env.SCENURGY_WRITE_DOOR_SECTION === "1" ? [] : undefined;
  let placement: unknown;
  for (const open of [false, true]) {
    const provider = open ? unlocked : locked;
    const { journal, root, result } = await generate(provider, [chest]);
    expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const before = cold.head();
    await expect(
      restoreSite(cold, undefined, await install(open ? locked : unlocked)),
    ).rejects.toThrow();
    await expect(restoreSite(cold, undefined, historical)).rejects.toThrow();
    for (const detail of ["far", "near"] as const) {
      const { plan, mesh, wing } = await read(cold, provider, detail);
      placement ??= plan.placed;
      expect(plan.placed).toEqual(placement);
      const [x, , z] = middle(mesh, target + "transom.wall");
      const y = middle(mesh, target + "jamb.left.wall")[1];
      const order = apartmentWalk(plan, mesh, wing, 4).map((p) => p.point);
      expect(order.at(-1)?.[0]).toBeCloseTo(x, 5);
      expect(order.at(-1)?.[2]).toBeLessThan(z - 1);
      const prefix = target + "door.shutter.";
      let contact = 0,
        backs = 0,
        pads = 0;
      for (const batch of mesh.batches)
        for (const part of batch.parts) {
          if (part.part.startsWith(target + "control.") && part.part.endsWith(".button.button"))
            pads += part.faceCount;
          const key = prefix + "0.wall";
          if (part.part !== key && part.part !== "outer." + key) continue;
          const primary = part.part === key;
          expect(siteRangeBehavior(batch, part)).toEqual({ opaque: true, solid: primary });
          if (primary) contact += part.faceCount;
          else backs += part.faceCount;
        }
      expect([contact, backs, pads]).toEqual([open ? 0 : 22, open ? 0 : 22, 24]);
      if (detail !== "near") continue;
      const moves = await walkSteps(
        plan,
        mesh,
        wing,
        order,
        18,
        [chest.id],
        open ? undefined : { part: prefix, plane: [x, y, z] },
      );
      expect(moves).toBeGreaterThan(250);
      if (process.env.SCENURGY_REPORT_SETTLEMENT) console.log({ open, moves });
      const sample: DoorElevation | undefined = figure && {
        mesh,
        moves,
        sill: [x, y, z],
        rays: [],
      };
      // Independent rays look from BOTH sides of the same loaded wall.
      await withGalleryGround(plan, mesh, (ground, surfaces, scene) => {
        const cast = createSolidRayQuery(scene, () => ground.current(), 1, 0.001);
        for (const sign of [-1, 1])
          for (const shoulder of [-0.49, 0.19, 0.49])
            for (const lift of [0.09, 1.05, 1.79]) {
              const from: Vec3 = [x + shoulder, y + lift, z + sign * 0.3],
                to: Vec3 = [from[0], from[1], z - sign * 0.3];
              const hit = cast({ ...ground.current(), from, to });
              expect(hit.kind).toBe(open ? "Miss" : "Hit");
              const visible = surfaces.inspect(from, [0, 0, -sign], 0.6);
              if (open) expect(visible).toBeNull();
              else expect(visible?.part.replace(/^outer\./u, "").startsWith(prefix)).toBe(true);
              if (sign === 1) sample?.rays.push({ from, hit: hit.kind === "Hit" });
            }
      });
      if (sample) figure?.push(sample);
    }
    expect(cold.head()).toBe(before);
  }
  if (figure) await (await import("./unit-door-section")).writeDoorSection(figure, "wing", target);
}, 30000);

type Fault = "jamb" | "ghost" | "invisible" | "echo" | "hole" | "shoulder";
function damage(provider: SiteProviderPack, fault: Fault, farOnly = true) {
  let count = 0;
  const altered: SiteProviderPack = {
    ...provider,
    recipes: provider.recipes.map((row) =>
      !row.socketOperation
        ? row
        : {
            ...row,
            build(frame, ...args) {
              const mesh = frame.mesh,
                forward = mesh.face.bind(mesh);
              let withheld = false;
              if (!farOnly || !frame.fine)
                mesh.face = (...a) => {
                  if (fault === "jamb" && a[1] === entrance + "jamb.left.wall") {
                    a[9] = false;
                    count++;
                  }
                  if (a[1] === target + "door.shutter.0.wall") {
                    if (fault === "ghost") {
                      a[9] = false;
                      count++;
                    }
                    if (fault === "invisible") {
                      a[8] = { kind: "ignored", reason: parseSymbol("test:miss", "") };
                      count++;
                    }
                    if (fault === "hole" && !withheld) {
                      withheld = true;
                      count++;
                      return;
                    }
                  }
                  if (fault === "echo" && a[1] === "outer." + target + "door.shutter.0.wall") {
                    a[9] = true;
                    count++;
                  }
                  if (fault === "shoulder" && a[1] === target + "transom.wall") {
                    // The eastern front maps local Z onto X. Put a narrow obstruction
                    // in the 1 m declared passage, outside the 674 mm centre route.
                    const [v, w, u] = a[4];
                    assert(v && u && w);
                    const first = Math.min(v[2], w[2], u[2]),
                      last = Math.max(v[2], w[2], u[2]);
                    const zz = (first + last) / 2 + 0.46,
                      xx = v[0],
                      yy = Math.min(v[1], w[1], u[1]) - 1.3;
                    forward(
                      a[0],
                      "blocking.sliver",
                      "metal",
                      0x777777,
                      [
                        [xx, yy, zz],
                        [xx, yy + 0.4, zz],
                        [xx, yy + 0.4, zz + 0.03],
                      ],
                      undefined,
                      undefined,
                      undefined,
                      { kind: "opaque" },
                      false,
                    );
                    count++;
                  }
                  forward(...a);
                };
              try {
                row.build(frame, ...args);
              } finally {
                mesh.face = forward;
              }
            },
          },
    ),
  };
  return { altered, count: () => count };
}

it("distinguishes an optical but non-solid jamb at the retained centre-only edition from an opaque physical partition", async () => {
  const { altered, count } = damage(old, "jamb", false);
  const { root, journal, result } = await generate(altered);
  expect(result.kind).toBe("Committed");
  expect(count()).toBeGreaterThan(0);
  const { mesh, plan } = await read(
    WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())),
    altered,
    "near",
  );
  const [x, y, z] = middle(mesh, entrance + "jamb.left.wall");
  await withGalleryGround(plan, mesh, (ground, surfaces, scene) => {
    const cast = createSolidRayQuery(scene, () => ground.current(), 1, 0.001);
    const from: Vec3 = [x, y + 1, z - 0.42],
      to: Vec3 = [x, y + 1, z + 0.42];
    expect(surfaces.inspect(from, [0, 0, 1], 0.84)?.part).toContain(entrance + "jamb.left.wall");
    expect(cast({ ...ground.current(), from, to }).kind).toBe("Miss");
  });
}, 20000);

it("rejects false closure or a clipped open shoulder before any publication, including cold issuer substitution", async () => {
  const issued = host(pairs(false));
  const saved = await generate(issued);
  expect(saved.result.kind).toBe("Committed");
  const cold = WorldJournal.recover(
    saved.root,
    structuredClone(saved.journal.captureRootCheckpoint()),
  );
  const start = cold.head();
  for (const fault of ["jamb", "ghost", "invisible", "echo", "hole", "shoulder"] as const) {
    const { altered, count } = damage(
      fault === "shoulder" ? host(pairs(true)) : fault === "jamb" ? host([]) : issued,
      fault,
    );
    const { journal, result } = await generate(altered);
    expect(count(), fault).toBeGreaterThan(0);
    expect(result.kind, fault).not.toBe("Committed");
    expect(journal.head().revision).toBe(0);
    if (fault === "ghost") {
      const kit = await install(altered);
      expect(kit.metadata.lock).toBe(saved.root.catalog);
      await expect(restoreSite(cold, undefined, kit)).rejects.toThrow();
      expect(cold.head()).toBe(start);
    }
  }
}, 30000);

it("retains original unit identities and refuses to assign occupants through a sealed or absent cell", async () => {
  const gate: CellGate = { unit: chest.unit, door: "split", open: false };
  expect(() => gatedCells([gate, gate])).toThrow();
  expect(() => gatedCells([{ ...gate, unit: "02.left.1" }])).toThrow();
  expect(() => gatedCells(Array.from({ length: 9 }, () => gate))).toThrow();
  for (const unit of [chest.unit, "3.left.1"]) {
    const { journal, result } = await generate(host([{ ...gate, unit }]), [chest]);
    expect(result.kind).not.toBe("Committed");
    expect(journal.head().revision).toBe(0);
  }
  const pair = host([gate, { unit: "2.right.1", door: "swing", open: false }]);
  const { root, journal, result } = await generate(pair, [], 0.13);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  await read(
    WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())),
    pair,
    "far",
  );
}, 20000);
