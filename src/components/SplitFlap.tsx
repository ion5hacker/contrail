// Число с анимацией split-flap: каждая цифра пролистывается до нужной, как на табло аэропорта.
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../lib/motion";

const isDigit = (c: string | undefined) => !!c && c >= "0" && c <= "9";
const zeroed = (s: string) => s.replace(/\d/g, "0");
const TICK = 55;

export function SplitFlap({ value, className = "" }: { value: string; className?: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(() => (reduced ? value : zeroed(value)));
  const cur = useRef(shown);

  useEffect(() => {
    if (reduced) {
      cur.current = value;
      setShown(value);
      return;
    }
    // старое значение другой длины не выравниваем — листаем с нулей
    let s = cur.current.length === value.length ? cur.current : zeroed(value);
    let tick = 0;
    const id = setInterval(() => {
      tick++;
      let done = true;
      s = [...value]
        .map((ch, i) => {
          const c = s[i] as string;
          if (c === ch) return c;
          if (!isDigit(ch) || !isDigit(c)) return ch;
          done = false;
          // слева направо, с небольшой задержкой между разрядами
          return tick < i * 2 ? c : String((Number(c) + 1) % 10);
        })
        .join("");
      cur.current = s;
      setShown(s);
      if (done) clearInterval(id);
    }, TICK);
    return () => clearInterval(id);
  }, [value, reduced]);

  return (
    <span className={`inline-flex items-baseline ${className}`}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {[...shown].map((ch, i) =>
          isDigit(ch) ? (
            // ключ меняется вместе с цифрой — CSS-анимация «перелистывания» запускается заново
            // biome-ignore lint/suspicious/noArrayIndexKey: позиция разряда и есть идентичность
            <span key={`${i}${ch}`} className="flap">
              {ch}
            </span>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: позиция разряда и есть идентичность
            <span key={`${i}${ch}`} className={/\s/.test(ch) ? "w-[0.18em]" : "px-[0.04em]"}>
              {/\s/.test(ch) ? "" : ch}
            </span>
          ),
        )}
      </span>
    </span>
  );
}
