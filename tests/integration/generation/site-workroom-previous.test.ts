import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import furniture from "@scenurgy/furniture-pack/site-stock";
import { legacyRoomsV11 } from "@scenurgy/levels-pack/site-stock";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { fittedHomeCatalog } from "../../../apps/client/composition/site/fitted-home.edition";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";

/** @param kit - The actual older Site lock and executable providers.
 * @param kind - A pre-existing family capability, unaffected by the neutral workroom.
 * @returns One original cold archive after its original readback. */
async function previousHome(kit: SiteInstallation, kind: "built:Habitable" | "rooms:Interior") {
  const root = {
    world: parseDurableId("prior-fit:world", ""),
    timeline: parseDurableId("prior-fit:line", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(148673),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const draft = siteDraft(root, {
    size: 19,
    cellSize: 2.4,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    style: { period: 0.38, richness: 0.42, hue: 117 },
    items: [
      { id: "suite", form: kind, pin: [8, 9] },
      { id: "desk", form: "furnish:WritingDesk", uses: ["work"] },
    ],
    links: [{ kind: "servedBy", from: "suite", to: "desk" }],
  });
  const journal = new WorldJournal(root);
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const result = await host.handle(journal, canonicalJson(draft), new AbortController().signal);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const saved = journal.captureRootCheckpoint();
  const reader = WorldJournal.recover(root, structuredClone(saved));
  const record = await restoreSite(reader, undefined, kit);
  expect(reader.captureRootCheckpoint()).toEqual(saved);
  return { archive: await canonicalHash(saved), witness: await canonicalHash(record) };
}
it("leaves original Buildings, Levels and Standard locks and cold archives exact", async () => {
  const [built, levels, standard] = await Promise.all([
    siteForLock(fittedHomeCatalog),
    installSiteProviders([legacyRoomsV11, furniture]),
    bundledSite(),
  ]);
  expect(standard.metadata.lock).toBe(
    "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110",
  );
  expect(built.metadata.lock).toBe(fittedHomeCatalog);
  for (const kit of [standard, built, levels]) {
    expect(kit.metadata.packPin("workable")).toBeUndefined();
    expect(kit.metadata.packPin("workroom-policy")).toBeUndefined();
  }
  expect(levels.metadata.lock).toBe(
    "81d15a8eee1ef6e5ae1e1742d5feb38f372c8677d707cdf4e755da027dec419e",
  );
  expect(await previousHome(built, "built:Habitable")).toEqual({
    archive: "059623a2aee42b8db9a76068195ce023dff8e87834d2cbeee123fd8f60921065",
    witness: "7201a1ed5c618cfc27116cc1d2fc7275bbf7131174a892257fd46f293fcdae76",
  });
  expect(await previousHome(levels, "rooms:Interior")).toEqual({
    archive: "b2ba5832a4b8e62630b93596b862b83bb7d9bd4172f52594354cc505d0f433e5",
    witness: "1743d579ae4e531d97935d3f56c73b481b080f4ff627ceca7b1729bc484d062e",
  });
}, 20_000);
