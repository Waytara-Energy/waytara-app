// The map library needs its background worker as a file of its own. Inside the app there is no web address to serve it from, so this puts the
// worker's code (from the installed package) into src/map/worker-code.ts and the map starts it from memory. Run before start and type-check.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const dist = path.join(path.dirname(createRequire(import.meta.url).resolve("maplibre-gl/package.json")), "dist");
const code = readFileSync(path.join(dist, "maplibre-gl-worker.mjs"), "utf8");
writeFileSync(path.join(import.meta.dirname, "..", "src", "map", "worker-code.ts"), `// made by scripts/map-worker.mjs\nexport const WORKER_CODE: string = ${JSON.stringify(code)};\n`);
