import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { linkedPopulation, preciseDensity } from "./linked-population-input";

it("opens unrelated map controls when an exact custom quantity owns a counted explicit worktable", async () => {
  const kit = await bundledSite();
  const stop = new AbortController().signal;
  const host = await installedWorldGeneration();
  const { context, root, sketch, command } = linkedPopulation(kit);
  const original = new WorldJournal(root);
  expect(await host.handle(original, command, stop)).toMatchObject({ kind: "Committed" });
  const saved = original.captureRootCheckpoint();
  const before = await restoreSite(
    WorldJournal.recover(root, structuredClone(saved)),
    undefined,
    kit,
  );
  expect(
    before.request.populations?.map(({ role, min, max, ids }) => [
      role,
      min,
      max,
      ids.length,
      ids.includes("counter"),
    ]),
  ).toEqual([["desks", 2, 2, 2, true]]);
  expect(before.plan.placed.find(({ id }) => id === "counter")?.at).toEqual([6, 6]);
  expect(before.plan.placed).toHaveLength(5);
  const pairs = before.edges.filter(({ relation }) => relation === "site:servedBy");
  expect(pairs).toHaveLength(2);
  expect(pairs.map(({ from }) => from).sort()).toEqual(
    before.request.populations?.flatMap(({ ids }) => ids.map((id) => "site:" + id)).sort(),
  );
  const seats = new Set<string>(pairs.map(({ to }) => to));
  expect(seats.size).toBe(2);
  const observedSeats = before.plan.placed.filter(({ id }) => seats.has("site:" + id));
  expect(observedSeats).toHaveLength(2);
  for (const { form } of observedSeats) {
    const stock = kit.stock.rows.find((row) => row.form === form);
    expect(stock?.services).toContain("site:Rest");
  }
  const purelyEditable = await site.review(context, canonicalJson(siteDraft(root, sketch)));
  expect(await site.editFields?.recover(purelyEditable)).toBeDefined();
  expect(await site.editFields?.link?.(purelyEditable)).toBeUndefined();
  const admitted = await site.review(context, command);
  expect(await site.editFields?.recover(admitted)).toBeUndefined();
  const linked = await site.editFields?.link?.(admitted);
  if (!linked) throw Error("A linked population is not a reason to lose the whole form");
  expect(linked.descriptors.map(({ name }) => name)).toEqual([
    "market-density · site:density",
    "include.0.0 · site:include",
  ]);
  const unchanged = await linked.author(
    root.seed,
    root.world.slice("player:world-".length),
    linked.fields,
  );
  expect(unchanged.hash).toBe(admitted.hash);
  expect(unchanged.command).toContain(preciseDensity);
  const editable = readSiteSketch(linked.fields.get("sketch") ?? "", sketchVocabulary(kit));
  expect(editable.items.find(({ id }) => id === "desks")).toEqual({
    id: "desks",
    form: "work",
    zones: ["trades"],
  });
  expect(editable.items.find(({ id }) => id === "counter")?.pin).toEqual([6, 6]);
  const reauthor = (items: SiteSketch["items"]) =>
    linked.author(
      root.seed,
      "a71216f6-d1bd-4e47-85f3-7a533b411fab",
      new Map([
        [
          "sketch",
          canonicalJson({
            ...editable,
            items,
            style: { ...editable.style, hue: 143 },
          }),
        ],
      ]),
    );
  const changed = await reauthor(
    editable.items.map((item) => (item.id === "signpost" ? { ...item, pin: [14, 12] } : item)),
  );
  expect(changed.command).toContain(preciseDensity);
  for (const row of ["market-density", "include.0.0"])
    expect(changed.ir?.constraints.find(({ id }) => id === row)).toEqual(
      admitted.ir?.constraints.find(({ id }) => id === row),
    );
  const nextRoot = await site.genesis(changed);
  const next = new WorldJournal(nextRoot);
  expect(await host.handle(next, changed.command, stop)).toMatchObject({ kind: "Committed" });
  const after = await restoreSite(
    WorldJournal.recover(nextRoot, structuredClone(next.captureRootCheckpoint())),
    undefined,
    kit,
  );
  expect(after.request.populations).toEqual(before.request.populations);
  expect(after.edges.filter(({ relation }) => relation === "site:servedBy")).toEqual(pairs);
  expect(after.plan.placed.find(({ id }) => id === "counter")?.at).toEqual([6, 6]);
  expect(after.plan.placed.find(({ id }) => id === "signpost")?.at).toEqual([14, 12]);
  expect(after.plan.placed.every(({ style }) => style.hue === 143)).toBe(true);

  await expect(reauthor(editable.items.filter(({ id }) => id !== "counter"))).rejects.toThrow(
    "Edit the linked population",
  );
  await expect(
    reauthor(
      editable.items.map((item) => (item.id === "counter" ? { ...item, form: "bench" } : item)),
    ),
  ).rejects.toThrow("Edit the linked population");
  await expect(
    reauthor(
      editable.items.map((item) => (item.id === "desks" ? { ...item, amount: [1, 1] } : item)),
    ),
  ).rejects.toThrow("Edit this count");
  // A real conflict is still the World planner's decision: the authored
  // member cannot sit outside its group's complete-footprint envelope.
  const contradict = await reauthor(
    editable.items.map((item) => (item.id === "counter" ? { ...item, pin: [18, 18] } : item)),
  );
  const rejected = new WorldJournal(await site.genesis(contradict));
  expect(await host.handle(rejected, contradict.command, stop)).toMatchObject({
    kind: "Unresolved",
    reason: "SearchExhausted",
  });
  expect(rejected.head().revision).toBe(0);
  const wrongMember = command.replace(
    '{"ref":"desks"},{"ref":"counter"}',
    '{"ref":"desks"},{"ref":"signpost"}',
  );
  expect(wrongMember).not.toBe(command);
  const rebound = new WorldJournal(root);
  expect(await host.handle(rebound, wrongMember, stop)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(rebound.head().revision).toBe(0);
  expect(original.captureRootCheckpoint()).toEqual(saved);
}, 20_000);
