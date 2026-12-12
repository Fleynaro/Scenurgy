import { expect, test } from "@playwright/test";
import { checkSightWork, watchSight } from "./sight-counters";

// A separate authored X passage, not the gallery opening or the Z checkpoint
// sample. The 12 m survey rises at x=5. This 3 m cut occupies z=[7,10] and
// ends blindly at x=11. The seed can change the floor datum, not those axes.
const passage = {
  "portal-from-x": "1",
  "portal-from-z": "8.5",
  "portal-to-x": "11",
  "portal-to-z": "8.5",
  "portal-width": "3",
  "portal-headroom": "4",
};

test("terrain passage runs optical work only for an explicit live eye", async ({ page }, info) => {
  test.setTimeout(135000);
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/world.html");
  await expect(page.getByRole("combobox", { name: "World type" })).toBeEnabled({ timeout: 25000 });
  await expect(page.locator("#viewport")).toBeAttached();
  const watch = await watchSight(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.locator("#status"),
    canvas = page.locator("#viewport");
  const sight = page.getByRole("status", { name: "Visual observation" });
  const look = button("Look around");
  const phases: Array<
    { phase: string; frames: number } & Awaited<ReturnType<typeof checkSightWork>>
  > = [];
  /** Test barrier after each change. A static screenshot or a worker count
   * would not distinguish a lazy observer from an eager capture on every tick. */
  async function check(phase: string, observations: number) {
    const frames = await watch.draws();
    const counts = await checkSightWork(page, observations);
    const jobs = await watch.receipts(observations === 0 ? 0 : observations + 1);
    phases.push({ phase, frames, ...counts });
    return jobs;
  }

  await page.getByRole("combobox", { name: "World type" }).selectOption("terrain-portal");
  await page.getByLabel("World seed").fill("68745109");
  for (const [key, value] of Object.entries(passage)) await page.locator("#" + key).fill(value);
  await button("Generate world").click();
  await expect(status).toHaveAttribute("data-view", "static-surfaces", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-seed", "68745109");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await check("initial orbit", 0);
  const bounds = await canvas.boundingBox();
  if (!bounds) throw Error("Missing live viewport");
  const drag = async (width: number) => {
    const x = bounds.x + 100,
      y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + width, y, { steps: 8 });
    await page.mouse.up();
  };
  const before = await canvas.screenshot();
  await drag(186);
  await check("orbit drag", 0);
  expect(before.equals(await canvas.screenshot())).toBe(false);
  await button("Walk on ground").click();
  await expect(status).toHaveAttribute("data-walk-mode", "walking");
  await expect(look).toBeEnabled();
  await check("grounded at entrance", 0);
  await page.keyboard.down("w");
  try {
    await page.waitForFunction(
      () =>
        Number(document.querySelector<HTMLElement>("#status")?.dataset.walkCentre?.split(",")[0]) >
        5.75,
      undefined,
      { polling: "raf", timeout: 25000 },
    );
  } finally {
    await page.keyboard.up("w");
  }
  await check("walked inside", 0);
  const host = await status.evaluate((s) => {
    const { walkCentre, walkYaw, walkPitch, worldId, timeline, recipe } = s.dataset;
    return { walkCentre, walkYaw, walkPitch, worldId, timeline, recipe };
  });
  const [x, y, z] = (host.walkCentre ?? "").split(",").map(Number);
  if (x === undefined || y === undefined || z === undefined) throw Error("No accepted camera");
  expect(x).toBeGreaterThan(5.75);
  expect(x).toBeLessThan(6.75);
  expect(z).toBeCloseTo(8.5);
  expect(Number(host.walkYaw)).toBeCloseTo(0);
  expect(Number(host.walkPitch)).toBeCloseTo(0);

  // The observer is the accepted eye. We do not grant geometry, supply a ray
  // or replace a worker. Check private hits separately from the visible cue.
  await look.click();
  await expect(sight).toContainText("stone-colored surface", { timeout: 20000 });
  await expect(sight).not.toContainText(/inconclusive|rock:|section|object:|player:/u);
  await expect(look).toBeEnabled();
  const [install, positive] = await check("forward glance settled", 1);
  if (install?.data?.kind !== "Installed" || positive?.data?.kind !== "Observed")
    throw Error("Expected a fresh lease and a real optical worker reply");
  expect(install.action).toBe("install");
  expect(install.buffers).toBeGreaterThan(0);
  expect(install.buffers).toBeLessThanOrEqual(60);
  expect(install.bytes).toBeGreaterThan(0);
  expect(install.bytes).toBeLessThanOrEqual(1024 * 1024);
  expect(install.data.stamp).toMatchObject({
    world: host.worldId,
    timeline: host.timeline,
    worldRevision: 1,
    frame: "rock:surface",
    tick: 0,
  });
  expect(install.metadata).toMatchObject({
    stamp: install.data.stamp,
    covered: [{ min: [0, -2, 0], max: [12, 7, 12] }],
    instances: [{ id: "rock:section", built: { recipe: host.recipe, level: 0 } }],
  });
  expect(positive.action).toBe("batch");
  expect(positive.lease).toBe(install.lease);
  expect(positive.bytes).toBe(0);
  expect(positive.data.stamp).toEqual(install.data.stamp);
  const segments = (positive.metadata as { segments: { from: number[]; to: number[] }[] }).segments;
  expect(segments).toHaveLength(9);
  expect(segments[4]).toEqual({ from: [x, y + 0.62, z], to: [x + 16, y + 0.62, z] });
  const surface = { instance: "rock:section", part: "section", slot: "rock" };
  expect(positive.data.results).toHaveLength(9);
  for (const hit of positive.data.results)
    expect(hit).toMatchObject({
      kind: "Blocked",
      surface,
      incidentTransmission: 1,
      transmission: 0,
    });
  const centre = positive.data.results[4];
  if (centre?.kind !== "Blocked") throw Error("No rear wall");
  expect(centre.distance).toBeCloseTo(11 - x, 5);

  // The same authenticated coverage does NOT include the sky outside.
  // At this depth the three downward rays meet the floor after the mouth,
  // one per sector. The other six must remain unknown, never named misses.
  await drag(Math.PI / 0.004);
  await expect
    .poll(async () => Math.cos(Number(await status.getAttribute("data-walk-yaw"))))
    .toBeLessThan(-0.999);
  await expect(sight).toBeHidden();
  await check("turned without observing", 1);
  await look.click();
  await expect(sight).toContainText("Some samples were inconclusive.");
  await expect(sight).toContainText("— surface.");
  await expect(sight).not.toContainText(/stone-colored|rock:|section|object:|player:/u);
  await expect(look).toBeEnabled();
  const [, , backward] = await check("outward glimpse settled", 2);
  if (backward?.data?.kind !== "Observed") throw Error("No independent second reading");
  expect(backward.action).toBe("batch");
  expect(backward.lease).toBe(install.lease);
  expect(backward.data.stamp).toEqual(install.data.stamp);
  expect(backward.data.results).toHaveLength(9);
  for (const [i, ray] of backward.data.results.entries())
    expect(ray).toMatchObject(
      i % 3 === 0 ? { kind: "Blocked", surface } : { kind: "Unknown", reason: "CoverageGap" },
    );

  // Execute two normal button actions in the same task: the warm index
  // resolves in a microtask. Revocation wins before the next batch dispatch.
  const started = await look.evaluate((b) => {
    const leave = Array.from(document.querySelectorAll("button")).find(
      (node) => node.textContent === "Inspect from outside",
    );
    if (!(b instanceof HTMLButtonElement) || !leave) throw Error("No walking controls");
    b.click();
    const pending =
      b.disabled &&
      document.querySelector("[aria-label='Visual observation']")?.textContent ===
        "Looking around…";
    leave.click();
    return pending;
  });
  expect(started).toBe(true);
  await expect(status).toHaveAttribute("data-walk-mode", "orbit");
  await check("cancelled while exiting", 2);
  await button("Walk on ground").click();
  await expect(look).toBeEnabled();
  await expect(sight).toBeHidden();
  await check("idle after re-entry", 2);
  await expect(sight).toBeHidden();
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await info.attach("explicit-sight-counters.json", {
    body: JSON.stringify(phases),
    contentType: "application/json",
  });
  await watch.dispose();
  await button("Close world").click();
  await expect(canvas).toBeHidden();
  await expect.poll(() => page.workers().length).toBe(0);
  expect(errors).toEqual([]);
});
