// Смоук в Chromium (вьюпорт iPhone) с подменой Supabase:
//   вход (сессия) → список → карточка рейса → глобус → статистика (+ достижения) → профиль,
//   в ru/en/ja × тёмная/светлая — скриншоты в .smoke/;
//   затем десктоп 1440×900: боковое меню, список + карточка рядом, горячие клавиши, окно формы;
//   затем авиарежим: перезагрузка без сети и с истёкшим токеном → журнал из офлайн-кеша.
// Запуск: pnpm smoke (сам собирает приложение с поддельным адресом Supabase).
// Падает при ошибках в консоли и при невыполненных проверках.
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices } from "playwright";
import { preview } from "vite";

const SB = "https://mock.supabase.co";
const OUT = ".smoke";
const UID = "11111111-1111-4111-8111-111111111111";
const now = Date.now();
const iso = (days, time = "10:00") => {
  const d = new Date(now + days * 864e5);
  return `${d.toISOString().slice(0, 10)}T${time}:00`;
};

let id = 0;
const fid = () => `00000000-0000-4000-8000-${String(++id).padStart(12, "0")}`;
const flight = (p) => ({
  id: fid(),
  owner_id: UID,
  booking_id: null,
  arr_local: null,
  operating_airline: null,
  operating_flight_no: null,
  cabin: "economy",
  fare_class: null,
  seat: null,
  aircraft: null,
  status: "flown",
  duration_min: null,
  notes: null,
  miles_status: "none",
  miles_amount: null,
  loyalty_program_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  flight_companions: [],
  ...p,
});
const COMP = "22222222-2222-4222-8222-222222222222";
const PROG = "33333333-3333-4333-8333-333333333333";
const FLIGHTS = [
  flight({
    dep_iata: "SVO",
    arr_iata: "HND",
    dep_local: iso(12, "19:05"),
    arr_local: iso(13, "11:20"),
    dep_tz: "Europe/Moscow",
    arr_tz: "Asia/Tokyo",
    marketing_airline: "SU",
    marketing_flight_no: "262",
    status: "planned",
    distance_km: 7480,
    duration_min: 615,
    seat: "32A",
    flight_companions: [{ companion_id: COMP }],
  }),
  flight({
    dep_iata: "HND",
    arr_iata: "ITM",
    dep_local: iso(-20, "08:00"),
    arr_local: iso(-20, "09:10"),
    dep_tz: "Asia/Tokyo",
    arr_tz: "Asia/Tokyo",
    marketing_airline: "JL",
    marketing_flight_no: "101",
    distance_km: 400,
    duration_min: 70,
    miles_status: "not_claimed",
    loyalty_program_id: PROG,
  }),
  flight({
    dep_iata: "LED",
    arr_iata: "SVO",
    dep_local: iso(-60, "07:30"),
    arr_local: iso(-60, "09:00"),
    dep_tz: "Europe/Moscow",
    arr_tz: "Europe/Moscow",
    marketing_airline: "SU",
    marketing_flight_no: "15",
    distance_km: 600,
    duration_min: 90,
    cabin: "business",
  }),
  flight({
    dep_iata: "IST",
    arr_iata: "LED",
    dep_local: iso(-200, "13:40"),
    arr_local: iso(-200, "17:55"),
    dep_tz: "Europe/Istanbul",
    arr_tz: "Europe/Moscow",
    marketing_airline: "TK",
    marketing_flight_no: "401",
    distance_km: 2200,
    duration_min: 255,
    flight_companions: [{ companion_id: COMP }],
  }),
  flight({
    dep_iata: "DXB",
    arr_iata: "IST",
    dep_local: iso(-400, "02:10"),
    arr_local: iso(-400, "06:20"),
    dep_tz: "Asia/Dubai",
    arr_tz: "Europe/Istanbul",
    marketing_airline: "EK",
    marketing_flight_no: "121",
    distance_km: 3000,
    duration_min: 310,
    cabin: "premium",
  }),
];
const COMPANIONS = [
  {
    id: COMP,
    owner_id: UID,
    name: "Аня",
    name_normalized: "аня",
    note: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];
const PROGRAMS = [
  {
    id: PROG,
    owner_id: UID,
    name: "JAL Mileage Bank",
    airline_iata: "JL",
    alliance: "oneworld",
    claim_window_days: 180,
    color: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const session = (expiresInSec) => {
  const exp = Math.floor(now / 1000) + expiresInSec;
  const user = {
    id: UID,
    aud: "authenticated",
    role: "authenticated",
    email: "pilot@example.com",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  return {
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, exp, role: "authenticated", aud: "authenticated" })}.sig`,
    token_type: "bearer",
    expires_in: expiresInSec,
    expires_at: exp,
    refresh_token: "mock-refresh",
    user,
  };
};

async function mockSupabase(ctx, locale) {
  await ctx.route(`${SB}/**`, (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname.startsWith("/auth/v1/user")) return json(session(3600).user);
    if (url.pathname.startsWith("/auth/v1/token")) return json(session(3600));
    const table = url.pathname.replace("/rest/v1/", "");
    const single = (req.headers().accept ?? "").includes("vnd.pgrst.object");
    if (req.method() !== "GET") return json([], 201);
    const rows = {
      flights: FLIGHTS,
      companions: COMPANIONS,
      loyalty_programs: PROGRAMS,
      profiles: [
        {
          id: UID,
          display_name: "pilot",
          passport_name_latin: "IVANOV IVAN",
          locale,
          home_airport: "SVO",
          distance_unit: "km",
          ai_parsing_enabled: true,
          created_at: "",
          updated_at: "",
        },
      ],
    }[table];
    if (!rows) return json({ message: `no mock for ${table}` }, 404);
    return json(single ? rows[0] : rows);
  });
}

execSync("pnpm build", {
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_SUPABASE_URL: SB,
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mock",
  },
});
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: "warn" });
const BASE = "http://localhost:4179/contrail/";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  console.log(`${ok ? "✓" : "✗"} ${what}`);
};

async function newPage(locale, theme, expiresInSec = 3600, signedIn = true, desktop = false) {
  const ctx = await browser.newContext({
    ...(desktop ? { viewport: { width: 1440, height: 900 } } : devices["iPhone 13"]),
    deviceScaleFactor: 1,
    locale,
    colorScheme: theme,
    serviceWorkers: "allow",
  });
  await mockSupabase(ctx, locale);
  const s = signedIn ? session(expiresInSec) : null;
  await ctx.addInitScript(
    ([s, locale, theme]) => {
      if (s && !localStorage.getItem("sb-mock-auth-token"))
        localStorage.setItem("sb-mock-auth-token", JSON.stringify(s));
      localStorage.setItem("PARAGLIDE_LOCALE", locale);
      localStorage.setItem("contrail.theme", theme);
    },
    [s, locale, theme],
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return { ctx, page, errors };
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });

// a11y: axe-core (то же, что в Lighthouse) — серьёзные и критичные нарушения = провал.
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
async function axe(page, tag) {
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations
      .filter((x) => x.impact === "serious" || x.impact === "critical")
      .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes[0]?.target.join(" ")}`);
  });
  check(v.length === 0, `${tag}: a11y${v.length ? ` — ${v.join("; ")}` : ""}`);
}

for (const locale of process.env.SMOKE_FAST ? [] : ["ru", "en", "ja"]) {
  for (const theme of ["dark", "light"]) {
    const tag = `${locale}-${theme}`;
    const { ctx, page, errors } = await newPage(locale, theme);
    await page.goto(`${BASE}#/flights`);
    const card = page.locator('a[href*="#/flights/"]').first();
    await card.waitFor({ timeout: 15000 });
    check((await page.locator("html").getAttribute("lang")) === locale, `${tag}: язык`);
    await page.waitForTimeout(400);
    await shot(page, `${tag}-1-flights`);
    await axe(page, `${tag} #/flights`);
    await card.click();
    await page.waitForURL(/#\/flights\/[0-9a-f-]+$/);
    await page.waitForTimeout(500);
    await shot(page, `${tag}-2-flight`);
    await axe(page, `${tag} карточка`);
    await page.locator('nav a[href$="#/globe"]').click();
    await page.locator("canvas").first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(2500);
    await shot(page, `${tag}-3-globe`);
    await axe(page, `${tag} #/globe`);
    await page.locator('nav a[href$="#/stats"]').click();
    await page.waitForTimeout(1800);
    await shot(page, `${tag}-4-stats`);
    await axe(page, `${tag} #/stats`);
    // достижения: шторка со всеми значками
    await page.getByRole("button", { name: /Достижения|Achievements|実績/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.waitFor({ timeout: 5000 });
    check(
      (await sheet.locator('a[href*="#/flights/"]').count()) > 0,
      `${tag}: достижения получены`,
    );
    await page.waitForTimeout(400);
    await shot(page, `${tag}-4b-achievements`);
    await sheet.locator("h3").last().scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, `${tag}-4c-achievements-locked`);
    await axe(page, `${tag} достижения`);
    await page.keyboard.press("Escape");
    await page.locator('nav a[href$="#/profile"]').click();
    await page.waitForTimeout(500);
    await shot(page, `${tag}-5-profile`);
    await axe(page, `${tag} #/profile`);
    // горизонтальная прокрутка = огрех вёрстки (длинные строки, японские переносы)
    for (const route of ["flights", "stats", "profile"]) {
      await page.goto(`${BASE}#/${route}`);
      await page.waitForTimeout(600);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      check(!wide, `${tag}: #/${route} без горизонтальной прокрутки`);
    }
    check(
      errors.length === 0,
      `${tag}: консоль без ошибок${errors.length ? `: ${errors.join(" | ")}` : ""}`,
    );
    await ctx.close();
  }
}

// ===== десктоп =====
for (const [locale, theme] of process.env.SMOKE_FAST
  ? []
  : [
      ["ru", "dark"],
      ["en", "light"],
      ["ja", "dark"],
    ]) {
  const tag = `desktop-${locale}-${theme}`;
  const { ctx, page, errors } = await newPage(locale, theme, 3600, true, true);
  await page.goto(`${BASE}#/flights`);
  const cards = page.locator('a.cv-auto[href*="#/flights/"]');
  await cards.first().waitFor({ timeout: 15000 });
  check(await page.locator("nav").first().isVisible(), `${tag}: боковое меню`);
  check(
    (await page.getByRole("navigation").locator('a[href$="#/globe"]').count()) === 1,
    `${tag}: таб-бара нет, ссылки разделов не дублируются`,
  );
  await page.waitForTimeout(400);
  await shot(page, `${tag}-1-flights`);
  await axe(page, `${tag} #/flights`);
  await cards.nth(1).click();
  await page.waitForURL(/#\/flights\/[0-9a-f-]+$/);
  await page.waitForTimeout(500);
  check(await cards.first().isVisible(), `${tag}: список виден рядом с карточкой`);
  const opened = page.url();
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  check(
    page.url() !== opened && /#\/flights\/[0-9a-f-]+$/.test(page.url()),
    `${tag}: ↓ — следующий рейс`,
  );
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(300);
  check(page.url() === opened, `${tag}: ↑ — обратно`);
  check(
    (await page.locator('[aria-current="page"].cv-auto').count()) === 1,
    `${tag}: открытый рейс подсвечен`,
  );
  await shot(page, `${tag}-2-flight`);
  await axe(page, `${tag} карточка`);
  await page.keyboard.press("KeyE");
  const form = page.getByRole("dialog");
  check(
    await form
      .waitFor({ timeout: 5000 })
      .then(() => true)
      .catch(() => false),
    `${tag}: E — правка рейса в окне`,
  );
  await page.waitForTimeout(400);
  const box = await form.boundingBox();
  check(!!box && box.y > 20 && box.x > 300, `${tag}: форма — окно по центру, не шторка`);
  await shot(page, `${tag}-3-form`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.keyboard.press("Slash");
  await page.waitForTimeout(200);
  check(
    await page.evaluate(() => document.activeElement?.id === "flight-search"),
    `${tag}: / — поиск`,
  );
  await page.keyboard.press("Escape");
  await page.locator("body").click({ position: { x: 900, y: 450 } });
  await page.keyboard.press("Shift+Slash");
  await page.getByRole("dialog").waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  await shot(page, `${tag}-4-shortcuts`);
  await axe(page, `${tag} клавиши`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.keyboard.press("Digit2");
  await page.locator("canvas").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(2500);
  check(page.url().endsWith("#/globe"), `${tag}: 2 — глобус`);
  const g = await page.locator("main.globe-screen").boundingBox();
  check(!!g && g.x > 200, `${tag}: глобус справа от меню`);
  await shot(page, `${tag}-5-globe`);
  await page.keyboard.press("Digit3");
  await page.waitForTimeout(1800);
  check(page.url().endsWith("#/stats"), `${tag}: 3 — статистика`);
  await shot(page, `${tag}-6-stats`);
  await axe(page, `${tag} #/stats`);
  await page.keyboard.press("Digit4");
  await page.waitForTimeout(500);
  await shot(page, `${tag}-7-profile`);
  for (const route of ["flights", "stats", "profile", "import"]) {
    await page.goto(`${BASE}#/${route}`);
    await page.waitForTimeout(600);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    check(!wide, `${tag}: #/${route} без горизонтальной прокрутки`);
  }
  check(
    errors.length === 0,
    `${tag}: консоль без ошибок${errors.length ? `: ${errors.join(" | ")}` : ""}`,
  );
  await ctx.close();
}

// ===== вход через форму =====
{
  const { ctx, page, errors } = await newPage("ru", "dark", 3600, false);
  await page.goto(`${BASE}#/flights`);
  await page.locator('input[type="email"]').fill("pilot@example.com");
  await page.locator('input[type="password"]').fill("secret-password");
  await shot(page, "auth-1-signin");
  await axe(page, "вход");
  await page.locator('button[type="submit"]').click();
  const ok = await page
    .locator('a[href*="#/flights/"]')
    .first()
    .waitFor({ timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  check(ok, "вход: email + пароль → список перелётов");
  const stored = await page.evaluate(() => !!localStorage.getItem("sb-mock-auth-token"));
  check(stored, "вход: сессия сохранена");
  await page.locator('nav a[href$="#/profile"]').click();
  await page.getByRole("button", { name: "Выйти" }).click();
  const out = await page
    .locator('input[type="email"]')
    .waitFor({ timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  check(out, "выход: снова экран входа");
  check(
    errors.length === 0,
    `вход/выход: консоль без ошибок${errors.length ? `: ${errors.join(" | ")}` : ""}`,
  );
  await ctx.close();
}

// ===== авиарежим =====
{
  // Токен истёк: без сети supabase не обновит его, журнал должен открыться из кеша.
  const { ctx, page } = await newPage("ru", "dark", -60);
  await page.goto(`${BASE}#/flights`);
  await page.locator('a[href*="#/flights/"]').first().waitFor({ timeout: 15000 });
  // первый визит: SW ставится и берёт страницу под контроль без перезагрузки
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await page.waitForTimeout(1500); // дать кешу записаться в IndexedDB (троттлинг 1 с)
  console.log(
    "  кеши SW:",
    await page.evaluate(async () => {
      const out = [];
      for (const k of await caches.keys())
        out.push(`${k}: ${(await (await caches.open(k)).keys()).length}`);
      return out.join(", ");
    }),
  );
  await ctx.setOffline(true);
  await page.reload();
  const listed = await page
    .locator('a[href*="#/flights/"]')
    .first()
    .waitFor({ timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  check(listed, "офлайн: журнал открывается из кеша (с истёкшим токеном)");
  check(await page.getByText("Офлайн").isVisible(), "офлайн: баннер");
  check(
    await page
      .getByText("Москва")
      .first()
      .waitFor({ timeout: 8000 })
      .then(() => true)
      .catch(() => false),
    "офлайн: справочники (города) из кеша Service Worker",
  );
  await shot(page, "offline-1-flights");
  await page.locator('a[href*="#/flights/"]').first().click();
  await page.waitForTimeout(600);
  check(/#\/flights\/[0-9a-f-]+$/.test(page.url()), "офлайн: карточка рейса");
  await shot(page, "offline-2-flight");
  await page.locator('nav a[href$="#/stats"]').click();
  await page.waitForTimeout(1500);
  await shot(page, "offline-3-stats");
  await ctx.close();
}

await browser.close();
await server.close();
if (failures.length) {
  console.error(`\n${failures.length} проверок не прошло`);
  process.exit(1);
}
console.log(`\nСмоук пройден, скриншоты — ${OUT}/`);
