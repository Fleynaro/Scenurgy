import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";

/** Compare native retained canvases, not UI changes. The worker counter
 * makes an accidental rebuild fail even if two frames look identical. */
for (const id of ["tent", "well", "lamp", "boat"]) {
  test("Settlement " + id + " operates its installed fittings in place", async ({ page }, info) => {
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    await page.addInitScript(() => {
      const method = Object.getOwnPropertyDescriptor(Worker.prototype, "postMessage")
        ?.value as Worker["postMessage"];
      Worker.prototype.postMessage = new Proxy(method, {
        apply(original, worker, args: unknown[]) {
          const packet = args[0];
          if (packet && typeof packet === "object" && "kind" in packet && packet.kind === "build")
            performance.mark("stock-build");
          Reflect.apply(original, worker, args);
        },
      });
    });
    await page.goto("/models.html?model=settlement%2Fsite-" + id);
    const canvas = page.getByLabel("3D model");
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
    await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
    await expect(canvas).toHaveAttribute("data-quality", "hd");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Interact").click();
    const count = () => page.evaluate(() => performance.getEntriesByName("stock-build").length);
    const built = await count();
    expect(built).toBeGreaterThan(0);
    const frame = async (value: number, label: string) => {
      await expect(page.locator(".interaction-card")).toHaveAttribute("data-moving", "false", {
        timeout: 15000,
      });
      await expect(page.getByLabel("Current position")).toHaveAttribute(
        "data-current",
        String(value),
      );
      const pixels = await canvas.evaluate((el) =>
        el instanceof HTMLCanvasElement ? el.toDataURL() : "",
      );
      expect(pixels).toMatch(/^data:image\/png/u);
      await canvas.screenshot({
        path: info.outputPath(id + "-" + label + ".png"),
        animations: "disabled",
      });
      return createHash("sha256").update(pixels).digest("hex");
    };
    if (id === "boat") {
      const destination = page.getByLabel("Destination", { exact: true });
      const choice = page.getByLabel("Control", { exact: true });
      await expect(choice.locator("option")).toHaveCount(2);
      const neutral = await frame(0.5, "start");
      await destination.selectOption("port");
      const port = await frame(0, "port");
      expect(port).not.toBe(neutral);
      await destination.selectOption("starboard");
      const starboard = await frame(1, "starboard");
      expect(starboard).not.toBe(port);
      await choice.selectOption({ index: 1 });
      await destination.selectOption("stow");
      expect(await frame(1, "furled")).not.toBe(starboard);
      await destination.selectOption("set");
      expect(await frame(0, "set")).toBe(starboard);
      await choice.selectOption({ index: 0 });
      await destination.selectOption("centre");
      expect(await frame(0.5, "reset")).toBe(neutral);
      expect(await count()).toBe(built);
      return;
    }
    const initial = await frame(id === "lamp" ? 1 : 0, "start");
    if (id === "lamp") {
      const destination = page.getByLabel("Destination", { exact: true });
      await destination.selectOption("off");
      expect(await frame(0, "off")).not.toBe(initial);
      await destination.selectOption("on");
    } else {
      await button("Open").click();
      const moved = await frame(1, "open");
      expect(moved).not.toBe(initial);
      if (id === "tent") {
        const choice = page.getByLabel("Control", { exact: true });
        await expect(choice.locator("option")).toHaveCount(2);
        await choice.selectOption({ index: 1 });
        await button("Open").click();
        expect(await frame(1, "both")).not.toBe(moved);
        await button("Close").click();
        expect(await frame(0, "return-one")).toBe(moved);
        await choice.selectOption({ index: 0 });
      }
      await button("Close").click();
    }
    expect(await frame(id === "lamp" ? 1 : 0, "reset")).toBe(initial);
    expect(await count()).toBe(built);
  });
}
