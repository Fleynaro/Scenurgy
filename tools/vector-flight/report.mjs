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
  const gap = (e) => {
    const events = t(e);
    return stats(events.slice(1).map((n, i) => n.at - events[i].at));
  };
  if (!start || !t("stop").length)
    throw Error("Missing start or stop: shorten the run to stay inside the sample cap.");
  const stop = t("stop")[0];
  const heapSamples = t("heap")
    .filter((r) => r.at <= stop.at)
    .map((r) => r.used)
    .filter((n) => Number.isFinite(n) && n > 0);
  const heapStart = Number.isFinite(start.used) && start.used > 0 ? start.used : null;
  const heapStop = Number.isFinite(stop.used) && stop.used > 0 ? stop.used : null;
  const peakObserved = heapSamples.length
    ? Math.max(...heapSamples, heapStart ?? 0, heapStop ?? 0)
    : null;
  const ticks = t("tick"),
    pages = t("page");
  // One observerGuard sample precedes each clipped movement. Time is
  // charged once per affected tick, including the first partially clipped
  // segment, not inferred from key duration or render submissions.
  let before = start.at;
  let blocked = false;
  let heldMs = 0;
  const checkpoints = [];
  for (const row of rows) {
    if (row.at < start.at) continue;
    if (row.event === "clipped") blocked = true;
    if (row.event !== "tick") continue;
    if (blocked) heldMs += row.at - before;
    before = row.at;
    blocked = false;
    while (row.x >= (checkpoints.length + 1) * 128 && checkpoints.length < 64) {
      checkpoints.push({
        x: (checkpoints.length + 1) * 128,
        elapsed: trim(before - start.at),
        held: trim(heldMs),
      });
    }
  }
  const handoffs = t("request").map((r) => {
    const byEpoch = (event) => t(event).find((item) => item.epoch === r.epoch);
    const packet = byEpoch("packet"),
      prepared = byEpoch("prepared"),
      commit = byEpoch("commit"),
      uploaded = byEpoch("uploaded"),
      warm = byEpoch("warm"),
      render = byEpoch("render"),
      blit = byEpoch("blit");
    const interval = (a, b) => (a && b ? trim(b.at - a.at) : null);
    const own = pages.filter((row) => row.epoch === r.epoch);
    // Only count successor responses actually decoded in the interval. Worker
    // start/send use a different clock and do not prove main-thread residency.
    // This is traffic, not distinct live memory, and the windows can overlap.
    const receipts = (from, through) => {
      if (!from || !through || through.at < from.at || through.at > stop.at) return null;
      const completed = pages.filter(
        (p) => p.epoch > r.epoch && p.at >= from.at && p.at <= through.at,
      );
      return {
        pages: completed.length,
        bytes: completed.every((p) => Number.isFinite(p.bytes) && p.bytes >= 0)
          ? completed.reduce((total, p) => total + p.bytes, 0)
          : null,
      };
    };
    const sum = (f) => trim(own.reduce((v, row) => v + f(row), 0));
    return {
      page: [r.x, r.z],
      epoch: r.epoch,
      wall: interval(r, packet),
      jobs: own.length,
      nextDuringRetire: receipts(commit, byEpoch("retired")),
      nextDuringPresent: receipts(render, blit),
      retire: interval(commit, byEpoch("retired")),
      build: sum((p) => p.build),
      pack: sum((p) => p.check + p.clone + p.channels),
      delivery: sum((p) => p.receivedAt - p.sendAt),
      admit: sum((p) => p.decode),
      stage: interval(packet, prepared),
      allocate: interval(packet, uploaded),
      drain: interval(uploaded, warm),
      warm: interval(warm, prepared),
      fresh: uploaded?.fresh,
      stageWork: commit ? trim(commit.workMs) : null,
      activation: interval(prepared, commit),
      submit: interval(commit, render),
      presentation: interval(render, blit),
      total: interval(r, blit),
      eye: render?.eye,
      meshes: commit?.meshes,
      triangles: commit?.triangles,
    };
  });
  return {
    handoffs,
    heldMs: trim(heldMs),
    checkpoints,
    initial: rows.find((r) => r.event === "packet")?.wall,
    memory: [start.used, stop.used],
    heap: {
      samples: heapSamples.length,
      peakObserved,
      increase: peakObserved !== null && heapStart !== null ? peakObserved - heapStart : null,
    },
    end: ticks.at(-1)?.x,
    raf: gap("raf"),
    renders: gap("render"),
    renderTime: stats(t("render").map((r) => r.ms)),
    pump: stats(ticks.map((r) => r.pump)),
    spare: stats(t("spare").map((r) => r.ms)),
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
