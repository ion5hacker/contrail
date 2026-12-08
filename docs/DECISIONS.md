# Решения
2026-12-08 — `gh api` частично доступен в песочнице (чтение репозитория работает, `/pages` и запуск воркфлоу — нет) — прокси блокирует часть путей; поэтому Pages включает Влад вручную, PR/мердж — через `gh api` где разрешено.
2026-12-08 — Pages: source «GitHub Actions», включается Владом (1 минута) — токен Actions не может включать Pages сам.
2026-12-08 — Vite 8 + React 19 + Tailwind v4 + TS strict + Biome 2 + Vitest, пакеты последних версий — по плану.
2026-12-08 — Тема: `data-theme` на `<html>` + inline-скрипт в index.html (без мигания), выбор в localStorage `contrail.theme`.
2026-12-08 — Шрифты: @fontsource-variable (Inter, JetBrains Mono) self-hosted; greek/vietnamese исключены из precache SW.
2026-12-08 — Иконки и splash (10 размеров iPhone) генерируются `pnpm assets` (sharp) из SVG-кода в scripts/gen-assets.mjs, результат коммитится.
2026-12-08 — Роутер: TanStack Router hash history, `defaultViewTransition: true`; `/` → редирект на `/flights`.
2026-12-08 — Публичные значения Supabase передаются в сборку из GitHub Variables (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`) — они не секретные.
2026-12-08 — Двойной тап-зум отключён глобально через `touch-action: manipulation`.
2026-12-08 — Добавлен ci.yml (check+build на ветках и PR), deploy.yml — только main.
2026-12-08 — До Paraglide (этап 3) строки ru/en/ja лежат в src/lib/strings.ts — чтобы соблюсти правило «новый текст сразу на 3 языках»; на этапе 3 переедут в messages.
2026-12-08 — Тест RLS выполняется в CI на локальном `supabase start` (не на проде), чтобы тестовые пользователи не попадали в боевую БД.
2026-12-08 — keepalive: ping() раз в 3 дня + пустой коммит, если репозиторий молчит >30 дней (GitHub гасит cron через 60).
2026-12-08 — Без подтверждения почты: после signUp сразу вход; после регистрации Влада `enable_signup` → false.
2026-12-08 — supabase db push нужен с --linked, иначе --password относится к локальной БД.
2026-12-08 — в CI: db push --remote --yes (без TTY CLI требует подтверждения).
2026-12-08 — регистрация закрыта (enable_signup=false) после создания аккаунта Влада.
2026-12-08 — database.types.ts (генерируется CLI) исключён из Biome — иначе CI красный после авто-коммита типов.
