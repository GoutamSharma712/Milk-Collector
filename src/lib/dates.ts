import type { Lang } from "../i18n/messages";

function localeForLang(lang: Lang): string {
  return lang === "hi" ? "hi" : "en-GB";
}

/**
 * Formats YYYY-MM-DD or ISO timestamps as e.g. "7 May 2026".
 */
export function formatCalendarDate(iso: string, lang: Lang): string {
  const d =
    iso.length <= 10
      ? new Date(iso + "T12:00:00")
      : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(localeForLang(lang), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function formatCalendarRange(start: string, end: string, lang: Lang): string {
  return `${formatCalendarDate(start, lang)} – ${formatCalendarDate(end, lang)}`;
}
