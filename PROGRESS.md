# Прогресс
Текущий этап: 4
Прод: https://ion5hacker.github.io/contrail/

## Этапы
- [x] 1 Каркас, дизайн-система, PWA, деплой
- [x] 2 Supabase, схема, auth, CI для БД
- [x] 3 Справочники и i18n
- [ ] 4 Перелёты: список, карточка, форма, мили
- [ ] 5 Импорт PDF и распознавание
- [ ] 6 3D-глобус
- [ ] 7 Статистика, мили, итоги года
- [ ] 8 Офлайн, экспорт, полировка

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
- Этап 3 сделан. Тексты UI — только в messages/{ru,en,ja}.json, в коде `m.key()` из src/lib/i18n.ts; src/paraglide генерируется (`pnpm i18n`, входит в build/check/test).
- Справочники: `pnpm reference` локально (песочница достаёт Wikidata) или воркфлоу reference-data. Пути к файлам — src/lib/reference-files.ts (генерируется).
- Проверить: воркфлоу reference-data после мерджа зелёный (запускается сам, т.к. менялся скрипт).
- Этап 2 сделан. Регистрация закрыта; новый аккаунт — только временно включив enable_signup в supabase/config.toml.
- Проверить: после закрытия регистрации supabase.yml зелёный.
- Этап 1 сделан: каркас, темы, hash-роутер, таб-бар, PWA, иконки/splash, deploy.yml.
- Pages должен быть включён Владом (Settings → Pages → Source: GitHub Actions) — проверить, что деплой зелёный.
- Долг этапа 1: Playwright-смоук не добавлен.
- Секреты Supabase — см. docs/SECRETS.md; нужны для этапа 2.
