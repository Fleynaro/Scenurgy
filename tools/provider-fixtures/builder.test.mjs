// Test the selectors and the verifier itself without invoking a renderer, downloading packs, or
// replacing the actual geometry cases. The real child process is exercised by npm run test:builder.
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { builderCases, caseId, selectBuilderCases } from "./catalog.ts";
import { readBuilderVerdicts } from "./builder.ts";

const [chair] = builderCases;
const root = process.cwd();
const row = { fullName: chair.title, status: "passed", failureMessages: [] };
const name = resolve(root, chair.file);
const read = (assertions, file = name, status = "passed", success = true) =>
  readBuilderVerdicts(root, [chair], {
    success,
    testResults: [{ name: file, status, assertionResults: assertions }],
  });

test("qualified case IDs and provider-local names select exactly the same existing oracle", () => {
  assert.deepEqual(
    selectBuilderCases(["--case", "table/trestle-walnut"]),
    selectBuilderCases(["--provider", "table", "--case", "trestle-walnut"]),
  );
  const list = selectBuilderCases(["--list", "--provider", "chair"]);
  assert.equal(list.kind, "list");
  assert.equal(list.cases.length, 3);
  const arclight = selectBuilderCases(["--list", "--provider", "arclight"]);
  assert.equal(arclight.kind, "list");
  assert.deepEqual(arclight.cases.map(caseId), [
    "arclight/flight-bay",
    "arclight/hull-matrix",
    "arclight/controls",
    "arclight/admission",
  ]);
  const venator = selectBuilderCases(["--list", "--provider", "venator"]);
  assert.equal(venator.kind, "list");
  assert.deepEqual(venator.cases.map(caseId), [
    "venator/silhouette",
    "venator/hangar",
    "venator/construction",
    "venator/variations",
  ]);
  const hand = selectBuilderCases(["--list", "--provider", "invisible-hand"]);
  assert.equal(hand.kind, "list");
  assert.deepEqual(hand.cases.map(caseId), [
    "invisible-hand/silhouette",
    "invisible-hand/hangar",
    "invisible-hand/construction",
    "invisible-hand/variations",
  ]);
  const falcon = selectBuilderCases(["--list", "--provider", "millennium-falcon"]);
  assert.equal(falcon.kind, "list");
  assert.deepEqual(falcon.cases.map(caseId), [
    "millennium-falcon/silhouette",
    "millennium-falcon/machinery",
    "millennium-falcon/construction",
    "millennium-falcon/variations",
  ]);
  const station = selectBuilderCases(["--list", "--provider", "death-star"]);
  assert.equal(station.kind, "list");
  assert.deepEqual(station.cases.map(caseId), [
    "death-star/scale",
    "death-star/construction",
    "death-star/dish",
    "death-star/admission",
    "death-star/replay",
  ]);
  const laat = selectBuilderCases(["--list", "--provider", "laat"]);
  assert.equal(laat.kind, "list");
  assert.deepEqual(laat.cases.map(caseId), [
    "laat/silhouette",
    "laat/troop-bay",
    "laat/matrix-crimson",
    "laat/matrix-cobalt",
    "laat/matrix-ochre",
    "laat/matrix-graphite",
    "laat/controls",
    "laat/admission",
  ]);
  const frigate = selectBuilderCases(["--list", "--provider", "munificent"]);
  assert.equal(frigate.kind, "list");
  assert.deepEqual(frigate.cases.map(caseId), [
    "munificent/silhouette",
    "munificent/machinery",
    "munificent/construction",
    "munificent/variations",
  ]);
  // Two designs share the machinery case name. Never run the first one by accident.
  assert.equal(selectBuilderCases(["--case", "machinery"]).kind, "invalid");
  assert.deepEqual(selectBuilderCases(["--case", "munificent/machinery"]), {
    kind: "run",
    cases: [frigate.cases[1]],
  });
  const imperial = selectBuilderCases(["--list", "--provider", "star-destroyer"]);
  assert.equal(imperial.kind, "list");
  assert.deepEqual(imperial.cases.map(caseId), [
    "star-destroyer/hull",
    "star-destroyer/hangar",
    "star-destroyer/bridge",
    "star-destroyer/replay",
    "star-destroyer/admission",
  ]);
  // The Venator and Imperial class both have hangars with different geometry.
  // Selecting a ship must resolve exactly its own executable probe.
  assert.deepEqual(
    selectBuilderCases(["--case", "star-destroyer/hangar"]),
    selectBuilderCases(["--provider", "star-destroyer", "--case", "hangar"]),
  );
  const cars = selectBuilderCases(["--list", "--provider", "modern-car"]);
  assert.equal(cars.kind, "list");
  assert.deepEqual(cars.cases.map(caseId), [
    "modern-car/catalog",
    "modern-car/contacts",
    "modern-car/replay",
    "modern-car/admission",
    "modern-car/showroom-even",
    "modern-car/matrix-17-even",
    "modern-car/matrix-79-even",
    "modern-car/matrix-193-even",
    "modern-car/matrix-421-even",
    "modern-car/showroom-odd",
    "modern-car/matrix-17-odd",
    "modern-car/matrix-79-odd",
    "modern-car/matrix-193-odd",
    "modern-car/matrix-421-odd",
    "modern-car/windows",
    "modern-car/wheels",
    "modern-car/rims",
  ]);
  // One provider can use independent test files for the shell and running gear.
  assert.deepEqual(selectBuilderCases(["--case", "modern-car/windows"]), {
    kind: "run",
    cases: [cars.cases[14]],
  });
  const aircraft = selectBuilderCases(["--list", "--provider", "civil-aircraft"]);
  assert.equal(aircraft.kind, "list");
  assert.deepEqual(aircraft.cases.map(caseId), [
    "civil-aircraft/replay",
    "civil-aircraft/optics",
    "civil-aircraft/entry",
    "civil-aircraft/admission",
  ]);
  const trains = selectBuilderCases(["--list", "--provider", "modular-train"]);
  assert.equal(trains.kind, "list");
  assert.deepEqual(trains.cases.map(caseId), [
    "modular-train/contacts",
    "modular-train/residency",
    "modular-train/families",
    "modular-train/endpoints",
    "modular-train/glazing",
    "modular-train/fleet",
  ]);
  const trucks = selectBuilderCases(["--list", "--provider", "modular-truck"]);
  assert.equal(trucks.kind, "list");
  assert.deepEqual(trucks.cases.map(caseId), [
    "modular-truck/mounts",
    "modular-truck/train",
    "modular-truck/crew",
    "modular-truck/optics",
  ]);
  const excess = Array.from({ length: 129 }, (_, i) => ({
    ...chair,
    title: "Fixture " + i,
    name: "check-" + i,
  }));
  assert.equal(selectBuilderCases([], excess).kind, "invalid");
  const house = selectBuilderCases(["--list", "--provider", "house"]);
  assert.equal(house.kind, "list");
  assert.deepEqual(house.cases.map(caseId), ["house/openings"]);
  assert.deepEqual(selectBuilderCases(["--case", "house/openings"]), {
    kind: "run",
    cases: house.cases,
  });
  const apartment = selectBuilderCases(["--list", "--provider", "apartment"]);
  assert.equal(apartment.kind, "list");
  assert.deepEqual(apartment.cases.map(caseId), ["apartment/openings"]);
  // A bare opening selector now has two independent residential geometries.
  assert.equal(selectBuilderCases(["--case", "openings"]).kind, "invalid");
  assert.deepEqual(selectBuilderCases(["--case", "apartment/openings"]), {
    kind: "run",
    cases: apartment.cases,
  });
  assert.equal(new Set(builderCases.map(caseId)).size, builderCases.length);
});

test("rejects unsupported or empty selections and duplicate sources rather than silently running everything", () => {
  for (const args of [
    ["--case", "missing"],
    ["--case", "hangar"],
    ["--provider", "venator", "--case", "star-destroyer/hangar"],
    ["--provider", "table", "--case", chair.name],
    ["--provider", "*"],
    ["--case", "../spec.ts"],
    ["--case"],
    ["--list", "--list"],
    ["--update-snapshots"],
  ]) {
    assert.equal(selectBuilderCases(args).kind, "invalid", String(args));
  }
  assert.equal(selectBuilderCases([], []).kind, "invalid");
  assert.equal(selectBuilderCases([], [chair, chair]).kind, "invalid");
  // Two display IDs that both map to the same test must not produce two independent passes.
  assert.equal(selectBuilderCases([], [chair, { ...chair, name: "alias" }]).kind, "invalid");
});

test("counts the exact executed title once, and no similarly named or skipped test", () => {
  assert.equal(read([row, { fullName: "filtered sibling", status: "skipped" }]).passed, true);
  for (const assertions of [
    [],
    [{ ...row, fullName: row.fullName + " renamed" }],
    [row, row],
    [{ ...row, status: "pending" }],
    [row, { ...row, fullName: "unexpected executed sibling" }],
  ]) {
    assert.equal(read(assertions).passed, false);
  }
  assert.equal(read([row], resolve(root, "other.test.ts")).passed, false);
  assert.equal(read([row], name, "failed").passed, false);
  assert.equal(read([row], name, "passed", false).passed, false);
  assert.equal(
    readBuilderVerdicts(root, [chair], { success: true, testResults: [] }).cases[0]?.status,
    "not-run",
  );
});

test("preserves a failed independent oracle diagnostic and refuses malformed output", () => {
  const failure = read([
    { ...row, status: "failed", failureMessages: ["leg misses actual floor"] },
  ]);
  assert.equal(failure.passed, false);
  assert.equal(failure.cases[0]?.status, "failed");
  assert.equal(failure.cases[0]?.diagnostic, "leg misses actual floor");
  for (const malformed of [
    null,
    {},
    { success: true, testResults: [{ name, assertionResults: null }] },
  ])
    assert.equal(readBuilderVerdicts(root, [chair], malformed).passed, false);
});
