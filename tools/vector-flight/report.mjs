import { readFileSync } from "node:fs";
export function summarize(rows) {
  const start = rows.find((r) => r.event === "start");
  const t = (e) => rows.filter((r) => r.at > start.at && r.event === e);
  const trim = (x) => Math.round(x * 10) / 10;
  const stats = (values) => {
    const v = values.toSorted((a, b) => a - b);
    return [
      v.length,
      trim(v.reduce((a, b) => a + b, 0)),
      trim(v[Math.floor(v.length * 0.5)] ?? 0),
      trim(v[Math.floor(v.length * 0.95)] ?? 0),
      trim(v.at(-1) ?? 0),
    ];
  };
  const gap = (e) =>
    stats(
      t(e)
        .slice(1)
        .map((n, i) => n.at - t(e)[i].at),
    );
  if (!start || !t("stop").length)
    throw Error("Missing start or stop: shorten the run to stay inside the sample cap.");
  const ticks = t("tick"),
    pages = t("page");
  return {
    initial: rows.find((r) => r.event === "packet")?.wall,
    memory: [start.used, t("stop")[0].used],
    end: ticks.at(-1)?.x,
    raf: gap("raf"),
    renders: gap("render"),
    renderTime: stats(t("render").map((r) => r.ms)),
    pump: stats(ticks.map((r) => r.pump)),
    tasks: stats(t("task").map((r) => r.ms)),
    clipped: t("clipped").length,
    queue: ticks.filter((r) => r.queue).length,
    drain: ticks.filter((r) => r.drain).length,
    blitGaps: gap("blit"),
    blit: stats(t("blit").map((r) => r.ms)),
    pages: Object.fromEntries(
      [
        "plan",
        "required",
        "urban",
        "terrain",
        "build",
        "check",
        "clone",
        "channels",
        "decode",
        "dispatch",
        "delivery",
      ].map((k) => [
        k,
        stats(
          pages
            .map((r) =>
              k === "dispatch"
                ? r.startAt - r.submitAt
                : k === "delivery"
                  ? r.receivedAt - r.sendAt
                  : r[k],
            )
            .filter(Number.isFinite),
        ),
      ]),
    ),
    packet: t("packet").map((r) => [r.x, r.z, ...[r.visible, r.adjacent, r.horizon].map(trim)]),
    commits: t("commit").map((r) => [r.x, r.z, ...[r.elapsedMs, r.workMs, r.ms].map(trim)]),
  };
}
if (process.argv[1]?.endsWith("report.mjs"))
  for (const name of process.argv.slice(2))
    console.log(name, summarize(JSON.parse(readFileSync(name)).rows));
