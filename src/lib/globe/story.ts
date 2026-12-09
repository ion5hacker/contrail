// Картинка для сторис 1080×1920: снимок глобуса + период, ключевые цифры и легенда.

export type StoryInput = {
  globe: HTMLCanvasElement;
  mode: "dark" | "light";
  period: string;
  stats: { value: string; label: string }[];
  extra?: string;
  legend: { color: string; label: string; dashed?: boolean; dot?: boolean }[];
};

const W = 1080;
const H = 1920;
const FONT =
  '"Inter Variable", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif';
const INK = {
  dark: { fg: "#e8edf8", muted: "#8b97b5", top: "#04060d", bottom: "#0d1430", glow: "29,58,138" },
  light: {
    fg: "#151b2e",
    muted: "#5d6784",
    top: "#f4efe6",
    bottom: "#fbf8f2",
    glow: "120,160,215",
  },
} as const;

/** Уменьшает кегль, пока строка не влезет в ширину. */
function fitText(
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

export async function renderStory(input: StoryInput): Promise<Blob> {
  await Promise.all(
    ["400 32px", "600 32px", "700 32px"].map((f) =>
      document.fonts?.load(`${f} "Inter Variable"`).catch(() => []),
    ),
  );
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const ink = INK[input.mode];

  // фон
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, ink.top);
  bg.addColorStop(1, ink.bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 900, 100, W / 2, 900, 760);
  glow.addColorStop(0, `rgba(${ink.glow},0.45)`);
  glow.addColorStop(1, `rgba(${ink.glow},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  if (input.mode === "dark") {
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

  // шапка
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 34px ${FONT}`;
  if ("letterSpacing" in ctx) (ctx as { letterSpacing: string }).letterSpacing = "12px";
  const brand = ctx.createLinearGradient(380, 0, 700, 0);
  brand.addColorStop(0, input.mode === "dark" ? "#38bdf8" : "#0369a1");
  brand.addColorStop(1, input.mode === "dark" ? "#f0abfc" : "#a21caf");
  ctx.fillStyle = brand;
  ctx.fillText("CONTRAIL", W / 2 + 6, 170);
  if ("letterSpacing" in ctx) (ctx as { letterSpacing: string }).letterSpacing = "0px";
  ctx.fillStyle = ink.fg;
  fitText(ctx, input.period, 700, 96, W - 140);
  ctx.fillText(input.period, W / 2, 285);

  // глобус
  ctx.drawImage(input.globe, 0, 360, W, W);

  // легенда
  const items = input.legend.slice(0, 6);
  if (items.length) {
    ctx.font = `400 30px ${FONT}`;
    const gap = 40;
    const widths = items.map((it) => 44 + ctx.measureText(it.label).width);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
    let x = Math.max(60, (W - total) / 2);
    const y = 1468;
    ctx.textAlign = "left";
    items.forEach((it, i) => {
      if (it.dot) {
        ctx.fillStyle = it.color;
        ctx.beginPath();
        ctx.arc(x + 15, y - 10, 10, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.setLineDash(it.dashed ? [4, 9] : []);
        ctx.beginPath();
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x + 30, y - 10);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = ink.muted;
      ctx.fillText(it.label, x + 44, y);
      x += (widths[i] ?? 0) + gap;
    });
  }

  // цифры 2×2
  ctx.textAlign = "center";
  input.stats.slice(0, 4).forEach((s, i) => {
    const cx = i % 2 ? W * 0.72 : W * 0.28;
    const y = 1600 + Math.floor(i / 2) * 170;
    ctx.fillStyle = ink.fg;
    fitText(ctx, s.value, 700, 92, 440);
    ctx.fillText(s.value, cx, y);
    ctx.fillStyle = ink.muted;
    ctx.font = `400 34px ${FONT}`;
    ctx.fillText(s.label, cx, y + 48);
  });
  if (input.extra) {
    ctx.fillStyle = ink.muted;
    ctx.font = `500 32px ${FONT}`;
    ctx.fillText(input.extra, W / 2, 1880);
  }

  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"),
  );
}
