import { it, expect } from "vitest";
import { canonicalHash, canonicalJson, decodeStrictJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { installedWorldGeneration } from "../../../../apps/client/composition/installed";
import { siteForLock } from "../../../../apps/client/composition/site-installation";
import { playerCapabilities } from "../../../../apps/client/player/capabilities/registry";
import { site } from "../../../../apps/client/player/capabilities/site.player";
import { promptWorld } from "../../../../apps/client/player/prompt-world";
import {
  validateWorldRequest,
  worldMessages,
} from "../../../../apps/world-host/director-translation/world-prompt";
import { valley, valleyPlan, valleySeed } from "../../player/handmade-field";
import { brief, compact, metric } from "./valley";

const bytes = (text: string) => new TextEncoder().encode(text).length;
const direct = { kind: "intent", intent: metric, assumptions: [] };
const form = (sketch: object) => ({
  kind: "form",
  type: "site",
  values: { sketch },
  assumptions: [],
});
const requestCatalog = { kind: "catalog", type: "site", packs: ["hollow", "district", "traverse"] };
const signal = new AbortController().signal;

/** @param replies - Local response bytes only. The selector, seed scope,
 * prompt vocabulary, address and relation checks belong to the real tool.
 * @returns A reviewed offer, before the World sees any command. */
async function ask(...replies: readonly object[]) {
  let n = 0,
    discoveries = 0;
  const result = await promptWorld(
    brief,
    valleySeed,
    "auto",
    playerCapabilities,
    site,
    {
      translate(input) {
        validateWorldRequest(JSON.parse(input));
        const messages = worldMessages(input);
        const guide = messages.map((m) => m.content).join("\n");
        expect(guide).toContain(brief);
        expect(guide).not.toContain(valleySeed);
        // Distinguish the relay limit, the content presented to the model,
        // and serialized message bytes, which include JSON escaping. This
        // prompt has no quoted text; it must appear unmodified exactly once.
        const serialized = JSON.stringify(messages);
        const fixed = (text: string) => {
          expect(text.split(brief)).toHaveLength(2);
          return bytes(text.replace(brief, ""));
        };
        const relay = bytes(input),
          visible = bytes(guide),
          envelope = bytes(serialized);
        expect(
          [fixed(input), fixed(guide), fixed(serialized)].map((n) => n + bytes(brief)),
        ).toEqual([relay, visible, envelope]);
        expect(relay).toBeLessThanOrEqual(65536);
        const sample = n === 0 ? 10000 : 21000;
        expect(visible).toBeLessThan(sample);
        // The 10k short-sample check remains in broad-forms. The full
        // 666-byte description can put the serialized envelope above it.
        expect(fixed(serialized)).toBeLessThan(sample);
        if (n === 0) {
          for (const tag of requestCatalog.packs) expect(guide).toContain(tag);
        } else {
          for (const term of [
            "hollow:Subterranean",
            "district:cross",
            "traverse:via",
            "site:count",
            "site:by",
          ])
            expect(guide).toContain(term);
          expect(guide).not.toContain("built:Dwelling");
          expect(guide).not.toContain("regional:frontage");
        }
        const answer = replies[n++];
        if (!answer) throw Error("Unexpected extra relay");
        return Promise.resolve(canonicalJson(answer));
      },
    },
    signal,
    () => {
      discoveries++;
    },
  );
  expect(n).toBe(replies.length);
  expect(discoveries).toBe(replies.length - 1);
  if (result.kind !== "offer" || result.capability !== site) throw Error("Lost Standard grant");
  return result;
}

it("keeps the public hand-drawn valley through a compact offer and one explicitly scoped discovery", async () => {
  const first = await ask(form(compact));
  const second = await ask(requestCatalog, direct);
  expect(first.request.identity.world).not.toBe(second.request.identity.world);
  expect(decodeStrictJson(first.intent)).toStrictEqual(decodeStrictJson(second.intent));
  expect(decodeStrictJson(first.values?.get("sketch") ?? "")).toStrictEqual(valley);
  expect(second.values).toBeUndefined();
  const execute = await installedWorldGeneration();
  // Intent comparison across different identities is useful but not an
  // admission proof. Independently reconstruct the handwritten command
  // at each address and check the actual cold witness, not just its count.
  for (const offer of [first, second]) {
    const request = offer.request;
    const id = request.identity.world.slice("player:world-".length);
    const expected = await site.author(
      valleySeed,
      id,
      new Map([["sketch", canonicalJson(valley)]]),
    );
    expect(request.hash).toBe(expected.hash);
    const recovered = await site.editFields?.recover(request);
    if (!recovered) throw Error("Expected editable regional obligations");
    expect((await site.author(valleySeed, id, recovered)).hash).toBe(expected.hash);
    const root = await site.genesis(request),
      journal = new WorldJournal(root);
    expect(await execute.handle(journal, request.command, signal)).toMatchObject({
      kind: "Committed",
      outcome: { hash: expected.hash },
    });
    const reader = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const { plan } = await restoreSite(reader, undefined, await siteForLock(root.catalog));
    expect(await canonicalHash(plan)).toBe(valleyPlan);
  }
}, 30000);

it("never silently degrades a requested crossing into an ordinary path", async () => {
  const changed = { ...compact, links: compact.links.map((link) => ({ ...link, via: "wood" })) };
  await expect(ask(form(changed))).rejects.toMatchObject({ path: "/links/0/via" });
});
