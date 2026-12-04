import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popover } from "radix-ui";
import {
  Check,
  ChevronRight,
  CloudDownload,
  Info,
  Languages,
  Settings2,
  Type,
} from "lucide-react";
import { LOCALES } from "@shared/content-schema";
import { TextSizeControl } from "@/components/shell/TextSizeControl";
import {
  LOCALE_LABELS,
  useLocaleSwitch,
} from "@/components/shell/LocaleSwitcher";
import { PwaInstallPrompt } from "@/components/shell/PwaInstallPrompt";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { openIntroModal } from "@/lib/introModal";
import { offlineSupported, openOfflineSync } from "@/lib/pwa/offlineSync";
import { useTextScaleIndex } from "@/lib/textScale";
import { cn } from "@/lib/utils";

/**
 * Reader settings: text size and language, plus installing the site and
 * the intro. A popover on desktop; a bottom sheet with full-size tap
 * targets on phones.
 */
export function SettingsMenu() {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  const trigger = (
    <button
      type="button"
      aria-label={t("nav.settings")}
      onClick={isMobile ? () => setOpen(true) : undefined}
      data-state={open ? "open" : "closed"}
      className="-mr-1 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:bg-muted data-[state=open]:text-foreground md:mr-0 md:size-9"
    >
      <Settings2 className="size-4.5" />
    </button>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent className="max-h-[90dvh]">
            <DrawerDescription className="sr-only">
              {t("nav.settings")}
            </DrawerDescription>
            <div className="overflow-y-auto px-4 pt-3 pb-8">
              <SettingsPanel onDone={() => setOpen(false)} big />
            </div>
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-76 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-2xl shadow-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <SettingsPanel onDone={() => setOpen(false)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function SettingsPanel({ onDone, big }: { onDone: () => void; big?: boolean }) {
  const { t } = useTranslation();
  const { current, switchTo } = useLocaleSwitch();
  const scale = useTextScaleIndex();
  const Title = big ? DrawerTitle : "p";

  return (
    <div>
      <Title className="px-1 pb-3 text-base font-semibold text-foreground">
        {t("nav.settings")}
      </Title>

      <section>
        <Heading icon={Type} label={t("textSize.label")}>
          <span className="text-xs text-muted-foreground">
            {t(`textSize.steps.${scale}`)}
          </span>
        </Heading>
        <TextSizeControl big={big} />
      </section>

      <section className="mt-5">
        <Heading icon={Languages} label={t("common.language")} />
        <ul
          role="radiogroup"
          aria-label={t("common.language")}
          className="space-y-0.5"
        >
          {LOCALES.map((locale) => {
            const active = locale === current;
            return (
              <li key={locale}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    void switchTo(locale);
                    onDone();
                  }}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg px-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    big ? "py-2.5 text-[15px]" : "py-1.5",
                    active
                      ? "bg-primary/10 font-medium text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-md border font-mono text-[10px] font-semibold uppercase",
                      active
                        ? "border-primary/40 text-primary"
                        : "border-border text-subtle",
                    )}
                  >
                    {locale}
                  </span>
                  <span className="flex-1">{LOCALE_LABELS[locale]}</span>
                  {active && <Check className="size-4 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Renders nothing unless this browser can install the site. */}
      <PwaInstallPrompt className="mt-5" />

      <div className="mt-4 space-y-0.5 border-t border-border pt-2">
        {offlineSupported() && (
          <MenuRow
            icon={CloudDownload}
            label={t("offline.settings")}
            big={big}
            onClick={() => {
              onDone();
              openOfflineSync();
            }}
          />
        )}
        <MenuRow
          icon={Info}
          label={t("intro.revisit")}
          big={big}
          onClick={() => {
            onDone();
            openIntroModal();
          }}
        />
      </div>
    </div>
  );
}

function MenuRow({
  icon: Icon,
  label,
  big,
  onClick,
}: {
  icon: typeof Type;
  label: string;
  big?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        big ? "py-2.5 text-[15px]" : "py-1.5",
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="flex-1">{label}</span>
      <ChevronRight
        className="size-4 text-subtle group-hover:text-foreground"
        aria-hidden
      />
    </button>
  );
}

function Heading({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Type;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2 px-1">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
        <Icon className="size-3.5 text-primary" aria-hidden />
        {label}
      </p>
      {children}
    </div>
  );
}
