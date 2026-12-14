import { expect, it } from "vitest";
import {
  indexInteractionList,
  interactionDial,
  interactionPage,
  interactionPageSize,
  visibleInteractionUpdates,
} from "../../apps/client/player/interaction-list";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";

it("finds all exact occurrences in a 4096-control manifest with a bounded mounted page", () => {
  const controls: MechanismControl[] = Array.from({ length: 4096 }, (_, i) => ({
    id: "open",
    path: ["stack", "deck" + String(i), "gate"],
    label: "Bulkhead",
    initial: 0,
    durationTicks: 60,
    outputs: [],
  }));
  const search = indexInteractionList(controls);
  const pages = Math.ceil(controls.length / interactionPageSize);
  expect(pages).toBe(512);
  expect(interactionPage(search(""), pages - 1).rows).toHaveLength(interactionPageSize);
  const matches = search(" BULKHEAD  deck4095 ");
  expect(matches).toHaveLength(1);
  expect(matches[0]?.control).toBe(controls[4095]);
  expect(matches[0]?.key).toBe('["stack","deck4095","gate","open"]');
  expect(search("not found")).toHaveLength(0);
});

it("labels controls sharing an occurrence without merging their command addresses", () => {
  const open: MechanismControl = {
    id: "open",
    path: ["module", "gate"],
    label: "Bulkhead",
    initial: 0,
    durationTicks: 60,
    outputs: [],
  };
  const search = indexInteractionList([open, { ...open, id: "lock", label: "Latch" }]);
  expect(search("").map((row) => row.label)).toEqual([
    "module / gate · open",
    "module / gate · lock",
  ]);
  expect(search("lock")[0]?.key).toBe('["module","gate","lock"]');
});

it("samples only moving visible rows between revisions and forgets rows removed by paging", () => {
  const rows = [
    { id: "parked", moving: false },
    { id: "moving", moving: true },
    { id: "new", moving: true },
  ];
  const calls: string[] = [];
  const view = visibleInteractionUpdates<(typeof rows)[number]>((row) => {
    calls.push(row.id);
    return row.moving;
  });
  const [parked, moving, next] = rows;
  if (!parked || !moving || !next) throw Error("Missing test rows");
  view.replace([parked, moving]);
  view.animate();
  expect(calls.splice(0)).toEqual(["parked", "moving", "moving"]);
  moving.moving = false;
  view.animate();
  view.animate();
  expect(calls.splice(0)).toEqual(["moving"]);
  parked.moving = true;
  view.refreshAll();
  view.animate();
  expect(calls.splice(0)).toEqual(["parked", "moving", "parked"]);
  view.replace([next]);
  view.animate();
  expect(calls.splice(0)).toEqual(["new", "new"]);
  view.replace([]);
  view.animate();
  expect(calls).toEqual([]);
});

it("uses signed marks as shortcuts without turning them into exclusive physical stops", () => {
  const control: MechanismControl = {
    id: "swing",
    label: "Hinge",
    initial: 0.5,
    durationTicks: 60,
    outputs: [],
  };
  const presentation = () => ({
    min: -95,
    max: 95,
    step: 1,
    unit: "°",
    targets: [
      { label: "In", target: 0 },
      { label: "Shut", target: 0.5 },
      { label: "Out", target: 1 },
    ],
  });
  const dial = interactionDial(control, presentation);
  expect(dial.reading(0.5)).toBe("0°");
  expect(dial.shortcuts.map(({ label }) => label)).toEqual(["In", "Shut", "Out"]);
  for (let degree = -95; degree <= 95; degree++) {
    const target = dial.fraction(degree);
    expect(dial.position(target)).toBe(String(degree));
    expect(dial.reading(target)).toBe(String(degree) + "°");
  }
  expect(interactionDial(control).reading(0.5)).toBe("50%");
  const indexed = [
    { id: "first", label: "First", value: 0 },
    { id: "last", label: "Last", value: 1 },
  ];
  expect(interactionDial({ ...control, initial: 0, stops: indexed }, presentation).shortcuts).toBe(
    indexed,
  );
  expect(() => interactionDial(control, () => ({ ...presentation(), step: 0 }))).toThrow();
  expect(() =>
    interactionDial(control, () => ({ ...presentation(), targets: [{ label: "Bad", target: 2 }] })),
  ).toThrow();
});
