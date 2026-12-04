import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import {
  HOTKEY_LABEL,
  openSearchPalette,
  searchOpensPalette,
} from "@/lib/openSearch";

/**
 * The hero's big search field. It is a launcher, not an input: desktop opens
 * the ⌘K palette, mobile goes to the search page (which has its own input).
 */
export function HeroSearch({ locale }: { locale: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => {
        if (searchOpensPalette()) openSearchPalette();
        else void navigate({ to: "/$locale/search", params: { locale } });
      }}
      className="group flex h-13 w-full max-w-xl items-center gap-3 rounded-xl border border-border bg-surface/90 px-4 text-left text-muted-foreground backdrop-blur-sm transition-colors duration-150 hover:border-muted-foreground/40 hover:bg-surface-2 md:h-14 md:px-5"
    >
      <Search className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-[15px] md:text-base">
        {t("home.searchPlaceholder")}
      </span>
      <Kbd className="hidden md:inline-flex">{HOTKEY_LABEL}</Kbd>
    </button>
  );
}
