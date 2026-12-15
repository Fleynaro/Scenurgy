/**
 * Installed by Playwright before application scripts; this function must
 * stay self-contained. The only difference between A and B is "atomic".
 * @param options - Fixed operation count and material experiment.
 */
export function observe({ atomic, count }) {
  const rows = [];
  const tally = {
    materials: 0,
    setup: 0,
    constructorMs: 0,
    sceneEntries: 0,
    slowSetup: 0,
    slowConstructor: 0,
    compileShader: 0,
    linkProgram: 0,
    bufferData: 0,
    texImage2D: 0,
  };
  for (const name of ["compileShader", "linkProgram", "bufferData", "texImage2D"]) {
    const proto = WebGL2RenderingContext.prototype;
    const original = proto[name];
    proto[name] = function (...args) {
      tally[name]++;
      return original.apply(this, args);
    };
  }
  let flying = false,
    blocked = false,
    lastTick = 0,
    lastHeap = -Infinity;
  let current,
    gpuCount = 0,
    orbitFrames = 0,
    done = false;
  const submissions = new Map();
  const now = () => performance.now();
  const used = () => performance.memory?.usedJSHeapSize;
  const faults = [];
  const event = (name, epoch, extra = {}) => {
    if (!done) rows.push({ name, epoch, at: now(), ...tally, ...extra });
  };
  // Only hash at commit, not during generation or GPU frame polling. Include
  // both apron/surround and the actual native instances, not just their count.
  function inventory(frame) {
    let hash = 2166136261;
    const classes = Object.create(null);
    let yards = 0;
    for (const group of [frame.instances, frame.surround ?? [], frame.apron ? [frame.apron] : []]) {
      for (const i of group) {
        const sig = JSON.stringify([
          i.id,
          i.classId,
          i.providerId,
          i.at,
          i.yaw,
          i.meshes.map((m) => [m.part, m.positions.length, m.indices?.length]),
        ]);
        for (let k = 0; k < sig.length; k++) hash = Math.imul(hash ^ sig.charCodeAt(k), 16777619);
        if (group === frame.instances) {
          classes[i.classId] = (classes[i.classId] ?? 0) + 1;
          if (i.params?.layout === "garden-home") yards++;
        }
      }
    }
    return { hash: hash >>> 0, classes, yards };
  }
  const observer = (window.scenurgyUrbanBench = {
    atomic,
    rows,
    faults,
    get done() {
      return done;
    },
    get orbitFrames() {
      return orbitFrames;
    },
    start() {
      flying = true;
      lastTick = now();
      event("start", 0, { used: used() });
    },
    finish(draws, ctor, setup) {
      tally.materials++;
      tally.sceneEntries += draws;
      tally.constructorMs += ctor;
      tally.setup += setup;
      tally.slowSetup += Number(setup > 20);
      tally.slowConstructor += Number(ctor > 20);
    },
    window(name, frame, stats, triangles) {
      if (done) return;
      const { epoch, bytes, workers, wallMs, workerMs, cacheHits } = frame.stats;
      const extra = {
        page: [frame.center.x, frame.center.z],
        seed: frame.map.seed,
        focus: [frame.radius, frame.lod, frame.hour, frame.horizon ?? 0],
        bytes,
        workers,
        wallMs,
        workerMs,
        cacheHits,
        triangles,
      };
      if (name !== "packet") {
        const start = now();
        Object.assign(extra, inventory(frame), { inspectMs: now() - start });
      }
      if (name === "packet")
        console.log("urban-window packet", epoch, extra.page.join(":"), extra.bytes);
      if (name === "commit") {
        current = epoch;
        console.log("urban-window", epoch, extra.page.join(":"), extra.bytes, triangles);
        Object.assign(extra, stats);
      }
      event(name, epoch, extra);
    },
    phase(name, epoch) {
      event(name, epoch);
    },
    render(at, epoch, eye) {
      if (!eye) orbitFrames++;
      if (current === epoch && !done) {
        event("render", epoch, { eye: eye?.map((n) => Number(n.toFixed(4))) });
        submissions.set(at, epoch);
        current = undefined;
      }
    },
    gpuReady(at) {
      const epoch = submissions.get(at);
      if (epoch === undefined || done) return;
      submissions.delete(at);
      event("gpu", epoch, { used: used() });
      console.log("urban-window gpu", epoch);
      if (++gpuCount === count) done = true;
    },
    clip() {
      blocked = true;
    },
    tick() {
      if (!flying || done) return;
      const t = now();
      const sample = { name: "tick", at: t, dt: t - lastTick, blocked };
      if (t - lastHeap >= 100) {
        sample.used = used();
        lastHeap = t;
      }
      rows.push(sample);
      lastTick = t;
      blocked = false;
    },
    fail(reason) {
      if (!done) faults.push(reason);
    },
  });
  return !!observer;
}
