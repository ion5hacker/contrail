# Contrail
Журнал авиаперелётов. PWA (iOS first), React 19 + Vite + TS, Supabase, GitHub Pages.
План: docs/PLAN.md (читать ТОЛЬКО раздел текущего этапа). Статус: PROGRESS.md. Решения: docs/DECISIONS.md.

## Команды
pnpm build | pnpm check (typecheck+lint+test) | pnpm assets (иконки/splash)
Сеть/секреты (Supabase, Gemini, датасеты) — только через GitHub Actions: deploy, supabase, reference-data, keepalive.

## Правила
- Отвечать Владу на русском. У Влада только iPhone: никаких терминальных команд, только шаги в Safari/GitHub-приложении.
- Решать самому, спрашивать только про аккаунты/секреты.
- Мелкие коммиты (conventional commits), частые пуши, после шага — отметка в PROGRESS.md. В конце сессии — влить в main.
- Доступ к данным только через src/data/*. Секреты только в GitHub Secrets.
- Любой новый текст UI — сразу в ru/en/ja.
- Mobile-first, safe-area, инпуты ≥16px, prefers-reduced-motion.
- pdf.js и globe — только lazy-чанки.
- Не читать: node_modules, public/data/*.json, pnpm-lock.yaml.
- Мало контекста → дописать «Передача» в PROGRESS.md, коммит, пуш, стоп.
