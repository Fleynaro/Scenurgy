import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { TranslationSession } from "@scenurgy/world-host/director-translation";
import { reviewItems } from "@scenurgy/world-host/director-translation/browser";
import { installedRuleGuide } from "../../../apps/client/composition/rule-catalog";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { exactLine, precisionDraft, precisionSeed } from "./director-precision-input";
import {
  conflictInstruction,
  paintAt,
  seatRule,
  warm,
  workInstruction,
  workInterpretation,
  workRole,
} from "./director-rule-input";

it("appends a natural-language typed rule to an exact Director sketch and newly painted field", async () => {
  const signal = new AbortController().signal;
  const kit = await bundledSite();
  const vocabulary = sketchVocabulary(kit);
  const { root, command } = precisionDraft(kit);
  const imported = await site.review({ seed: root.seed, identity: root }, command);
  const linked = await site.editFields?.link?.(imported);
  if (!linked) throw Error("Missing already supported precise editor");
  const sketch = readSiteSketch(linked.fields.get("sketch") ?? "", vocabulary);
  const painted = await linked.author(
    precisionSeed,
    "3b3718d9-1cc3-4bd5-8085-946395b3fbd0",
    new Map([
      [
        "sketch",
        canonicalJson({
          ...sketch,
          samples: [{ at: paintAt, layer: "forest", value: 0.73 }],
        }),
      ],
    ]),
  );
  const grant = await site.admission(painted);
  const ruleGuide = await installedRuleGuide(grant.metadata, grant.authority.context.setting);
  const draftRoot = await site.genesis(painted);
  const intent = workInterpretation(false);
  const work = intent.edits[1]?.value;
  if (!work) throw Error("Missing literal service intent");
  // Independent manually authored request. The combination already commits
  // without the translator; it must not need a new solver or provider.
  const manualCommand =
    painted.command
      .replace('"entities":[', '"entities":[' + canonicalJson(workRole) + ",")
      .replace('"constraints":[', '"constraints":[' + canonicalJson(work) + ",")
      .slice(0, -1) +
    ',"rules":[' +
    canonicalJson(seatRule(false)) +
    "]}";
  const manual = await site.review(painted, manualCommand);
  const directlyAuthored = new WorldJournal(draftRoot);
  const directWriter = await siteGeneration(directlyAuthored, undefined, { installation: kit });
  expect(await directWriter.handle(manual.command, signal)).toMatchObject({ kind: "Committed" });
  const baselinePlan = (await restoreSite(directlyAuthored, undefined, kit)).plan;
  expect(baselinePlan.placed.find(({ id }) => id === workRole.id)).toBeDefined();
  expect(
    baselinePlan.placed.some(({ style }) => canonicalJson(style) === canonicalJson(warm)),
  ).toBe(true);
  let payload = "";
  const translation = (body: object, authority = grant.authority) =>
    new TranslationSession(
      grant.metadata,
      authority,
      {
        translate: (wire) => {
          payload = wire;
          return Promise.resolve(canonicalJson(body));
        },
      },
      { ruleGuide },
    );
  const throughText = translation(intent);
  const fresh = new WorldJournal(draftRoot);
  const empty = fresh.captureRootCheckpoint();
  const review = await throughText.review(workInstruction, painted.command, signal);
  expect(
    review,
    "the registered local rule must be appendable rather than requiring a fresh Director draft",
  ).toMatchObject({
    kind: "review",
    hash: manual.hash,
  });
  if (review.kind !== "review") return;
  expect(payload).toContain(exactLine);
  expect(payload).toContain('"site:paint.forest"');
  expect(payload).not.toContain(painted.identity.world);
  expect(review.command).toContain(exactLine);
  expect(reviewItems(review, kit.metadata, grant.authority.context)).toContainEqual(
    expect.objectContaining({
      path: "/rules/0",
      label: "Local rule",
    }),
  );
  expect(fresh.captureRootCheckpoint()).toEqual(empty);
  const newDraft = await site.review(painted, review.command);
  const reopened = await site.editFields?.link?.(newDraft);
  expect(reopened?.descriptors.map(({ name }) => name)).toContain("rules");
  const preserved = await reopened?.author(
    precisionSeed,
    painted.identity.world.slice("player:world-".length),
    reopened.fields,
  );
  expect(preserved?.hash).toBe(review.hash);
  const afterReview = await siteGeneration(fresh, undefined, { installation: kit });
  expect(await afterReview.handle(review.command, signal)).toMatchObject({ kind: "Committed" });
  const checkpoint = fresh.captureRootCheckpoint();
  const recovered = await restoreSite(
    WorldJournal.recover(draftRoot, structuredClone(checkpoint)),
    undefined,
    kit,
  );
  expect(recovered.plan).toEqual(baselinePlan);
  expect(recovered.plan.tiles[paintAt[1] * 19 + paintAt[0]]?.vegetation).toBe(0.73);

  const onlyRule = (value: ReturnType<typeof seatRule>) => ({
    kind: "proposal",
    edits: [{ target: "rules", value, source: { start: 0, end: workInstruction.length } }],
    assumptions: [],
  });
  const more = await translation(onlyRule(seatRule(false, "local:second"))).review(
    workInstruction,
    review.command,
    signal,
  );
  if (more.kind !== "review") throw Error("A separate local rule was not appendable");
  expect(more.sources).toMatchObject([{ path: "/rules/1" }]);
  const expanded = await site.review(painted, more.command);
  expect(expanded.ir?.rules.map(({ id }) => id)).toEqual(["local:refineSeat", "local:second"]);
  expect(expanded.ir?.rules[0]).toEqual(newDraft.ir?.rules[0]);
  for (const id of ["local:refineSeat", "site:supply.work"]) {
    const refused = translation(onlyRule(seatRule(false, id)));
    expect(await refused.review(workInstruction, review.command, signal)).toMatchObject({
      kind: "rejected",
      path: "/rules/1/id",
    });
  }
  expect(
    await translation(intent, { ...grant.authority, allowLocalRules: false }).review(
      workInstruction,
      painted.command,
      signal,
    ),
  ).toMatchObject({ kind: "rejected", path: "/rules" });
  // A legal addition can be incompatible with a preserved exact constraint.
  // Review does not claim geometry fits; the independently verified World does.
  const impossible = await translation(workInterpretation(true)).review(
    conflictInstruction,
    painted.command,
    signal,
  );
  if (impossible.kind !== "review") throw Error("The contradictory intent was not admitted");
  const noCommit = new WorldJournal(draftRoot);
  const failing = await siteGeneration(noCommit, undefined, { installation: kit });
  expect(await failing.handle(impossible.command, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(noCommit.head().revision).toBe(0);
  expect(fresh.captureRootCheckpoint()).toEqual(checkpoint);
}, 20_000);
