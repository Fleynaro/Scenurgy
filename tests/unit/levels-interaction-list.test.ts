import { expect, it } from "vitest";
import {
  indexInteractionList,
  interactionPage,
  interactionPageSize,
  visibleInteractionUpdates,
} from "../../apps/client/player/capabilities/levels/interaction-list";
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
