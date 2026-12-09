// Сборка: `m.key` → прямой импорт модуля сообщения.
//
// Paraglide отдаёт все сообщения через «бочку» messages.js (`export *`). Главный чанк
// импортирует её, а значит статически достаёт до всех сообщений — и бандлер кладёт в
// главный чанк тексты всех экранов, даже ленивых. Плагин переписывает обращения
// `m.key` на импорт конкретного файла сообщения, и тексты ленивого экрана уезжают в его чанк.
//
// Работает только в сборке (dev и тесты используют обычный `m`). Требование к коду:
// в модулях, импортирующих `m` из i18n, не заводить свои переменные с именем `m`
// (проверяет src/lib/i18n.test.ts).
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const MSG_DIR = resolve(import.meta.dirname, "../src/paraglide/messages");

/** @returns {Map<string, string>} ключ сообщения → файл */
function messageFiles() {
  const map = new Map();
  for (const f of readdirSync(MSG_DIR)) {
    if (!f.endsWith(".js") || f === "_index.js") continue;
    const src = readFileSync(resolve(MSG_DIR, f), "utf8");
    for (const x of src.matchAll(/export (?:\{ \w+ as "(\w+)" \}|const (\w+) =)/g))
      map.set(x[1] ?? x[2], resolve(MSG_DIR, f));
  }
  return map;
}

const IMPORT_M =
  /import\s*\{([^}]*)\}\s*from\s*["']((?:\.{1,2}\/)+(?:lib\/)?i18n(?:\.ts)?|\.\.\/paraglide\/messages\.js)["'];?/;

/** @returns {import("vite").Plugin} */
export function paraglideSplit() {
  /** @type {Map<string, string>} */
  let files = new Map();
  return {
    name: "contrail:paraglide-split",
    apply: "build",
    enforce: "post",
    buildStart() {
      files = messageFiles();
    },
    transform(code, id) {
      if (!/\/src\/(?!paraglide\/).*\.tsx?$/.test(id)) return;
      const imp = IMPORT_M.exec(code);
      if (!imp) return;
      const specs = (imp[1] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!specs.includes("m")) return;
      const keys = new Set();
      // i18n.ts сам реэкспортирует m — в сборке этот реэкспорт никому не нужен
      // (все остальные модули тоже переписаны).
      const stripped = code.replace(/export\s*\{([^}]*)\}/, (all, list) =>
        /(?:^|,)\s*m\s*(?:,|$)/.test(list)
          ? `export {${list
              .split(",")
              .filter((s) => s.trim() !== "m")
              .join(",")}}`
          : all,
      );
      const body = stripped.replace(/(?<![\w$.])m\.([A-Za-z_]\w*)/g, (_, k) => {
        if (!files.has(k)) throw new Error(`${id}: неизвестное сообщение m.${k}`);
        keys.add(k);
        return `__m_${k}`;
      });
      const left = /(?<![\w$.])m(?![\w$])/.exec(body.replace(imp[0], ""));
      if (left) {
        // `m` передаётся значением или m[key] — тогда разделение невозможно.
        const at = body.replace(imp[0], "").slice(left.index - 40, left.index + 40);
        this.error(`${id}: m используется не как m.key («${at}») — замените на явные вызовы`);
      }
      const rest = specs.filter((s) => s !== "m");
      const own = rest.length ? `import { ${rest.join(", ")} } from "${imp[2]}";` : "";
      const direct = [...keys]
        .map((k) => `import { ${k} as __m_${k} } from ${JSON.stringify(files.get(k))};`)
        .join("\n");
      const out = body.replace(imp[0], `${own}\n${direct}`);
      return { code: out, map: null };
    },
  };
}
