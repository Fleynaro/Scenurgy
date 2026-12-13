import { canonicalJson, decodeBoundedJson, freezeData } from "@scenurgy/contracts";
import type { CapturedRegionalWindows, RegionalWindowResult } from "./regional-window-plan";
import { record, regionalPageInputLimits, regionalPageOutputBytes } from "./wire";

/** Original plan body plus a bounded hexadecimal hash, counters and refusal envelope. */
export const regionalWindowEnvelopeBytes = (window: CapturedRegionalWindows) =>
  Math.min(regionalPageOutputBytes, window.reservedBytes + 512);

/** Enforce transferable size before turning any reply into an object. */
export function receiveRegionalWindow(
  raw: unknown,
  source: string,
  review: string,
  window: CapturedRegionalWindows,
) {
  if (
    !record(raw) ||
    Object.keys(raw).length !== 4 ||
    raw.kind !== "Window" ||
    raw.source !== source ||
    raw.review !== review ||
    !(raw.packed instanceof ArrayBuffer) ||
    raw.packed.byteLength > regionalWindowEnvelopeBytes(window)
  )
    throw Error("Foreign or oversized portable regional window");
  return decodeBoundedJson(new TextDecoder("utf-8", { fatal: true }).decode(raw.packed), {
    ...regionalPageInputLimits,
    maxBytes: regionalWindowEnvelopeBytes(window),
  });
}

/** This exact small comparison is a verifier, not a second job, memo or
 * grant: a Worker cannot invent an edge, station, hard policy or its counters.
 * Return the independently checked transferred data, not a host substitute. */
export function verifyRegionalWindowReply(
  value: unknown,
  proved: RegionalWindowResult,
  window: CapturedRegionalWindows,
): RegionalWindowResult {
  const limits = { ...regionalPageInputLimits, maxBytes: regionalWindowEnvelopeBytes(window) };
  if (canonicalJson(value, limits) !== canonicalJson(proved, limits))
    throw Error("Changed portable regional window observation");
  return freezeData(value as RegionalWindowResult);
}
