import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { canonicalJson, canonicalHash, defaultInputLimits } from "@scenurgy/contracts";
import { fingerprint } from "./hash.mjs";
// Exercise pairs, unpaired halves, C0 controls, escapable keys/values, byte
// boundaries and all 65,536 single UTF-16 code units (JSON.stringify oracle).
const values = [
  "",
  "abc",
  '\\"\b\u001f\u007f',
  "é",
  "東京",
  "Пермь",
  "آب",
  "🪐",
  "\ud800",
  "\udfff",
  "\udfff\ud800",
  "x\ud83d\ude02y",
  "a".repeat(321) + "é",
];
const proof = createHash("sha256");
let count = 0,
  canonical = 0,
  rejections = 0;
for (let c = 0; c < 65536; c++) {
  const value = String.fromCharCode(c);
  const want = JSON.stringify(value);
  const got = canonicalJson(value, { ...defaultInputLimits, maxBytes: Buffer.byteLength(want) });
  assert.equal(got, want);
  proof.update(got);
  count++;
}
for (const key of values) {
  for (const text of values) {
    const input = { [key]: [text, 0, false, null] };
    const want = JSON.stringify(input);
    const n = Buffer.byteLength(want);
    assert.equal(
      await canonicalHash(input, { ...defaultInputLimits, maxBytes: n }),
      createHash("sha256").update(want).digest("hex"),
    );
    canonical++;
    for (const maxBytes of new Set([1, 2, 3, 4, 5, n - 1, Math.ceil(n / 2), n, n + 1])) {
      let encoded;
      try {
        encoded = canonicalJson(input, { ...defaultInputLimits, maxBytes });
      } catch (e) {
        assert(maxBytes < n);
        assert.equal(e.code, "BudgetExceeded");
        proof.update(fingerprint([e.code, e.path, e.message]));
        rejections++;
        continue;
      }
      assert(maxBytes >= n);
      assert.equal(encoded, want);
      proof.update(encoded);
    }
  }
}
console.log(JSON.stringify({ count, canonical, rejections, sha256: proof.digest("hex") }));
