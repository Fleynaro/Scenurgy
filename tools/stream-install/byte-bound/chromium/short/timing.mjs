// Browser-only passive observers; the frozen app is never rebuilt for this trace.
export const names = ["generate", "ready", "fly", "fence"];
const prefix = "scenurgy-short-trace:";
const eventLimit = 24000;
const traceBytes = 12 * 1024 * 1024;

export function install(markTrace) {
  const prefix = "scenurgy-short-trace:";
  const bench = window.scenurgyUrbanBench;
  if (!bench) throw Error("Flight observer not installed");
  const marks = {}, records = [];
  let overflow = 0, browserDrops = null;
  let observer, ready;
  const mark = (name) => {
    if (marks[name] !== undefined) return;
    marks[name] = markTrace ? performance.mark(prefix + name).startTime : performance.now();
  };
  const take = (entries) => {
    for (const { startTime, duration } of entries) {
      if (records.length < 512) records.push([startTime, duration]);
      else overflow++;
    }
  };
  let supported = PerformanceObserver.supportedEntryTypes?.includes("longtask") ?? false;
  if (supported) {
    try {
      observer = new PerformanceObserver((entries, _observer, info) => {
        take(entries.getEntries());
        if (typeof info?.droppedEntriesCount === "number")
          browserDrops = (browserDrops ?? 0) + info.droppedEntriesCount;
      });
      observer.observe({ type: "longtask" });
    } catch {
      observer?.disconnect();
      observer = undefined;
      supported = false;
    }
  }
  const click = (event) => {
    if (event.target?.closest?.("button")?.textContent?.trim() !== "Generate") return;
    document.removeEventListener("click", click, true);
    mark("generate");
    ready = new MutationObserver((entries) => {
      if (!entries.some(({ target }) => target.matches?.('canvas[data-ready="true"]'))) return;
      mark("ready");
      ready.disconnect();
    });
    ready.observe(document, { attributes: true, attributeFilter: ["data-ready"], subtree: true });
  };
  document.addEventListener("click", click, true);
  const start = bench.start, gpuReady = bench.gpuReady;
  bench.start = function () {
    mark("fly");
    return Reflect.apply(start, this, arguments);
  };
  bench.gpuReady = function () {
    const result = Reflect.apply(gpuReady, this, arguments);
    if (bench.done && marks.fence === undefined) {
      mark("fence");
      if (observer) {
        take(observer.takeRecords());
        observer.disconnect();
      }
    }
    return result;
  };
  window.scenurgyShortTrace = () => ({
    origin: performance.timeOrigin, marks, supported, overflow, browserDrops,
    records: records.filter(([t, d]) => t < marks.fence && t + d > marks.generate),
  });
}

const knownCategories = ["toplevel", "blink.user_timing", "devtools.timeline", "cc", "viz", "gpu"];
const roleNames = new Set(["renderer", "gpu", "browser"]);
const taskNames = new Set(["RunTask", "ThreadControllerImpl::RunTask", "TaskQueueManager::ProcessTaskFromWorkQueue"]);
const category = (cat = "") => {
  const selected = cat.split(",");
  return knownCategories.find((v) => selected.includes(v)) ?? null;
};
function finite(v) { return typeof v === "number" && Number.isFinite(v); }

/** Whitelist metadata and spans; never write raw CDP trace, parameters, URLs or IDs. */
export function reduce(trace, marks, pids, categories) {
  if (!Array.isArray(trace?.traceEvents)) throw Error("Unsupported trace format");
  if (!names.every((n) => finite(marks[n]))) throw Error("Missing browser clock anchors");
  const events = trace.traceEvents;
  const anchors = names.map((n) => {
    const matches = events.filter((e) => e.name === prefix + n && category(e.cat) === "blink.user_timing"
      && ["I","i","R"].includes(e.ph) && finite(e.ts));
    if (matches.length !== 1) throw Error("Ambiguous trace anchor");
    return matches[0];
  });
  const { pid, tid } = anchors[0];
  if (pids[pid] !== "renderer" || !anchors.every((e) => e.pid === pid && e.tid === tid))
    throw Error("Renderer thread identity unavailable");
  const offsets = anchors.map((e, i) => e.ts / 1000 - marks[names[i]]);
  const error = Math.max(...offsets) - Math.min(...offsets);
  if (error > .5) throw Error("Inconsistent trace clock");
  const offset = offsets[0];
  const threads = new Map(events.filter((e) => e.ph === "M" && e.name === "thread_name")
    .map((e) => [e.pid + ":" + e.tid, e.args?.name]));
  const ids = new Map();
  function thread(e) {
    if (e.pid === pid && e.tid === tid) return "renderer.main";
    const r = pids[e.pid], label = threads.get(e.pid + ":" + e.tid) ?? "";
    if (r === "renderer")
      return /Worker/.test(label) ? "renderer.worker" : /Compositor/.test(label) ? "renderer.compositor" :
        /Raster/.test(label) ? "renderer.raster" : "renderer.other";
    if (r === "gpu") return /VizCompositor/.test(label) ? "gpu.compositor" :
      /CrGpuMain/.test(label) ? "gpu.main" : "gpu.other";
    return "browser";
  }
  const spans = [];
  let overflow = 0, unsupported = 0;
  for (const e of events) {
    if (!roleNames.has(pids[e.pid]) || !Number.isSafeInteger(e.tid) || !finite(e.ts)) continue;
    const k = category(e.cat);
    if (!k || k === "blink.user_timing") continue;
    const l = e.ts / 1000 - offset;
    if (e.ph === "B" || e.ph === "E") {
      if (marks.generate <= l && l <= marks.fence) unsupported++;
      continue; // no guessing durations for unidentified begin/end semantics
    }
    if (e.ph !== "X" || !finite(e.dur) || e.dur <= 0) continue;
    const r = l + e.dur / 1000;
    if (r <= marks.generate || l >= marks.fence) continue;
    if (spans.length >= eventLimit) { overflow++; continue; }
    const id = e.pid + ":" + e.tid;
    if (!ids.has(id)) ids.set(id, ids.size + 1);
    const cpu = finite(e.tdur) && 0 <= e.tdur && e.tdur <= e.dur + 100 ? e.tdur / 1000 : null;
    spans.push([ids.get(id),thread(e),k,taskNames.has(e.name),l,r,cpu]);
  }
  return { available:true, categories, error, overflow, unsupported, spans };
}

export async function beginTrace(session) {
  try {
    const { categories: got } = await session.send("Tracing.getCategories");
    const categories = knownCategories.filter((v) => got.includes(v));
    if (!categories.includes("blink.user_timing") || !categories.includes("toplevel"))
      return { available:false, reason:"missing-categories", categories };
    await session.send("Tracing.start", {
      transferMode: "ReturnAsStream", streamFormat: "json",
      traceConfig: { recordMode:"recordUntilFull", traceBufferSizeInKb:8192, enableArgumentFilter:true,
        includedCategories:categories, excludedCategories:["*"] },
    });
    return { started:true, categories };
  } catch { return { available:false, reason:"start-unavailable" }; }
}

export async function endTrace(session, state, marks, labels) {
  if (!state.started) return state;
  let resolveEvent, timer;
  const handler = (value) => resolveEvent(value);
  const completed = new Promise((resolve) => {
    resolveEvent = resolve;
    timer = setTimeout(() => resolve(null), 10000);
  });
  session.once("Tracing.tracingComplete", handler);
  try {
    await session.send("Tracing.end");
    const meta = await completed;
    if (!meta?.stream) return { available:false, reason:"stream-missing" };
    try {
      if (meta.dataLossOccurred !== false)
        return { available:false, reason:meta.dataLossOccurred ? "buffer-lost" : "loss-unknown" };
      let raw = "", size = 0;
      for (;;) {
        const { data, eof, base64Encoded } = await session.send("IO.read", { handle:meta.stream, size:65536 });
        // The default JSON stream is text. Fail closed if framing changes.
        if (base64Encoded || typeof data !== "string" || (!data && !eof))
          return { available:false, reason:"unexpected-stream" };
        size += Buffer.byteLength(data);
        if (size > traceBytes) return { available:false, reason:"stream-budget" };
        raw += data;
        if (eof) break;
      }
      return reduce(JSON.parse(raw), marks, labels, state.categories);
    } finally { await session.send("IO.close", { handle:meta.stream }).catch(() => {}); }
  } catch { return { available:false, reason:"clock-or-stream-unavailable" }; }
  finally { clearTimeout(timer);session.off("Tracing.tracingComplete",handler); }
}

export function cpu(before, after) {
  const b = new Map(before.map((v) => [v.id,v]));
  const roles = {};
  for (const role of roleNames) {
    const older = before.filter((x) => x.type.toLowerCase() === role);
    const newer = after.filter((x) => x.type.toLowerCase() === role);
    if (older.length !== 1 || newer.length !== 1 || older[0].id !== newer[0].id) {
      roles[role] = null;
    } else {
      const n = newer[0], diff = n.cpuTime - b.get(n.id).cpuTime;
      roles[role] = finite(diff) && diff >= 0 ? diff * 1000 : null;
    }
  }
  return roles;
}
