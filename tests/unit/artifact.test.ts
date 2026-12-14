import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { verifyArtifactBytes } from "@scenurgy/contracts";

it("verifies actual artifact bytes against an independent hash and returns the verified snapshot", async () => {
  const bytes = new TextEncoder().encode("pinned-model-data");
  const expected = createHash("sha256").update(bytes).digest("hex");
  const verified = verifyArtifactBytes(bytes, expected, bytes.length, "/asset");
  bytes.fill(0); // Mutation while Web Crypto is pending must not change the snapshot.
  const actual = await verified;
  expect(new TextDecoder().decode(actual)).toBe("pinned-model-data");
  expect(actual).not.toBe(bytes);
  await expect(verifyArtifactBytes(bytes, expected, bytes.length, "/asset")).rejects.toMatchObject({ code: "InvalidAsset", path: "/asset" });
});

it("distinguishes missing artifact, malformed pin, byte budget and digest mismatch", async () => {
  const digest = createHash("sha256").update("").digest("hex");
  await expect(verifyArtifactBytes(new Uint8Array(), digest, 0, "/pin")).resolves.toEqual(new Uint8Array());
  await expect(verifyArtifactBytes(undefined, digest, 0, "/pin")).rejects.toMatchObject({ code: "PackageUnavailable" });
  await expect(verifyArtifactBytes(new Uint8Array([1]), digest, 0, "/pin")).rejects.toMatchObject({ code: "BudgetExceeded" });
  await expect(verifyArtifactBytes(new Uint8Array(), digest + "\n", 0, "/pin")).rejects.toMatchObject({ code: "InvalidRequirement" });
  await expect(verifyArtifactBytes(new Uint8Array(), digest, -1, "/pin")).rejects.toThrow(RangeError);
});
