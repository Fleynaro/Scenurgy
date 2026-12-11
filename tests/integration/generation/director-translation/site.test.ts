import { it, expect } from "vitest";
import { canonicalJson, author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  siteAuthority,
  siteDraft,
  siteGeneration,
  installedSite,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { siteNeed } from "@scenurgy/settlement-pack";
import { reviewItems } from "@scenurgy/world-host/director-translation/browser";
import { TranslationSession } from "@scenurgy/world-host/director-translation";
import { WorldJournal } from "@scenurgy/world";
import { proposal } from "./fixtures";
import { installedRuleGuide } from "../../../../apps/client/composition/rule-catalog";

/** Exercise the complete discovery payload and source-span review without a live LLM or network. */
it("admits a reviewed functional addition to a site while retaining painted director requirements", async () => {
  const { metadata, usage } = await installedSite();
  const root = {
    world: parseDurableId("fresh:survey", ""),
    timeline: parseDurableId("fresh:root", ""),
    seed: parseWorldSeed(5),
    catalog: metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const base = siteDraft(root, {
    size: 12,
    cellSize: 3,
    style: { period: 0.1, hue: 189, richness: 0.7 },
    relief: 2,
    vegetation: 0.2,
    lakes: 0,
    rivers: 0,
    items: [{ id: "beacon", form: "light", pin: [3, 4] }],
    links: [],
    samples: [{ at: [7, 6], layer: "water", value: 1 }],
  });
  const journal = new WorldJournal(root);
  const text = "Нужно место для работы";
  const ruleGuide = await installedRuleGuide(metadata, siteAuthority(root).context.setting);
  const known = ruleGuide["site:supply.work"];
  if (!known) throw Error("Missing installed policy");
  let offered = false;
  const session = new TranslationSession(
    metadata,
    siteAuthority(root),
    {
      translate: (wire) => {
        offered =
          wire.includes(siteNeed("work")) &&
          wire.includes("walkable pedestrian path") &&
          wire.includes("Manhattan distance") &&
          wire.includes("shelf (1×1 cells)") &&
          wire.includes(known.name) &&
          wire.includes('"policy":') &&
          !wire.includes(known.source) &&
          !wire.includes("unknown:operator") &&
          !wire.includes("outside visibility");
        return Promise.resolve(
          proposal([
            {
              target: "constraints",
              value: author.require("activity", siteNeed("work")),
              source: { start: 0, end: text.length },
            },
          ]),
        );
      },
    },
    {
      usage: { ...usage, "unknown:operator": "outside visibility" },
      ruleGuide: {
        ...ruleGuide,
        [known.id]: { ...known, triggers: [...known.triggers, "unknown:operator"] },
        "unknown:operator": { ...known, id: "unknown:operator", name: "outside visibility" },
      },
    },
  );
  const result = await session.review(text, canonicalJson(base));
  expect(result).toMatchObject({ kind: "review" });
  expect(offered).toBe(true);
  if (result.kind !== "review") throw Error("Missing reviewed intent");
  const review = reviewItems(result, metadata, siteAuthority(root).context, usage);
  expect(review[0]?.note).toContain("table (1×1 cells)");
  expect(journal.head().revision).toBe(0);
  const endpoint = await siteGeneration(journal);
  expect(await endpoint.handle(result.command, new AbortController().signal)).toMatchObject({
    kind: "Committed",
  });
  const { plan } = await restoreSite(journal);
  expect(plan.tiles[6 * 12 + 7]?.water).toBe(true);
  expect(plan.placed.find((p) => p.id === "beacon")?.at).toEqual([3, 4]);
  expect(plan.placed.map((p) => p.form).sort()).toEqual(["bench", "lamp", "table"]);
});
