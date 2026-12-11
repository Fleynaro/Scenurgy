import { expect, it } from "vitest";
import { canonicalHash, parseLocalId } from "@scenurgy/contracts";
import {
  floorGoals,
  floorRules,
  historicalPolicy,
  floorPolicy,
  layoutSymbols,
  goalSymbols,
} from "@scenurgy/interior-pack";
import {
  accessPrograms,
  accessGoals,
  accessPolicySymbols,
  accessGoalSymbols,
  siteRules,
  siteSymbols,
  frontageDeclarations,
  frontagePrograms,
  frontagePolicySymbols,
} from "@scenurgy/settlement-pack";
const id = (x: string) => parseLocalId(x, "");
// Captured before migration from the published program and symbol tuples. Descriptive
// inspector text is deliberately absent, while manifest labels remain digest-covered.
const bundles = {
  floor: [floorGoals, floorRules(floorPolicy.seating), floorPolicy, goalSymbols],
  legacy: [floorRules(historicalPolicy.member), historicalPolicy, layoutSymbols],
  access: [
    accessGoals,
    accessPrograms(id("owner")),
    accessPrograms(id("passage")),
    accessPolicySymbols,
    accessGoalSymbols,
  ],
  site: [siteRules, siteSymbols],
  frontage: [
    frontageDeclarations,
    frontagePrograms({ parcel: id("parcel"), building: id("building") }),
    frontagePolicySymbols(["site:setting"]),
  ],
};
it("preserves exact shipped rule artifacts including older editions and a colliding lexical name", async () => {
  const entries = await Promise.all(
    Object.entries(bundles).map(async ([key, value]) => [key, await canonicalHash(value)]),
  );
  expect(Object.fromEntries(entries)).toEqual({
    floor: "de18138c58a56ef00663fed048362db9cc38a1d8a73c92216e7e4f71b91a3e1a",
    legacy: "f001d827ab8b360ebbff21693e4995e408e18c2232fe1ff959785e4eeea66da9",
    access: "ce75f95bb33b46d05c58aecf763b4cd909c6f2cb737d1231fe354da05bf54e95",
    site: "e8d5c7a199077bbefdcdad9781ace8567412732d170b06bc8def3e90e3c5c864",
    frontage: "06d114d79150cfaa005d08ebd9922098f2d3086157b34bd8298e5d021d738f7b",
  });
});
