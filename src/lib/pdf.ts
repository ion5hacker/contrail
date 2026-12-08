// Текст из PDF через pdf.js (разбор идёт в его Web Worker). Модуль грузится лениво.
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

type Item = { str: string; x: number; y: number; w: number };

/** Склеивает фрагменты в строки по координате y; большие разрывы → два пробела (колонки). */
export function itemsToLines(items: Item[]): string[] {
  const rows: { y: number; items: Item[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const row = rows.find((r) => Math.abs(r.y - it.y) < 3);
    if (row) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => {
      const sorted = r.items.sort((a, b) => a.x - b.x);
      let line = "";
      let end = Number.NEGATIVE_INFINITY;
      for (const it of sorted) {
        const gap = it.x - end;
        if (line) line += gap > 12 ? "   " : gap > 1 ? " " : "";
        line += it.str;
        end = it.x + it.w;
      }
      return line.trimEnd();
    });
}

export async function pdfText(data: ArrayBuffer, maxPages = 10): Promise<string> {
  const task = getDocument({ data: new Uint8Array(data.slice(0)) });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const it of content.items)
      if ("str" in it)
        items.push({ str: it.str, x: it.transform[4] ?? 0, y: it.transform[5] ?? 0, w: it.width });
    pages.push(itemsToLines(items).join("\n"));
  }
  await task.destroy();
  return pages.join("\n\n");
}
