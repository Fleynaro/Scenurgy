import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { buildSiteGeometry, solveSite, type SiteDetail } from "@scenurgy/settlement-pack";
import { installSiteProviders, restoreSite } from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import levels from "@scenurgy/levels-pack/site-stock";
import { WorldJournal } from "@scenurgy/world";
import { districtWorldPacks, runDistrictWorld } from "./district-combined-world";

const hallPin = [7, 10] as const;
const supportSlots = new Set(
  levels.contacts?.flatMap(({ interior }) => (interior ? [interior.surface] : [])),
);

/** An independent Level may remove this room's native bearing when no
 * dry access exists (e.g. the apron closes the floor's deployed spans).
 * @param omitted - Match the actual emission mode, not the planning probe.
 * @param observed - Optional native detached phases seen by the independent supplier. */
function phasedLevels(
  omitted: boolean | "unknown",
  observed?: (tier: SiteDetail, form: string) => void,
): SiteProviderPack {
  return {
    ...levels,
    version: "2.0.0-delivery",
    ...(levels.contacts && {
      contacts: levels.contacts.map((row) =>
        !row.interior
          ? row
          : { ...row, interior: { ...row.interior, aisle: 0, bearing: "native-floor/v1" } },
      ),
    }),
    recipes: levels.recipes.map((row) => ({
      ...row,
      version: "2.0.0",
      build(...args) {
        const [frame, item, , , , access] = args;
        if (!omitted || access) {
          row.build(...args);
          return;
        }
        const mesh = frame.mesh;
        observed?.(mesh.detail, item.form);
        const method = Object.getOwnPropertyDescriptor(mesh, "face");
        const emit = mesh.face.bind(mesh);
        // Drop just the independent native bearing; no geometry, names,
        // provider decisions or SDK metadata for other parts are changed.
        mesh.face = (...input) => {
          if (!supportSlots.has(input[1])) emit(...input);
          else if (omitted === "unknown") {
            const [owner, slot, material, tint, points, normals, colors, approach, optical] = input;
            // Keep the exact optical face. An unavailable contact classification
            // is not a declared non-solid surface and must stay Unknown.
            emit(owner, slot, material, tint, points, normals, colors, approach, optical);
          }
        };
        try {
          row.build(...args);
        } finally {
          if (method) Object.defineProperty(mesh, "face", method);
          else Reflect.deleteProperty(mesh, "face");
        }
      },
    })),
  };
}

// No authored path terminates at the room in this input. A signed district
// road elsewhere on the same terrain does not grant it local access.
it("refuses a furnished Level with bearing only in the optimistic frontage phase", async () => {
  const reads: Record<SiteDetail, number> = { near: 0, far: 0 };
  const forms = new Set<string>();
  const world = await runDistrictWorld(88032, [2, 2], {
    rooms: phasedLevels(true, (tier, form) => {
      reads[tier]++;
      forms.add(form);
    }),
    hallPin,
  });
  expect(world.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  // The registry exposes two complete candidate tuples. Neither is
  // regenerated while the selector exhausts unrelated furnishings or terrain.
  expect([...forms].sort()).toEqual(["rooms:ThreeWay", "rooms:Wing"]);
  expect(reads).toEqual({ near: 2, far: 2 });
  expect(world.journal.head()).toBe(world.before.head);
  expect(world.journal.read()).toBe(world.before.view);
  expect(world.journal.batches(undefined, 2)).toEqual([]);
  expect(world.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 60000);

it("accepts an actually deployed detached floor, and rejects a regressed same-pin receiver", async () => {
  const world = await runDistrictWorld(88032, [2, 2], { rooms: phasedLevels(false), hallPin });
  expect(world.result, canonicalJson(world.result)).toMatchObject({ kind: "Committed" });
  const checkpoint = world.journal.captureRootCheckpoint();
  expect(await canonicalHash(checkpoint)).toBe(
    "3908e8388090a74e86640565629f0626da747967a5269c765588c07d75ed4898",
  );
  const restored = WorldJournal.recover(world.genesis, structuredClone(checkpoint));
  const record = await restoreSite(restored, undefined, world.kit);
  expect(record.plan.districts).toHaveLength(1);
  expect(record.plan.placed.find(({ id }) => id === "hall")?.at).toEqual(hallPin);
  expect(record.plan.placed.filter(({ bay }) => bay?.owner === "hall")).toHaveLength(3);
  for (const tier of ["near", "far"] as const) {
    const page = buildSiteGeometry(
      record.plan,
      tier,
      0,
      record.plan.size,
      undefined,
      world.kit.stock,
    );
    const hall = page.batches.flatMap(({ parts }) => parts).filter(({ owner }) => owner === "hall");
    expect(hall.some(({ part }) => supportSlots.has(part))).toBe(true);
  }

  // Deliberate faulty linking only in the receiving realm: the executable
  // stops emitting a supporting face without changing any manifest bytes.
  // An exact old recipe and label ledger alone must not vouch for it.
  const truncated: Record<SiteDetail, number> = { near: 0, far: 0 };
  const bad = await installSiteProviders(
    districtWorldPacks(
      [],
      phasedLevels(true, (tier) => {
        truncated[tier]++;
      }),
    ).reverse(),
  );
  // A small allowance reaches the new probe but cannot finish it. The
  // constructor cannot treat incomplete work as proof of missing support.
  expect(solveSite(record.request, { stock: bad.stock, maxWork: 250 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(truncated).toEqual({ near: 1, far: 0 });
  expect(bad.metadata.lock).toBe(world.kit.metadata.lock);
  await expect(restoreSite(restored, undefined, bad)).rejects.toThrow("Invalid site survey");
  expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
}, 60000);

it("accepts a conditional floor when the ordinary connected room really has a dry frontage", async () => {
  const world = await runDistrictWorld(88032, [2, 2], {
    rooms: phasedLevels(true),
    joinExit: true,
  });
  expect(world.result, canonicalJson(world.result)).toMatchObject({ kind: "Committed" });
  const saved = world.journal.captureRootCheckpoint();
  expect(await canonicalHash(saved)).toBe(
    "5fdff3cc4b68979fbb0988ff6d2cc0ef1c52ddcab207a5fddcec9fc057f47bcc",
  );
  const cold = WorldJournal.recover(world.genesis, structuredClone(saved));
  const { plan } = await restoreSite(cold, undefined, world.kit);
  const shell = plan.placed.find(({ id }) => id === "hall");
  if (!shell) throw Error("Missing physical room");
  expect(plan.placed.filter(({ bay }) => bay?.owner === shell.id)).toHaveLength(3);
  for (const tier of ["near", "far"] as const) {
    const page = buildSiteGeometry(plan, tier, 0, plan.size, undefined, world.kit.stock);
    const slots = page.batches
      .flatMap(({ parts }) => parts)
      .filter(({ owner }) => owner === shell.id);
    expect(slots.some(({ part }) => supportSlots.has(part))).toBe(true);
    expect(slots.some(({ part }) => part === "link.entry.approach")).toBe(true);
  }
}, 60000);

it("keeps an exact front station open when paint alone can supply native bearing", async () => {
  const world = await runDistrictWorld(88032, [2, 2], {
    rooms: phasedLevels(true),
    hallPin,
    samples: [{ at: [7, 16], layer: "road", value: 1 }],
  });
  expect(world.result, canonicalJson(world.result)).toMatchObject({ kind: "Committed" });
  const saved = world.journal.captureRootCheckpoint();
  const recovered = WorldJournal.recover(world.genesis, structuredClone(saved));
  const { plan, request } = await restoreSite(recovered, undefined, world.kit);
  expect(request.links.some(({ kind }) => kind === "connect")).toBe(false);
  expect(plan.placed.find(({ id }) => id === "hall")).toMatchObject({ at: hallPin, turn: 0 });
  expect(plan.tiles[16 * plan.size + 7]).toMatchObject({ road: true, water: false, bridge: false });
  expect(plan.placed.filter(({ bay }) => bay?.owner === "hall")).toHaveLength(3);
  expect(recovered.captureRootCheckpoint()).toEqual(saved);
}, 30000);

it("keeps missing exact detached native membership distinct from known refusal", async () => {
  const world = await runDistrictWorld(88032, [2, 2], { rooms: phasedLevels("unknown"), hallPin });
  expect(world.result, canonicalJson(world.result)).toMatchObject({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(world.journal.head()).toBe(world.before.head);
  expect(world.journal.read()).toBe(world.before.view);
  expect(world.journal.batches(undefined, 2)).toEqual([]);
  expect(world.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 15000);

it("reuses the exact parcel with a distinct native supplier after a detached proof fails", async () => {
  const rejected: string[] = [];
  const original = phasedLevels(true, (_tier, form) => {
    rejected.push(form);
  });
  const alternate = phasedLevels(false).recipes.find((row) => row.form === "rooms:Wing");
  if (!alternate) throw Error("Missing modular native shell");
  const provider = "rooms:zDetachedWing";
  const form = "rooms:DetachedWing";
  const rooms: SiteProviderPack = {
    ...original,
    version: "2.1.0-delivery",
    symbols: [
      ...original.symbols,
      {
        id: provider,
        kind: "provider",
        label: "Detached load-bearing wing",
        outputs: [alternate.type],
      },
    ],
    recipes: [...original.recipes, { ...alternate, provider, form }],
  };
  const world = await runDistrictWorld(88032, [2, 2], { rooms, hallPin });
  expect(world.result, canonicalJson(world.result)).toMatchObject({ kind: "Committed" });
  expect(rejected).toContain("rooms:Wing");
  const archive = world.journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(world.genesis, structuredClone(archive));
  const reader = await installSiteProviders(districtWorldPacks([], rooms).reverse());
  const { plan } = await restoreSite(cold, undefined, reader);
  expect(plan.placed.find(({ id }) => id === "hall")).toMatchObject({ at: hallPin, form });
  expect(plan.placed.filter(({ bay }) => bay?.owner === "hall")).toHaveLength(3);
  expect(cold.captureRootCheckpoint()).toEqual(archive);
}, 20000);
