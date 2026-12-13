import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { assert, expect, it, vi } from "vitest";
import {
  captureRegionalWindows,
  regionalWindowLimits,
} from "../../apps/client/compute/site/regional-window-plan";
import { ScoutTerrain } from "../../apps/client/player/ScoutTerrain";
import { scoutRectangle } from "../../apps/client/player/scout-terrain-dialog";
import type { RetainedScoutControl } from "../../apps/client/player/retained-scout-control";
import { emit, nativeScoutDialog } from "../integration/player/scout-dialog-dom";

const input = { x: "-10825", z: "43126", width: "3", depth: "2", grade: "126" };

it("captures any offered rectangle inside the existing signed cap, including held-out negative inputs", () => {
  for (let width = 1; width <= 8; width++)
    for (let depth = 1; depth <= 8; depth++) {
      const request = scoutRectangle({
        ...input,
        x: "-134217726",
        z: "134217718",
        width: String(width),
        depth: String(depth),
      });
      if (width * depth > 8) expect(request).toMatch(/at most eight/);
      else {
        assert(typeof request !== "string");
        const captured = captureRegionalWindows(
          request.windows,
          regionalWindowLimits,
          request.policy,
        );
        assert(captured.kind === "Captured");
        expect(captured.incident.cells).toBe(width * depth);
        expect(captured.incident.edges).toHaveLength(2 * width * depth + width + depth);
        expect(captured.reservedSamples).toBeLessThanOrEqual(100);
        expect(captured.reservedSamples).toBeLessThanOrEqual(regionalWindowLimits.samples);
        expect(captured.reservedBytes).toBeLessThanOrEqual(regionalWindowLimits.bytes);
      }
    }
  for (const bad of [
    { x: "" },
    { z: "2e4" },
    { x: "1.1" },
    { x: "-134217727" },
    { z: "134217727" },
    { width: "0" },
    { depth: "-1" },
    { width: "9999999999" },
    { grade: "1001" },
    { grade: "-1" },
    { depth: "1.1" },
  ])
    expect(typeof scoutRectangle({ ...input, ...bad })).toBe("string");
  expect(scoutRectangle(input)).toEqual({
    windows: [{ min: [-10825, 43126], end: [-10822, 43128] }],
    policy: {
      kind: "site:terrain-reconnaissance/v1",
      transverseProbes: 1,
      gradePermille: 126,
    },
  });
});

it("renders a closed native modal, labelled touch/keyboard inputs, and no ambient request", () => {
  const control = { read: vi.fn<RetainedScoutControl["read"]>(), cancel: vi.fn() };
  const html = renderToStaticMarkup(createElement(ScoutTerrain, { control }));
  expect(html).toContain('aria-haspopup="dialog" aria-controls="terrain-scout"');
  expect(html).toContain('<dialog id="terrain-scout" aria-labelledby="terrain-scout-heading"');
  expect(html).not.toMatch(/<dialog[^>]*\bopen\b/);
  expect(html).toContain("Start region X<input");
  expect(html).toContain("Start region Z<input");
  expect(html).toContain('pattern="-?[0-9]+" maxLength="10" required="" name="x"');
  expect(html).toMatch(/inputMode="numeric" min="1" max="8" step="1"[^>]*name="width"/);
  expect(html).toMatch(/inputMode="numeric" min="0" max="1000" step="1"[^>]*name="grade"/);
  expect(html).toContain('<button type="submit" class="workspace-primary">Run Scout</button>');
  expect(html).toContain('type="button" data-scout-cancel="true" disabled=""');
  expect(html).toContain('role="status" aria-label="Terrain Scout status"');
  expect(html).not.toMatch(/Reserve|Build verified/);
  expect(control.read).not.toHaveBeenCalled();
});

it("starts only on deliberate form submission; cancels, refocuses, and fences late and replaced reads", async () => {
  const { bind, close, dialog, doc, fields, form, opener, run, samples, status, stop, resets } =
    nativeScoutDialog(input);
  const width = fields['input[name="width"]'];
  assert(width);
  const replies: ((result: Awaited<ReturnType<RetainedScoutControl["read"]>>) => void)[] = [];
  const read = vi.fn<RetainedScoutControl["read"]>(
    () =>
      new Promise((resolve) => {
        replies.push(resolve);
      }),
  );
  const control = { read, cancel: vi.fn() };
  const unbind = bind(control);
  expect(emit(form, "submit")).toBe(true); // Closed form must not select a job.
  emit(opener, "click");
  expect(dialog.open).toBe(true);
  expect(doc.activeElement).toBe(fields['input[name="x"]']);
  width.value = "5";
  emit(form, "input");
  emit(stop, "click");
  expect(read).not.toHaveBeenCalled();
  expect(emit(form, "submit")).toBe(true);
  expect(read).not.toHaveBeenCalled();
  expect(status.textContent).toMatch(/at most eight/);

  width.value = "3";
  emit(form, "input");
  expect(emit(form, "submit")).toBe(true);
  emit(form, "submit");
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0]?.[0]).toEqual(scoutRectangle(input));
  expect(run.attributes.get("aria-disabled")).toBe("true");
  expect(stop.disabled).toBe(false);
  stop.focus();
  emit(stop, "click");
  expect(read.mock.calls[0]?.[1].aborted).toBe(true);
  expect(read).toHaveBeenCalledTimes(1);
  expect(doc.activeElement).toBe(run);
  expect(status.textContent).toBe("Scout cancelled.");
  expect(stop.disabled).toBe(true);

  emit(form, "submit");
  width.value = "2";
  emit(form, "input");
  expect(read.mock.calls[1]?.[1].aborted).toBe(true);
  expect(read).toHaveBeenCalledTimes(2);
  emit(form, "submit");
  replies[1]?.({ kind: "Refused", reason: "Stale" });
  replies[0]?.({ kind: "Refused", reason: "Scope" });
  await Promise.resolve();
  expect(read).toHaveBeenCalledTimes(3);
  expect(read.mock.calls[2]?.[0]).toEqual(scoutRectangle({ ...input, width: "2" }));
  expect(status.textContent).toMatch(/Checking/);

  expect(emit(dialog, "cancel")).toBe(true); // Native Escape delivery.
  expect(dialog.open).toBe(false);
  expect(doc.activeElement).toBe(opener);
  expect(read.mock.calls[2]?.[1].aborted).toBe(true);
  emit(opener, "click");
  emit(form, "submit");
  emit(dialog, "close"); // Queued native close from the old modal.
  replies[2]?.({ kind: "Refused", reason: "BudgetExceeded" });
  await Promise.resolve();
  expect(status.textContent).toMatch(/Checking/);
  expect(read.mock.calls[3]?.[1].aborted).toBe(false);
  replies[3]?.({ kind: "Refused", reason: "IncompleteContext" });
  for (let tick = 0; tick < 3; tick++) await Promise.resolve();
  expect(status.textContent).toMatch(/signed survey could not be verified/);
  expect(samples.hidden).toBe(true);
  expect(stop.disabled).toBe(true);
  emit(close, "click");
  expect(dialog.open).toBe(false);
  expect(doc.activeElement).toBe(opener);

  emit(opener, "click");
  emit(form, "submit");
  dialog.close(); // A DOM/platform close whose event has not yet arrived.
  emit(opener, "click");
  expect(read.mock.calls[4]?.[1].aborted).toBe(true);
  expect(status.textContent).toBe("");
  emit(form, "submit");
  emit(dialog, "close");
  expect(read.mock.calls[5]?.[1].aborted).toBe(false);
  unbind();
  expect(read).toHaveBeenCalledTimes(6);
  expect(read.mock.calls[5]?.[1].aborted).toBe(true);
  expect(control.cancel).not.toHaveBeenCalled();
  expect(dialog.open).toBe(false);
  expect(resets()).toBe(1);
  const replacement = { read: vi.fn<RetainedScoutControl["read"]>(), cancel: vi.fn() };
  const release = bind(replacement);
  replies[4]?.({ kind: "Refused", reason: "BudgetExceeded" });
  replies[5]?.({ kind: "Refused", reason: "BudgetExceeded" });
  await Promise.resolve();
  expect(status.textContent).toBe("");
  expect(replacement.read).not.toHaveBeenCalled();
  release();
});
