import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const out = path.join(root, "www");

function copy(source, destination) {
  fs.cpSync(path.join(root, source), path.join(out, destination), {
    recursive: true
  });
}

if (fs.existsSync(out)) {
  fs.rmSync(out, { recursive: true, force: true });
}

fs.mkdirSync(out, { recursive: true });

for (const file of ["index.html", "style.css", "script.js"]) {
  fs.copyFileSync(path.join(root, file), path.join(out, file));
}

copy("src/fases", "src/fases");
copy("assets/levels", "assets/levels");
copy("assets/videos", "assets/videos");

const esbuild = path.join(
  root,
  "node_modules/esbuild-wasm/bin/esbuild"
);

execFileSync("node", [
  esbuild,
  "src/admob-bridge.js",
  "--bundle",
  "--platform=browser",
  "--format=iife",
  "--outfile=www/admob-bridge.js"
], { cwd: root, stdio: "inherit" });

const htmlPath = path.join(out, "index.html");
let html = fs.readFileSync(htmlPath, "utf8");

const insertionPoint = '<script src="src/fases/fase-01/level.js"></script>';

if (!html.includes(insertionPoint)) {
  throw new Error("Não encontrei o ponto de inserção do AdMob no HTML.");
}

html = html.replace(
  insertionPoint,
  '<script src="admob-bridge.js"></script>\n' + insertionPoint
);

fs.writeFileSync(htmlPath, html);

console.log("\nBuild concluído: pasta www criada.");
