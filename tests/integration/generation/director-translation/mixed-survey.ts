import { expect } from "vitest";
import { canonicalJson, decodeStrictJson, type WorldSeed } from "@scenurgy/contracts";
import type {
  Cell,
  SitePlan,
  SiteRequest,
  SiteResult,
  SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { site, siteAuthoring } from "../../../../apps/client/player/capabilities/site.player";
import { playerCapabilities } from "../../../../apps/client/player/capabilities/registry";
import { promptWorld } from "../../../../apps/client/player/prompt-world";
import {
  validateWorldRequest,
  worldMessages,
} from "../../../../apps/world-host/director-translation/world-prompt";
import { planSite, materializeSite } from "../../../../apps/client/compute/site";
import {
  readSiteSurfaces,
  type SiteSurfaces,
} from "../../../../apps/client/rendering/site/physical-surfaces";
import { session } from "../../settlement/promenade-session";
import { excursion } from "../../settlement/site-footpath";
import { suffix } from "../../player/course-fields-input";
import { bytes, suppliers } from "./broad-survey";

const signal = new AbortController().signal;
/** @param sketch - An independent authored request, not a solver answer.
 * @param seed - The exact world seed. @param prompt - Grounded scripted task.
 * @returns One reviewed manual command and its independently linked grant.
 * The three translator calls only replace the external response; their
 * resulting fields must authorize the identical hash at the same address. */
async function review(sketch: SiteSketch, seed: WorldSeed, prompt: string) {
  const kit = await installSiteProviders(suppliers);
  const editor = siteAuthoring(() => Promise.resolve(kit));
  const manual = await editor.author(seed, suffix, new Map([["sketch", canonicalJson(sketch)]]));
  const candidate = { ...site, ...editor };
  const available = playerCapabilities.map((c) => (c === site ? candidate : c));
  const form = { kind: "form", type: "site", values: { sketch } };
  const translate = async (scope: "auto" | "selected" | "director", answer: object) => {
    const offer = await promptWorld(
      prompt,
      seed,
      scope,
      available,
      candidate,
      {
        translate(input) {
          validateWorldRequest(JSON.parse(input));
          const messages = worldMessages(input);
          if (scope === "director")
            expect(bytes(messages.map((m) => m.content).join("\n"))).toBeLessThan(21000);
          else expect(bytes(JSON.stringify(messages))).toBeLessThan(10000);
          return Promise.resolve(canonicalJson({ ...answer, assumptions: [] }));
        },
      },
      signal,
    );
    if (offer.kind !== "offer") throw Error("Lost the mixed survey");
    expect(offer.capability).toBe(candidate);
    const fields = offer.values ?? (await offer.capability.editFields?.recover(offer.request));
    if (!fields) throw Error("Director field recovery failed");
    expect((await editor.author(seed, suffix, fields)).hash).toBe(manual.hash);
    return offer.intent;
  };
  const text = await translate("auto", form);
  const { commit, ...intent } = JSON.parse(text) as Record<string, unknown>;
  expect(commit).toMatchObject({ allowPartial: false });
  for (const other of [
    await translate("selected", form),
    await translate("director", { kind: "intent", intent }),
  ])
    expect(decodeStrictJson(other)).toEqual(decodeStrictJson(text));
  return { kit, manual, root: await editor.genesis(manual) };
}

export type Inspect = (
  request: SiteRequest,
  plan: SitePlan,
  walk: (path: Cell[], channel: Cell) => Promise<number>,
  evidence: { initial: SitePlan; detail: unknown },
) => Promise<void>;
/** A post-admission refusal must reach an actual planning worker. Do not
 * confuse this with an intent rejected before a single packet is sent. */
export interface WorkerRejection {
  readonly reason: "RejectedAssignment" | "SearchExhausted";
  readonly inspect: (request: SiteRequest, detail: string) => void;
}
/** @param sketch - Exact marked field. @param seed - Unchanged across each matched control.
 * @param text - Local scripted prompt. @param expected - Cold physical test or an exact refusal stage.
 * @param fault - Deliberately omit the grant or return a different job, never a scripted success.
 * @returns All ordinary assignment attempts, never a fabricated World recipe. */
export async function mixedSurvey(
  sketch: SiteSketch,
  seed: WorldSeed,
  text: string,
  expected:
    | WorkerRejection
    | Inspect
    | "SearchExhausted"
    | "RejectedAssignment"
    | "Unsupported"
    | "BudgetExceeded"
    | "Cancelled",
  fault?: "missing" | "foreign",
) {
  const check = typeof expected === "object" ? expected.reason : expected;
  const observations: { request: SiteRequest; result: SiteResult }[] = [];
  const { kit, manual, root } = await review(sketch, seed, text);
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const plans: SitePlan[] = [];
  let detail: unknown;
  const cancel = new AbortController();
  const stopped = new Error("Stop after detached physical reservation");
  const debits: unknown[] = [];
  const sent = new Set<string>();
  const challenges = new Set<string>();
  for (const fresh of typeof check === "string" ? [true] : [true, false]) {
    await session(async (read, worker, log) => {
      const span = log.start("test.site.combined");
      const trace = log.inject(span);
      let ok = false;
      const observe: typeof read = (job, stop) => {
        expect(job.catalog).toBe(root.catalog);
        expect(challenges.has(job.challenge)).toBe(false);
        challenges.add(job.challenge);
        if (fault === "foreign") {
          const key = canonicalJson(job.plan);
          if (sent.has(key)) throw Error("A denied placement requested another measurement");
          sent.add(key);
        }
        return read(job, stop).then((lease) =>
          fault === "foreign" && lease
            ? { ...lease, challenge: lease.challenge + "-other" }
            : lease,
        );
      };
      try {
        if (fresh) {
          const host = await siteGeneration(
            journal,
            async (r, s, o) => {
              const result = await planSite(worker.pool, r, log, trace, s, o, root.catalog);
              if (result.kind === "Witness") plans.push(result.plan);
              if (typeof expected === "object") observations.push({ request: r, result });
              return result;
            },
            {
              installation: kit,
              ...(fault === "missing" ? {} : { course: observe }),
              trace(event) {
                if (event.specialist === "settlement:site.entrances") {
                  debits.push(event.detail);
                  if (check === "Cancelled") cancel.abort(stopped);
                }
                if (event.phase === "specialist" && event.outcome === "accepted")
                  detail = event.detail;
              },
            },
          );
          const pending = host.handle(manual.command, cancel.signal);
          if (typeof check === "string") {
            if (check === "Cancelled") await expect(pending).rejects.toBe(stopped);
            else expect(await pending).toMatchObject({ kind: "Unresolved", reason: check });
            expect(journal.head()).toEqual(before.head);
            expect(journal.read()).toBe(before.view);
            expect(journal.batches(undefined, 2)).toEqual([]);
            if (fault === "foreign" || check === "Cancelled") {
              expect(challenges.size).toBe(check === "Cancelled" ? 0 : 2);
              expect(debits).toHaveLength(check === "Cancelled" ? 1 : 4);
              let balance: number | undefined;
              for (const receipt of debits) {
                if (
                  !receipt ||
                  typeof receipt !== "object" ||
                  !("terminalInitial" in receipt && typeof receipt.terminalInitial === "number") ||
                  !(
                    "terminalRemaining" in receipt && typeof receipt.terminalRemaining === "number"
                  ) ||
                  !("terminalWork" in receipt && typeof receipt.terminalWork === "number")
                )
                  throw Error("No entrance trial ledger");
                if (balance !== undefined) expect(receipt.terminalInitial).toBe(balance);
                expect(receipt.terminalWork).toBeGreaterThan(37136);
                balance = receipt.terminalInitial - receipt.terminalWork;
                expect(receipt.terminalRemaining).toBe(balance);
              }
            } else {
              expect(debits).toEqual([]);
              expect(challenges.size).toBe(0);
            }
            if (typeof expected === "object") {
              // Assert outside the scheduler: an assertion thrown in a
              // worker callback must never count as the expected refusal.
              expect(observations.length).toBeGreaterThan(0);
              expect(worker.sent).toHaveLength(observations.length);
              expect(plans).toHaveLength(0);
              for (const { request, result } of observations) {
                if (result.kind !== "Unresolved") throw Error("Unexpected worker witness");
                expect(result.reason).toBe(expected.reason);
                expected.inspect(request, result.detail);
              }
            } else if (check === "RejectedAssignment") expect(worker.sent).toHaveLength(0);
          } else {
            const result = await pending;
            if (result.kind !== "Committed") throw Error(canonicalJson(result));
            expect(result.outcome.hash).toBe(manual.hash);
            expect(journal.head().revision).toBe(1);
            expect(plans.length).toBeGreaterThan(0);
          }
        } else if (typeof check !== "string") {
          const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
          const other = await installSiteProviders([...suppliers].reverse());
          const { request, plan } = await restoreSite(cold, undefined, other, {
            read: observe,
            signal,
          });
          const surface = await materializeSite(
            worker.pool,
            request,
            plan,
            log,
            trace,
            signal,
            "near",
            root.catalog,
          );
          const faces = await readSiteSurfaces(surface, plan, signal);
          if (!faces) throw Error("No actual site surfaces");
          const initial = plans[0];
          if (!initial) throw Error("No physical proposal");
          await check(request, plan, (path, channel) => walkOver(plan, faces, path, channel), {
            initial,
            detail,
          });
          expect(worker.packets.some((bytes) => bytes > 0)).toBe(true);
          expect(challenges.size).toBe(sketch.links.some((l) => l.along) ? 2 : 0);
        }
        ok = true;
      } finally {
        log.finish(span, ok ? "ok" : "error");
      }
    }, suppliers);
  }
  return plans;
}

/** @param plan - Cold survey. @param faces - Independently transferred geometry.
 * @param cells - Ordered centre stations. @param channel - Assigned wet crossing.
 * @returns Grounded, non-teleported tick count for the there-and-back walk. */
async function walkOver(plan: SitePlan, faces: SiteSurfaces, cells: Cell[], channel: Cell) {
  const first = cells[0];
  if (!first) throw Error("Missing departure");
  return excursion(plan, faces, signal, first, 0, ({ move, point, pose }) => {
    let hits = 0;
    for (const c of [...cells.slice(1), ...cells.slice(0, -1).reverse()]) {
      move(point(c));
      if (c[0] === channel[0] && c[1] === channel[1]) {
        expect(faces.inspect(pose().centre, [0, -1, 0], 3)).toMatchObject({ part: "bridge-deck" });
        hits++;
      }
    }
    expect(hits).toBe(2);
  });
}
