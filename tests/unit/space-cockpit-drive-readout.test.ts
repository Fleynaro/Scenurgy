import { expect, it } from "vitest";
import { fittedEngineStates } from "../../apps/client/games/space/instruments/drive-readout";
import { buildFlight } from "../../asset-packs/star-wars/spacecraft/flight";

it("reports two actual A-wing main engines rather than six luminous exhaust samples", async () => {
  const actual = await buildFlight("a-wing", { lod: "near", geometry: "eco" });
  const read = (mask: number) =>
    fittedEngineStates(actual.profile.engineLayout, actual.exhausts, mask, false);
  expect(actual.exhausts).toHaveLength(6);
  expect(read(0)?.total).toBe(2);
  expect(read(0)?.online).toBe(2);
  const port = actual.exhausts.findIndex((o) => o.owner === "port.light"),
    aux = actual.exhausts.findIndex((o) => o.owner === "port.upper.lamp");
  expect(port).toBeGreaterThanOrEqual(0);
  expect(aux).toBeGreaterThanOrEqual(0);
  expect(read(1 << aux)?.online).toBe(2);
  expect(read(1 << port)?.units).toEqual([
    { id: "port", state: "offline" },
    { id: "starboard", state: "running" },
  ]);
}, 20000);
it("a multi-sample aperture can degrade without extinguishing the entire pod; unavailable bindings stay unknown", () => {
  const layout = [
    { id: "A", outlets: ["one"] },
    { id: "B", outlets: ["two"] },
    { id: "C", outlets: ["three"] },
  ];
  const sample = ["one", "two", "two", "three", "marker"].map((owner) => ({ owner }));
  const result = fittedEngineStates(layout, sample, 3, false);
  expect(result).toEqual({
    online: 2,
    total: 3,
    units: [
      { id: "A", state: "offline" },
      { id: "B", state: "partial" },
      { id: "C", state: "running" },
    ],
  });
  expect(fittedEngineStates(layout, sample, 0, true)?.online).toBe(0);
  expect(fittedEngineStates(layout, sample.slice(0, 3), 0, false)).toBeUndefined();
  expect(fittedEngineStates(undefined, sample, 0, false)).toBeUndefined();
  expect(
    fittedEngineStates([layout[0]!, { id: "other", outlets: ["one"] }], sample, 0, false),
  ).toBeUndefined();
});
