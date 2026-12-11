import { expect, it } from "vitest";
import { shouldPresent, suspendPresentation } from "../../apps/client/rendering/presentation";

it("keeps suspended, hidden and independent canvases separate without blocking initial readiness", () => {
  const ownerDocument = { hidden: false };
  const first = { ownerDocument },
    second = { ownerDocument };
  const outer = suspendPresentation(first),
    inner = suspendPresentation(first);
  expect(shouldPresent(first)).toBe(false);
  expect(shouldPresent(second)).toBe(true);
  expect(shouldPresent(first, true)).toBe(true);
  outer();
  outer();
  expect(shouldPresent(first)).toBe(false);
  ownerDocument.hidden = true;
  inner();
  expect(shouldPresent(first)).toBe(false);
  expect(shouldPresent(second)).toBe(false);
  ownerDocument.hidden = false;
  expect(shouldPresent(first)).toBe(true);
  const next = suspendPresentation(first);
  inner();
  expect(shouldPresent(first)).toBe(false);
  next();
  expect(shouldPresent(first)).toBe(true);
});
