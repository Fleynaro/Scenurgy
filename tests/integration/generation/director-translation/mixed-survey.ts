import { expect } from "vitest";
import { canonicalJson, decodeStrictJson, type WorldSeed } from "@scenurgy/contracts";
import type { Cell, SitePlan, SiteRequest, SiteSketch } from "@scenurgy/settlement-pack";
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

type Inspect = (
  request: SiteRequest,
  plan: SitePlan,
  walk: (path: Cell[], channel: Cell) => Promise<number>,
) => Promise<void>;
/** @param sketch - Exact marked field. @param seed - Unchanged across each matched control.
 * @param text - Local scripted prompt. @param check - Cold physical test or expected refusal.
 * @returns All ordinary assignment attempts, never a fabricated World recipe. */
export async function mixedSurvey(
  sketch: SiteSketch,
  seed: WorldSeed,
  text: string,
  check: Inspect | "SearchExhausted" | "RejectedAssignment",
) {
  const { kit, manual, root } = await review(sketch, seed, text);
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const plans: SitePlan[] = [];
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
        return read(job, stop);
      };
      try {
        if (fresh) {
          const host = await siteGeneration(
            journal,
            async (r, s, o) => {
              const result = await planSite(worker.pool, r, log, trace, s, o, root.catalog);
              if (result.kind === "Witness") plans.push(result.plan);
              return result;
            },
            { installation: kit, course: observe },
          );
          const result = await host.handle(manual.command, signal);
          if (typeof check === "string") {
            expect(result).toMatchObject({ kind: "Unresolved", reason: check });
            expect(journal.head()).toEqual(before.head);
            expect(journal.read()).toBe(before.view);
            expect(journal.batches(undefined, 2)).toEqual([]);
            expect(challenges.size).toBe(0);
            if (check === "RejectedAssignment") expect(worker.sent).toHaveLength(0);
          } else {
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
          await check(request, plan, (path, channel) => walkOver(plan, faces, path, channel));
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
