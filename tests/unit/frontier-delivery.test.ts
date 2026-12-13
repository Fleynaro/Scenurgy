import { expect, it } from "vitest";
import { siteFrontierVersion } from "@scenurgy/settlement-pack/frontier";
import { deliverSignedPages } from "../../apps/client/compute/site/frontier-delivery";
import { payload } from "../../apps/client/compute/site/packet";

const cells = [
  [2, -3],
  [-4, 5],
  [-2147483647, 2147483647],
] as const;
const command = {
  op: "frontier.group",
  version: siteFrontierVersion,
  source: "d".repeat(64),
  catalog: "e".repeat(64),
  cells,
};
const signal = new AbortController().signal;
it("admits only compact distinct signed addresses with no replacement authority", () => {
  expect(payload(command)).toEqual({
    op: "frontier.group",
    version: siteFrontierVersion,
    source: command.source,
    cells,
  });
  for (const patch of [
    { cells: [] },
    { cells: [cells[0]] },
    { cells: [cells[1], cells[1]] },
    { cells: [...cells, [2, 1]] },
    { cells: [cells[0], [0.5, 1]] },
    { cells: [cells[0], [2147483648, 0]] },
    { cells: [cells[0], null] },
    { version: "frontier:other" },
    { source: "f".repeat(63) },
    { plan: {} },
    { request: {} },
    { cell: [0, 2] },
  ])
    expect(() => payload({ ...command, ...patch })).toThrow();
});
it("does not silently retry a malformed group or expose its apparently valid first page", async () => {
  let singles = 0;
  const read = deliverSignedPages(
    (cell) => {
      singles++;
      return Promise.resolve({ cell });
    },
    () => true,
    (addresses) => Promise.resolve(addresses.slice(0, 1).map((cell) => ({ cell }))),
    4096,
  );
  const result = await Promise.allSettled(cells.map((cell) => read(cell, signal)));
  expect(result.map((r) => r.status)).toEqual(["rejected", "rejected", "rejected"]);
  expect(singles).toBe(0);
  await expect(read(cells[0], signal)).resolves.toEqual({ cell: cells[0] });
  expect(singles).toBe(1);
});
it("does not reopen a cancelled sibling after a split or send cancelled queued addresses", async () => {
  let groups = 0,
    singles = 0;
  const pending = new AbortController(),
    discard = new AbortController();
  const read = deliverSignedPages(
    (cell) => {
      singles++;
      return Promise.resolve({ cell });
    },
    () => true,
    (addresses) => {
      expect(addresses).toEqual([cells[1], cells[2]]);
      groups++;
      pending.abort();
      return Promise.resolve("split");
    },
    4096,
  );
  const receipt = Promise.allSettled([
    read(cells[0], discard.signal),
    read(cells[1], pending.signal),
    read(cells[2], signal),
  ]);
  discard.abort();
  const answers = await receipt;
  expect(answers.map((r) => r.status)).toEqual(["rejected", "rejected", "fulfilled"]);
  expect(answers[2]).toMatchObject({ value: { cell: cells[2] } });
  expect(groups).toBe(1);
  expect(singles).toBe(1);
});
