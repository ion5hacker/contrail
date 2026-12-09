// Картинка для сторис 1080×1920: снимок глобуса + период, ключевые цифры и легенда.
import {
  FONT,
  fitText,
  INK,
  paintBackground,
  paintBrand,
  storyCanvas,
  toPng,
  STORY_W as W,
} from "../storyCanvas";

export type StoryInput = {
  globe: HTMLCanvasElement;
  mode: "dark" | "light";
  period: string;
  stats: { value: string; label: string }[];
  extra?: string;
  legend: { color: string; label: string; dashed?: boolean; dot?: boolean }[];
};

export async function renderStory(input: StoryInput): Promise<Blob> {
  const { c, ctx } = await storyCanvas();
  const ink = INK[input.mode];
  paintBackground(ctx, input.mode);

  // шапка
  paintBrand(ctx, input.mode);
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

  return toPng(c);
}
