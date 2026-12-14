import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { summarize } from "./report.mjs";

const round = (n) => Math.round(n * 10) / 10;

/** @param run A single recorded browser flight.
 * @returns Timing from one valid two-handoff run and its comparable route key. */
export function measurement(run) {
  if (run.mode !== "buffered" || run.errors?.length || !run.pngSha256 || !run.copied)
    throw Error("Expected a complete, error-free Buffered capture with a copied frame");
  const { rows, copied, before } = run;
  const report = summarize(rows);
  const firstTwo = report.handoffs.filter((row) => row.total !== null).slice(0, 2);
  if (
    firstTwo.length !== 2 ||
    firstTwo.some(({ eye, triangles }) => !eye || !Number.isFinite(triangles)) ||
    firstTwo[1].epoch !== copied.epoch ||
    firstTwo[1].eye !== copied.eye
  )
    throw Error("Expected two copied replacement windows with recorded geometry");
  const start = rows.find((r) => r.event === "start").at;
  const firstCopy = (epoch) => rows.find((r) => r.event === "blit" && r.epoch === epoch)?.at;
  const route = JSON.stringify([
    run.renderer ?? rows.find((r) => r.event === "renderer")?.name,
    run.chromium,
    before?.page,
    before?.eye,
    before?.look,
    copied.width,
    copied.height,
    run.pngSha256,
    ...firstTwo.map(({ page, eye, meshes, triangles }) => [page, eye, meshes, triangles]),
  ]);
  return {
    route,
    firstCopyMs: round(firstCopy(firstTwo[0].epoch) - start),
    secondCopyMs: round(firstCopy(firstTwo[1].epoch) - start),
    secondRequestMs: firstTwo[1].total,
    secondPacketMs: firstTwo[1].wall,
    clipMs: report.heldMs,
    peakHeapBytes: report.heap.peakObserved,
    heapIncreaseBytes: report.heap.increase,
  };
}

/** @returns Measured differences only when the route and rendered workload match. */
export function compare(control, treatment) {
  if (control.warm !== false || treatment.warm !== true)
    throw Error("Pass Buffered control first and Buffered --warm second");
  const { route, ...base } = measurement(control);
  const { route: warmRoute, ...warm } = measurement(treatment);
  if (route !== warmRoute) return { comparable: false, base, warm };
  return {
    comparable: true,
    base,
    warm,
    delta: Object.fromEntries(
      Object.keys(base).map((key) => [
        key,
        base[key] === null || warm[key] === null ? null : round(warm[key] - base[key]),
      ]),
    ),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , ...names] = process.argv;
  if (!names.length || names.length % 2)
    throw Error("Usage: node tools/vector-flight/compare.mjs BASE.json WARM.json [...]");
  for (let i = 0; i < names.length; i += 2) {
    const [base, warm] = names.slice(i, i + 2);
    try {
      const result = compare(
        JSON.parse(readFileSync(base, "utf8")),
        JSON.parse(readFileSync(warm, "utf8")),
      );
      if (!result.comparable) process.exitCode = 1;
      console.log(JSON.stringify({ files: [base, warm], ...result }));
    } catch (error) {
      process.exitCode = 1;
      console.log(JSON.stringify({ files: [base, warm], error: String(error) }));
    }
  }
}
