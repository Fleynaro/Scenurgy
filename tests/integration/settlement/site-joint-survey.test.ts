import { expect, it } from "vitest";
import { GenerationGateway, canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  cavernSitePack,
  districtSitePack,
  installSiteProviders,
  siteAuthority,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { installUpland, issueSurvey, upland } from "./joint-survey";

it("distinguishes an old district with independent bridges from route and signed-street grants", async () => {
  const previous = await installSiteProviders([
    siteBuildings,
    siteVehicles,
    cavernSitePack,
    districtSitePack,
  ]);
  expect(previous.metadata.lock).toBe(
    "abaeac005418eba2f603f21d04d2822d0684685f36caebd068ae0dba1f1fd840",
  );
  const current = await installUpland();
  const { root } = await issueSurvey(previous, upland);
  const old = new GenerationGateway(previous.metadata, siteAuthority(root, previous));
  const nested = { ...upland, frontages: [] };
  const independent = {
    ...nested,
    links: [{ kind: "connect" as const, from: "host", to: "hollow", distance: 1 }],
  };
  await old.admit(canonicalJson(siteDraft(root, independent)));
  // Rewriting just the address onto an older authority is not an upgrade.
  for (const proposal of [nested, { ...independent, frontages: upland.frontages ?? [] }]) {
    await expect(old.admit(canonicalJson(siteDraft(root, proposal)))).rejects.toThrow();
  }
  const next = { ...root, catalog: current.metadata.lock };
  const gate = new GenerationGateway(current.metadata, siteAuthority(next, current));
  await gate.admit(canonicalJson(siteDraft(next, upland)));
});

it("commits neither region when the named crossing, a bank assignment, the outbound road or lot space is impossible", async () => {
  const kit = await installUpland();
  const street = upland.frontages?.[0];
  if (!street) throw Error("No signed block to perturb");
  // Keep the same signed authority and population topology. A small control
  // strips the expensive cover and solver alternatives from each refusal.
  const control: SiteSketch = {
    ...upland,
    size: 17,
    vegetation: 0,
    samples: [],
    items: [
      { id: "host", form: "trade", amount: [2, 2], include: ["annex"] },
      { id: "annex", form: "trade" },
      { id: "hollow", form: "trade" },
    ],
    zones: [
      {
        id: "range",
        vertices: [
          [2, 2],
          [15, 3],
          [15, 14],
          [1, 15],
        ],
      },
    ],
    features: [{ id: "glen", kind: "river", crossing: true, zones: ["range"] }],
  };
  const valid = await issueSurvey(kit, control);
  expect(
    (await valid.host.handle(canonicalJson(valid.draft), new AbortController().signal)).kind,
  ).toBe("Committed");
  const proposals: SiteSketch[] = [
    // Two cells cannot contain a stream station and both dry landings.
    {
      ...control,
      zones: [
        ...(control.zones ?? []),
        {
          id: "neck",
          vertices: [
            [12, 10],
            [14, 10],
            [14, 11],
            [12, 11],
          ],
        },
      ],
      features: [{ id: "glen", kind: "river", crossing: true, zones: ["range", "neck"] }],
    },
    // Annex belongs to host. Asking each host to be across the same water
    // from annex forces that named member to be on both banks at once.
    {
      ...control,
      links: [
        ...control.links,
        { kind: "connect", from: "host", to: "annex", distance: 1, via: "glen" },
      ],
    },
    { ...control, courses: [] },
    { ...control, frontages: [{ ...street, min: [-4, 10], end: [-2, 15] }] },
  ];
  // Exhausting bounded search is not an impossibility proof. The promise
  // under test is that a refusal never commits just the successful half.
  for (const proposal of proposals) {
    const { root, journal, draft, host } = await issueSurvey(kit, proposal);
    const outcome = await host.handle(canonicalJson(draft), new AbortController().signal);
    expect(outcome.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
    expect(journal.head().catalog).toBe(root.catalog);
    expect(journal.read().asset(parseDurableId("site:annex", ""))).toBeUndefined();
  }
}, 30000);
