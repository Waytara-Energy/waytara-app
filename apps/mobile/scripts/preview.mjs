// Shows the app in a browser, for looking at the design on the computer (the glass is an imitation there). The real thing runs on a phone.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
await import("./map-worker.mjs");
const cli = createRequire(path.join(root, "package.json")).resolve("expo/bin/cli");
spawn(process.execPath, [cli, "start", "--web", "--port", process.argv[2] ?? "8082"], { cwd: root, stdio: "inherit", env: { ...process.env, BROWSER: "none", EXPO_NO_TELEMETRY: "1" } }).on("exit", (c) => process.exit(c ?? 0));
