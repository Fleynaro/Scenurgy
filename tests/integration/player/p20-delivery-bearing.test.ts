import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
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
function phasedLevels(omitted: boolean, observed?: Set<string>): SiteProviderPack {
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
        const [frame, , , , , access] = args;
        if (!omitted || access) {
          row.build(...args);
          return;
        }
        const mesh = frame.mesh;
        observed?.add(mesh.detail);
        const method = Object.getOwnPropertyDescriptor(mesh, "face");
        const emit = mesh.face.bind(mesh);
        // Drop just the independent native bearing; no geometry, names,
        // provider decisions or SDK metadata for other parts are changed.
        mesh.face = (...input) => {
          if (!supportSlots.has(input[1])) emit(...input);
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
  const observed = new Set<string>();
  const world = await runDistrictWorld(88032, [2, 2], {
    rooms: phasedLevels(true, observed),
    hallPin,
  });
  expect(world.result).toMatchObject({ kind: "Unresolved" });
  expect([...observed].sort()).toEqual(["far", "near"]);
  expect(world.journal.head()).toBe(world.before.head);
  expect(world.journal.read()).toBe(world.before.view);
  expect(world.journal.batches(undefined, 2)).toEqual([]);
  expect(world.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 60000);

it("accepts an actually deployed detached floor, and rejects a regressed same-pin receiver", async () => {
  const world = await runDistrictWorld(88032, [2, 2], { rooms: phasedLevels(false), hallPin });
  expect(world.result, canonicalJson(world.result)).toMatchObject({ kind: "Committed" });
  const checkpoint = world.journal.captureRootCheckpoint();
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
  const bad = await installSiteProviders(districtWorldPacks([], phasedLevels(true)).reverse());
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
  const cold = WorldJournal.recover(
    world.genesis,
    structuredClone(world.journal.captureRootCheckpoint()),
  );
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
