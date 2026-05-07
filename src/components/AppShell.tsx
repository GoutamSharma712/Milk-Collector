import type { ReactNode } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";
import { useSupplier } from "../supplier/SupplierContext";
import type { Lang } from "../i18n/messages";

export function AppShell() {
  const { lang, setLang, t } = useI18n();
  const { settings } = useSupplier();
  const dairyName = settings.dairyName.trim();

  const links: {
    to: string;
    labelKey:
      | "navHome"
      | "navQuickMilk"
      | "navFarmers"
      | "navFatRates"
      | "navPayments"
      | "navPashuAahar"
      | "navSupplier";
    end?: boolean;
  }[] = [
    { to: "/", labelKey: "navHome", end: true },
    { to: "/milk", labelKey: "navQuickMilk" },
    { to: "/farmers", labelKey: "navFarmers" },
    { to: "/rates", labelKey: "navFatRates" },
    { to: "/payments", labelKey: "navPayments" },
    { to: "/pashu-aahar", labelKey: "navPashuAahar" },
    { to: "/supplier", labelKey: "navSupplier" },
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
      <aside className="md:w-44 shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 bg-white/80 backdrop-blur md:min-h-dvh sticky top-0 z-20 flex flex-col">
        <div className="p-3 md:p-4 flex flex-col gap-2">
          <div className="flex items-start flex-col gap-1.5">
            <div className="min-w-0 w-full">
              <Link
                to="/"
                className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-dairy/40 focus-visible:ring-offset-2"
              >
                <img
                  src="/brand/dairy-hisab-logo.png"
                  alt={t("brandTitle")}
                  className="w-full max-w-[4rem] h-auto aspect-square object-contain object-left"
                  width={60}
                  height={60}
                  decoding="async"
                />
              </Link>
              {dairyName ? (
                <p className="mt-1.5 font-display text-sm font-semibold text-dairy leading-tight">
                  {dairyName}
                </p>
              ) : null}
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
        <nav className="flex md:flex-col gap-0.5 px-2 pb-2 md:px-3 md:pb-4 overflow-x-auto md:overflow-visible scrollbar-none flex-1 min-h-0">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                [
                  "whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  isActive ? "bg-dairy text-white shadow-sm" : "text-slate-600 hover:bg-cream-dark",
                ].join(" ")
              }
            >
              {t(l.labelKey)}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="flex-1 min-w-0 w-full p-3 md:p-4 lg:p-5">
        <Outlet />
      </main>
    </div>
  );
}
