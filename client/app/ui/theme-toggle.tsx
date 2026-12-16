"use client";

import { useTranslations } from "next-intl";
import { Button } from "./button";
import { themeStorageKey } from "./theme";

export function ThemeToggle() {
  const t = useTranslations("theme");

  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = theme;
    try {
      localStorage.setItem(themeStorageKey, theme);
    } catch {
      // The current page still uses the selected theme when storage is unavailable.
    }
  }

  return (
    <Button variant="secondary" className="theme-toggle" onClick={toggle}>
      <span className="theme-show-in-dark">{t("light")}</span>
      <span className="theme-show-in-light">{t("dark")}</span>
    </Button>
  );
}
