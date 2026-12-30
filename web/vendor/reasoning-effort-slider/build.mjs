import { build } from "esbuild";
import { compile } from "svelte/compiler";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";

await mkdir("dist", { recursive: true });
const adapters = ["react", "vue", "svelte", "solid", "preact", "vanilla"];
const licenses = new Set();
const common = {
  bundle: true,
  write: false,
  metafile: true,
  platform: "browser",
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  minify: true,
  legalComments: "inline",
  conditions: ["browser", "production"],
  define: {
    "process.env.NODE_ENV": '"production"',
    __VUE_OPTIONS_API__: "false",
    __VUE_PROD_DEVTOOLS__: "false",
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false",
  },
  plugins: [
    {
      name: "svelte",
      setup(builder) {
        builder.onLoad({ filter: /\.svelte$/ }, async (args) => {
          const { js } = compile(await readFile(args.path, "utf8"), {
            filename: args.path,
            generate: "client",
            dev: false,
          });
          return { contents: js.code, loader: "js" };
        });
      },
    },
  ],
};
async function pack(entry, name) {
  const result = await build({ ...common, globalName: name, entryPoints: [entry] });
  for (const file of Object.keys(result.metafile.inputs)) {
    const match = file.match(/^(.*?node_modules\/(?:@[^/]+\/)?[^/]+)/);
    if (match) licenses.add(match[1]);
  }
  return result.outputFiles[0].text;
}
const checker =
  '<main><section id="sample"></section><section id="mirror"></section><nav>' +
  '<label><input id="disable" type="checkbox">禁用主滑块</label>' +
  '<label><input id="plain" type="checkbox">减少动态效果</label>' +
  '<label><input id="fail" type="checkbox">模拟保存失败</label>' +
  '<button id="reset">回滚到中度</button><button id="copy">复制 React 示例</button></nav>' +
  '<p id="feedback" role="status" aria-live="polite">第二个实例始终使用静态模式。</p>' +
  '<textarea id="code" aria-label="React 示例" hidden readonly></textarea></main>';
const shell = (name, code, isTest = false) =>
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1"><title>推理强度 · ' +
  name +
  "</title>" +
  "<style>html,body{margin:0;background:white;color:#202630;font:13px system-ui,sans-serif}" +
  "main{max-width:550px;margin:24px auto;padding:12px;box-sizing:border-box}nav{display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap}" +
  "nav button{background:#f0f1f4;border:0;border-radius:10px;padding:8px 12px;cursor:pointer}p{text-align:center}textarea{width:100%;height:96px;box-sizing:border-box}</style></head><body>" +
  (isTest ? checker : '<div id="app"></div>') +
  "<script>" +
  code.replace(/<\/script/gi, "<\\/script") +
  "</script></body></html>";
for (const name of [...adapters, "levels", "checks"]) {
  const ext = name === "react" || name === "levels" ? ".tsx" : ".ts";
  const output = await pack("examples/" + name + ext, "EffortDemo");
  await writeFile(
    "dist/" + (name === "react" ? "index" : name) + ".html",
    shell(name, output, name === "checks"),
  );
}
await writeFile("dist/slider.js", await pack("motion-runtime.ts", "ReasoningSlider"));
const notices = [];
for (const folder of [...licenses].sort()) {
  const pkg = JSON.parse(await readFile(path.join(folder, "package.json"), "utf8"));
  const note = (await readdir(folder)).find((n) => /^licen[cs]e(\.(txt|md))?$/i.test(n));
  notices.push(
    pkg.name +
      " " +
      pkg.version +
      "\n" +
      (note ? await readFile(path.join(folder, note), "utf8") : String(pkg.license || pkg.homepage)),
  );
}
await writeFile("dist/THIRD_PARTY_LICENSES.txt", notices.join("\n\n"));
console.log("已生成六个框架示例、五档示例、交互验收页和可嵌入的 slider.js。");
