import { createHash } from "node:crypto";
import { once } from "node:events";
import { MessageChannel } from "node:worker_threads";
import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  type Instance,
  type Lod,
  type Page,
  type PageResult,
} from "@scenurgy/generation-pack";
import { skyFor } from "@scenurgy/generation-pack/sky";
import {
  buildWalkUpGuardOverlay,
  buildWalkUpLowGuards,
  decodeBlock,
} from "@scenurgy/russia-pack/urban";
import {
  buffers,
  packetBytes,
  readPacket,
  streetFrontFits,
  type Packet,
} from "../../../apps/client/generation/packet";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { standAt } from "../../../apps/client/games/city/walk";

const street = { x: 1, z: 0 };
const guard = (item: Instance) => item.meshes.find((m) => m.part === "street-guard");
const hasGuard = (page: PageResult) => page.instances.some(guard);
const off = { khrushchyovkaStreetGuards: false } as const;

function city(label: string) {
  const match = russiaWorldExamples.find((x) => x.name === label);
  if (!match) throw Error("Missing city " + label);
  return match.map;
}

/** Hash transfer bytes AND the typed-array/ArrayBuffer reference graph. Serializing
 * only the visible elements would hide loss of the shared stock allocations. */
function signature(root: unknown) {
  const h = createHash("sha256"),
    keys = new Map<object, number>();
  function visit(o: unknown): void {
    if (!o || typeof o !== "object") {
      h.update(typeof o + ":" + String(JSON.stringify(o)) + ";");
      return;
    }
    const earlier = keys.get(o);
    if (earlier !== undefined) {
      h.update("ref" + String(earlier) + ";");
      return;
    }
    keys.set(o, keys.size);
    if (ArrayBuffer.isView(o)) {
      h.update(o.constructor.name + ":" + String(o.byteOffset) + ":" + String(o.byteLength) + ";");
      visit(o.buffer);
    } else if (o instanceof ArrayBuffer) {
      h.update("storage:" + String(o.byteLength) + ";").update(new Uint8Array(o));
    } else {
      h.update(Array.isArray(o) ? "[" : "{");
      for (const [k, v] of Object.entries(o)) {
        visit(k);
        visit(v);
      }
      h.update(Array.isArray(o) ? "]" : "}");
    }
  }
  visit(root);
  return h.digest("hex");
}

async function demand(seed: number, lod: Lod, page: Page) {
  const stamp = { epoch: 1, revision: 1, lod, page },
    sky = await skyFor(seed, 14.5, lod);
  function payload(result: PageResult): Packet {
    return { stamp, result, elapsedMs: 0, sky };
  }
  function exact(result: PageResult) {
    const packet = structuredClone(readPacket(payload(result), stamp, "full"));
    prepareChannels(packet);
    return readPacket(packet, stamp, "frame");
  }
  return {
    stamp,
    payload,
    exact,
    admit: (a: PageResult, b: PageResult) => streetFrontFits(payload(a), payload(b)),
  };
}

it("only projects the exact supported additions in one native steel draw", async () => {
  const p = decodeBlock({
      sections: 1,
      bays: 1,
      floors: 2,
      frontRate: 1,
      interval: 1,
      startFloor: 2,
      enclosure: 0,
      solidGuard: 0,
    }),
    version = await buildWalkUpLowGuards(p, 2071),
    overlay = await buildWalkUpGuardOverlay(p, 2071);
  expect(overlay).toHaveLength(1);
  const a = overlay[0],
    b = version.meshes.find((o) => o.material === "russia:finish.rail");
  if (!a || !b) throw Error("Missing actual stock steel");
  const { indices, positions, normals, surfaces } = a;
  // Dropping the original steel slab from the overlay must not shift any
  // color/normal/surface result for the new members relative to the source draft.
  expect(a.color).toEqual(b.color);
  expect(a.roughness).toBe(b.roughness);
  const stock = b.surfaces?.filter((s) => s.part.includes(".worldGuard."));
  expect(surfaces?.length).toBeGreaterThan(0);
  expect(surfaces?.map((s) => s.part)).toEqual(stock?.map((s) => s.part));
  for (const [k, part] of (surfaces ?? []).entries()) {
    const s = stock?.[k];
    if (!s) throw Error("Missing original steel face");
    expect(part.indexCount).toBe(s.indexCount);
    for (let i = 0; i < part.indexCount; i++) {
      const n = Number(indices[part.firstIndex + i]) * 3,
        m = Number(b.indices[s.firstIndex + i]) * 3;
      expect(positions.subarray(n, n + 3)).toEqual(b.positions.subarray(m, m + 3));
      expect(normals?.subarray(n, n + 3)).toEqual(b.normals?.subarray(m, m + 3));
    }
  }
  expect(await buildWalkUpGuardOverlay(decodeBlock({ ...p, enclosure: 1 }), 2071)).toEqual([]);
});

it("admits one complete visual occurrence at Near/Mid, preserving every existing byte and draw alias", async () => {
  for (const label of ["Russian city · River town", "Russian city · Seeded long avenue"]) {
    const map = city(label),
      old = openVectorGeneration(map, off),
      live = openVectorGeneration(map);
    for (const lod of [0, 1] as const) {
      const job = { page: street, lod },
        w = await demand(map.seed, lod, street);
      const before = await old.page({ ...job, admitStreetFront: w.admit });
      const offers: { base: PageResult; candidate: PageResult }[] = [];
      const after = await live.page({
        ...job,
        admitStreetFront: (base, candidate) => {
          if (hasGuard(candidate)) offers.push({ base, candidate });
          return w.admit(base, candidate);
        },
      });
      expect(before.issues).toEqual([]);
      expect(after.issues).toEqual([]);
      // The first comparison of this accepted candidate uses the already
      // published window page. A second comparison against its pre-window
      // stock may intentionally see older Brezhnevka draw identities.
      const published = offers.find((o) => o.candidate === after);
      if (!published) throw Error("No admitted append-only lease " + label);
      for (const [i, item] of after.instances.entries()) {
        const previous = published.base.instances[i];
        if (!previous) throw Error("Acquired a new lot");
        if (!guard(item)) expect(item).toBe(previous);
        else
          for (const [index, mesh] of previous.meshes.entries())
            expect(item.meshes[index]).toBe(mesh);
      }
      const [house, ...extra] = after.instances.filter(guard);
      expect(extra).toEqual([]);
      if (!house) throw Error("Budget did not accept the street guard on " + label);
      const oldHouse = before.instances.find((i) => house.id === i.id);
      if (!oldHouse) throw Error("Lost canonical owner");
      expect([...obstacles(house, new WeakMap())].filter(Boolean)).toEqual(
        [...obstacles(oldHouse, new WeakMap())].filter(Boolean),
      );
      const recovered = {
        ...after,
        instances: after.instances.map((i) =>
          i === house ? { ...i, meshes: i.meshes.filter((m) => m !== guard(i)) } : i,
        ),
      };
      expect(signature(w.exact(recovered))).toBe(signature(w.exact(before)));
      const a = w.exact(before),
        b = w.exact(after),
        delta = packetBytes(b) - packetBytes(a);
      expect(delta).toBeGreaterThan(0);
      expect(delta).toBeLessThanOrEqual(48 * 1024);
      expect(packetBytes(b)).toBeLessThanOrEqual(LIMITS.pageBytes);
      const raw =
        buffers(b).reduce((n, x) => n + x.byteLength, 0) -
        buffers(a).reduce((n, x) => n + x.byteLength, 0);
      console.log(
        "GUARD_WORLD_PACKET",
        JSON.stringify({
          seed: map.seed,
          page: street,
          lod,
          id: house.id,
          old: packetBytes(a),
          new: packetBytes(b),
          delta,
          raw,
          tris: (guard(house)?.indices.length ?? 0) / 3,
        }),
      );
      if (lod === 0) {
        const { port1, port2 } = new MessageChannel();
        try {
          const sent = buffers(b),
            receipt = once(port2, "message");
          port1.postMessage(b, sent);
          const got = await receipt.then((args: readonly unknown[]) => args[0]);
          const returned = readPacket(got, w.stamp, "frame");
          expect(sent.every((x) => x.byteLength === 0)).toBe(true);
          expect(packetBytes(returned)).toBe(packetBytes(w.exact(after)));
          expect(signature(returned)).toBe(signature(w.exact(after)));
        } finally {
          port1.close();
          port2.close();
        }
      }
      if (map.seed === 23041 && lod === 0) {
        const oldGround = new ResidentGround({
          center: street,
          radius: 0,
          instances: before.instances,
        });
        const newGround = new ResidentGround({
          center: street,
          radius: 0,
          instances: after.instances,
        });
        const foot = {
          x: 179.79590464888557,
          y: 5.230000004172325,
          z: 66.25556981021353,
          yaw: house.yaw,
        };
        expect(standAt(oldGround, foot)).toBeDefined();
        expect(standAt(newGround, foot)).toEqual(standAt(oldGround, foot));
        expect(newGround.stats).toEqual(oldGround.stats);
        oldGround.dispose();
        newGround.dispose();
      }
    }
  }
}, 70_000);

it("uses the original wire fallback unchanged for a declined offer, Far and owner crop", async () => {
  const map = city("Russian city · River town"),
    before = openVectorGeneration(map, off),
    after = openVectorGeneration(map);
  const w = await demand(map.seed, 0, street),
    job = { page: street, lod: 0 as const };
  const source = await before.page({ ...job, admitStreetFront: w.admit });
  const adjacent = { x: 0, z: 0 };
  const next = await demand(map.seed, 1, adjacent);
  const aFirst = openVectorGeneration(map),
    bFirst = openVectorGeneration(map);
  const a = await aFirst.page({ ...job, admitStreetFront: w.admit });
  await aFirst.page({ page: adjacent, lod: 1, admitStreetFront: next.admit });
  await bFirst.page({ page: adjacent, lod: 1, admitStreetFront: next.admit });
  const b = await bFirst.page({ ...job, admitStreetFront: w.admit });
  expect(hasGuard(a)).toBe(true);
  expect(signature(w.exact(b))).toBe(signature(w.exact(a)));
  let refusals = 0;
  const kept = await after.page({
    ...job,
    admitStreetFront: (a, b) => {
      if (!hasGuard(b)) return w.admit(a, b);
      refusals++;
      return false;
    },
  });
  expect(refusals).toBeGreaterThan(0);
  expect(signature(w.exact(kept))).toBe(signature(w.exact(source)));
  expect(signature(await after.page(job))).toBe(signature(await before.page(job)));
  for (const [lod, crop] of [
    [2, undefined],
    [1, { min: { x: 161, z: 59 }, max: { x: 180, z: 87 } }],
  ] as const) {
    const c = await demand(map.seed, lod, street);
    const options = { page: street, lod, ...(crop && { crop }), admitStreetFront: c.admit };
    const old = await before.page(options),
      now = await after.page(options);
    expect(hasGuard(now)).toBe(false);
    expect(signature(c.exact(now))).toBe(signature(c.exact(old)));
  }
}, 60_000);

it("does not claim an explicit pin and keeps both already released Brezhnevka reveals", async () => {
  const map = city("Russian city · Seeded market town");
  const pinned = {
    ...map,
    context: { ...map.context, density: 0 },
    features: [
      {
        kind: "point",
        role: "object",
        id: "Exact-walk-up",
        at: { x: -90, z: 100 },
        yaw: 0,
        context: { region: "russia", era: "modern" },
        need: {
          classId: "apartment",
          providerId: "russia.khrushchyovka",
          params: {
            sections: 1,
            bays: 1,
            floors: 2,
            interval: 1,
            startFloor: 2,
            frontRate: 1,
            enclosure: 0,
            solidGuard: 0,
          },
        },
      },
    ],
  } as const;
  const w = await demand(map.seed, 0, { x: -1, z: 0 }),
    origin = { page: { x: -1, z: 0 }, lod: 0 as const, admitStreetFront: w.admit };
  const manual = await openVectorGeneration(pinned).page(origin);
  expect(manual.issues).toEqual([]);
  expect(
    manual.instances.some(
      (i) => i.source === "Exact-walk-up" && i.providerId === "russia.khrushchyovka",
    ),
  ).toBe(true);
  expect(hasGuard(manual)).toBe(false);
  for (const [label, page] of [
    ["Russian city · Seeded market town", { x: -1, z: 0 }],
    ["Russian city · Capital avenue", { x: 0, z: 0 }],
  ] as const) {
    const own = city(label),
      c = await demand(own.seed, 0, page),
      job = { ...origin, page, admitStreetFront: c.admit };
    const before = await openVectorGeneration(own, off).page(job);
    const after = await openVectorGeneration(own).page(job);
    const finds = (p: PageResult) =>
      p.instances
        .flatMap((i) => i.meshes.flatMap((m) => m.surfaces ?? []))
        .filter((s) => s.part.includes(".wall.street."));
    expect(finds(before).length, label).toBeGreaterThan(0);
    expect(finds(after)).toEqual(finds(before));
  }
}, 55_000);
