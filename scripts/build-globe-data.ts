// Данные для 3D-глобуса:
// 1) «точечные» континенты: регулярная сетка точек на сфере, маска «суша/вода» по
//    Natural Earth 50m land (public domain) → src/lib/globe/land.ts (base64-битовая маска);
// 2) ночная Земля: NASA Earth at Night 2012 (Black Marble, public domain), 2048×1024 JPEG
//    → public/globe/earth-night.jpg.
// Запуск: node scripts/build-globe-data.ts [--no-texture]
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const STEP = 1.2; // шаг сетки, градусы широты
const SRC = {
  land: "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson",
  night: "https://svs.gsfc.nasa.gov/vis/a030000/a030000/a030028/earthatnight2012.png",
};
const UA = "contrail-globe-builder/1.0 (https://github.com/ion5hacker/contrail)";

async function get(url: string): Promise<Response> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r;
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((res) => setTimeout(res, 2000 * 2 ** i));
    }
  }
}

type Ring = number[][];
type Poly = { rings: Ring[]; box: [number, number, number, number] };

function inRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi = 0, yi = 0] = ring[i] ?? [];
    const [xj = 0, yj = 0] = ring[j] ?? [];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function isLand(lon: number, lat: number, polys: Poly[]): boolean {
  for (const p of polys) {
    const [x0, y0, x1, y1] = p.box;
    if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
    const [outer, ...holes] = p.rings;
    if (outer && inRing(lon, lat, outer) && !holes.some((h) => inRing(lon, lat, h))) return true;
  }
  return false;
}

async function landMask() {
  const gj = (await (await get(SRC.land)).json()) as {
    features: { geometry: { type: string; coordinates: unknown } }[];
  };
  const polys: Poly[] = [];
  for (const f of gj.features) {
    const g = f.geometry;
    const list = (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as Ring[][];
    for (const rings of list) {
      const xs = rings[0]?.map((c) => c[0] ?? 0) ?? [];
      const ys = rings[0]?.map((c) => c[1] ?? 0) ?? [];
      polys.push({
        rings,
        box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      });
    }
  }
  // Та же сетка, что в src/lib/globe/landDots.ts.
  const rows = Math.round(180 / STEP);
  const bits: number[] = [];
  let land = 0;
  for (let i = 0; i < rows; i++) {
    const lat = -90 + (i + 0.5) * (180 / rows);
    const n = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / STEP));
    for (let j = 0; j < n; j++) {
      const lon = -180 + (j + 0.5) * (360 / n);
      const v = isLand(lon, lat, polys);
      bits.push(v ? 1 : 0);
      if (v) land++;
    }
  }
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((b, k) => {
    if (b) bytes[k >> 3] = (bytes[k >> 3] ?? 0) | (1 << (k & 7));
  });
  const b64 = Buffer.from(bytes).toString("base64");
  mkdirSync("src/lib/globe", { recursive: true });
  writeFileSync(
    "src/lib/globe/land.ts",
    `// Сгенерировано scripts/build-globe-data.ts (Natural Earth 50m land) — не править руками.\n` +
      `export const LAND_STEP = ${STEP};\n` +
      `export const LAND_MASK =\n  "${b64}";\n`,
  );
  console.log(`land: ${land}/${bits.length} точек, маска ${bytes.length} B`);
}

async function nightTexture() {
  const buf = Buffer.from(await (await get(SRC.night)).arrayBuffer());
  mkdirSync("public/globe", { recursive: true });
  const out = await sharp(buf, { limitInputPixels: false })
    .resize(2048, 1024)
    .jpeg({ quality: 80, mozjpeg: true, progressive: true })
    .toBuffer();
  writeFileSync("public/globe/earth-night.jpg", out);
  console.log(`night: ${(out.length / 1024).toFixed(0)} KB`);
}

await landMask();
if (!process.argv.includes("--no-texture")) await nightTexture();
