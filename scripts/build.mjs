import { cp, mkdir, readdir, rm, readFile, writeFile } from "node:fs/promises";
import { accessLoadingHtml } from "../src/access-loading.js";
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "src");
const output = path.join(root, "www");

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
const indexPath = path.join(output, 'index.html');
const index = await readFile(indexPath, 'utf8');
if (!index.includes('<main id="app"></main>')) throw Error('Controller loading shell placeholder is missing.');
await writeFile(indexPath, index.replace('<main id="app"></main>', `<main id="app">${accessLoadingHtml({product:'controller',message:'Restoring your sign-in…'})}</main>`));
await build({
  entryPoints: [path.join(source, "app.js")],
  outfile: path.join(output, "app.js"),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["safari16"],
  sourcemap: false,
});

const files = await readdir(output, { recursive: true });
await build({entryPoints:[path.join(source,'field-screen.js')],outfile:path.join(output,'field-screen.js'),bundle:true,format:'iife',platform:'browser',target:['safari16']});
if (!files.includes("index.html")) throw new Error("Build did not produce www/index.html.");
console.log(`PBN iOS web bundle built: ${files.length} files written to www/`);
import {drawAssets} from './draw-assets.mjs';await drawAssets(path.join(output,'draw-assets'));
