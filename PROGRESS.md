# Прогресс
Текущий этап: 3
Прод: https://ion5hacker.github.io/contrail/

## Этапы
- [x] 1 Каркас, дизайн-система, PWA, деплой
- [x] 2 Supabase, схема, auth, CI для БД
- [ ] 3 Справочники и i18n
- [ ] 4 Перелёты: список, карточка, форма, мили
- [ ] 5 Импорт PDF и распознавание
- [ ] 6 3D-глобус
- [ ] 7 Статистика, мили, итоги года
- [ ] 8 Офлайн, экспорт, полировка

## Этап 2 — отметки
- [x] supabase/config.toml, миграция init (таблицы, RLS, storage, ping), тест RLS
- [x] workflows supabase.yml, keepalive.yml; deploy.yml уже прокидывает VITE_*
- [x] клиент, auth, экран входа/регистрации, AuthGate, выход в профиле
- [x] supabase.yml прошёл, Влад зарегистрирован, регистрация закрыта (enable_signup=false)

## Передача
- Этап 2 сделан. Регистрация закрыта; новый аккаунт — только временно включив enable_signup в supabase/config.toml.
- Строки UI пока в src/lib/strings.ts — на этапе 3 перенести в Paraglide.
- Проверить: после закрытия регистрации supabase.yml зелёный.
- Этап 1 сделан: каркас, темы, hash-роутер, таб-бар, PWA, иконки/splash, deploy.yml.
- Pages должен быть включён Владом (Settings → Pages → Source: GitHub Actions) — проверить, что деплой зелёный.
- Долг этапа 1: UI-строки пока только на русском (i18n — этап 3); Playwright-смоук не добавлен.
- Секреты Supabase — см. docs/SECRETS.md; нужны для этапа 2.
