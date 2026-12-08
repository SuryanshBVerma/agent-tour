// Tests the bundled hand-off script exactly as agents run it: `node open-tour.mjs ...`.
// A fake `code` command records its arguments, so no real VS Code is started.
// Run with `npm run test:skill` (compiles and builds the bundles first).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const scripts = join(here, "..", "..", "plugins", "code-tour", "skills", "code-tour", "scripts");
const openTour = join(scripts, "open-tour.mjs");
const validator = join(scripts, "validate-tour.mjs");
const fixture = join(here, "..", "test", "fixtures", "sample-workspace");
const sample = join(here, "..", "test", "fixtures", "tours", "2026-09-25-rate-limiting.json");
const { tourSlotPath } = createRequire(import.meta.url)("../out/src/tourLocation.js");
const EXTENSION = "SuryanshBVerma.agent-tour";
const START_URL = `vscode://${EXTENSION}/start?id=2026-09-25-rate-limiting`;

let root;      // a workspace with a published tour
let empty;     // a workspace without one
let bin;       // holds the fake `code`
let fakeCli;
let log;

before(() => {
  root = mkdtempSync(join(tmpdir(), "agent-tour-open-"));
  for (const file of ["src/middleware/rateLimit.ts", "src/router.ts", "test/rateLimit.test.ts"]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), readFileSync(join(fixture, file)));
  }
  const published = spawnSync(process.execPath, [validator, sample, "--publish"], { cwd: root, encoding: "utf8" });
  assert.equal(published.status, 0, published.stdout + published.stderr);
  empty = mkdtempSync(join(tmpdir(), "agent-tour-open-empty-"));

  bin = mkdtempSync(join(tmpdir(), "agent-tour-fake-code-"));
  log = join(bin, "calls.log");
  const fake = join(bin, "fake-code.mjs");
  writeFileSync(fake, [
    'import { appendFileSync } from "node:fs";',
    "const args = process.argv.slice(2);",
    "appendFileSync(process.env.FAKE_CODE_LOG, JSON.stringify(args) + '\\n');",
    "if (args[0] === '--list-extensions') console.log(process.env.FAKE_CODE_EXTENSIONS ?? '');",
    "if (args[0] === '--install-extension' && process.env.FAKE_CODE_FAIL_INSTALL) { console.error('offline'); process.exit(1); }",
  ].join("\n"));
  if (process.platform === "win32") {
    fakeCli = join(bin, "code.cmd");
    writeFileSync(fakeCli, `@"${process.execPath}" "${fake}" %*\r\n`);
  } else {
    fakeCli = join(bin, "code");
    writeFileSync(fakeCli, `#!/bin/sh\nexec "${process.execPath}" "${fake}" "$@"\n`);
    chmodSync(fakeCli, 0o755);
  }
});

beforeEach(() => rmSync(log, { force: true }));

after(() => {
  rmSync(tourSlotPath(root), { force: true });
  for (const dir of [root, empty, bin]) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Runs open-tour.mjs from `cwd` with the fake `code`; `env` entries set to undefined are removed. */
function run(args, { cwd = root, env = {} } = {}) {
  const merged = { ...process.env, AGENT_TOUR_CODE_CLI: fakeCli, FAKE_CODE_LOG: log, FAKE_CODE_EXTENSIONS: "", ...env };
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined) delete merged[key];
  }
  const result = spawnSync(process.execPath, [openTour, "--delay", "0", ...args], { cwd, env: merged, encoding: "utf8" });
  const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
  return { code: result.status, out: result.stdout + result.stderr, calls };
}

describe("open-tour.mjs", () => {
  it("opens the workspace and sends the start link when the extension is installed", () => {
    const { code, out, calls } = run([], { env: { FAKE_CODE_EXTENSIONS: `ms-python.python\n${EXTENSION.toLowerCase()}` } });
    assert.equal(code, 0, out);
    assert.deepEqual(calls, [["--list-extensions"], [root], ["--open-url", START_URL]]);
    assert.match(out, /EXTENSION: .* is installed/);
    assert.match(out, /STARTED: .*2026-09-25-rate-limiting/);
  });

  it("installs the extension from the Marketplace when it is missing", () => {
    const { code, out, calls } = run([]);
    assert.equal(code, 0, out);
    assert.deepEqual(calls, [["--list-extensions"], ["--install-extension", EXTENSION], [root], ["--open-url", START_URL]]);
    assert.match(out, /EXTENSION: installed/);
  });

  it("with --no-install only reports a missing extension", () => {
    const { code, out, calls } = run(["--no-install"]);
    assert.equal(code, 4, out);
    assert.deepEqual(calls, [["--list-extensions"]]);
    assert.match(out, /code --install-extension SuryanshBVerma\.agent-tour/);
  });

  it("stops when the install fails and points to the .vsix", () => {
    const { code, out, calls } = run([], { env: { FAKE_CODE_FAIL_INSTALL: "1" } });
    assert.equal(code, 4, out);
    assert.equal(calls.length, 2);
    assert.match(out, /offline/);
    assert.match(out, /releases/);
  });

  it("uses --root instead of the current directory", () => {
    const { code, out, calls } = run(["--root", root], { cwd: empty, env: { FAKE_CODE_EXTENSIONS: EXTENSION } });
    assert.equal(code, 0, out);
    assert.deepEqual(calls[1], [root]);
  });

  it("refuses to run without a published tour, before touching VS Code", () => {
    const { code, out, calls } = run([], { cwd: empty });
    assert.equal(code, 1, out);
    assert.equal(calls.length, 0);
    assert.match(out, /no published tour/);
  });

  it("refuses a published tour that is no longer valid", () => {
    const slot = tourSlotPath(empty);
    writeFileSync(slot, JSON.stringify({ id: "Not Valid" }));
    try {
      const { code, out, calls } = run([], { cwd: empty });
      assert.equal(code, 1, out);
      assert.equal(calls.length, 0);
      assert.match(out, /invalid/);
    } finally {
      rmSync(slot, { force: true });
    }
  });

  it("reports VS Code as not found", () => {
    const { code, out } = run([], { env: { AGENT_TOUR_CODE_CLI: join(bin, "no-such-code") } });
    assert.equal(code, 3, out);
    assert.match(out, /VS Code not found/);
    assert.match(out, /stays published/);
  });

  /** Env that finds the fake `code` on PATH and reads VS Code user data from `userData`. */
  function pathEnv(userData) {
    const env = { AGENT_TOUR_CODE_CLI: undefined, FAKE_CODE_EXTENSIONS: EXTENSION, APPDATA: userData, XDG_CONFIG_HOME: userData };
    for (const key of Object.keys(process.env).filter((k) => k.toUpperCase() === "PATH")) env[key] = undefined;
    env.PATH = bin;
    return env;
  }

  it("finds `code` on PATH and uses the Default profile when VS Code has no record", () => {
    const { code, out, calls } = run([], { env: pathEnv(join(bin, "no-user-data")) });
    assert.equal(code, 0, out);
    assert.ok(out.includes(`VSCODE: ${fakeCli}`), out);
    assert.match(out, /PROFILE: Default/);
    assert.deepEqual(calls[0], ["--list-extensions"]);
  });

  it("uses the profile VS Code records for the folder", { skip: process.platform === "darwin" && "user data is under the home folder on macOS" }, () => {
    const userData = join(bin, "user-data");
    mkdirSync(join(userData, "Code", "User", "globalStorage"), { recursive: true });
    writeFileSync(join(userData, "Code", "User", "globalStorage", "storage.json"), JSON.stringify({
      userDataProfiles: [{ location: "-1a2b3c", name: "Work" }],
      profileAssociations: { workspaces: { [pathToFileURL(empty).href]: "__default__profile__", [pathToFileURL(root).href]: "-1a2b3c" } },
    }));
    const { code, out, calls } = run([], { env: { ...pathEnv(userData), FAKE_CODE_EXTENSIONS: "" } });
    assert.equal(code, 0, out);
    assert.match(out, /PROFILE: Work/);
    assert.deepEqual(calls, [
      ["--list-extensions", "--profile", "Work"],
      ["--install-extension", EXTENSION, "--profile", "Work"],
      [root, "--profile", "Work"],
      ["--open-url", START_URL],
    ]);
  });

  it("--profile overrides detection", () => {
    const { code, out, calls } = run(["--profile", "Agents"], { env: { FAKE_CODE_EXTENSIONS: EXTENSION } });
    assert.equal(code, 0, out);
    assert.deepEqual(calls, [["--list-extensions", "--profile", "Agents"], [root, "--profile", "Agents"], ["--open-url", START_URL]]);
  });

  it("refuses to pass a % path through cmd.exe (Windows)", { skip: process.platform !== "win32" && "cmd.exe is Windows only" }, () => {
    const odd = mkdtempSync(join(tmpdir(), "agent-tour-100%PATH%-"));
    const slot = tourSlotPath(odd);
    writeFileSync(slot, readFileSync(sample));
    try {
      const { code, out, calls } = run(["--root", odd], { env: { FAKE_CODE_EXTENSIONS: EXTENSION } });
      assert.equal(code, 5, out);
      assert.equal(calls.length, 1); // --list-extensions only
      assert.match(out, /refusing to pass/);
    } finally {
      rmSync(slot, { force: true });
      rmSync(odd, { recursive: true, force: true });
    }
  });

  it("prints usage and exits 2 on unknown arguments", () => {
    for (const args of [["--bogus"], ["--root"], ["--profile"], ["--delay", "-5"]]) {
      const { code, out, calls } = run(args);
      assert.equal(code, 2, out);
      assert.equal(calls.length, 0);
    }
  });
});
