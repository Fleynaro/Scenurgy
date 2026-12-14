import { expect, it } from "vitest";
import {
  installSiteProviders,
  foothillSitePack,
  tributarySitePack,
} from "@scenurgy/settlement-pack/specialists";
import {
  issuedSpringField,
  openSpringSource,
} from "../../../apps/client/compute/site/spring-source";
import { connectorLinks } from "../assets/connector-transfer";
import { openTrade } from "./spring-trade-world";
import { springGrant, tradeKit } from "./spring-trade";

it("keeps the issued survey across delayed reads but never borrows an equal World or receiver", async () => {
  const life = new AbortController();
  const { request, plan, field, receiver, root, cold, saved } = await openTrade(true, life.signal);
  const { catalog } = root;
  const peer = await tradeKit(springGrant(true), true);
  expect(peer).not.toBe(receiver);
  expect(peer.metadata.lock).toBe(catalog);
  const first = openSpringSource(receiver, catalog, life.signal);
  const sibling = openSpringSource(receiver, catalog, life.signal);
  if (!first || !sibling) throw Error("Missing real signed readers");
  try {
    const input = structuredClone({ request, plan });
    const a = first.project(input.request, input.plan);
    const b = sibling.project(request, plan);
    const read = () => issuedSpringField(receiver, catalog, a.request, a.plan);
    const active = read();
    if (!active) throw Error("Missing signed projection");
    expect(active.plan).toBe(a.plan);
    expect(a).toEqual(input);
    expect(a).toEqual(b);
    expect(first.receiver).toBe(receiver);
    expect(active).not.toBe(field);
    expect(active.plan).not.toBe(input.plan);
    expect(a.request).not.toBe(input.request);
    expect(Object.isFrozen(a.request)).toBe(true);
    expect(Object.isFrozen(active.plan.tiles)).toBe(true);
    expect(Object.isFrozen(input.plan)).toBe(false);
    expect(Object.isFrozen(input.request)).toBe(false);
    // A delayed caller mutating its own previously admitted copy is
    // neither an instruction to rebuild nor a way to alter this issue.
    Object.assign(input.plan, { size: 1 });
    Object.assign(input.request, { cellSize: 1 });
    await Promise.resolve();
    expect(read()).toBe(active);
    expect(active.plan).toEqual(plan);
    expect(a.request).toEqual(request);
    expect(active.sample(-15, 12)).toEqual(field.sample(-15, 12));
    expect(() => first.project(request, plan)).toThrow("Unavailable spring source");
    for (const [recipient, pin, req, candidate] of [
      [peer, catalog, a.request, a.plan],
      [receiver, "0".repeat(64), a.request, a.plan],
      [receiver, catalog, a.request, b.plan],
      [receiver, catalog, b.request, a.plan],
      [receiver, catalog, a.request, plan],
      [receiver, catalog, request, a.plan],
      [receiver, catalog, a.request, structuredClone(a.plan)],
      [receiver, catalog, structuredClone(a.request), a.plan],
    ] as const)
      expect(() => issuedSpringField(recipient, pin, req, candidate)).toThrow("Foreign or retired");
    expect(read()).toBe(active);
    first.dispose();
    first.dispose();
    expect(first.current()).toBe(false);
    expect(() => first.receiver).toThrow("Retired");
    expect(read).toThrow("Foreign or retired");
    const next = () => issuedSpringField(receiver, catalog, b.request, b.plan);
    expect(next()?.plan).toBe(b.plan);
    life.abort();
    expect(next).toThrow("Foreign or retired");
    expect(sibling.current()).toBe(false);
    expect(() => openSpringSource(receiver, catalog, life.signal)).toThrow();
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  } finally {
    first.dispose();
    sibling.dispose();
    life.abort();
  }
}, 30000);

it("cannot bless a damaged source, issue twice after rejection or quietly switch installation", async () => {
  const life = new AbortController();
  const { request, plan, receiver, run, root } = await openTrade(true, life.signal);
  const { catalog } = root;
  const ordinary = await installSiteProviders([foothillSitePack]);
  const mixed = await installSiteProviders([
    ...connectorLinks,
    foothillSitePack,
    tributarySitePack(springGrant(true)),
  ]);
  const first = openSpringSource(receiver, catalog, life.signal);
  if (!first) throw Error("Expected actual signed reader");
  try {
    expect(openSpringSource(ordinary, ordinary.metadata.lock, life.signal)).toBeUndefined();
    expect(() => issuedSpringField(ordinary, ordinary.metadata.lock, request, plan)).toThrow(
      "Foreign or retired",
    );
    const { tributary, ...prior } = plan;
    expect(tributary).toEqual(run);
    expect(issuedSpringField(ordinary, ordinary.metadata.lock, request, prior)).toBeUndefined();
    expect(() => openSpringSource({ ...receiver }, catalog, life.signal)).toThrow("Unlinked");
    expect(() => openSpringSource(receiver, ordinary.metadata.lock, life.signal)).toThrow(
      "Unlinked",
    );
    expect(() => openSpringSource(mixed, mixed.metadata.lock, life.signal)).toThrow("Unlinked");
    const broken = { ...plan, tributary: { ...run, cells: run.cells.slice(1) } };
    expect(() => first.project(request, broken)).toThrow("Invalid signed spring");
    expect(first.current()).toBe(false);
    expect(() => first.project(request, plan)).toThrow("Unavailable");
    expect(() => issuedSpringField(receiver, catalog, request, broken)).toThrow(
      "Foreign or retired",
    );
  } finally {
    first.dispose();
    life.abort();
  }
}, 30000);
