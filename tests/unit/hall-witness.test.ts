import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sealHallBuffer } from "../../apps/client/hall/witness";

/** An independent Node digest of literal bytes, not a call through the geometry encoder. */
const sha = (bytes: readonly number[]) =>
  createHash("sha256").update(Uint8Array.from(bytes)).digest("hex");

describe("hall geometry witness encoding", () => {
  it("hashes an owned little-endian snapshot instead of an array length or a mutable view", async () => {
    const samples = new Float32Array([1, -2.5, 0.125]);
    const pending = sealHallBuffer(samples);
    // The first operation must already own its packed bytes when Web Crypto yields. Mutating
    // the source cannot change the geometry fingerprint after the verifier hands it off.
    samples[0] = 9;
    expect(await pending).toEqual({
      format: "f32le",
      items: 3,
      digest: sha([0, 0, 128, 63, 0, 0, 32, 192, 0, 0, 0, 62]),
    });
    expect((await sealHallBuffer(samples)).digest).not.toBe((await pending).digest);
  });

  it("does not confuse ordered index widths, empty descriptors or unlimited buffers", async () => {
    const u16 = await sealHallBuffer(new Uint16Array([0x0123, 0xabcd]));
    const u32 = await sealHallBuffer(new Uint32Array([0x0123, 0xabcd]));
    expect(u16).toEqual({ format: "u16le", items: 2, digest: sha([0x23, 0x01, 0xcd, 0xab]) });
    expect(u32).toEqual({
      format: "u32le",
      items: 2,
      digest: sha([0x23, 0x01, 0, 0, 0xcd, 0xab, 0, 0]),
    });
    // Refuse unbounded or missing evidence before allocating a parallel byte copy.
    await expect(sealHallBuffer(new Float32Array())).rejects.toThrow(/outside admitted bounds/);
    await expect(sealHallBuffer(new Uint32Array(40_001))).rejects.toThrow(
      /outside admitted bounds/,
    );
  });
});
