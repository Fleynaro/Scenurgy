import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalJson, decodeStrictJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { observeRiverSpans, type SiteGeometry, type Cell } from "@scenurgy/settlement-pack";
import { restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { readableIntent } from "@scenurgy/world-host/director-translation";
import type { ReviewedPlayerRequest } from "@scenurgy/player-sdk";
import { playerCapabilities } from "../../../../apps/client/player/capabilities/registry";
import { promptWorld } from "../../../../apps/client/player/prompt-world";
import { createMapReview } from "../../../../apps/client/player/site-editor/vector-review";
import { roadEnds } from "../../../../apps/client/player/site-editor/road-ends";
import { readSiteSketch } from "../../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../../apps/client/player/site-editor/vocabulary";
import { siteForLock } from "../../../../apps/client/composition/site-installation";
import {
  worldMessages,
  validateWorldRequest,
} from "../../../../apps/world-host/director-translation/world-prompt";
import {
  materializeSite,
  openFrontierReader,
  planSite,
} from "../../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../../assets/site-transport";
import { front, route, excursion } from "../../settlement/site-footpath";
import { manual, small, director } from "./estuary";

const site = playerCapabilities.find((c) => c.id === "site");
if (!site) throw Error("Missing site authority");
const selected = site;
const seed = "3192241";
const text =
  "Мост от рынка к жилью, поляна рядом с рекой. Два одноэтажных дома на северной дороге за картой.";
const signal = new AbortController().signal;

/** Only the external model reply is scripted. Discovery, translation,
 * the field codec, wire review and admission are normal public paths.
 * @param scope - First-pass discovery or directly selected Director.
 * @param answer - Scripted JSON, supplied independently of the current form.
 * @returns The actual admitted offer, not just a decoded sketch. */
async function offer(scope: "auto" | "director", answer: object) {
  const messages: string[] = [];
  const r = await promptWorld(
    text,
    seed,
    scope,
    playerCapabilities,
    selected,
    {
      translate(input) {
        validateWorldRequest(JSON.parse(input));
        messages.push(
          worldMessages(input)
            .map((m) => m.content)
            .join("\n"),
        );
        return Promise.resolve(canonicalJson({ ...answer, assumptions: [] }));
      },
    },
    signal,
  );
  expect(messages).toHaveLength(1);
  const guide = messages[0] ?? "";
  expect(guide).not.toContain(seed);
  for (const word of scope === "auto"
    ? ["frontages[]", "via?:river", "fillTo?", "crossing:true"]
    : ["traverse:via", "district:cross", "regional:frontage", "site:featureNear"])
    expect(guide).toContain(word);
  if (r.kind !== "offer") throw Error("No admitted requirement");
  expect(r.capability.id).toBe("site");
  return r;
}

/** @param geometry - Received transfer, never a source-side builder reference.
 * @returns Digest of exact rendering, owner and construction assignment in
 * submission order. The three cold worlds use the same strip schedule. */
function digest(geometry: SiteGeometry) {
  const hash = createHash("sha256").update(canonicalJson(geometry.owners));
  for (const b of geometry.batches)
    hash
      .update(b.material)
      .update(canonicalJson(b.parts))
      .update(b.positions)
      .update(b.indices)
      .update(b.colors)
      .update(b.normals);
  return hash.digest("hex");
}

/** Reproduce the public player generation handoff with only the scheduling
 * of the two transport pools local. A fresh receiver must build from the
 * reopened journal, not stale packets retained during the proposal phase.
 * @param proposal - Admitted Wire request and issued address.
 * @param accept - False for the one-cell road omission control.
 * @returns Comparable evidence, or no result after an atomic refusal. */
async function generate(proposal: ReviewedPlayerRequest, accept: boolean) {
  const root = await selected.genesis(proposal);
  const kit = await siteForLock(root.catalog);
  const journal = new WorldJournal(root);
  const t = new Telemetry("test.estuary", false);
  const span = t.start("test.estuary.execute");
  const trace = t.inject(span);
  const send = transport(t);
  const receive = transport(t);
  let passed = false;
  try {
    const host = await siteGeneration(
      journal,
      (request, stop, observation) =>
        planSite(send.pool, request, t, trace, stop, observation, root.catalog),
      { installation: kit, recordConstraints: true },
    );
    const before = journal.snapshot();
    const v = await host.handle(proposal.command, signal);
    expect(send.sent.length).toBeGreaterThan(0);
    expect(send.detached()).toBe(true);
    if (!accept) {
      if (v.kind !== "Unresolved") throw Error("Expected refusal: " + v.kind);
      expect(v.reason).toBe("RejectedAssignment");
      expect(journal.head()).toEqual(before.head);
      expect(journal.read()).toBe(before.view);
      expect(journal.batches(undefined, 3)).toEqual([]);
      expect(() => journal.captureRootCheckpoint()).toThrow("unresolved command claims");
      passed = true;
      return;
    }
    if (v.kind !== "Committed") throw Error(canonicalJson(v));
    expect(v.outcome.hash).toBe(proposal.hash);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const { request, plan } = await restoreSite(cold, undefined, kit);
    const deck = observeRiverSpans(request, plan)?.get("tarn");
    const fair = plan.placed.find((p) => p.id === "fair"),
      inn = plan.placed.find((p) => p.id === "inn");
    if (!deck || !fair || !inn) throw Error("Missing sales point, lodging or crossing");
    expect(deck.routes).toBe(1);
    expect(fair.style.hue).toBe(46);
    expect(inn.style.hue).toBe(204);
    expect(plan.patches?.find((p) => p.id === "green")?.cells).toHaveLength(11);
    const surface = await materializeSite(
      receive.pool,
      request,
      plan,
      t,
      trace,
      signal,
      "near",
      root.catalog,
    );
    const faces = await readSiteSurfaces(surface, plan, signal);
    if (!faces) throw Error("No physical site");
    // Walk only real adjacent road edges between the two *chosen* entrance
    // stations. The semantic edge must agree with what the returned mesh exposes.
    const start = front(fair);
    const stations = [start, ...route(plan, start, front(inn))];
    expect(stations).toContainEqual(deck.channel);
    const ticks = await excursion(plan, faces, signal, start, 0, ({ move, point, pose }) => {
      const [x, z] = deck.channel;
      let count = 0;
      for (const cell of [...stations.slice(1), ...stations.slice(0, -1).reverse()]) {
        move(point(cell));
        if (cell[0] === x && cell[1] === z) {
          expect(faces.inspect(pose().centre, [0, -1, 0], 3)).toMatchObject({
            part: "bridge-deck",
          });
          count++;
        }
      }
      expect(count).toBe(2);
    });
    expect(ticks).toBeGreaterThan(0);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error(field.detail);
    const read = await openFrontierReader(receive.pool, request, field, t, trace, root.catalog);
    expect(plan.districts).toHaveLength(2);
    const housing: string[] = [];
    for (const plot of plan.districts ?? []) {
      const { item } = plot,
        [x, z] = item.at;
      expect(item.style.hue).toBe(65);
      expect(item.floors).toBe(1);
      const cell: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
      expect(cell[1]).toBeLessThan(0);
      const { geometry } = await read(cell, signal);
      if (!geometry) throw Error("No signed stock transfer");
      expect(geometry.owners.map((o) => o.id)).toEqual([item.id]);
      const model = await readSiteSurfaces(
        geometry,
        { size: frontierSide, cellSize: plan.cellSize, placed: [item] },
        signal,
      );
      if (!model) throw Error("Unusable remote contacts");
      expect(model.contacts.some((c) => c.owner === item.id && c.indices.length > 0)).toBe(true);
      // Use the block's local origin, not the centre of the 23-cell survey.
      const offset = (v: number, b: number) => (v + 0.5 - (b + 0.5) * frontierSide) * plan.cellSize;
      const hit = model.inspect(
        [offset(x, cell[0]), item.y + 24, offset(z, cell[1])],
        [0, -1, 0],
        27,
      );
      expect(hit?.owner).toBe(item.id);
      housing.push(digest(geometry));
    }
    expect(new Set(housing).size).toBe(2);
    expect(receive.detached()).toBe(true);
    passed = true;
    return { proof: canonicalJson([request, plan]), home: digest(surface), housing, ticks };
  } finally {
    send.pool.dispose();
    receive.pool.dispose();
    t.finish(span, passed ? "ok" : "error");
  }
}

/** @param sketch - Untrusted proposal fields; the host owns the grant and seed. */
const form = (sketch: object) => ({ kind: "form", type: "site", values: { sketch } });
const fields = new Map([["sketch", canonicalJson(manual)]]);

it("retains one survey through compact, manual and independent metric Director requests", async () => {
  const a = await offer("auto", form(small));
  const b = await offer("director", { kind: "intent", intent: director });
  expect(a.request.identity.world).not.toBe(b.request.identity.world);
  // Director writes entities before constraints. The form orders members
  // lexically. Arrays, IDs, coordinates and decimal values must still agree.
  expect(decodeStrictJson(a.intent)).toStrictEqual(decodeStrictJson(b.intent));
  expect(decodeStrictJson(a.values?.get("sketch") ?? "")).toStrictEqual(manual);
  expect(b.values).toBeUndefined();
  expect(a.summary?.Connections).toContain("across tarn");
  expect(a.summary?.["Beyond the map"]).toContain("north");
  for (const entry of [a, b]) {
    const suffix = entry.request.identity.world.slice("player:world-".length);
    const authority = await selected.author(seed, suffix, fields);
    expect(authority.hash).toBe(entry.request.hash);
    expect(decodeStrictJson(readableIntent(authority.command))).toStrictEqual(
      decodeStrictJson(entry.intent),
    );
    const recovered = await selected.editFields?.recover(entry.request);
    if (!recovered) throw Error("The field is not recoverable");
    expect((await selected.author(seed, suffix, recovered)).hash).toBe(entry.request.hash);
  }
  const control = await selected.author(seed, "00000000-0000-4000-8000-000000000871", fields);
  const expected = await generate(control, true);
  expect(expected).toBeDefined();
  expect(await generate(a.request, true)).toEqual(expected);
  expect(await generate(b.request, true)).toEqual(expected);
}, 60000);

it("refuses both halves when the last stroke stops one cell short", async () => {
  const missed = await offer(
    "auto",
    form({
      ...small,
      courses: [
        {
          id: "bend",
          layer: "road",
          vertices: [
            [9, 3],
            [11, 3],
            [11, 1],
          ],
        },
      ],
    }),
  );
  expect(decodeStrictJson(missed.values?.get("sketch") ?? "")).toStrictEqual({
    ...manual,
    courses: [
      {
        id: "bend",
        layer: "road",
        vertices: [
          [9, 3],
          [11, 3],
          [11, 1],
        ],
      },
    ],
  });
  await generate(missed.request, false);
  // No generated route is copied back or relabelled as a request. A
  // deliberate single-station extension on an untouched *draft* must
  // yield exactly the successful manual control above.
  const root = await selected.genesis(missed.request);
  const vocabulary = sketchVocabulary(await siteForLock(root.catalog));
  const sketch = readSiteSketch(missed.values?.get("sketch") ?? "", vocabulary);
  const { tips, marks } = roadEnds(sketch, createMapReview()(sketch));
  expect(marks).toEqual([]);
  expect(tips).toHaveLength(1);
  const change = tips[0]?.extend;
  if (!change) throw Error("Missing explicit edge edit");
  expect(change(sketch)).toStrictEqual(manual);
}, 30000);
