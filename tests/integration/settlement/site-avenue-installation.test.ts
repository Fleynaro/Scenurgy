import { expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  avenueSitePack,
  cavernSitePack,
  districtSitePack,
  installSiteProviders,
  karstSitePack,
  reachSitePack,
  regionalSitePack,
  siteAuthority,
  siteLayoutCapability,
  strataSitePack,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { promenadeSitePack } from "@scenurgy/settlement-pack/specialists/course";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bundledSite,
  layeredSite,
  retainedSites,
  roadPageSite,
  routeSite,
  siteForLock,
  stockSite,
} from "../../../apps/client/composition/site-installation";

// Three independent, test-only provider sets. Cave stock is never inferred
// from the presence of a terrain symbol or a signed region in the same recipe.
const measured = [districtSitePack, reachSitePack, promenadeSitePack, strataSitePack];
const authority = [...measured, regionalSitePack];
const core = [...authority, avenueSitePack];
const editions = [
  {
    name: "street",
    digest: "b8e3fc35214bd00733c943afdb5fbf6e9d16ade0251079447d6cf6623a6973c5",
    offers: 18,
    packs: core,
  },
  {
    name: "chamber",
    digest: "36f6268b34270eefc8e50d305197c5036722cecbdc8fb6e6758514275e333019",
    offers: 19,
    packs: [...core, cavernSitePack],
  },
  {
    name: "passages",
    digest: "5387c9177d24b7092389038ea3d40b7e2f4325ae5632aa4cb636aac58cc96eba",
    offers: 20,
    packs: [...core, cavernSitePack, karstSitePack],
  },
] as const;

/** @param catalog - One complete lock, selected by the host.
 * @returns An empty recipient, never a command or a claim about a solved scene. */
function recipient(catalog: string) {
  return new WorldJournal({
    world: parseDurableId("test:providers", ""),
    timeline: parseDurableId("branch:empty", ""),
    seed: parseWorldSeed(1),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
}

it.each(editions)(
  "links the $name suppliers under one signed grant, regardless of order",
  async ({ digest, offers, packs }) => {
    const source = await installSiteProviders(packs);
    const recipientKit = await installSiteProviders([...packs].reverse());
    const lock = source.metadata.lock;
    expect(lock).toBe(digest);
    expect(recipientKit.metadata.lock).toBe(lock);
    const local = await stockSite();
    const rows = [...local.stock.rows, ...packs.flatMap((p) => p.recipes)];
    expect(rows).toHaveLength(offers);
    expect(offers).toBeLessThan(64);
    for (const kit of [source, recipientKit]) {
      expect(kit).toMatchObject({
        regional: true,
        avenues: true,
        reaches: true,
        promenades: true,
        strata: true,
      });
      expect(kit.feeders).toBeUndefined();
      expect(kit.layeredRoads).toBeUndefined();
      expect(kit.stock.rows).toHaveLength(rows.length);
      for (const p of packs) {
        const pin = kit.metadata.packPin(p.namespace);
        expect(pin).toBeDefined();
        expect(pin).toEqual(source.metadata.packPin(p.namespace));
      }
      for (const row of rows) {
        const actual = kit.stock.offer(row.provider, row.type);
        expect(actual?.form).toBe(row.form);
        expect(actual?.build).toBe(row.build);
        expect(actual?.verify).toBe(row.verify);
      }
    }
    const capability = siteLayoutCapability(recipientKit);
    const journal = recipient(lock);
    const before = journal.head();
    expect(capability.catalog).toBe(lock);
    expect(siteAuthority(before, recipientKit).scope).toMatchObject({
      min: [-(2 ** 24), -64, -(2 ** 24)],
      max: [2 ** 24, 256, 2 ** 24],
    });
    await installedWorldGeneration({}, [capability]);
    await capability.open(journal, {});
    await expect(
      installedWorldGeneration({}, [capability, siteLayoutCapability(source)]),
    ).rejects.toThrow(/duplicate layout lock/u);
    expect(journal.head()).toBe(before);
    // Joining one host does not add an executable worker reader to the app.
    await expect(siteForLock(lock)).rejects.toThrow("Unlinked site packet edition");
  },
);

it("does not lend authority to missing, copied or neighbouring implementations", async () => {
  await expect(installSiteProviders([...measured, avenueSitePack])).rejects.toThrow(
    /signed land authority/u,
  );
  await expect(installSiteProviders([...authority, { ...avenueSitePack }])).rejects.toThrow(
    /exact installed reader/u,
  );
  await expect(
    installSiteProviders([...measured, { ...regionalSitePack }, avenueSitePack]),
  ).rejects.toThrow(/signed land authority/u);
  const journal = recipient((await installSiteProviders([...core, cavernSitePack])).metadata.lock);
  const before = journal.head();
  const mismatched: SiteInstallation[] = [
    await installSiteProviders(authority),
    await installSiteProviders(core),
    await installSiteProviders([...core, karstSitePack]),
    await installSiteProviders([...core, cavernSitePack, karstSitePack]),
    await layeredSite(),
    await bundledSite(),
  ];
  for (const kit of mismatched) {
    expect(kit.metadata.lock).not.toBe(before.catalog);
    expect(siteAuthority(before, kit).scope).toEqual(siteAuthority(before).scope);
    await expect(siteLayoutCapability(kit).open(journal, {})).rejects.toThrow(
      "Unsupported site edition",
    );
    expect(journal.head()).toBe(before);
  }
});

it("leaves prior stock, measured, layered and road-only readers bound to their own editions", async () => {
  const previous = [
    await bundledSite(),
    ...(await retainedSites()),
    await routeSite(),
    await layeredSite(),
    await roadPageSite(),
  ];
  expect(previous.map((kit) => kit.metadata.lock)).toEqual([
    "5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262",
    "ec8e4e5ecc1826b42cb877d268f0cb365a2378331ca9448b97ef4054ca4957af",
    "a12ef06018f1b3f9f7fd539d8e9e415c81e26f74a7aa95697fd079601001e5af",
    "abaeac005418eba2f603f21d04d2822d0684685f36caebd068ae0dba1f1fd840",
    "b7469e8f2295e85880911ba9f1906b884fca95e6ca6beb14434bb2c50e62d47d",
    "98f69583f86de77c8893e280d9907380617f9abaef6a5c7c9c6410aad4af8a91",
    "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203",
  ]);
  for (const kit of previous) {
    expect(await siteForLock(kit.metadata.lock)).toBe(kit);
    expect(kit.avenues).toBeUndefined();
    expect(kit.metadata.packPin("avenue")).toBeUndefined();
  }
});
