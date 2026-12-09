// Общее для картинок 1080×1920 (сторис глобуса, итоги года): фон, звёзды, логотип, текст.

export const STORY_W = 1080;
export const STORY_H = 1920;
export const FONT =
  '"Inter Variable", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif';
export const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

export type Mode = "dark" | "light";
export const INK = {
  dark: {
    fg: "#e8edf8",
    muted: "#8b97b5",
    top: "#04060d",
    bottom: "#0d1430",
    glow: "29,58,138",
    accent: "#38bdf8",
    accent2: "#f0abfc",
    series: "#338ced",
    line: "rgba(255,255,255,0.12)",
  },
  light: {
    fg: "#151b2e",
    muted: "#5d6784",
    top: "#f4efe6",
    bottom: "#fbf8f2",
    glow: "120,160,215",
    accent: "#0369a1",
    accent2: "#a21caf",
    series: "#257de0",
    line: "rgba(30,40,70,0.14)",
  },
} as const;

/** Холст 1080×1920 с загруженными шрифтами. */
export async function storyCanvas() {
  await Promise.all(
    ["400 32px", "600 32px", "700 32px"].map((f) =>
      document.fonts?.load(`${f} "Inter Variable"`).catch(() => []),
    ),
  );
  const c = document.createElement("canvas");
  c.width = STORY_W;
  c.height = STORY_H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  return { c, ctx };
}

/** Уменьшает кегль, пока строка не влезет в ширину. */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  max: number,
) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${FONT}`;
    s -= 4;
  } while (ctx.measureText(text).width > max && s > 24);
}

export function letterSpacing(ctx: CanvasRenderingContext2D, px: number) {
  if ("letterSpacing" in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${px}px`;
}

/** Градиентный фон, свечение и (в тёмной теме) звёзды. */
export function paintBackground(ctx: CanvasRenderingContext2D, mode: Mode, glowY = 900) {
  const ink = INK[mode];
  const W = STORY_W;
  const H = STORY_H;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, ink.top);
  bg.addColorStop(1, ink.bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, glowY, 100, W / 2, glowY, 760);
  glow.addColorStop(0, `rgba(${ink.glow},0.45)`);
  glow.addColorStop(1, `rgba(${ink.glow},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  if (mode === "dark") {
    let seed = 11;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.6})`;
      const r = rnd() < 0.9 ? 1.2 : 2.2;
      ctx.beginPath();
      ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Логотип CONTRAIL градиентом по центру. */
export function paintBrand(ctx: CanvasRenderingContext2D, mode: Mode, y = 170) {
  const ink = INK[mode];
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 34px ${FONT}`;
  letterSpacing(ctx, 12);
  const brand = ctx.createLinearGradient(380, 0, 700, 0);
  brand.addColorStop(0, ink.accent);
  brand.addColorStop(1, ink.accent2);
  ctx.fillStyle = brand;
  ctx.fillText("CONTRAIL", STORY_W / 2 + 6, y);
  letterSpacing(ctx, 0);
}

export function toPng(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"),
  );
}
