import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import {
  localChainedClosure,
  localCrossPackComposition,
  localSignedFeedback,
  localStage1Profile,
} from "../../../tools/stage1/local-profile";

const entry = resolve("tools/stage1/local.mjs");
const scope = {
  releaseAuthority: false,
  scope: "local-stage1-source",
};

/** A negative-only runner can exit successfully without running a single test.
 * It must never stand in for the actual public furnishing fixtures. */
function checkout() {
  const cwd = mkdtempSync(join(tmpdir(), "stage1-local-"));
  const git = (...args: readonly string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "user.name=Test",
        "-c",
        "user.email=fixture@example.invalid",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    ).trim();
  git("init", "--quiet");
  const node = join(cwd, ".nvmrc");
  writeFileSync(node, process.versions.node);
  writeFileSync(join(cwd, ".gitignore"), "node_modules/\n");
  writeFileSync(join(cwd, "package-lock.json"), "{}");
  git("add", ".");
  git("commit", "-qm", "temporary negative local profile");
  const modules = join(cwd, "node_modules", "vitest");
  mkdirSync(modules, { recursive: true });
  const called = join(modules, "called");
  writeFileSync(
    join(modules, "vitest.mjs"),
    `import { writeFileSync } from "node:fs";
writeFileSync(new URL("./called", import.meta.url), JSON.stringify(process.argv.slice(2)));
console.log(JSON.stringify({ success: true, testResults: [] }));`,
  );
  return {
    called,
    cwd,
    git,
    node,
    run: (...args: readonly string[]) => {
      const reply = spawnSync(process.execPath, ["--experimental-strip-types", entry, ...args], {
        cwd,
        encoding: "utf8",
        timeout: 10_000,
      });
      const report: unknown = JSON.parse(reply.stdout);
      return { exit: reply.status, report };
    },
  };
}

it("cannot represent zero executed fixture cases as a local pass even with a zero child exit", () => {
  const candidate = checkout();
  try {
    const result = candidate.run();
    expect(result).toMatchObject({
      exit: 1,
      report: {
        ...scope,
        assertion: localStage1Profile.assertion,
        status: "failed",
        passedCases: 0,
        source: { dirty: false, revision: candidate.git("rev-parse", "HEAD") },
        cases: localStage1Profile.fixtures.map((c) => ({
          ...c,
          status: "not-run",
          diagnostic: "Expected exactly one result; got 0",
        })),
      },
    });
    expect(result.report).toHaveProperty(
      "testReportSha256",
      expect.stringMatching(/^[a-f0-9]{64}$/u),
    );
    expect(existsSync(candidate.called)).toBe(true);
    expect(candidate.git("status", "--porcelain")).toBe("");
  } finally {
    rmSync(candidate.cwd, { recursive: true, force: true });
  }
});

it("will not dispatch arbitrary fixture flags, accept a dirty checkout or ignore the runtime pin", () => {
  const candidate = checkout();
  try {
    for (const args of [
      ["--manifest", "self-approved.json"],
      ["--update-snapshots"],
      ["--case", "different"],
      ["--profile", ".*"],
      ["--profile", "../signed-fixtures"],
      ["--profile", localSignedFeedback.profile, "--update-snapshots"],
      ["--profile"],
    ]) {
      expect(candidate.run(...args)).toMatchObject({
        exit: 2,
        report: {
          ...scope,
          status: "blocked",
          issues: ["Use no arguments or one exact checked-in --profile key."],
        },
      });
    }
    expect(existsSync(candidate.called)).toBe(false);
    writeFileSync(candidate.node, "unapproved runtime");
    expect(candidate.run()).toMatchObject({
      exit: 2,
      report: { ...scope, status: "blocked", passedCases: 0, source: { dirty: true } },
    });
    expect(existsSync(candidate.called)).toBe(false);
    candidate.git("add", ".nvmrc");
    candidate.git("commit", "-qm", "unavailable profile");
    expect(candidate.run()).toMatchObject({
      exit: 2,
      report: {
        ...scope,
        status: "blocked",
        passedCases: 0,
        source: { dirty: false },
        issues: ["Use the exact Node version in .nvmrc."],
      },
    });
    expect(existsSync(candidate.called)).toBe(false);
  } finally {
    rmSync(candidate.cwd, { recursive: true, force: true });
  }
});

it("selects only the four original production cases for the named source feedback profile", () => {
  const candidate = checkout();
  try {
    const result = candidate.run("--profile", localSignedFeedback.profile);
    expect(existsSync(candidate.called)).toBe(true);
    expect(result).toMatchObject({
      exit: 1,
      report: {
        ...scope,
        assertion: localSignedFeedback.assertion,
        profile: localSignedFeedback.profile,
        status: "failed",
        passedCases: 0,
        cases: localSignedFeedback.fixtures.map((c) => ({ ...c, status: "not-run" })),
      },
    });
    expect(candidate.git("status", "--porcelain")).toBe("");
  } finally {
    rmSync(candidate.cwd, { recursive: true, force: true });
  }
});

it.each([localCrossPackComposition, localChainedClosure])(
  "$profile runs only named cases on one worker",
  (selected) => {
    const candidate = checkout();
    try {
      const result = candidate.run("--profile", selected.profile);
      expect(result).toMatchObject({
        exit: 1,
        report: {
          ...scope,
          assertion: selected.assertion,
          profile: selected.profile,
          status: "failed",
          passedCases: 0,
          cases: selected.fixtures.map((c) => ({ ...c, status: "not-run" })),
        },
      });
      // Escaped exact test titles and checked files are the complete child
      // scope. The deliberately empty runner cannot attest any of them.
      const args: unknown = JSON.parse(readFileSync(candidate.called, "utf8"));
      if (!Array.isArray(args)) throw Error("Missing bounded child arguments");
      const flags: readonly unknown[] = args;
      expect(flags).toContain("--minWorkers=1");
      expect(flags).toContain("--maxWorkers=1");
      expect(flags).toContain("--no-file-parallelism");
      const pattern = flags[flags.indexOf("--testNamePattern") + 1];
      if (typeof pattern !== "string") throw Error("Missing checked-in title filter");
      const filter = new RegExp(pattern, "u");
      for (const { title } of selected.fixtures) {
        expect(filter.test(title)).toBe(true);
        expect(filter.test(title + " edited")).toBe(false);
      }
      expect(flags.slice(flags.indexOf("--testNamePattern") + 2)).toEqual([
        ...new Set(selected.fixtures.map(({ file }) => file)),
      ]);
      expect(candidate.git("status", "--porcelain")).toBe("");
    } finally {
      rmSync(candidate.cwd, { recursive: true, force: true });
    }
  },
);
