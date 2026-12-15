import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, defaultInputLimits } from "@scenurgy/contracts";

function expectLimit(input: unknown, maxBytes: number, path: string) {
  try {
    canonicalJson(input, { ...defaultInputLimits, maxBytes });
  } catch (error) {
    expect(error).toMatchObject({ code: "BudgetExceeded", path });
    return;
  }
  throw new Error("Expected an explicit canonical byte rejection");
}

it("charges canonical tokens at the exact UTF-8 boundary, including escaped surrogates", async () => {
  // JSON.stringify escapes lone halves but a valid pair survives as a scalar.
  // Count bytes on the serialized text, never on the caller's JS string.
  for (const text of [
    "",
    "fence.23:mount/pier",
    "x\u0000y\u001f\u007f",
    "é/Пермь/東京",
    "🪐",
    "\ud800",
    "\udfff",
    "\udfff\ud800",
    "x\ud83d\ude02y",
    "a".repeat(321) + "é",
  ]) {
    const input = { [text]: [text, false, 0, null] };
    const expected = JSON.stringify(input);
    const bytes = Buffer.byteLength(expected, "utf8");
    const exact = { ...defaultInputLimits, maxBytes: bytes };
    expect(canonicalJson(input, exact)).toBe(expected);
    expect(await canonicalHash(input, exact)).toBe(
      createHash("sha256").update(expected).digest("hex"),
    );
    expectLimit(input, bytes - 1, "");
  }
});

it("retains the escaped pointer when UTF-8 exceeds the remaining byte allowance", () => {
  // Start a key/value, leave enough UTF-16 room but one UTF-8 byte too little.
  const key = "a/b~";
  const value = "x".repeat(20) + "🪐";
  const maxBytes = Buffer.byteLength(JSON.stringify({ [key]: value })) - 2;
  expectLimit({ [key]: value }, maxBytes, "/a~1b~0");
});
