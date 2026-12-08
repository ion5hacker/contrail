// Лёгкий словарь ru/en/ja до внедрения Paraglide (этап 3). Ключи переедут в messages/*.json.
export type Lang = "ru" | "en" | "ja";

const dict = {
  ru: {
    signIn: "Войти",
    signUp: "Создать аккаунт",
    email: "Эл. почта",
    password: "Пароль",
    haveAccount: "Уже есть аккаунт? Войти",
    noAccount: "Нет аккаунта? Зарегистрироваться",
    welcome: "Журнал ваших перелётов",
    signOut: "Выйти",
    account: "Аккаунт",
    loading: "Загрузка…",
    notConfigured: "Сервер ещё не подключён",
    notConfiguredHint:
      "Не заданы SUPABASE_URL и SUPABASE_PUBLISHABLE_KEY в GitHub Variables. После добавления запустите деплой заново.",
    errInvalid: "Неверная почта или пароль",
    errExists: "Этот адрес уже зарегистрирован",
    errWeak: "Пароль слишком короткий (минимум 8 символов)",
    errClosed: "Регистрация закрыта",
    errGeneric: "Не получилось. Проверьте сеть и попробуйте ещё раз",
    errNetwork: "Нет связи с сервером",
  },
  en: {
    signIn: "Sign in",
    signUp: "Create account",
    email: "Email",
    password: "Password",
    haveAccount: "Already have an account? Sign in",
    noAccount: "No account? Sign up",
    welcome: "Your flight journal",
    signOut: "Sign out",
    account: "Account",
    loading: "Loading…",
    notConfigured: "Server is not connected yet",
    notConfiguredHint:
      "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are missing in GitHub Variables. Add them and redeploy.",
    errInvalid: "Wrong email or password",
    errExists: "This email is already registered",
    errWeak: "Password is too short (min. 8 characters)",
    errClosed: "Sign-ups are closed",
    errGeneric: "Something went wrong. Check your connection and try again",
    errNetwork: "Can't reach the server",
  },
  ja: {
    signIn: "ログイン",
    signUp: "アカウントを作成",
    email: "メールアドレス",
    password: "パスワード",
    haveAccount: "アカウントをお持ちの方はログイン",
    noAccount: "アカウントがない方は新規登録",
    welcome: "あなたのフライト記録",
    signOut: "ログアウト",
    account: "アカウント",
    loading: "読み込み中…",
    notConfigured: "サーバーにまだ接続されていません",
    notConfiguredHint:
      "GitHub Variables に SUPABASE_URL と SUPABASE_PUBLISHABLE_KEY が設定されていません。追加後に再デプロイしてください。",
    errInvalid: "メールアドレスまたはパスワードが正しくありません",
    errExists: "このメールアドレスは既に登録されています",
    errWeak: "パスワードが短すぎます（8文字以上）",
    errClosed: "新規登録は受け付けていません",
    errGeneric: "うまくいきませんでした。通信状況を確認してもう一度お試しください",
    errNetwork: "サーバーに接続できません",
  },
} satisfies Record<Lang, Record<string, string>>;

export type StrKey = keyof (typeof dict)["ru"];

export function detectLang(nav: string = navigator.language): Lang {
  const l = nav.toLowerCase();
  return l.startsWith("ru") ? "ru" : l.startsWith("ja") ? "ja" : l.startsWith("en") ? "en" : "ru";
}

export function t(key: StrKey, lang: Lang = detectLang()): string {
  return dict[lang][key];
}
