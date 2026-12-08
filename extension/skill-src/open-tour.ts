/**
 * Hand-off from a terminal agent (Claude Code, Copilot CLI) to VS Code. Run it after
 * validate-tour.mjs --publish; it plays the workspace's current tour:
 *
 *   node open-tour.mjs [--root <workspace>] [--profile <name>] [--no-install] [--delay <ms>]
 *
 * 1. Reads and validates the tour in this workspace's slot (no id is passed in).
 * 2. Finds the VS Code command line (`code`).
 * 3. Works out the VS Code profile the folder opens in (--profile, else VS Code's own
 *    folder-to-profile record, else the Default profile), then installs the Agent Tour
 *    extension from the Marketplace if that profile lacks it (with --no-install it only
 *    reports that and stops).
 * 4. Runs `code <workspace>`: focuses the window that has the folder open, or opens one.
 * 5. Runs `code --open-url vscode://SuryanshBVerma.agent-tour/start?id=<id>`.
 *
 * Every `code` call goes through execFile-style argument arrays, never a shell string.
 * On Windows `code` is a .cmd file, which Node can only run through cmd.exe, so the
 * arguments are quoted for cmd and anything cmd could expand (%, ", newlines) is refused.
 * AGENT_TOUR_CODE_CLI overrides the command (VS Code Insiders, a custom install, tests).
 *
 * Bundled into plugins/code-tour/skills/code-tour/scripts/open-tour.mjs by
 * `npm run build:skill`; runs with plain node >= 18.
 * Exit codes: 0 start link sent, 1 no valid published tour, 2 usage error,
 * 3 VS Code not found, 4 extension missing or its install failed, 5 a `code` call failed.
 */
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { tourRootProblem, tourSlotPath } from "../src/tourLocation";
import { validateTour } from "../src/tourValidation";

const EXTENSION_ID = "SuryanshBVerma.agent-tour";
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}$/;
const DEFAULT_DELAY_MS = 1500;
const USAGE = "usage: node open-tour.mjs [--root <workspace>] [--profile <name>] [--no-install] [--delay <ms>]";

interface Args {
  root?: string;
  profile?: string;
  install: boolean;
  delayMs: number;
}

function main(argv: string[]): number {
  const args = parseArgs(argv);
  if (!args) {
    console.error(USAGE);
    return 2;
  }
  const root = path.resolve(args.root ?? process.cwd());

  const tour = readPublishedTour(root);
  if (typeof tour === "string") {
    console.error(tour);
    return 1;
  }
  const manual = `Open ${root} in VS Code, then start it from the "Start Tour" notification or run "Agent Tour: Start Tour..." from the Command Palette.`;

  const cli = findCodeCli();
  if (!cli) {
    console.error("VS Code not found: no `code` command on PATH or in the default install locations.");
    console.error(`Install VS Code (https://code.visualstudio.com), then run this again. The tour "${tour.id}" stays published until then.`);
    return 3;
  }
  console.log(`VSCODE: ${cli}`);

  const profile = args.profile ?? detectProfile(root);
  const profileArgs = profile ? ["--profile", profile] : [];
  const profileLabel = profile ? `the "${profile}" profile` : "the Default profile";
  console.log(`PROFILE: ${profile ?? "Default"}${args.profile ? "" : profile ? " (the profile VS Code uses for this folder)" : ""}`);

  const listed = runCode(cli, ["--list-extensions", ...profileArgs], 60_000);
  if (!listed.ok) {
    console.error(`\`code --list-extensions\` failed: ${listed.output}`);
    return 5;
  }
  const installed = listed.output.split(/\r?\n/).some((line) => line.trim().toLowerCase() === EXTENSION_ID.toLowerCase());
  if (installed) {
    console.log(`EXTENSION: ${EXTENSION_ID} is installed in ${profileLabel}`);
  } else if (!args.install) {
    console.error(`EXTENSION MISSING in ${profileLabel}: install it with: code --install-extension ${EXTENSION_ID}${profile ? ` --profile "${profile}"` : ""}`);
    return 4;
  } else {
    console.log(`EXTENSION: installing ${EXTENSION_ID} into ${profileLabel} from the VS Code Marketplace...`);
    const install = runCode(cli, ["--install-extension", EXTENSION_ID, ...profileArgs], 180_000);
    if (!install.ok) {
      console.error(`Installing ${EXTENSION_ID} failed: ${install.output}`);
      console.error("If Marketplace installs are blocked, install agent-tour.vsix from https://github.com/SuryanshBVerma/agent-tour/releases");
      return 4;
    }
    console.log(`EXTENSION: installed ${EXTENSION_ID} into ${profileLabel}`);
  }

  const opened = runCode(cli, [root, ...profileArgs], 60_000);
  if (!opened.ok) {
    console.error(`\`code ${root}\` failed: ${opened.output}`);
    console.error(manual);
    return 5;
  }
  console.log(`OPENED: ${root}`);

  // Give a window that is just starting time to load before the link arrives.
  sleep(args.delayMs);
  const started = runCode(cli, ["--open-url", `vscode://${EXTENSION_ID}/start?id=${tour.id}`], 60_000);
  if (!started.ok) {
    console.error(`\`code --open-url\` failed: ${started.output}`);
    console.error(manual);
    return 5;
  }
  console.log(`STARTED: sent the start link for "${tour.id}" (${tour.title}). If the tour does not appear: ${manual}`);
  return 0;
}

function parseArgs(argv: string[]): Args | undefined {
  const args: Args = { install: true, delayMs: DEFAULT_DELAY_MS };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--root") {
      args.root = argv[++i];
      if (!args.root) {
        return undefined;
      }
    } else if (arg === "--profile") {
      args.profile = argv[++i]?.trim();
      if (!args.profile) {
        return undefined;
      }
    } else if (arg === "--no-install") {
      args.install = false;
    } else if (arg === "--delay") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 0 || value > 30_000) {
        return undefined;
      }
      args.delayMs = value;
    } else {
      return undefined;
    }
  }
  return args;
}

/** The validated tour in this workspace's slot, or a message saying why there is none. */
function readPublishedTour(root: string): { id: string; title: string } | string {
  const problem = tourRootProblem();
  if (problem) {
    return `refusing to use the tour folder: ${problem}`;
  }
  const slot = tourSlotPath(root);
  let text: string;
  try {
    text = fs.readFileSync(slot, "utf8");
  } catch {
    return `no published tour for ${root}. Publish one first with validate-tour.mjs <draft> --publish (run from the same folder).`;
  }
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return `the published tour in ${slot} is not valid JSON; publish it again.`;
  }
  const result = validateTour(data);
  if (!result.ok || !ID_PATTERN.test(result.tour.id)) {
    return `the published tour in ${slot} is invalid; publish it again.`;
  }
  return { id: result.tour.id, title: result.tour.title };
}

/**
 * The name of the profile VS Code opens this folder in, or undefined for the Default profile
 * or when unknown. Best effort: reads VS Code's own record (User/globalStorage/storage.json,
 * an internal file whose format may change), so any problem simply means "Default".
 * Only for stable VS Code; with AGENT_TOUR_CODE_CLI set, pass --profile instead.
 */
function detectProfile(root: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (env.AGENT_TOUR_CODE_CLI?.trim()) {
    return undefined;
  }
  try {
    const userData = process.platform === "win32"
      ? path.join(env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "Code")
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Application Support", "Code")
        : path.join(env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"), "Code");
    const storage = JSON.parse(fs.readFileSync(path.join(userData, "User", "globalStorage", "storage.json"), "utf8"));
    const target = normalizeFolder(root);
    const associations: Record<string, unknown> = storage?.profileAssociations?.workspaces ?? {};
    for (const [uri, location] of Object.entries(associations)) {
      if (!uri.startsWith("file://") || typeof location !== "string") {
        continue;
      }
      let folder = decodeURIComponent(uri.slice("file://".length));
      if (/^\/[a-zA-Z]:/.test(folder)) {
        folder = folder.slice(1); // file:///c:/x -> c:/x
      }
      if (normalizeFolder(folder) !== target) {
        continue;
      }
      const profiles: { location?: unknown; name?: unknown }[] = Array.isArray(storage.userDataProfiles) ? storage.userDataProfiles : [];
      const name = profiles.find((p) => p.location === location)?.name;
      return typeof name === "string" && name ? name : undefined; // __default__profile__ has no entry
    }
  } catch {
    // No VS Code user data, or a format this script does not know.
  }
  return undefined;
}

function normalizeFolder(folder: string): string {
  let resolved = path.resolve(folder);
  try {
    resolved = fs.realpathSync.native(resolved);
  } catch {
    // Not on disk: compare as given.
  }
  const normalized = resolved.replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "win32" || process.platform === "darwin" ? normalized.toLowerCase() : normalized;
}

/** The VS Code command line: the override, then PATH, then the default install locations. */
function findCodeCli(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string | undefined {
  const override = env.AGENT_TOUR_CODE_CLI?.trim();
  if (override) {
    return isFile(override) ? path.resolve(override) : undefined;
  }
  const names = platform === "win32" ? ["code.cmd"] : ["code"];
  const pathVar = env.PATH ?? env.Path ?? "";
  for (const dir of pathVar.split(path.delimiter)) {
    if (!dir) {
      continue;
    }
    for (const name of names) {
      const candidate = path.join(dir.replace(/^"|"$/g, ""), name);
      if (isFile(candidate)) {
        return candidate;
      }
    }
  }
  for (const candidate of defaultLocations(env, platform)) {
    if (isFile(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function defaultLocations(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  if (platform === "win32") {
    const roots = [
      env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs"),
      env.ProgramFiles,
      env["ProgramFiles(x86)"],
    ].filter((dir): dir is string => !!dir);
    return roots.map((dir) => path.join(dir, "Microsoft VS Code", "bin", "code.cmd"));
  }
  if (platform === "darwin") {
    const app = path.join("Visual Studio Code.app", "Contents", "Resources", "app", "bin", "code");
    return [path.join("/Applications", app), path.join(os.homedir(), "Applications", app)];
  }
  return ["/usr/bin/code", "/usr/local/bin/code", "/snap/bin/code", "/usr/share/code/bin/code"];
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

interface CodeResult {
  ok: boolean;
  output: string;
}

/** Runs the VS Code command line with an argument array and waits for it. */
function runCode(cli: string, args: string[], timeoutMs: number): CodeResult {
  let command = cli;
  let commandArgs = args;
  let verbatim = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(cli)) {
    // cmd.exe expands %VAR% even inside quotes and cannot quote a literal ", so refuse both.
    const unsafe = [cli, ...args].find((value) => /["%\r\n]/.test(value));
    if (unsafe !== undefined) {
      return { ok: false, output: `refusing to pass ${JSON.stringify(unsafe)} to cmd.exe (contains ", % or a line break)` };
    }
    command = process.env.ComSpec || "cmd.exe";
    commandArgs = ["/d", "/s", "/c", `"${[cli, ...args].map((value) => `"${value}"`).join(" ")}"`];
    verbatim = true;
  }
  const result = spawnSync(command, commandArgs, {
    encoding: "utf8",
    timeout: timeoutMs,
    windowsHide: true,
    windowsVerbatimArguments: verbatim,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  if (result.error) {
    return { ok: false, output: result.error.message };
  }
  if (result.status !== 0) {
    return { ok: false, output: output || `exit code ${result.status ?? result.signal}` };
  }
  return { ok: true, output };
}

function sleep(ms: number): void {
  if (ms > 0) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  }
}

process.exitCode = main(process.argv.slice(2));
