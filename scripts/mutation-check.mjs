#!/usr/bin/env node
// Mutation check for the core logic: break each line of src/core/ in a small way (flip a comparison,
// `&&` to `||`, true to false, ...), run the unit tests, and report the changes no test noticed. Line
// coverage says a line runs; this says a test would fail if it went wrong.
//
// Each change runs only the test files that import its file, directly or through other files under
// src/, all in one Node process: starting a process per test file cost far more than the tests
// themselves (PAT-185). A change in a file no test imports is reported as not caught without a run.
//
// Works on scratch copies in the system temp folder (one per worker); the working tree is only read.
// Survivors that make no difference (an equivalent change) are listed in scripts/mutation-allow.json
// with a reason, and reported apart from the real gaps.
//
// No test process outlives the check (PAT-197): each runs in its own process group, killed whole on a
// per-change timeout, when the whole run passes its deadline, or when the check is stopped; and each
// carries a CPU-time limit, so one a mutation sent into an endless loop ends by itself even if the
// check was killed outright and nothing is left to stop it.
//
// Usage: node scripts/mutation-check.mjs [--files a.ts,b.ts] [--jobs N] [--json out.json] [--keep] [--timeout M]
//   --files    only these src/core files (names, comma-separated); default all of them
//   --jobs     parallel workers; default the number of CPUs less one
//   --json     also write every mutant and its result to this file
//   --keep     leave the scratch copies in place (their paths are printed)
//   --timeout  stop the whole run after this many minutes; default 25
// Exit code: 0 when no unexplained survivor is left, 1 otherwise, 2 when the tests fail unmutated,
// 3 when the run passed its deadline.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = "src/core";
/** One test run (one change) is killed after this long; a timeout counts as caught. */
const TIMEOUT_MS = 60_000;
/** Default deadline for the whole run, in minutes. */
const RUN_TIMEOUT_MIN = 25;
/** CPU seconds a test process may use before the system kills it, even with this script gone. */
const CPU_LIMIT_S = 25 * 60;

function args() {
  const a = process.argv.slice(2);
  const get = (name) => { const i = a.indexOf(name); return i >= 0 ? a[i + 1] : undefined; };
  return {
    files: get("--files")?.split(",").map((f) => f.trim()).filter(Boolean),
    jobs: Math.max(1, Number(get("--jobs")) || Math.max(1, availableParallelism() - 1)),
    json: get("--json"),
    keep: a.includes("--keep"),
    timeoutMin: Number(get("--timeout")) > 0 ? Number(get("--timeout")) : RUN_TIMEOUT_MIN,
  };
}

/**
 * The mutation operators. Each `find` is a global regex; every match on a line is its own mutant.
 * Spaces around operators keep generics (`Map<string, X>`) and arrows (`=>`) out of reach.
 */
export const OPERATORS = [
  { name: "=== → !==", find: /===/g, to: "!==" },
  { name: "!== → ===", find: /!==/g, to: "===" },
  { name: "< → <=", find: / < /g, to: " <= " },
  { name: "<= → <", find: / <= /g, to: " < " },
  { name: "> → >=", find: / > /g, to: " >= " },
  { name: ">= → >", find: / >= /g, to: " > " },
  { name: "&& → ||", find: / && /g, to: " || " },
  { name: "|| → &&", find: / \|\| /g, to: " && " },
  { name: "?? → ||", find: / \?\? /g, to: " || " },
  { name: "true → false", find: /\btrue\b/g, to: "false" },
  { name: "false → true", find: /\bfalse\b/g, to: "true" },
  { name: "+ 1 → - 1", find: / \+ 1\b/g, to: " - 1" },
  { name: "- 1 → + 1", find: / - 1\b/g, to: " + 1" },
  { name: "min → max", find: /Math\.min\(/g, to: "Math.max(" },
  { name: "max → min", find: /Math\.max\(/g, to: "Math.min(" },
  { name: "drop .trim()", find: /\.trim\(\)/g, to: "" },
  { name: "drop .toLowerCase()", find: /\.toLowerCase\(\)/g, to: "" },
  { name: "return → undefined", find: /\breturn (?!;)[^;]+;/g, to: "return undefined;" },
];

/** Lines no mutant is made on: comments, imports and exports of names, type declarations. */
function skipped(text) {
  const t = text.trim();
  return t === "" || t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("import ")
    || /^export (\{|\*|type )/.test(t) || /^(export )?(interface|type) /.test(t);
}

/** Every mutant of one file: its line (1-based), the operator, and the mutated line. */
export function mutantsOf(file, source) {
  const out = [];
  source.split("\n").forEach((text, i) => {
    if (skipped(text)) return;
    for (const op of OPERATORS) {
      for (const m of text.matchAll(op.find)) {
        const mutated = text.slice(0, m.index) + op.to + text.slice(m.index + m[0].length);
        if (mutated !== text) out.push({ file, line: i + 1, op: op.name, original: text, mutated });
      }
    }
  });
  return out;
}

/** Every unit test file, as a path relative to the repository (`test/a.test.ts`). */
function testFiles() {
  return readdirSync(join(root, "test"), { recursive: true })
    .map(String).filter((f) => f.endsWith(".test.ts")).map((f) => join("test", f)).sort();
}

/** Static and dynamic imports of relative paths: `from "./x"`, `import("./x.ts")`, `import "./x"`. */
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g;

/** The file a relative import names, trying it as written and with `.ts` or `/index.ts`. */
function resolveImport(from, spec) {
  const base = resolve(dirname(from), spec);
  return [base, `${base}.ts`, join(base, "index.ts")].find((p) => existsSync(p) && statSync(p).isFile());
}

/**
 * For each core file, the test files that load it: those that import it, directly or through other
 * files in the repository. Only those tests can catch a change to it.
 */
export function testsByCoreFile(tests, repo = root) {
  const byCore = new Map();
  for (const test of tests) {
    const seen = new Set();
    const stack = [join(repo, test)];
    while (stack.length) {
      const file = stack.pop();
      if (seen.has(file)) continue;
      seen.add(file);
      for (const m of readFileSync(file, "utf8").matchAll(IMPORT)) {
        const dep = resolveImport(file, m[1]);
        if (dep && !relative(repo, dep).startsWith("..")) stack.push(dep);
      }
    }
    for (const file of seen) {
      const rel = relative(join(repo, CORE), file);
      if (rel.startsWith("..") || rel.includes("/")) continue;
      if (!byCore.has(rel)) byCore.set(rel, []);
      byCore.get(rel).push(test);
    }
  }
  return byCore;
}

/** A scratch copy holding what the tests need, with node_modules linked rather than copied. */
function scratchCopy() {
  const dir = mkdtempSync(join(tmpdir(), "patchwork-mutation-"));
  for (const p of ["src", "test", "package.json", "tsconfig.json"]) cpSync(join(root, p), join(dir, p), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  return dir;
}

/** Process groups of the test runs still going, so they can all be killed at once. */
const running = new Set();

/** Kill a test run and everything it started: it leads its own process group. */
function killGroup(pid) {
  try { process.kill(-pid, "SIGKILL"); } catch { /* already gone */ }
}

function killAll() {
  for (const pid of running) killGroup(pid);
  running.clear();
}

/**
 * The command for one test run. Off Windows it goes through `sh` to set a CPU-time limit first, so
 * the system kills the run by itself if it loops after this script has died.
 */
export function testCommand(node, files, cpuLimit = CPU_LIMIT_S) {
  const argv = [node, "--test", "--test-isolation=none", "--test-reporter=dot", ...files];
  if (process.platform === "win32") return argv;
  return ["/bin/sh", "-c", `ulimit -t ${cpuLimit} && exec "$@"`, "sh", ...argv];
}

/**
 * Run these test files in `dir`, all in one process; resolves true when they pass. A timeout counts
 * as a failure. One process is safe: each run is its own `node --test`, so nothing carries over from
 * one change to the next, and the unit tests pass when run together.
 */
function runTests(dir, files) {
  return new Promise((done) => {
    const [cmd, ...argv] = testCommand(process.execPath, files);
    const child = spawn(cmd, argv, { cwd: dir, stdio: "ignore", detached: process.platform !== "win32" });
    running.add(child.pid);
    const timer = setTimeout(() => killGroup(child.pid), TIMEOUT_MS);
    child.on("exit", (code) => {
      clearTimeout(timer);
      killGroup(child.pid);
      running.delete(child.pid);
      done(code === 0);
    });
  });
}

function loadAllow() {
  try {
    return JSON.parse(readFileSync(join(root, "scripts/mutation-allow.json"), "utf8"));
  } catch {
    return [];
  }
}

/** An allowlist entry names the file, the operator and the original line's text (trimmed), so it survives line moves. */
const allowed = (allow, m) => allow.find((a) => a.file === m.file && a.op === m.op && a.text === m.original.trim());

async function main() {
  const opts = args();
  const names = readdirSync(join(root, CORE)).filter((f) => f.endsWith(".ts") && (!opts.files || opts.files.includes(f))).sort();
  if (opts.files) for (const f of opts.files) if (!names.includes(f)) { console.error(`No such core file: ${f}`); process.exit(2); }
  const mutants = names.flatMap((f) => mutantsOf(f, readFileSync(join(root, CORE, f), "utf8")));
  const allTests = testFiles();
  const byCore = testsByCoreFile(allTests);
  const untested = names.filter((f) => !byCore.has(f));

  const workers = Array.from({ length: Math.min(opts.jobs, mutants.length || 1) }, scratchCopy);
  const cleanup = () => {
    killAll();
    if (!opts.keep) for (const d of workers) rmSync(d, { recursive: true, force: true });
  };
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) {
    process.on(signal, () => { cleanup(); process.exit(code); });
  }
  process.on("exit", killAll);
  const deadline = setTimeout(() => {
    console.error(`The mutation check passed its ${opts.timeoutMin}-minute deadline and was stopped; no result.`);
    cleanup();
    process.exit(3);
  }, opts.timeoutMin * 60_000);

  if (!(await runTests(workers[0], allTests))) {
    console.error("The unit tests fail before any change: fix them first.");
    cleanup();
    process.exit(2);
  }

  const started = Date.now();
  let next = 0;
  let done = 0;
  const work = async (dir) => {
    while (next < mutants.length) {
      const m = mutants[next++];
      const tests = byCore.get(m.file) ?? [];
      m.tests = tests.length;
      if (!tests.length) { m.killed = false; done++; continue; }
      const path = join(dir, CORE, m.file);
      const source = readFileSync(path, "utf8");
      const lines = source.split("\n");
      lines[m.line - 1] = m.mutated;
      writeFileSync(path, lines.join("\n"));
      m.killed = !(await runTests(dir, tests));
      writeFileSync(path, source);
      done++;
      if (process.stderr.isTTY) process.stderr.write(`\r${done} / ${mutants.length}`);
    }
  };
  await Promise.all(workers.map(work));
  if (process.stderr.isTTY) process.stderr.write("\r");

  const allow = loadAllow();
  const survivors = mutants.filter((m) => !m.killed);
  const explained = survivors.filter((m) => allowed(allow, m));
  const gaps = survivors.filter((m) => !allowed(allow, m));
  const killed = mutants.length - survivors.length;
  const pct = (n) => (mutants.length ? (100 * n / mutants.length).toFixed(1) : "100.0");

  console.log(`Mutation check of ${CORE}: ${mutants.length} changes in ${names.length} files, ${Math.round((Date.now() - started) / 1000)} s.`);
  console.log(`Caught by a test: ${killed} (${pct(killed)}%). Make no difference (allowlist): ${explained.length}. Not caught: ${gaps.length}.`);
  console.log(`Score, allowlisted counted as caught: ${pct(killed + explained.length)}%.`);
  if (untested.length) console.log(`No test imports: ${untested.join(", ")}; their changes count as not caught.`);
  if (gaps.length) {
    console.log("\nNot caught by any test:");
    let file = "";
    for (const m of gaps) {
      if (m.file !== file) { file = m.file; console.log(`\n${CORE}/${file}`); }
      console.log(`  ${String(m.line).padStart(4)}  ${m.op.padEnd(20)} ${m.original.trim()}`);
    }
  }
  const stale = allow.filter((a) => !survivors.some((m) => allowed([a], m)) && names.includes(a.file));
  if (stale.length) {
    console.log("\nAllowlist entries that no longer match a survivor (remove them):");
    for (const a of stale) console.log(`  ${a.file}  ${a.op}  ${a.text}`);
  }
  if (opts.json) writeFileSync(opts.json, JSON.stringify(mutants, null, 2));
  if (opts.keep) console.log(`\nScratch copies kept: ${workers.join(", ")}`);
  clearTimeout(deadline);
  cleanup();
  process.exit(gaps.length ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
