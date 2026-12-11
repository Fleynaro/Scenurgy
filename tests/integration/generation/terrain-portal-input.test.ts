import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import {
  installedTerrainPortals,
  terrainPortalDraft,
  terrainPortalInputAuthority,
} from "@scenurgy/world-host/terrain-portals/input";
import { expect, it, vi } from "vitest";

// These are *tripwires*, not stubs: a regression that evaluates a writing or solving entry
// merely to look up this catalog must fail before the assertions. Type-only imports are fine.
vi.mock("@scenurgy/world", () => {
  throw Error("Portal input imported the World writer");
});
vi.mock("@scenurgy/generation", () => {
  throw Error("Portal input imported the coordinator");
});
vi.mock("@scenurgy/solver", () => {
  throw Error("Portal input imported the solver");
});

it("previews typed or raw portal input at the host address without loading any execution runtime", async () => {
  const { metadata, catalog } = await installedTerrainPortals();
  // An authoritative address alone suffices here; even a dummy journal would mask a boundary bug.
  const address = {
    world: parseDurableId("input:world", ""),
    timeline: parseDurableId("input:root", ""),
    seed: parseWorldSeed(9),
    catalog,
  };
  const draft = terrainPortalDraft(
    address,
    { from: [2, 9.5], to: [10, 9.5], widthM: 3, headroomM: 3 },
    "input:plan",
  );
  const gate = new GenerationGateway(metadata, terrainPortalInputAuthority(address));
  const reviewed = await gate.admit(canonicalJson(draft));
  expect(reviewed.kind).toBe("Admitted");
  expect(await gate.admit(draft)).toEqual(reviewed);
  // Input is data, not a grant: a caller cannot switch Worlds by editing a reviewed JSON field.
  await expect(gate.admit({ ...draft, world: "input:other" })).rejects.toThrow();
});
