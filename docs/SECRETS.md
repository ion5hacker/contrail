# Секреты и переменные (всё вводится с iPhone в Safari на github.com)
Куда: репозиторий → **Settings** → **Secrets and variables** → **Actions**. Вкладка **Secrets** (секреты) или **Variables** (публичные значения) → **New repository secret / variable**.

| Имя | Тип | Где взять | Нужен с этапа |
|---|---|---|---|
| `SUPABASE_URL` | Variable | supabase.com → проект → **Project Settings** (шестерёнка) → **API** → *Project URL* | 2 |
| `SUPABASE_PUBLISHABLE_KEY` | Variable | там же → *Project API keys* → `anon` / `publishable` | 2 |
| `SUPABASE_PROJECT_REF` | Variable | supabase.com → проект → **Project Settings** → **General** → *Reference ID* | 2 |
| `SUPABASE_ACCESS_TOKEN` | Secret | supabase.com → аватар → **Account Preferences** → **Access Tokens** → **Generate new token** | 2 |
| `SUPABASE_DB_PASSWORD` | Secret | пароль БД, заданный при создании проекта (сброс: **Project Settings → Database → Reset database password**) | 2 |
| `GEMINI_API_KEY` | Secret | aistudio.google.com → **Get API key** → **Create API key** | 5 |
| `GEMINI_MODEL` | Variable | имя бесплатной Flash-модели, подскажет Claude на этапе 5 | 5 |

Правила: service role key и ключ Gemini — только как Secrets, никогда в чат и в код.
