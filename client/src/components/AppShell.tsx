import type { ReactNode } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";
import type { Lang } from "../i18n/messages";

export function AppShell() {
  const { lang, setLang, t } = useI18n();

  const links: { to: string; labelKey: "navHome" | "navQuickMilk" | "navFarmers" | "navFatRates" | "navPayments"; end?: boolean }[] = [
    { to: "/", labelKey: "navHome", end: true },
    { to: "/milk", labelKey: "navQuickMilk" },
    { to: "/farmers", labelKey: "navFarmers" },
    { to: "/rates", labelKey: "navFatRates" },
    { to: "/payments", labelKey: "navPayments" },
  ];

  function LangBtn({ value, children }: { value: Lang; children: ReactNode }) {
    const active = lang === value;
    return (
      <button
        type="button"
        aria-pressed={active}
        aria-label={`${t("langToggleLabel")}: ${value === "en" ? t("langEnglish") : t("langHindi")}`}
        onClick={() => setLang(value)}
        className={[
          "px-2.5 py-1 text-xs font-semibold rounded-md transition-colors",
          active ? "bg-dairy text-white shadow-sm" : "text-slate-600 hover:bg-cream-dark",
        ].join(" ")}
      >
        {children}
      </button>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-cream">
      <aside className="md:w-52 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 bg-white/80 backdrop-blur md:min-h-dvh sticky top-0 z-20">
        <div className="p-4 md:p-6 flex flex-col gap-3">
          <div className="flex items-start flex-col gap-2">
            <div className="min-w-0">
              <div className="font-display text-lg font-semibold text-dairy">{t("brandTitle")}</div>
            </div>
            <div
              className="shrink-0 flex rounded-lg border border-slate-200 bg-white p-0.5 gap-0.5"
              role="group"
              aria-label={t("langToggleLabel")}
            >
              <LangBtn value="en">{t("langEnglish")}</LangBtn>
              <LangBtn value="hi">{t("langHindi")}</LangBtn>
            </div>
          </div>
        </div>
        <nav className="flex md:flex-col gap-1 px-2 pb-2 md:px-4 md:pb-6 overflow-x-auto md:overflow-visible scrollbar-none">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                [
                  "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-dairy text-white shadow-sm"
                    : "text-slate-600 hover:bg-cream-dark",
                ].join(" ")
              }
            >
              {t(l.labelKey)}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="flex-1 min-w-0 w-full p-4 md:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
