import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { promptWorld } from "../../../apps/client/player/prompt-world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import {
  exactLine,
  incompatiblePin,
  movedPin,
  precisionDraft,
  precisionSeed,
  precisionSketch,
} from "./director-precision-input";

it("edits a local pin while retaining an exact Director safety line and independent count", async () => {
  const kit = await bundledSite();
  const fixture = precisionDraft(kit);
  const signal = new AbortController().signal;
  let translations = 0;
  const offer = await promptWorld(
    "Keep the exact surveyed boundary and exclusion line, fit two homes inside, and place a beacon.",
    precisionSeed,
    "director",
    [site],
    site,
    {
      translate: () => {
        translations++;
        return Promise.resolve(fixture.reply);
      },
    },
    signal,
  );
  expect(translations).toBe(1);
  if (offer.kind !== "offer") throw Error("The ordinary Director admission rejected the example");
  expect(offer.request.command).toContain(exactLine);
  // The original precise draft is supported by execution before asserting the
  // editor behavior. We are not adding a new solver operation to make this pass.
  const originalRoot = await site.genesis(offer.request);
  const original = new WorldJournal(originalRoot);
  const writer = await siteGeneration(original, undefined, { installation: kit });
  expect((await writer.handle(offer.request.command, signal)).kind).toBe("Committed");
  const originalArchive = original.captureRootCheckpoint();
  await expect(site.editFields?.recover(offer.request)).resolves.toBeUndefined();
  const linked = await site.editFields?.link?.(offer.request);
  expect(
    linked,
    "an unsupported map representation should stay linked instead of blocking all fields",
  ).toBeDefined();
  if (!linked) return;
  expect(linked.descriptors.map(({ name }) => name)).toEqual(
    expect.arrayContaining([
      "director.no-build · site:course",
      "director.housing-boundary · site:inside",
      "Shape · course.safety-line",
      "Shape · zone.surveyed-yard",
    ]),
  );
  const fields = readSiteSketch(linked.fields.get("sketch") ?? "", sketchVocabulary(kit));
  expect(fields).toEqual(precisionSketch);
  const unchanged = await linked.author(
    precisionSeed,
    offer.request.identity.world.slice("player:world-".length),
    linked.fields,
  );
  expect(unchanged.hash).toBe(offer.request.hash);
  expect(unchanged.command).toContain(exactLine);
  await expect(
    linked.author(
      precisionSeed,
      "93204e63-fc32-470b-ba44-a4482b57f8b3",
      new Map([
        [
          "sketch",
          canonicalJson({
            ...fields,
            courses: [
              {
                id: "safety-line",
                layer: "clear",
                vertices: [
                  [1, 1],
                  [5, 1],
                ],
              },
            ],
          }),
        ],
      ]),
    ),
  ).rejects.toThrow(/conflicts with an existing name/u);
  const authored = (pin: Cell, suffix: string) =>
    linked.author(
      precisionSeed,
      suffix,
      new Map([
        [
          "sketch",
          canonicalJson({
            ...fields,
            items: fields.items.map((item) => (item.id === "beacon" ? { ...item, pin } : item)),
          }),
        ],
      ]),
    );
  const fresh = await authored(movedPin, "93204e63-fc32-470b-ba44-a4482b57f8b3");
  expect(fresh.command).toContain(exactLine);
  expect(fresh.command).toContain('"unit":"m"');
  expect(fresh.ir?.shapes["course.safety-line"]).toEqual(
    offer.request.ir?.shapes["course.safety-line"],
  );
  expect(fresh.ir?.shapes["zone.surveyed-yard"]).toEqual(
    offer.request.ir?.shapes["zone.surveyed-yard"],
  );
  const root = await site.genesis(fresh),
    journal = new WorldJournal(root);
  const next = await siteGeneration(journal, undefined, { installation: kit });
  expect((await next.handle(fresh.command, signal)).kind).toBe("Committed");
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { plan } = await restoreSite(cold, undefined, kit);
  expect(plan.placed).toHaveLength(3);
  expect(plan.placed.find(({ id }) => id === "beacon")?.at).toEqual(movedPin);
  expect(plan.tiles[19 * incompatiblePin[1] + incompatiblePin[0]]?.excluded).toBe(true);
  const homes = plan.placed.filter(({ id }) => id !== "beacon");
  expect(homes).toHaveLength(2);
  expect(homes.every(({ at: [x, z] }) => x >= 7 && x < 17 && z >= 10 && z < 17)).toBe(true);
  const wrong = await authored(incompatiblePin, "93204e63-fc32-470b-ba44-a4482b57f8b4");
  const rejected = new WorldJournal(await site.genesis(wrong));
  const conflicting = await siteGeneration(rejected, undefined, { installation: kit });
  expect(await conflicting.handle(wrong.command, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(rejected.head().revision).toBe(0);
  expect(original.captureRootCheckpoint()).toEqual(originalArchive);
}, 20_000);
