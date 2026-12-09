// Распаковка маски суши в координаты точек. Сетка совпадает со scripts/build-globe-data.ts:
// ряды по широте с шагом step, в ряду — число точек ∝ cos(широты), чтобы шаг был ровным.

function decode(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Плоский массив [lat0, lon0, lat1, lon1, …] точек суши. */
export function landDots(step: number, maskB64: string): Float32Array {
  const mask = decode(maskB64);
  const rows = Math.round(180 / step);
  const out: number[] = [];
  let k = 0;
  for (let i = 0; i < rows; i++) {
    const lat = -90 + (i + 0.5) * (180 / rows);
    const n = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / step));
    for (let j = 0; j < n; j++, k++) {
      if ((mask[k >> 3] ?? 0) & (1 << (k & 7))) out.push(lat, -180 + (j + 0.5) * (360 / n));
    }
  }
  return new Float32Array(out);
}
