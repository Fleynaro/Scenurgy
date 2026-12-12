import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry, type SiteGeometry } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { wetRim } from "./wet-rim";
import {
  basinSitePack,
  habitatSitePack,
  headwaterSitePack,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";

/** @param mesh - Actual worker frame. @returns A fingerprint covering every
 * topology, optic, colour and attribution byte, in material submission order. */
function fingerprint(mesh: SiteGeometry) {
  const hash = createHash("sha256");
  for (const b of mesh.batches)
    hash
      .update(b.material)
      .update(b.positions)
      .update(b.normals)
      .update(b.colors)
      .update(b.indices)
      .update(canonicalJson(b.parts));
  return hash.digest("hex");
}

// Captured on 8039659 before the 1.2.1 edit. The original provider could
// not emit a complete mesh on five trials; there is no digest for those.
// The new edition must cover all five and every other trial separately.
it("retains exact indexed and optical receipts of the original 67 headwater surveys and 270 signed blocks", async () => {
  const { stock, metadata } = await installSiteProviders([headwaterSitePack]);
  expect(metadata.lock).toBe("3bc3120ab748f73b9ec71ce262858b52de23792101f2b3aabdd9c8223e91fcc6");
  const all = createHash("sha256");
  let count = 0;
  for (let k = 0; k < 72; k++) {
    if ([19, 23, 31, 42, 60].includes(k)) continue;
    const { geometry, rims } = wetRim(k, stock);
    count += rims.length;
    all.update(
      String(k) + ":" + fingerprint(geometry) + rims.map(({ mesh }) => fingerprint(mesh)).join(""),
    );
  }
  expect(count).toBe(270);
  expect(all.digest("hex")).toBe(
    "79a1df86c851ddc533cca1e4b950edf349dc571ece20c754915653be28300762",
  );
}, 120000);

// Captured separately from a7828a5 and b97fdc4, before their respective
// successors were written. Neither receipt may be silently upgraded.
it.each([
  {
    pack: basinSitePack,
    lock: "dbaa1ff67ace867d8fabc8a194cba2eef0b860532d34b1ef9c900b0fb5e78417",
    meshes: [
      "e27b3381ba793064e3da35965e626891afe51ef157d13ec379a68c12eedbc9d6",
      "c6b1a2642743f65b78f35f9f67c8437c04f94b88e70f80bc48992872da84d43d",
    ],
  },
  {
    pack: habitatSitePack,
    lock: "352d47cca9b23fe1c2b215de1ecfbf399246546ce506e411407c270403d365dd",
    meshes: [
      "c0c30ac55c367b75ec3b59241bacb01dc1f71a6cd146799a4c366772ad49ada8",
      "16de235aa762c0511a92adb3c53cba7147790d58c7d1c27491b8087c8afe2a85",
    ],
  },
])(
  "cold-restores the optional $pack.version profile, retaining both exact mesh schedules",
  async ({ pack, lock, meshes }) => {
    const installation = await installSiteProviders([pack]);
    const root = {
      world: parseDurableId("valley:earth", ""),
      timeline: parseDurableId("valley:root", ""),
      catalog: installation.metadata.lock,
      seed: parseWorldSeed(712583),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const writer = new WorldJournal(root);
    const host = await siteGeneration(writer, undefined, { installation });
    const command = canonicalJson(
      siteDraft(root, {
        size: 16,
        cellSize: 3,
        style: { period: 0.34, hue: 75, richness: 0.52 },
        relief: 14,
        vegetation: 0.86,
        rivers: 1,
        lakes: 1,
        items: [{ id: "camp", form: "tent" }],
        links: [],
        samples: [],
      }),
    );
    const decision = await host.handle(command, new AbortController().signal);
    if (decision.kind !== "Committed") throw Error(JSON.stringify(decision));
    const cold = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
    const restored = await installSiteProviders([pack]);
    const { plan } = await restoreSite(cold, undefined, restored);
    const tiers = (["near", "far"] as const).map((detail) =>
      fingerprint(buildSiteGeometry(plan, detail, 0, plan.size, undefined, restored.stock)),
    );
    expect(root.catalog).toBe(lock);
    expect(tiers).toEqual(meshes);
    const newer = await installSiteProviders([headwaterSitePack]);
    expect(newer.metadata.lock).not.toBe(root.catalog);
    await expect(restoreSite(cold, undefined, newer)).rejects.toThrow();
  },
  20000,
);
