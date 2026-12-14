import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync, readSync } from "node:fs";
import { resolve } from "node:path";
import type { Blocker, Checkout, ReleaseInputs } from "./preflight";

const defaultManifest = "test-results/stage1/manifest.json";
const maxManifestBytes = 2 * 1024 * 1024;

type FileResult =
  | { readonly ok: true; readonly data: unknown }
  | {
      readonly ok: false;
      readonly code:
        | "ManifestNotBoundedFile"
        | "ManifestChangedDuringRead"
        | "MissingManifest"
        | "InvalidManifestJson"
        | "ManifestUnreadable";
    };

/**
 * Read a bounded regular file, not a URL, command, socket, or blocking pipe. Prove its size using
 * the same open descriptor and also check one excess byte so concurrent growth cannot bypass the cap.
 * @param path Local path supplied to the command.
 * @returns Parsed JSON data or a stable diagnostic without echoing private file contents.
 */
function readManifest(path: string): FileResult {
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxManifestBytes)
      return { ok: false, code: "ManifestNotBoundedFile" };
    const buffer = Buffer.alloc(Math.min(stat.size, maxManifestBytes) + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const count = readSync(fd, buffer, offset, buffer.length - offset, null);
      if (count === 0) break;
      offset += count;
    }
    if (offset !== stat.size) return { ok: false, code: "ManifestChangedDuringRead" };
    const data: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, offset)),
    );
    return { ok: true, data };
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return { ok: false, code: "MissingManifest" };
    if (error instanceof SyntaxError || error instanceof TypeError)
      return { ok: false, code: "InvalidManifestJson" };
    return { ok: false, code: "ManifestUnreadable" };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** @param value Parsed JSON. @returns True for an object whose fields may be inspected without trusting their types. */
function record(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Collect the actual HEAD and lock, including staged, unstaged and untracked candidate source.
 * Nothing from the manifest is executed or fetched. Git's optional index refresh is disabled; even
 * a failing preflight must not modify tracked files, baselines, generated artifacts or the index.
 * @param cwd Checkout root used by npm.
 * @param argv Optional single '--manifest PATH' pair; all other options fail closed.
 * @returns Local identity and raw declarations, with explicit errors for unavailable observations.
 */
export function collectReleaseInputs(cwd: string, argv: readonly string[]): ReleaseInputs {
  const blockers: Blocker[] = [];
  const scripts = new Set<string>();
  const path =
    argv.length === 0
      ? defaultManifest
      : argv.length === 2 && argv[0] === "--manifest" && argv[1] && !argv[1].startsWith("-")
        ? argv[1]
        : undefined;
  if (path === undefined)
    return { scripts, blockers: [{ code: "InvalidArguments", key: "verify:stage1" }] };

  let checkout: Checkout | undefined;
  try {
    const git = (args: readonly string[]): string =>
      execFileSync("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    const revision = git(["rev-parse", "--verify", "HEAD^{commit}"]);
    const dependencyLockSha256 = createHash("sha256")
      .update(readFileSync(resolve(cwd, "package-lock.json")))
      .digest("hex");
    checkout = { revision, dependencyLockSha256 };
    if (git(["status", "--porcelain=v1", "--untracked-files=normal"]) !== "") {
      blockers.push({ code: "DirtyCheckout", key: "checkout" });
    }
  } catch {
    blockers.push({ code: "CheckoutUnavailable", key: "checkout" });
  }
  try {
    const pkg: unknown = JSON.parse(readFileSync(resolve(cwd, "package.json"), "utf8"));
    if (!record(pkg) || !record(pkg.scripts)) throw new TypeError("invalid scripts");
    // A shell command here would have to come from a future reviewed local runner, not from a report.
    for (const [name, value] of Object.entries(pkg.scripts))
      if (typeof value === "string" && value.length > 0) scripts.add(name);
    const pinnedNode = readFileSync(resolve(cwd, ".nvmrc"), "utf8").trim();
    if (process.versions.node !== pinnedNode)
      blockers.push({ code: "NodeProfileMismatch", key: "checkout/node" });
  } catch {
    blockers.push({ code: "ToolchainUnavailable", key: "checkout/toolchain" });
  }
  const file = readManifest(resolve(cwd, path));
  if (!file.ok) blockers.push({ code: file.code, key: "manifest" });
  return {
    ...(checkout && { checkout }),
    scripts,
    blockers,
    ...(file.ok && { manifest: file.data }),
  };
}
