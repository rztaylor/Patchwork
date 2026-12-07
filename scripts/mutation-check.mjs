#!/usr/bin/env node
// Mutation check for the core logic: break each line of src/core/ in a small way (flip a comparison,
// `&&` to `||`, true to false, ...), run the unit tests, and report the changes no test noticed. Line
// coverage says a line runs; this says a test would fail if it went wrong.
//
// Works on scratch copies in the system temp folder (one per worker); the working tree is only read.
// Survivors that make no difference (an equivalent change) are listed in scripts/mutation-allow.json
// with a reason, and reported apart from the real gaps.
//
// Usage: node scripts/mutation-check.mjs [--files a.ts,b.ts] [--jobs N] [--json out.json] [--keep]
//   --files  only these src/core files (names, comma-separated); default all of them
//   --jobs   parallel workers; default the number of CPUs less one
//   --json   also write every mutant and its result to this file
//   --keep   leave the scratch copies in place (their paths are printed)
// Exit code: 0 when no unexplained survivor is left, 1 otherwise, 2 when the tests fail unmutated.
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = "src/core";
const TIMEOUT_MS = 60_000;

function args() {
  const a = process.argv.slice(2);
  const get = (name) => { const i = a.indexOf(name); return i >= 0 ? a[i + 1] : undefined; };
  return {
    files: get("--files")?.split(",").map((f) => f.trim()).filter(Boolean),
    jobs: Math.max(1, Number(get("--jobs")) || Math.max(1, availableParallelism() - 1)),
    json: get("--json"),
    keep: a.includes("--keep"),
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

/** A scratch copy holding what the tests need, with node_modules linked rather than copied. */
function scratchCopy() {
  const dir = mkdtempSync(join(tmpdir(), "patchwork-mutation-"));
  for (const p of ["src", "test", "package.json", "tsconfig.json"]) cpSync(join(root, p), join(dir, p), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  return dir;
}

/** Run the unit tests in `dir`; resolves true when they pass. A timeout counts as a failure. */
function runTests(dir) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", "--test-reporter=dot", "test/**/*.test.ts"], { cwd: dir, stdio: "ignore" });
    const timer = setTimeout(() => child.kill("SIGKILL"), TIMEOUT_MS);
    child.on("exit", (code) => { clearTimeout(timer); resolve(code === 0); });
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

  const workers = Array.from({ length: Math.min(opts.jobs, mutants.length || 1) }, scratchCopy);
  const cleanup = () => { if (!opts.keep) for (const d of workers) rmSync(d, { recursive: true, force: true }); };
  process.on("SIGINT", () => { cleanup(); process.exit(130); });

  if (!(await runTests(workers[0]))) {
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
      const path = join(dir, CORE, m.file);
      const source = readFileSync(path, "utf8");
      const lines = source.split("\n");
      lines[m.line - 1] = m.mutated;
      writeFileSync(path, lines.join("\n"));
      m.killed = !(await runTests(dir));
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
  cleanup();
  process.exit(gaps.length ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
