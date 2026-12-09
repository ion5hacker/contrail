// Бюджет первого экрана: JS из index.html (точка входа + modulepreload) ≤ 150 KB gzip.
// Запускать после сборки: pnpm build && pnpm budget (в CI — после смоука, он собирает dist).
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const LIMIT_KB = 150;
const html = readFileSync("dist/index.html", "utf8");
const files = [
  ...html.matchAll(
    /<(?:script[^>]*\bsrc|link[^>]*rel="modulepreload"[^>]*\bhref)="\/contrail\/([^"]+\.js)"/g,
  ),
].map((m) => m[1]);
if (!files.length) throw new Error("в dist/index.html не найден JS — сначала pnpm build");
let total = 0;
for (const f of files) {
  const kb = gzipSync(readFileSync(`dist/${f}`)).length / 1024;
  total += kb;
  console.log(`${kb.toFixed(1).padStart(7)} KB  ${f}`);
}
console.log(`${total.toFixed(1).padStart(7)} KB  итого (бюджет ${LIMIT_KB} KB gzip)`);
if (total > LIMIT_KB) {
  console.error("Бюджет первого экрана превышен");
  process.exit(1);
}
