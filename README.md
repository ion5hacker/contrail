# Contrail

Личный журнал авиаперелётов — PWA для iPhone (работает и в любом современном браузере).

- **Перелёты**: список в виде посадочных талонов, ближайший рейс с обратным отсчётом, фильтры и поиск, карточка рейса, форма в шторке, попутчики, мили и сроки их заявки.
- **Импорт билетов**: PDF из «Файлов» или текст письма → эвристический разбор (EN/RU/JA), по желанию — распознавание ИИ (Gemini через Edge Function) → экран проверки.
- **3D-глобус**: дуги маршрутов, аэропорты, «проигрывание» истории, картинка-сторис.
- **Статистика**: километры, часы, страны («паспорт»), рекорды, CO₂, мили по программам, «Итоги года» карточками.
- **Офлайн**: журнал, карточки, глобус и статистика открываются в авиарежиме (кеш в IndexedDB + Service Worker); запись без сети блокируется с понятным сообщением.
- **Данные**: полный бэкап JSON и восстановление из него, CSV рейсов, будущие рейсы в календарь (`.ics`).
- Три языка интерфейса (русский, английский, японский), тёмная и светлая темы.

Стек: React 19 + Vite + TypeScript, TanStack Router/Query, Tailwind CSS 4, Paraglide (i18n), globe.gl/three.js, pdf.js, Supabase (Postgres + Auth + Storage + Edge Functions), GitHub Pages.

## Как развернуть с нуля

Нужны только аккаунты GitHub и Supabase (бесплатные тарифы); всё делается в браузере, без терминала.

1. **Форк** этого репозитория на GitHub.
2. **Supabase**: создайте проект на supabase.com, запомните пароль базы данных.
3. **Секреты и переменные**: в форке → **Settings → Secrets and variables → Actions** добавьте значения из [docs/SECRETS.md](docs/SECRETS.md) (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_REF` — Variables; `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` и, по желанию, `GEMINI_API_KEY` — Secrets).
4. **Адрес сайта**: в `supabase/config.toml` замените `site_url` на `https://<ваш-логин>.github.io/<имя-репозитория>/`. Если репозиторий называется не `contrail`, замените `/contrail/` в `vite.config.ts` (`base`, `start_url`, `scope`) и в `scripts/check-budget.mjs`.
5. **Регистрация**: в `supabase/config.toml` временно поставьте `enable_signup = true` (после регистрации верните `false`, чтобы никто больше не мог создать аккаунт).
6. **База**: **Actions → Supabase → Run workflow**. Он проверит RLS на локальной копии, применит миграции, настройки auth, задеплоит функцию `parse-ticket` и сгенерирует типы.
7. **Pages**: **Settings → Pages → Source: GitHub Actions**, затем **Actions → Deploy → Run workflow**. Сайт появится по адресу из шага 4.
8. Откройте сайт в Safari → **Поделиться → На экран «Домой»** — Contrail станет приложением.

Справочники аэропортов и авиакомпаний уже лежат в `public/data`; обновляются воркфлоу **Reference data** (раз в месяц сам). Supabase-проект на бесплатном тарифе засыпает без активности — его будит воркфлоу **Keepalive**.

## Разработка

```sh
pnpm install
pnpm dev          # локальный сервер (без .env — экран «Supabase не настроен»)
pnpm check        # типы + Biome + юнит-тесты (Vitest)
pnpm build        # сборка в dist/
pnpm smoke        # Playwright: iPhone, ru/en/ja × тёмная/светлая, a11y (axe), авиарежим; скриншоты в .smoke/
pnpm budget       # бюджет первого экрана ≤ 150 KB gzip (после build)
pnpm assets       # иконки и splash-экраны из public/icon.svg
pnpm reference    # пересобрать справочники (OurAirports, OpenFlights, Wikidata)
pnpm globe-data   # маска суши и текстура ночной Земли для глобуса
```

Для локальной работы с настоящей базой создайте `.env.local` с `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`.

Структура:

| Где | Что |
|---|---|
| `src/routes/` | экраны (глобус, статистика, импорт — ленивые чанки) |
| `src/components/` | общие компоненты: талон, шторка, форма, графики, таб-бар |
| `src/lib/` | логика без сети: пояса и расстояния, фильтры, статистика, парсер билетов, экспорт, i18n |
| `src/data/` | **весь доступ к данным**: Supabase-клиент, запросы, кеш TanStack Query, офлайн, бэкап |
| `messages/{ru,en,ja}.json` | тексты интерфейса (Paraglide) |
| `supabase/` | миграции, тест RLS, Edge Function `parse-ticket`, `config.toml` |
| `docs/` | план, решения, секреты |

## Как переехать на свой сервер

Интерфейс общается с бэкендом только через `src/data/` — остальной код о Supabase не знает. Чтобы сменить бэкенд (свой Postgres + PostgREST, Pocketbase, собственный API):

1. **Схема** — `supabase/migrations/*.sql`: обычный Postgres (таблицы `profiles`, `flights`, `companions`, `flight_companions`, `loyalty_programs`, `bookings`, `documents`, `parse_usage`; функции `import_booking`, `bump_parse_usage`, `ping`). Политики RLS опираются на `auth.uid()` — замените на проверку пользователя вашего API.
2. **Файлы `src/data/`**, которые нужно переписать (сигнатуры функций сохраняются, хуки и экраны не меняются):
   - `supabase.ts` — создание клиента; `db.ts` — `db()`/`must()` и `DbError` (код `23505` = дубль рейса);
   - `auth.ts` — вход, регистрация, выход, `useSession()`, `storedSession()` для офлайна;
   - `flights.ts`, `companions.ts`, `loyalty.ts`, `profile.ts` — CRUD; `imports.ts` — сохранение импорта (RPC `import_booking`), загрузка PDF в хранилище, вызов распознавания;
   - `backup.ts` — выгрузка/восстановление бэкапа;
   - `database.types.ts` — типы строк (генерируются; можно описать вручную).
3. **Распознавание ИИ** — `supabase/functions/parse-ticket` (Deno): перенесите в любую серверную функцию, ключ Gemini храните на сервере. Без неё приложение работает на встроенном эвристическом парсере.
4. **Хостинг** — `dist/` после `pnpm build` — статические файлы; подойдёт любой хостинг (пути задаются `base` в `vite.config.ts`).
5. **Перенос данных** — **Профиль → Данные → Полный бэкап (JSON)** на старом сервере и **Восстановить из бэкапа** на новом (PDF билетов в бэкап не входят).

## Лицензии данных

Аэропорты — OurAirports (public domain); авиакомпании — OpenFlights (ODbL); локальные названия — Wikidata (CC0); суша — Natural Earth (public domain); «Ночная Земля» — NASA Black Marble (public domain).
