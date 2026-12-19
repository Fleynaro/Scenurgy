import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { cachePath, contentHash, launch, serve, viewerPort } from "./launcher.mjs";

test("only use an external absolute cache, including paths with shell punctuation", () => {
  for (const folder of [
    "",
    "./cache",
    import.meta.dirname,
    resolve(import.meta.dirname, "../../.ara"),
  ])
    assert.throws(() => cachePath({ SCENURGY_ARA_HOME: folder }));
  const name = "Ara builds & reference";
  assert.ok(cachePath({ SCENURGY_ARA_HOME: join(tmpdir(), name) }).endsWith(name));
});

test("no arbitrary listener, installation side effect or implicit latest for viewer", async (t) => {
  assert.equal(viewerPort(), 5187);
  assert.equal(viewerPort("65535"), 65535);
  for (const invalid of ["", "0", "1023", "65536", "0.0.0.0", "1234 --host", "42e2"])
    assert.throws(() => viewerPort(invalid));
  const prior = process.env.SCENURGY_ARA_HOME;
  const cache = mkdtempSync(join(tmpdir(), "empty-ara-"));
  t.after(() => {
    if (prior === undefined) delete process.env.SCENURGY_ARA_HOME;
    else process.env.SCENURGY_ARA_HOME = prior;
    rmSync(cache, { recursive: true, force: true });
  });
  process.env.SCENURGY_ARA_HOME = cache;
  await assert.rejects(launch("viewer"), /ara:setup/);
  await assert.rejects(launch("latest"), /Expected setup or viewer/);
});

test("receipt catches same-size corruption and changes in relative path", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ara-receipt-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, "base.pack");
  writeFileSync(file, "abc");
  const hash = contentHash(root);
  assert.equal(contentHash(root), hash);
  writeFileSync(file, "abb");
  assert.notEqual(contentHash(root), hash);
  rmSync(file);
  writeFileSync(join(root, "targets.pack"), "abc");
  assert.notEqual(contentHash(root), hash);
});

test("confirm loopback URL only after checking both the app and character data", async () => {
  const requests = [];
  let closed = 0;
  const server = {
    listen() {},
    close() {
      closed++;
    },
  };
  const page = '<script type="module" src="/src/app/main.ts"></script>';
  const viewer = await serve(server, 5190, (url) => {
    requests.push(url);
    return url.endsWith("/app/")
      ? new Response(page)
      : Response.json({ outfits: [1], sliders: [1] });
  });
  assert.equal(viewer, "http://127.0.0.1:5190/app/");
  assert.deepEqual(requests, [viewer, "http://127.0.0.1:5190/assets/catalog.json"]);
  assert.equal(closed, 0);
  await assert.rejects(
    serve(server, 5190, () => new Response("Scenurgy")),
    /builder page/,
  );
  await assert.rejects(
    serve(server, 5190, (url) => (url.endsWith("/app/") ? new Response(page) : Response.json({}))),
    /wardrobe/,
  );
  assert.equal(closed, 2);
});
