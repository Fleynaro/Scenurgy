import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { checkDistricts } from "@scenurgy/settlement-pack/frontier";
import { installSiteProviders, restoreSite } from "@scenurgy/settlement-pack/specialists";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { districtWorldPacks, runDistrictWorld } from "./district-combined-world";

const sharedType = "cooperage:Works";
const inactiveType = "cooperage:RestrictedWorks";
const inactiveForm = "cooperage:restricted";
const provider = "cooperage:building";
const setting = "cooperage:closed-setting";

/** @param ordinary - Also offer one eligible concrete output in this installation.
 * @returns One shared provider with the same two physically valid constructors
 * but an output type unavailable in the Standard setting. Neither a good-looking mesh nor its shared subtype grants permission to build it. */
function workshop(ordinary: boolean) {
  return (calls: number[]): SiteProviderPack => {
    const source = districtWorldPacks(calls).find((p) => p.namespace === "cooperage");
    const recipe = source?.recipes[0];
    if (!source || !recipe) throw Error("Missing real workshop constructor");
    return {
      ...source,
      version: "2.0.0-scope",
      symbols: [
        ...source.symbols.filter((row) => row.id !== provider),
        { id: setting, kind: "setting", label: "Restricted workshop setting" },
        {
          id: inactiveType,
          label: "Restricted cooperage programme",
          kind: "type",
          parents: [sharedType],
          settings: [setting],
        },
        {
          id: provider,
          kind: "provider",
          label: "Shared shell family",
          outputs: [...(ordinary ? [sharedType] : []), inactiveType],
        },
      ],
      recipes: [
        ...(ordinary ? [recipe] : []),
        { ...recipe, type: inactiveType, form: inactiveForm },
      ],
    };
  };
}

it("never grants a catalog-inactive output through an otherwise valid signed district", async () => {
  const closed = await runDistrictWorld(88032, [2, 2], { stock: workshop(false) });
  expect(closed.result, canonicalJson(closed.result)).toMatchObject({ kind: "Unresolved" });
  expect(closed.trials).toEqual([]);
  expect(closed.journal.snapshot()).toEqual(closed.before);
  expect(closed.journal.batches(undefined, 2)).toEqual([]);
  expect(closed.journal.commandReceipts(undefined, 2)).toEqual([]);
}, 30000);

it("keeps an eligible sibling and rejects a forged inactive native placement on cold readback", async () => {
  const stock = workshop(true);
  const world = await runDistrictWorld(88032, [2, 2], { stock });
  expect(world.result, canonicalJson(world.result)).toMatchObject({ kind: "Committed" });
  const checkpoint = world.journal.captureRootCheckpoint();
  const reader = await installSiteProviders(districtWorldPacks([], undefined, stock).reverse());
  expect(reader.metadata.resolve(inactiveType, "type", { setting }, "/type").id).toBe(inactiveType);
  expect(reader.metadata.hasActiveProviderOutput(provider, inactiveType, { setting })).toBe(true);
  expect(
    reader.metadata.hasActiveProviderOutput(provider, inactiveType, { setting: "site:setting" }),
  ).toBe(false);
  expect(
    [
      ...reader.metadata.providerOutputsForType(
        sharedType,
        { setting: "site:setting" },
        { provider },
      ),
    ].map((row) => row.type),
  ).toEqual([sharedType]);
  expect(reader.stock.form(inactiveForm)).toBeUndefined();
  const cold = WorldJournal.recover(world.genesis, structuredClone(checkpoint));
  const { request, plan } = await restoreSite(cold, undefined, reader);
  expect(plan.districts).toMatchObject([{ item: { form: "cooperage:workshop", floors: 2 } }]);
  if (!plan.districts) throw Error("Missing signed native stock");
  expect(
    checkDistricts(
      request,
      {
        ...plan,
        districts: plan.districts.map((plot) => ({
          ...plot,
          item: { ...plot.item, form: inactiveForm },
        })),
      },
      reader,
    ),
  ).toBe(false);
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
}, 30000);

it("still rejects a provider itself unlinked from the Standard installation", async () => {
  const restricted = workshop(true)([]);
  const symbols = restricted.symbols.map((s) =>
    s.id === provider ? { ...s, settings: [setting] } : s,
  );
  await expect(installSiteProviders([{ ...restricted, symbols }])).rejects.toMatchObject({
    code: "InvalidRequirement",
    path: "/site/provider",
  });
});
