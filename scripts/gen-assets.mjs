// Генерирует иконки и splash-экраны из SVG и вписывает <link> в index.html.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const bg = "#070b18";
const mark = (size, pad) => {
  const s = size;
  const k = (s * (1 - 2 * pad)) / 100;
  const o = s * pad;
  return `<g transform="translate(${o} ${o}) scale(${k})">
  <defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#38bdf8" stop-opacity="0"/><stop offset=".45" stop-color="#38bdf8"/><stop offset="1" stop-color="#f0abfc"/></linearGradient></defs>
  <path d="M8 74 Q50 -2 92 40" fill="none" stroke="url(#g)" stroke-width="7" stroke-linecap="round"/>
  <circle cx="92" cy="40" r="6.5" fill="#f0abfc"/>
  <path d="M0 84 H100" stroke="#94a3b8" stroke-opacity=".5" stroke-width="2.5" stroke-linecap="round"/></g>`;
};
const svg = (w, h, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><radialGradient id="r" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#1b2a5e"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#r)"/>${inner}</svg>`;

mkdirSync("public/splash", { recursive: true });
const png = (file, w, h, inner) =>
  sharp(Buffer.from(svg(w, h, inner)))
    .png()
    .toFile(file);

writeFileSync("public/icon.svg", svg(512, 512, mark(512, 0.14)));
await png("public/icon-192.png", 192, 192, mark(192, 0.14));
await png("public/icon-512.png", 512, 512, mark(512, 0.14));
await png("public/icon-maskable-512.png", 512, 512, mark(512, 0.26));
await png("public/apple-touch-icon.png", 180, 180, mark(180, 0.16));

// [css w, css h, dpr]
const devices = [
  [440, 956, 3],
  [402, 874, 3],
  [430, 932, 3],
  [393, 852, 3],
  [428, 926, 3],
  [390, 844, 3],
  [375, 812, 3],
  [414, 896, 3],
  [414, 896, 2],
  [375, 667, 2],
];
let links = "";
for (const [cw, ch, d] of devices) {
  const w = cw * d,
    h = ch * d,
    name = `splash/${w}x${h}.png`;
  const m = Math.round(w * 0.34);
  const inner = `<g transform="translate(${(w - m) / 2} ${h / 2 - m / 2 - h * 0.04})">${mark(m, 0)}</g>
  <text x="${w / 2}" y="${h / 2 + m * 0.62}" text-anchor="middle" fill="#e2e8f0" font-family="Helvetica, Arial, sans-serif" font-weight="600" font-size="${w * 0.07}" letter-spacing="${w * 0.012}">CONTRAIL</text>`;
  await png(`public/${name}`, w, h, inner);
  links += `    <link rel="apple-touch-startup-image" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)" href="%BASE_URL%${name}" />\n`;
}
let html = readFileSync("index.html", "utf8");
html = html.replace(/(<!-- splash:start -->\n)[\s\S]*?( {4}<!-- splash:end -->)/, `$1${links}$2`);
writeFileSync("index.html", html);
console.log("ok");
