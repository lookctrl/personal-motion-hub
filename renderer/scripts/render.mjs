import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rendererRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [propsPath, outputPath, compositionId = "MotionStudio"] = process.argv.slice(2);

if (!propsPath || !outputPath) {
  console.error("Usage: npm run render -- <props.json> <output.mp4> [composition-id]");
  process.exit(2);
}

const cli = resolve(rendererRoot, "node_modules/@remotion/cli/remotion-cli.js");
const command = [
  cli,
  "render",
  "src/index.ts",
  compositionId,
  resolve(outputPath),
  "--props",
  resolve(propsPath),
  "--codec=h264",
  "--audio-codec=aac",
  "--crf=18",
  "--overwrite",
  "--concurrency=2",
];

const child = spawn(process.execPath, command, {
  cwd: rendererRoot,
  stdio: "inherit",
});

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
