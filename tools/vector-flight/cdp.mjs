export async function capture(page) {
  const p = await page.context().newCDPSession(page);
  const lanes = new Map(),
    long = [];
  p.on("Tracing.dataCollected", ({ value }) => {
    for (const { ph, name, args, pid, tid, ts, dur } of value) {
      const id = pid + "/" + tid;
      if (ph === "M" && name === "thread_name") lanes.set(id, args.name);
      if (ph === "X" && dur > 10000 && long.length < 4000)
        long.push({ id, name, ts, ms: dur / 1000 });
    }
  });
  await p.send("Tracing.start", {
    categories: "devtools.timeline,blink,cc,gpu,toplevel,viz",
    options: "recordUntilFull",
  });
  return async () => {
    const done = new Promise((resolve) => p.once("Tracing.tracingComplete", resolve));
    await p.send("Tracing.end");
    const msg = await done;
    return { lost: msg.dataLossOccurred, lanes: Object.fromEntries(lanes), long };
  };
}
