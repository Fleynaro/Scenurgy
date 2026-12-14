import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { solveSite, type SiteObservation, type SiteRequest } from "@scenurgy/settlement-pack";
import {
  executeSiteOperation,
  populateDistricts,
  SignedPlanTrace,
} from "@scenurgy/settlement-pack/frontier";
import { installedSite, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { siteReply } from "../../../apps/client/compute/site/packet";
import { connectorGoal } from "../settlement/connector-goal";
import { coldSpring } from "../settlement/tributary-fixture";
import { signedJob } from "../settlement/tributary-worker";
import { connectorTransfer } from "./connector-transfer";

/** Keep the old call order as a test oracle only. Compare every charged probe,
 * optional recipe field and refusal detail, not just a successful layout.
 * @param kit - Installed public readers. @param request - Bounded local obligations.
 * @param observation - Host-owned retained terrain and exclusion cells.
 * @param trace - Optional real proposal diagnostics; the historical oracle ignores it.
 * @returns The result delivered from the actual worker operation. */
async function compare(
  kit: SiteInstallation,
  request: SiteRequest,
  observation?: SiteObservation,
  trace?: SignedPlanTrace,
) {
  const signal = new AbortController().signal;
  const body = {
    op: "plan",
    catalog: kit.metadata.lock,
    request,
    ...(observation && { observation }),
  };
  const before = canonicalJson(body);
  const local = solveSite(request, {
    stock: kit.stock,
    signal,
    ...(observation && { observation }),
  });
  const prior = populateDistricts(request, local, kit, { signal, retained: !!observation });
  const direct = await executeSiteOperation(kit, request, signal, observation, trace);
  const received = siteReply(await signedJob(kit, body), request, kit, body.catalog);
  expect(canonicalJson(direct)).toBe(canonicalJson(prior));
  expect(canonicalJson(received)).toBe(canonicalJson(prior));
  expect(canonicalJson(body)).toBe(before);
  return received;
}

it("preserves plain stock, retained cells and both stages' distinct refusals", async () => {
  const kit = await installedSite();
  const { sketch, seed } = connectorGoal();
  const { frontages, ...survey } = sketch;
  const request = { ...survey, seed };
  const fresh = await compare(kit, request);
  if (fresh.kind !== "Witness") throw Error(fresh.detail);
  expect(fresh.plan.districts).toBeUndefined();
  const observation = { plan: fresh.plan, blocked: [83] };
  const retained = await compare(kit, request, observation);
  if (retained.kind !== "Witness") throw Error(retained.detail);
  expect(retained.plan.tiles).toEqual(fresh.plan.tiles);
  expect(await compare(kit, { ...request, seed: seed + 1 }, observation)).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
    detail: "Retained survey differs from the requested field",
  });
  expect(await compare(kit, { ...request, frontages })).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
    detail: "No signed growth grant for this installation",
  });
});

it("keeps the signed dependency on a separately installed worker's cold road recipe", async () => {
  const { request, plan, kit } = await connectorTransfer(true);
  const trace = new SignedPlanTrace();
  const actual = await compare(kit, request, undefined, trace);
  if (actual.kind !== "Witness") throw Error(actual.detail);
  expect(actual.plan).toEqual(plan);
  expect(actual.plan.avenue?.cells.length).toBeGreaterThan(1);
  expect(trace.attributes()["scenurgy.site.signed.route_alternative"]).toBeGreaterThan(0);
});

it("also applies a required extension without frontage paint on the fallback World path", async () => {
  const { request, plan, kit } = await coldSpring(false);
  expect(request.frontages).toBeUndefined();
  const actual = await compare(kit, request);
  if (actual.kind !== "Witness") throw Error(actual.detail);
  expect(actual.plan).toEqual(plan);
  expect(actual.plan.tributary?.cells.length).toBeGreaterThan(1);
});

it("retires a cancelled delivery before returning any local witness", async () => {
  const kit = await installedSite();
  const { sketch, seed } = connectorGoal();
  const stop = new AbortController();
  const reason = Error("Retired survey");
  const trace = new SignedPlanTrace();
  const run = () => executeSiteOperation(kit, { ...sketch, seed }, stop.signal, undefined, trace);
  const active = run();
  stop.abort(reason);
  await expect(active).rejects.toBe(reason);
  await expect(run()).rejects.toBe(reason);
  expect(trace.attributes()).toEqual({});
});
