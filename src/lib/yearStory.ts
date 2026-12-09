// Картинка итогов года 1080×1920: главная цифра, 6 плиток, рейсы по месяцам, рекорды, флаги.
import {
  EMOJI_FONT,
  FONT,
  fitText,
  INK,
  type Mode,
  paintBackground,
  paintBrand,
  storyCanvas,
  toPng,
  STORY_W as W,
} from "./storyCanvas";

export type YearStoryInput = {
  mode: Mode;
  title: string;
  hero: { value: string; label: string };
  tiles: { value: string; label: string }[];
  monthsTitle: string;
  months: { value: number; label: string }[];
  lines: { label: string; value: string }[];
  flags: string[];
};

export async function renderYearStory(input: YearStoryInput): Promise<Blob> {
  const { c, ctx } = await storyCanvas();
  const ink = INK[input.mode];
  paintBackground(ctx, input.mode, 560);
  paintBrand(ctx, input.mode, 150);

  ctx.textAlign = "center";
  ctx.fillStyle = ink.fg;
  fitText(ctx, input.title, 700, 104, W - 140);
  ctx.fillText(input.title, W / 2, 270);

  // главная цифра
  const hero = ctx.createLinearGradient(260, 0, 820, 0);
  hero.addColorStop(0, ink.accent);
  hero.addColorStop(1, ink.accent2);
  ctx.fillStyle = hero;
  fitText(ctx, input.hero.value, 800, 280, W - 200);
  ctx.fillText(input.hero.value, W / 2, 540);
  ctx.fillStyle = ink.muted;
  ctx.font = `500 44px ${FONT}`;
  ctx.fillText(input.hero.label, W / 2, 610);

  // плитки 2×3
  input.tiles.slice(0, 6).forEach((t, i) => {
    const cx = i % 2 ? W * 0.72 : W * 0.28;
    const y = 750 + Math.floor(i / 2) * 140;
    ctx.fillStyle = ink.fg;
    fitText(ctx, t.value, 700, 80, 440);
    ctx.fillText(t.value, cx, y);
    ctx.fillStyle = ink.muted;
    ctx.font = `400 32px ${FONT}`;
    ctx.fillText(t.label, cx, y + 44);
  });

  // по месяцам: одна серия, подписан только максимум
  const top = 1220;
  const base = 1410;
  const left = 90;
  const slot = (W - left * 2) / 12;
  const bw = 40;
  const max = Math.max(1, ...input.months.map((x) => x.value));
  ctx.fillStyle = ink.muted;
  ctx.font = `500 30px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(input.monthsTitle, left, top - 34);
  ctx.textAlign = "center";
  ctx.strokeStyle = ink.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, base + 1);
  ctx.lineTo(W - left, base + 1);
  ctx.stroke();
  const maxIdx = input.months.findIndex((x) => x.value === max);
  input.months.forEach((mo, i) => {
    const x = left + i * slot + (slot - bw) / 2;
    const h = ((base - top - 40) * mo.value) / max;
    if (mo.value > 0) {
      ctx.fillStyle = ink.series;
      ctx.beginPath();
      ctx.roundRect(x, base - h, bw, h, [8, 8, 0, 0]);
      ctx.fill();
    }
    if (i === maxIdx && mo.value > 0) {
      ctx.fillStyle = ink.fg;
      ctx.font = `700 30px ${FONT}`;
      ctx.fillText(String(mo.value), x + bw / 2, base - h - 12);
    }
    ctx.fillStyle = ink.muted;
    ctx.font = `400 26px ${FONT}`;
    ctx.fillText(mo.label, x + bw / 2, base + 40);
  });

  // рекорды
  input.lines.slice(0, 3).forEach((l, i) => {
    const y = 1550 + i * 68;
    ctx.textAlign = "left";
    ctx.fillStyle = ink.muted;
    ctx.font = `400 32px ${FONT}`;
    const lw = ctx.measureText(`${l.label}  `).width;
    ctx.fillText(`${l.label}  `, left, y);
    ctx.fillStyle = ink.fg;
    fitText(ctx, l.value, 600, 34, W - left * 2 - lw);
    ctx.fillText(l.value, left + lw, y);
  });

  // флаги
  const flags = input.flags.slice(0, 14);
  if (flags.length) {
    ctx.textAlign = "center";
    ctx.font = `60px ${EMOJI_FONT}`;
    const step = Math.min(76, (W - left * 2) / flags.length);
    const x0 = W / 2 - (step * (flags.length - 1)) / 2;
    flags.forEach((f, i) => {
      ctx.fillText(f, x0 + i * step, 1810);
    });
  }

  return toPng(c);
}
