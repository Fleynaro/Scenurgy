import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";

test("the installed truck swings both trailers about one socket without posting another build", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  // Count actual jobs, not scene diagnostics. Resetting a preset and swapping
  // an identical canvas would otherwise look just like reversing the hinge.
  await page.addInitScript(() => {
    const method = Object.getOwnPropertyDescriptor(Worker.prototype, "postMessage")
      ?.value as Worker["postMessage"];
    Worker.prototype.postMessage = new Proxy(method, {
      apply(original, worker, args: unknown[]) {
        const packet = args[0];
        if (packet && typeof packet === "object" && "kind" in packet && packet.kind === "build")
          performance.mark("truck-build");
        Reflect.apply(original, worker, args);
      },
    });
  });
  await page.goto("/models.html?model=vehicles%2Fmodular-truck&preset=Jetty+%C2%B7+Containers");
  const canvas = page.getByLabel("3D model");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(page.getByLabel("Preset", { exact: true }).locator("option:checked")).toHaveText(
    "Jetty · Containers",
  );
  await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Interact").click();
  const choice = page.getByLabel("Control", { exact: true });
  await expect(
    choice.locator("option").filter({ hasText: /Fold .* mirror|articulation/i }),
  ).toHaveCount(3, { timeout: 20000 });
  await expect(choice.locator("option").filter({ hasText: /Roll wheels/ })).toHaveCount(3);
  const articulation = await choice
    .locator("option")
    .filter({ hasText: /articulation/i })
    .getAttribute("value");
  if (!articulation) throw Error("Missing coupling");
  await choice.selectOption(articulation);
  const control = page.locator(".interaction-card");
  await expect(control).toHaveAttribute("data-path", "trailer1/coupling");
  const count = () => page.evaluate(() => performance.getEntriesByName("truck-build").length);
  const baseline = await count();
  expect(baseline).toBeGreaterThan(0);
  const frame = async (value: number, name: string) => {
    await expect(control).toHaveAttribute("data-moving", "false", { timeout: 20000 });
    await expect(page.getByLabel("Current position")).toHaveAttribute(
      "data-current",
      String(value),
    );
    const pixels = await canvas.evaluate((el) =>
      el instanceof HTMLCanvasElement ? el.toDataURL() : "",
    );
    expect(pixels).toMatch(/^data:image\/png/u);
    await canvas.screenshot({
      path: info.outputPath("truck-" + name + ".png"),
      animations: "disabled",
    });
    return createHash("sha256").update(pixels).digest("hex");
  };
  const home = await frame(0.8125, "rest");
  await button("Close").click();
  expect(await frame(0, "swing")).not.toBe(home);
  await page.locator(".interaction-home").click();
  expect(await frame(0.8125, "reset")).toBe(home);
  expect(await count()).toBe(baseline);
});
