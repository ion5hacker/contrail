import { Link } from "@tanstack/react-router";
import { Screen } from "../components/Screen";

export function Flights() {
  return (
    <Screen title="Перелёты">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-10 text-center">
        <svg
          viewBox="0 0 240 140"
          className="w-72 max-w-full"
          role="img"
          aria-label="Дуга перелёта"
        >
          <defs>
            <linearGradient id="trail" x1="0" x2="1">
              <stop offset="0" stopColor="#38bdf8" stopOpacity="0" />
              <stop offset=".5" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#f0abfc" />
            </linearGradient>
          </defs>
          <path
            d="M10 118H230"
            stroke="currentColor"
            className="text-muted"
            strokeOpacity=".4"
            strokeLinecap="round"
            strokeDasharray="2 7"
          />
          <path
            className="draw"
            d="M24 118 Q120 -20 216 56"
            fill="none"
            stroke="url(#trail)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="216" cy="56" r="6" fill="#f0abfc" />
          <circle cx="24" cy="118" r="4" fill="#38bdf8" />
        </svg>
        <div>
          <h2 className="text-xl font-semibold">Пока ни одного рейса</h2>
          <p className="mt-1 text-muted">
            Загрузите маршрутную квитанцию — остальное мы сделаем сами.
          </p>
        </div>
        <Link
          to="/import"
          className="rounded-pill bg-linear-to-r from-accent to-accent2 px-6 py-3.5 font-semibold text-on-accent shadow-card active:scale-95 transition-transform"
        >
          Загрузить первый билет
        </Link>
      </div>
    </Screen>
  );
}
