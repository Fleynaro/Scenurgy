import { expect, test } from "@playwright/test";
import { inspect } from "./gallery-damage-fixture";

test("a TIE wing stays separated after the transient chips expire and reset restores the HD frame", async ({
  page,
}, info) => {
  const { button, canvas, range, capture, failures, arm } = await inspect(
    page,
    info,
    "star-wars/tie-fighter",
  );
  // Observe only the dispatch kinds. This does not replace the worker or copy
  // its geometry: requests are forwarded to the native channel unchanged.
  await page.evaluate(() => {
    Worker.prototype.postMessage = new Proxy(Reflect.get(Worker.prototype, "postMessage"), {
      apply(target, worker: Worker, args: unknown[]) {
        const job = args[0];
        if (
          job &&
          typeof job === "object" &&
          "kind" in job &&
          typeof job.kind === "string" &&
          job.kind.startsWith("range.")
        ) {
          performance.mark(job.kind);
        }
        Reflect.apply(target, worker, args);
      },
    });
  });
  const jobs = () =>
    page.evaluate(() =>
      performance
        .getEntriesByType("mark")
        .map((e) => e.name)
        .filter((name) => name.startsWith("range.")),
    );
  await arm();
  const intact = await capture("intact");
  await page.getByLabel("Freeze on hit").check();
  await page.getByLabel("Impact tool").selectOption("pulse");
  await page.getByLabel("Impact power").press("End");
  await page.getByLabel("Impact radius").press("End");
  const box = await canvas.boundingBox();
  if (!box) throw Error("Missing flight canvas");

  // At the fitted perspective, the near spar lies left of the optical centre.
  // Use the vertical field of view so changing the viewport width preserves it.
  await canvas.click({
    position: { x: box.width * 0.5 - box.height * 0.15, y: box.height * 0.488 },
  });
  await expect(range).toHaveAttribute("data-hits", "1", { timeout: 25000 });
  await expect(button("Resume effects")).toBeVisible({ timeout: 18000 });
  expect(await jobs()).toEqual(["range.open", "range.pick", "range.impact"]);
  await expect(range).toHaveAttribute("data-sections", "1");
  await expect(range).toHaveAttribute("data-pieces", /^[1-9]/);
  await expect(range).toHaveAttribute("data-removed", /^[1-9]/);
  const firstDrift = Number(await range.getAttribute("data-body-drift"));
  const contact = await capture("contact");
  await button("Resume effects").click();
  await expect(range).toHaveAttribute("data-pieces", "0", { timeout: 40000 });
  await button("Pause effects").click();
  await expect(range).toHaveAttribute("data-sections", "1");
  expect(Number(await range.getAttribute("data-body-drift"))).toBeGreaterThan(firstDrift);
  const separated = await capture("separated");
  expect(separated).not.toBe(contact);
  expect(separated).not.toBe(intact);

  // The new lease must close the original epoch, release the detached group,
  // clear body motion and paint the same pixels as the fresh unedited lease.
  await button("Reset damage").click();
  await expect(range).toHaveAttribute("data-hits", "0");
  await expect(range).toHaveAttribute("data-damage", "armed", { timeout: 30000 });
  await expect(range).toHaveAttribute("data-sections", "0");
  await expect(range).toHaveAttribute("data-removed", "0");
  await expect(range).toHaveAttribute("data-body-drift", "0");
  expect((await jobs()).slice(-2)).toEqual(["range.close", "range.open"]);
  expect(await capture("reset")).toBe(intact);
  expect(failures).toEqual([]);
});
