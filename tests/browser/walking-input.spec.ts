import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { transformWithEsbuild } from "vite";
import type { bindWalkingInput } from "../../apps/client/player/walking-input";

declare global {
  interface Window {
    /** Explicit fixed-tick hook so browser/network speed cannot decide whether a press was sampled. */
    walkingInputSample: () => number;
  }
}

/** Exercise the real input adapter on a blank same-origin canvas with native keyboard and
 * touch dispatch. All assertions choose their sampling boundary explicitly; no renderer or
 * polling is involved in deciding whether an input spanned a tick. */
test("walking input releases modified keys and discards only uncompleted pointer gestures", async ({
  page,
  context,
}) => {
  const path = fileURLToPath(new URL("../../apps/client/player/walking-input.ts", import.meta.url));
  const { code } = await transformWithEsbuild(await readFile(path, "utf8"), path, {
    target: "es2022",
    loader: "ts",
  });
  await page.route("**/__walking_input.js", (r) =>
    r.fulfill({ contentType: "text/javascript", body: code }),
  );
  await page.route("**/__walking_input", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><canvas tabindex="0"></canvas><div></div>',
    }),
  );
  await page.goto("/__walking_input");
  await page.evaluate(async (path) => {
    const { bindWalkingInput: bind } = (await import(/* @vite-ignore */ path)) as {
      bindWalkingInput: typeof bindWalkingInput;
    };
    const canvas = document.querySelector("canvas"),
      pad = document.querySelector("div");
    if (!canvas || !pad) throw Error("Missing walking controls");
    const input = bind(canvas, pad);
    window.walkingInputSample = () => input.sample().forward;
    canvas.focus();
  }, "/__walking_input.js");
  const sample = () => page.evaluate(() => window.walkingInputSample());
  await page.keyboard.down("w");
  expect(await sample()).toBe(1);
  await page.keyboard.down("Control");
  await page.keyboard.up("w");
  await page.keyboard.up("Control");
  expect(await sample()).toBe(0);

  const forward = page.getByRole("button", { name: "Walk forward" });
  const bounds = await forward.boundingBox();
  if (!bounds) throw Error("Missing forward control");
  const point = { id: 1, x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const cdp = await context.newCDPSession(page);
  try {
    const touch = (type: "touchStart" | "touchEnd" | "touchCancel") =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchStart" ? [point] : [],
      });
    // Short legitimate taps survive once, whereas completion of a sampled hold adds no extra stride.
    await touch("touchStart");
    await touch("touchEnd");
    expect(await sample()).toBe(1);
    expect(await sample()).toBe(0);
    await touch("touchStart");
    expect(await sample()).toBe(1);
    expect(await sample()).toBe(1);
    await touch("touchEnd");
    expect(await sample()).toBe(0);
    await touch("touchStart");
    await touch("touchCancel");
    expect(await sample()).toBe(0);
    // A cancellation cannot erase another device's completed, still-unsampled tap in the same direction.
    await page.keyboard.press("w");
    await touch("touchStart");
    await touch("touchCancel");
    expect(await sample()).toBe(1);
    expect(await sample()).toBe(0);

    // Force capture loss while the finger is still down. The subsequent native pointerup
    // must never resurrect the incomplete gesture; move first to commit pending capture.
    await forward.evaluate((button) => {
      button.addEventListener(
        "gotpointercapture",
        (event) => {
          button.releasePointerCapture((event as PointerEvent).pointerId);
        },
        { once: true },
      );
    });
    await touch("touchStart");
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...point, x: point.x + 2 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...point, x: point.x + 3 }],
    });
    await touch("touchEnd");
    expect(await sample()).toBe(0);

    // Keyboard activation of a focused accessible button still produces a single tick.
    await forward.focus();
    await page.keyboard.press("Enter");
    expect(await sample()).toBe(1);
    expect(await sample()).toBe(0);
  } finally {
    await cdp.detach();
  }
});
