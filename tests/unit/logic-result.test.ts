import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { decodeLogicalReply } from "../../apps/client/compute/logic/logic-result";

it("rejects stale logical replies and accepts only terminal results with scalar durable bindings", () => {
  const hash = "a".repeat(64), traceId = "b".repeat(32), spanId = "c".repeat(16);
  const stamp = { revision: 2, writerEpoch: 1 };
  const envelope = { hash, stamp, traceId, spanId, version: 1, kind: "logic.result" };
  const stats = { nodes: 1, checks: 2, propagationVisits: 3 };
  const expected = canonicalJson(stamp);
  const valid = { ...envelope, result: { kind: "Witness", stats, assignment: { target: "entity:one" } } };
  expect(decodeLogicalReply(valid, hash, expected, traceId)).toEqual({ traceId, spanId, result: valid.result });
  // An obsolete writer or an unrelated identical-looking task cannot
  // authorize a candidate even if its reported logical witness is valid.
  expect(() => decodeLogicalReply({ ...valid, stamp: { ...stamp, writerEpoch: 2 } }, hash, expected, traceId)).toThrow("correlation mismatch");
  expect(() => decodeLogicalReply(valid, "d".repeat(64), expected, traceId)).toThrow("correlation mismatch");
  expect(() => decodeLogicalReply(valid, hash, expected, "d".repeat(32))).toThrow("correlation mismatch");
  expect(() => decodeLogicalReply({ ...envelope, result: { kind: "Running", stats } }, hash, expected, traceId)).toThrow("Unexpected logical solver state");
  expect(() => decodeLogicalReply({ ...envelope, result: { kind: "Refuted", stats } }, hash, expected, traceId)).toThrow("Unexpected logical worker fields");
  const malformed = { ...envelope, result: { ...valid.result, assignment: { target: 9 } } };
  expect(() => decodeLogicalReply(malformed, hash, expected, traceId)).toThrow("Expected durable identifier");
});

it("preserves bounded ranking and unknown diagnostics without upgrading them to a hard proof", () => {
  const hash = "a".repeat(64), traceId = "b".repeat(32), spanId = "c".repeat(16);
  const envelope = { hash, stamp: {}, traceId, spanId, version: 1, kind: "logic.result" };
  const stats = { nodes: 1, checks: 2, propagationVisits: 0 };
  const result = { kind: "Unresolved", stats, reasons: ["PropertyProjectionUnavailable"] };
  expect(decodeLogicalReply({ ...envelope, result }, hash, "{}", traceId).result).toEqual(result);
  const score = { policy: "[]", tiers: [{ tier: 1, score: 0.75, measured: ["soft"], unmeasured: [] }], unmeasured: [] };
  const candidate = { kind: "Witness", stats, assignment: { target: "entity:one" }, ranking: { kind: "BestFound", score, reasons: ["Budget"] } };
  expect(decodeLogicalReply({ ...envelope, result: candidate }, hash, "{}", traceId).result).toEqual(candidate);
  // A process could report a valid binding with a corrupt objective. Do not
  // deliver it as the typed best candidate until both parts decode.
  const invalid = { ...candidate, ranking: { ...candidate.ranking, score: { ...score, tiers: [{ ...score.tiers[0], score: Infinity }] } } };
  expect(() => decodeLogicalReply({ ...envelope, result: invalid }, hash, "{}", traceId)).toThrow("Invalid solver tier score");
});
