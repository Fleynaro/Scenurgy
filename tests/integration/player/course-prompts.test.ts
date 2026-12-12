import { expect, it } from "vitest";
import { canonicalJson, decodeStrictJson } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { sample, seed, suffix } from "./course-fields-input";
import { routeCatalog, retainedSites } from "../../../apps/client/composition/site-installation";
import {
  authoringTools,
  playerCapabilities,
  promptCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { promptWorld } from "../../../apps/client/player/prompt-world";
import {
  validateWorldRequest,
  worldMessages,
} from "../../../apps/world-host/director-translation/world-prompt";

const context = allocatePlayerDraft(seed, suffix);
const signal = new AbortController().signal;

/** Only the translation response is scripted. The production request,
 * vocabulary, encoder, admission, review and grants are unchanged.
 * @param scope - Compact or direct detailed handoff. @param response - Untrusted proposal.
 * @returns Admitted offer from a fresh address; no World is created. */
async function offer(scope: "auto" | "selected" | "director", response: object) {
  const { capability: chosen } = await resolvePlayerCatalog(routeCatalog, context);
  const recipients = promptCapabilities(chosen);
  expect(recipients.filter((c) => c.id === "site")).toEqual([chosen]);
  expect(recipients.filter((c) => c.id !== "site")).toEqual(
    playerCapabilities.filter((c) => c.id !== "site"),
  );
  const messages: string[] = [];
  const answer = await promptWorld(
    "Walk from water to a resting place across the upper bridge.",
    seed,
    scope,
    recipients,
    chosen,
    {
      translate(input) {
        validateWorldRequest(JSON.parse(input));
        messages.push(
          worldMessages(input)
            .map((m) => m.content)
            .join("\n"),
        );
        return Promise.resolve(canonicalJson({ ...response, assumptions: [] }));
      },
    },
    signal,
  );
  expect(messages).toHaveLength(1);
  const grammar = messages[0] ?? "";
  expect(grammar.length).toBeLessThan(scope === "director" ? 21000 : 10000);
  for (const label of scope === "director"
    ? ["promenade:along", "reach:cross", "reach:via"]
    : ["along:{", "decks[]", "via?:deck"])
    expect(grammar).toContain(label);
  for (const label of ["frontages[]", "traverse:via", "regional:frontage", "via?:river", seed])
    expect(grammar).not.toContain(label);
  if (answer.kind !== "offer") throw Error("Missing journey offer");
  expect(answer.capability).toBe(chosen);
  expect(answer.request.ir?.catalog).toBe(routeCatalog);
  return answer;
}

it("substitutes one exact prompt grammar, never a union of incompatible projections", async () => {
  const response = { kind: "form", type: "site", values: { sketch: sample } };
  const compact = await offer("auto", response);
  const selected = await offer("selected", response);
  // A Director cannot supply the commit policy, even when it exactly
  // matches the immutable host template in the reviewed preview.
  const { commit, ...intent } = JSON.parse(compact.intent) as Record<string, unknown>;
  expect(commit).toMatchObject({ allowPartial: false });
  const director = await offer("director", { kind: "intent", intent });
  expect(compact.request.identity.world).not.toBe(selected.request.identity.world);
  expect(decodeStrictJson(selected.intent)).toEqual(decodeStrictJson(compact.intent));
  expect(decodeStrictJson(director.intent)).toEqual(decodeStrictJson(compact.intent));
  expect(selected.summary?.["Required walk"]).toContain("stair");
  const recovered = await director.capability.editFields?.recover(director.request);
  if (!recovered || !compact.values) throw Error("Missing editable fields");
  const edited = await director.capability.author(seed, suffix, recovered);
  expect(edited.hash).toBe((await compact.capability.author(seed, suffix, compact.values)).hash);
  expect(promptCapabilities(site)).toBe(playerCapabilities);
  await expect(
    promptWorld(
      "Make a route",
      seed,
      "selected",
      playerCapabilities,
      site,
      {
        translate: () => Promise.resolve(canonicalJson({ ...response, assumptions: [] })),
      },
      signal,
    ),
  ).rejects.toThrow();
}, 15000);

it("keeps playback-only grants and unregistered clones out of the selector and prompt", async () => {
  const { capability: chosen } = await resolvePlayerCatalog(routeCatalog, context);
  expect(authoringTools(chosen)).toEqual(authoringTools(site));
  expect(authoringTools(site)?.map((t) => t.label)).toEqual(["Standard", "Measured walks"]);
  const old = await retainedSites();
  for (const kit of old) {
    const { capability } = await resolvePlayerCatalog(kit.metadata.lock, context);
    expect(authoringTools(capability)).toBeUndefined();
    expect(() => promptCapabilities(capability)).toThrow(/Unregistered/u);
  }
  expect(authoringTools({ ...chosen })).toBeUndefined();
  expect(() => promptCapabilities({ ...chosen })).toThrow(/Unregistered/u);
});
