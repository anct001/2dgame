#!/usr/bin/env node
// Headless probe runner: plays many seeds of the simulation in parallel worker threads and prints
// one JSON row per seed. Much faster than a probe test file, which runs its seeds one after another.
//
//   npm run probe -- <probe.ts> [--seeds 1-32 | --seeds 1,4,9] [--days 180] [--jobs N] [--out rows.jsonl]
//
// A probe module exports `run(seed, opts)` and returns a JSON-able row; see scripts/probes/idle.ts.
// It is loaded through Vite, so it may import src/ TypeScript and data/*.json like the game does.
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { runnerImport } from "vite";

function parse_seeds(text) {
  const out = [];
  for (const part of text.split(",")) {
    const [a, b] = part.split("-").map(Number);
    for (let s = a; s <= (b ?? a); s++) out.push(s);
  }
  return out;
}

function parse_args(argv) {
  const opts = { probe: null, seeds: "1-16", days: 180, jobs: 0, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--seeds") opts.seeds = argv[++i];
    else if (a === "--days") opts.days = Number(argv[++i]);
    else if (a === "--jobs") opts.jobs = Number(argv[++i]);
    else if (a === "--out") opts.out = argv[++i];
    else if (!a.startsWith("--")) opts.probe = a;
  }
  if (!opts.probe) {
    console.error(
      "usage: npm run probe -- <probe.ts> [--seeds 1-32] [--days 180] [--jobs N] [--out f]",
    );
    process.exit(2);
  }
  return opts;
}

async function worker() {
  const { probe, seeds, days } = workerData;
  const { module } = await runnerImport(probe, {
    root: process.cwd(),
    configFile: false,
    logLevel: "error",
  });
  for (const seed of seeds) {
    const t0 = performance.now();
    const row = await module.run(seed, { days });
    parentPort.postMessage({ seed, ms: Math.round(performance.now() - t0), row });
  }
}

async function main() {
  const opts = parse_args(process.argv.slice(2));
  const seeds = parse_seeds(opts.seeds);
  // Leave a couple of cores for the desktop; each worker holds its own copy of the game.
  const jobs = Math.min(seeds.length, opts.jobs || Math.max(1, availableParallelism() - 2));
  const probe = resolve(opts.probe);
  const t0 = performance.now();
  const rows = new Map();
  const shares = Array.from({ length: jobs }, (_, k) => seeds.filter((_, i) => i % jobs === k));
  await Promise.all(
    shares.map(
      (share) =>
        new Promise((done, fail) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { probe, seeds: share, days: opts.days },
          });
          w.on("message", ({ seed, ms, row }) => {
            rows.set(seed, row);
            process.stderr.write(
              `seed ${seed} done in ${(ms / 1000).toFixed(1)} s (${rows.size}/${seeds.length})\n`,
            );
          });
          w.on("error", fail);
          w.on("exit", (code) => (code === 0 ? done() : fail(new Error(`worker exit ${code}`))));
        }),
    ),
  );
  const lines = seeds.map((s) => JSON.stringify({ seed: s, ...rows.get(s) }));
  if (opts.out) writeFileSync(opts.out, lines.join("\n") + "\n");
  else console.log(lines.join("\n"));
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  process.stderr.write(`${seeds.length} seeds × ${opts.days} days on ${jobs} workers: ${secs} s\n`);
}

if (isMainThread) await main();
else await worker();
