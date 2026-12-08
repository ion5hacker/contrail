# Прогресс
Текущий этап: 6
Прод: https://ion5hacker.github.io/contrail/

## Этапы
- [x] 1 Каркас, дизайн-система, PWA, деплой
- [x] 2 Supabase, схема, auth, CI для БД
- [x] 3 Справочники и i18n
- [x] 4 Перелёты: список, карточка, форма, мили
- [x] 5 Импорт PDF и распознавание
- [ ] 6 3D-глобус
- [ ] 7 Статистика, мили, итоги года
- [ ] 8 Офлайн, экспорт, полировка

## Этап 5 — отметки
- [x] общая схема ParsedTicket + нормализация (supabase/functions/_shared/ticket.ts), JSON Schema для Gemini
- [x] Edge Function parse-ticket: JWT, лимит 30/день (parse_usage), Gemini structured output, запасные модели; supabase.yml ставит GEMINI_API_KEY/GEMINI_MODEL
- [x] миграция: import_booking (одна транзакция), bump_parse_usage; тест RLS дополнен (проверен на локальном Postgres)
- [x] эвристический парсер (EN/RU/JA, даты, время, PNR, имена, код-шеринг) + 8 фикстур
- [x] постобработка: IATA по справочнику, дата прилёта по поясам, «я» по паспортному имени, попутчики, дубли
- [x] экран импорта (PDF из «Файлов», текст письма, drag&drop), pdf.js lazy, sha256 → дубль документа
- [x] экран проверки: жёлтые поля, правка, «кто я», дубли (дополнить/пропустить), «сохранить PDF»
- [x] профиль: имя латиницей, переключатель ИИ с пояснением о приватности
- [x] смоук в Chromium с подменой Supabase: PDF → проверка → RPC (без ИИ и с ИИ), ru/ja, тёмная/светлая
- [x] справочник: названия авиакомпаний сверяются по английскому имени (TK был «AJet»)
- [x] GEMINI_API_KEY уже в Secrets; supabase.yml передал его в функцию, parse-ticket задеплоена (без JWT отвечает 401)

## Этап 4 — отметки
- [x] src/data: flights, companions, loyalty, db (DbError), queries (TanStack Query, оптимистичные изменения + откат + тост)
- [x] src/lib/flights.ts (пояса, группировка, фильтры, мили), flightForm.ts (Zod, расчёт tz/км/длительности) + тесты
- [x] список: ближайший рейс с отсчётом, «Предстоящие» и годы, талоны, фильтры (год/авиакомпания/попутчик/мили), поиск
- [x] карточка рейса: дуга SVG, мили и срок заявки, попутчики, PDF (signed URL), правка, удаление
- [x] форма-шторка: аэропорты/авиакомпании, дата/время, класс, место, статус, попутчики чипами, мили
- [x] попутчики (список, карточка), программы лояльности в профиле, бейдж «мили не заявлены» на табе и баннер
- [x] смоук в Chromium с подменой Supabase: ru/en/ja, светлая/тёмная, создание рейса

## Этап 3 — отметки
- [x] scripts/build-reference-data.ts + reference-data.yml (ручной, ежемесячный, при изменении скрипта; коммит + запуск деплоя)
- [x] public/data: 5336 аэропортов (292 KB gzip), 1003 авиакомпании; ru/ja из Wikidata
- [x] src/lib/reference.ts (ленивая загрузка, индексы, нечёткий поиск), src/lib/geo.ts
- [x] Paraglide ru/en/ja, склонения, Intl-даты/страны, мгновенная смена языка, язык в profiles.locale
- [x] все строки переведены (вход, таб-бар, заглушки, профиль), экран «О приложении»
- [x] профиль: домашний аэропорт с автодополнением, единицы км/мили
- [x] Vitest: поиск (成田/Нарита/NRT/Narita), haversine, пояса/смена дат/DST, склонения

## Этап 2 — отметки
- [x] supabase/config.toml, миграция init (таблицы, RLS, storage, ping), тест RLS
- [x] workflows supabase.yml, keepalive.yml; deploy.yml уже прокидывает VITE_*
- [x] клиент, auth, экран входа/регистрации, AuthGate, выход в профиле
- [x] supabase.yml прошёл, Влад зарегистрирован, регистрация закрыта (enable_signup=false)

## Передача
- Этап 5 сделан. Импорт: src/routes/Import.tsx (lazy) → src/lib/importTicket.ts (recognize/validateDrafts/saveImport) → src/components/ReviewImport.tsx. Парсер: src/lib/parser/{heuristic,review}.ts, схема — supabase/functions/_shared/ticket.ts.
- Без GEMINI_API_KEY функция отвечает disabled → работает эвристика (с пометкой на экране проверки).
- Долг: главный чанк ~166 KB gzip (бюджет 150; до этапа было 161) — разобрать на этапе 8 (lazy-экраны, сообщения).
- supabase.yml и reference-data зелёные после мерджа (#10: `--yes` для CLI, повтор SPARQL).
- Проверить на iPhone: реальный импорт через ИИ (в песочнице проверен только мок функции).
- Этап 4 сделан. Форма открывается глобально: `openFlightForm(flight?)` (src/components/FlightForm.tsx), тосты — `toast()` из src/lib/store.ts.
- Этап 5 (импорт PDF) должен создавать bookings/documents и затем перелёты через createFlight; дубликаты ловит уникальный индекс (код 23505 → errDuplicate).
- Этап 3 сделан. Тексты UI — только в messages/{ru,en,ja}.json, в коде `m.key()` из src/lib/i18n.ts; src/paraglide генерируется (`pnpm i18n`, входит в build/check/test).
- Справочники: `pnpm reference` локально (песочница достаёт Wikidata) или воркфлоу reference-data. Пути к файлам — src/lib/reference-files.ts (генерируется).
- Проверить: воркфлоу reference-data после мерджа зелёный (запускается сам, т.к. менялся скрипт).
- Этап 2 сделан. Регистрация закрыта; новый аккаунт — только временно включив enable_signup в supabase/config.toml.
- Проверить: после закрытия регистрации supabase.yml зелёный.
- Этап 1 сделан: каркас, темы, hash-роутер, таб-бар, PWA, иконки/splash, deploy.yml.
- Pages должен быть включён Владом (Settings → Pages → Source: GitHub Actions) — проверить, что деплой зелёный.
- Долг этапа 1: Playwright-смоук не добавлен.
- Секреты Supabase — см. docs/SECRETS.md; нужны для этапа 2.
