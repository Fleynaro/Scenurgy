import { assert, expect, it, vi } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { createScopedFlightWindowAuthor } from "../../../apps/client/composition/site/flight-window-release";
import { restoreRegionalRaisedPair } from "../../../apps/client/composition/site/regional-pair";
import { scopedWindowWriteCatalog } from "../../../apps/client/composition/site/regional-window-write-contract";
import {
  readPlayerSiteCompanions,
  registration,
} from "../../../apps/client/player/capabilities/site.player";
import { regionalFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import { companionWorkerTransport } from "./companion-worker-transport";
import { inspectRaisedCompanionWindow } from "./raised-companion-window";

/** Both cases submit real structured Director JSON to the ordinary Composer
 * review and author registry. The two-cell policy specifies no path/plot. */
async function charter(address: Cell, pan: boolean, signal: AbortSignal) {
  const matches = registration.tools.alternatives.filter(
    ({ catalog }) => catalog === scopedWindowWriteCatalog,
  );
  expect(matches).toHaveLength(1);
  const [tool] = matches;
  assert(tool);
  expect(tool.capability).not.toBe(registration.capability);
  expect(await registration.retained(scopedWindowWriteCatalog)).toEqual([]);
  const uuid = pan
    ? "e3987b9d-071d-4e4c-8506-0ff2fb3058e5"
    : "76c2116d-4e8a-4fb5-a174-4778c7916272";
  const context = {
    seed: parseWorldSeed(472913),
    identity: {
      world: parseDurableId("player:world-" + uuid, ""),
      timeline: parseDurableId("player:root-" + uuid, ""),
    },
  };
  const root = await tool.capability.genesis(context);
  const kit = await siteForLock(root.catalog);
  const pitch = 4.5,
    size = 24;
  const chart = centeredSiteClaimChart({ size, cellSize: pitch });
  assert(chart);
  const metres = (n: number, axis: 0 | 1) =>
    (chart.originMm[axis] + n * chart.pitchMm * discoverySide) / 1000;
  const [x, z] = address;
  const survey = siteDraft(root, {
    size,
    cellSize: pitch,
    relief: 0.53,
    vegetation: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [],
  });
  const command = canonicalJson({
    ...survey,
    shapes: {
      ...survey.shapes,
      region: {
        kind: "volume",
        min: [metres(x, 0), -64, metres(z, 1)],
        max: [metres(x + 1, 0), 256, metres(z + 2, 1)],
      },
    },
    constraints: [
      ...survey.constraints,
      {
        id: "provincial.charter",
        op: "continuation:region",
        args: [{ shape: "region" }, "built:Dwelling", 1, 2, 1, 1, 2500],
      },
      { id: "provincial.bearing", op: "continuation:retaining", args: [750, 750, 750, 750, 150] },
    ],
  });
  const reviewed = await tool.capability.review(context, command);
  expect(reviewed.command).toBe(command);
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const outcome = await host.handle(reviewed.command, signal);
  assert(outcome.kind === "Committed", JSON.stringify(outcome));
  expect(outcome.outcome.hash).toBe(reviewed.hash);
  const eye = ([cx, cz]: Cell): Vec3 => [metres(cx + 0.5, 0), 86, metres(cz + 0.5, 1)];
  return { root, journal, kit, tool, chart, eye };
}

it.each([
  { pan: false, address: [64_100, -86_000] as const },
  { pan: true, address: [64_108, -86_000] as const },
])(
  "opens the reviewed sparse writer through the ordinary Player catalog (pan=$pan)",
  async ({ pan, address }) => {
    const signal = new AbortController().signal;
    const { root, journal, kit, tool, chart, eye } = await charter(address, pan, signal);
    const telemetry = new Telemetry("test.scoped-window-flight", false);
    const span = telemetry.start("player.scoped-window");
    let pannedAfterHold = false;
    const real = pan ? undefined : companionWorkerTransport(1, () => {});
    const local = pan ? transport(telemetry, kit) : undefined;
    const pool = real?.pool ?? local?.pool;
    assert(pool);
    const services = {
      pool: { prepareAfterAdmission: pool },
      telemetry,
      trace: telemetry.inject(span),
    };
    const before = journal.captureRootCheckpoint();
    const originalAssets = journal.read().occupancy(siteFrame, 100).assets;
    const [x, z] = address;
    const opposite: Cell = [x, z + 1];
    const currentEye = () => eye(address);
    const otherEye = () => eye([x + 128, z]);
    try {
      const editor = createScopedFlightWindowAuthor(
        journal,
        kit,
        chart,
        () => services,
        () => true,
      );
      assert(editor);
      await expect(editor.review(otherEye(), signal)).resolves.toMatchObject({
        kind: "Refused",
        reason: "Scope",
      });
      const offer = await editor.review(eye(pan ? opposite : address), signal);
      assert(offer.kind === "Qualified" && offer.window, JSON.stringify(offer));
      expect(offer.scope).toEqual({ clause: "provincial.charter", edge: [address, opposite] });
      if (!pan) {
        const reverse = await editor.review(eye(opposite), signal);
        expect(reverse).toMatchObject({
          kind: "Qualified",
          window: offer.window,
          scope: offer.scope,
          provider: offer.provider,
        });
        expect(real?.dispatched.filter(({ op }) => op === "frontier.regional-window")).toHaveLength(
          3,
        );
        const shifted = createScopedFlightWindowAuthor(
          journal,
          kit,
          { ...chart, originMm: [chart.originMm[0] + 1, chart.originMm[1]] },
          () => services,
          () => true,
        );
        assert(shifted);
        await expect(shifted.review(currentEye(), signal)).resolves.toMatchObject({
          kind: "Refused",
          reason: "IncompleteContext",
        });
        await expect(editor.approve({ ...offer }, currentEye, signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
      }
      expect(journal.captureRootCheckpoint()).toEqual(before);
      const result = await editor.approve(
        offer,
        () => {
          if (pan && journal.head().revision > before.head.revision) {
            pannedAfterHold = true;
            return otherEye();
          }
          return pan ? eye(opposite) : currentEye();
        },
        signal,
      );
      const saved = journal.captureRootCheckpoint();
      expect(saved.batches.slice(0, before.batches.length)).toEqual(before.batches);
      if (pan) {
        expect(pannedAfterHold).toBe(true);
        expect(saved.batches).toHaveLength(before.batches.length + 1);
        expect(saved.receipts).toHaveLength(before.receipts.length + 1);
        expect(result).toMatchObject({
          kind: "Reserved",
          reason: "Stale",
          revision: before.head.revision + 1,
        });
        assert(result.kind === "Reserved");
        const { assets, reservations } = journal.read().occupancy(siteFrame, 100);
        expect(assets).toEqual(originalAssets);
        expect(reservations.length).toBeGreaterThan(0);
        expect(new Set(reservations.map(({ obligation }) => obligation))).toEqual(
          new Set([result.hold]),
        );
        expect(
          reservations.every(({ verifiedRevision }) => verifiedRevision === result.revision),
        ).toBe(true);
        const held = await continueSaved(saved);
        expect(held.capability).toBe(tool.capability);
        expect(
          createScopedFlightWindowAuthor(
            held.journal,
            kit,
            chart,
            () => services,
            () => true,
          ),
        ).toBeUndefined();
        await expect(
          readPlayerSiteCompanions(held.capability, held.journal, signal, { services }),
        ).resolves.toBeUndefined();
        await expect(editor.approve(offer, () => eye(opposite), signal)).resolves.toEqual({
          kind: "Unresolved",
          reason: "Stale",
        });
        return;
      }
      assert(result.kind === "Built", JSON.stringify(result));
      expect(result.revision).toBe(before.head.revision + 2);
      expect(journal.birthBatch(result.road)).toBe(journal.birthBatch(result.dwelling));
      expect(journal.read().asset(result.dwelling)?.recipe.provider).toBe(offer.provider);
      const [retained, pair] = await Promise.all([
        restoreSite(journal, undefined, kit),
        restoreRegionalRaisedPair(journal, kit, result.dwelling, services, signal),
      ]);
      assert(pair);
      const bookmark = await regionalFlightBookmark(
        root.catalog,
        root.seed,
        retained.request,
        retained.plan,
        result.focus,
        pair.dwelling.asset.pose.position,
      );
      assert(bookmark);
      const reopened = await continueSaved(saved, bookmark),
        exact = reopened.journal.snapshot();
      expect(reopened.capability).toBe(tool.capability);
      expect(reopened.viewpoint).toEqual(bookmark);
      expect(
        createScopedFlightWindowAuthor(
          reopened.journal,
          kit,
          chart,
          () => services,
          () => true,
        ),
      ).toBeUndefined();
      const projection = await readPlayerSiteCompanions(
        reopened.capability,
        reopened.journal,
        signal,
        { services },
      );
      assert(projection);
      expect(new Set(projection.members.map(({ asset }) => asset.owner))).toEqual(
        new Set([result.road, result.dwelling]),
      );
      await inspectRaisedCompanionWindow(kit, projection, bookmark, root.seed, pair);
      expect(reopened.journal.snapshot()).toStrictEqual(exact);
      expect(journal.captureRootCheckpoint()).toEqual(saved);
      expect(real?.report().workers).toBe(1);
    } finally {
      vi.unstubAllGlobals();
      pool.dispose();
      telemetry.finish(span, "ok");
    }
  },
  60000,
);
