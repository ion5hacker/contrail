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
2026-12-08 — Paraglide 3 компилируется CLI-скриптом `pnpm i18n` (а не vite-плагином): tsc запускается раньше vite и должен видеть src/paraglide. Стратегия: localStorage → язык устройства → ru.
2026-12-08 — Смена языка без перезагрузки: setLocale(reload:false) + подписка useLocale + key={locale} на корне — весь UI перерисовывается мгновенно.
2026-12-08 — Язык профиля (profiles.locale) главнее локального: применяется после входа; переключатель пишет и туда, и в localStorage.
2026-12-08 — Справочники: OurAirports (large/medium + small с регулярными рейсами, IATA), tz по координатам (@photostructure/tz-lookup), ru/ja из Wikidata SPARQL (совпадение по ICAO), авиакомпании OpenFlights (active=Y). Координаты округлены до 0,001° — уложились в 300 KB gzip.
2026-12-08 — Файлы справочников с хешем в имени, пути — в генерируемом src/lib/reference-files.ts (без лишнего запроса манифеста); в SW — CacheFirst.
2026-12-08 — Коммит от GITHUB_TOKEN не запускает deploy по push, поэтому reference-data.yml сам вызывает `gh workflow run deploy.yml`.
2026-12-08 — Длинные списки: вместо виртуализации `content-visibility: auto` у карточек — проще, сохраняет sticky-заголовки годов и плавную прокрутку на iOS.
2026-12-08 — Оптимистичные изменения: шторка закрывается сразу, список обновляется из кеша; при ошибке — откат и тост (23505 → «рейс уже есть»).
2026-12-08 — Фильтры — нативные <select> под чипами (родной выбор iOS), хранятся вне экрана и переживают переход в карточку.
2026-12-08 — Мили «не заявлены» = прошедший неотменённый рейс со статусом not_claimed; срок заявки = вылет + claim_window_days программы.
2026-12-08 — Пояс, расстояние и длительность вычисляются в форме по справочнику и сохраняются в flights (dep_tz/arr_tz/distance_km/duration_min).
2026-12-08 — Кеш Query чистится только при смене пользователя (не при первом входе — иначе запросы зависают).
