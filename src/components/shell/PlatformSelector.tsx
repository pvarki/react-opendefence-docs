import { useTranslation } from "react-i18next";
import type { ClientInfo, Platform } from "@shared/content-schema";
import {
  devicePlatform,
  PLATFORM_LABELS,
  stripPlatformSuffix,
  useReadingView,
} from "@/lib/platform";
import { readingOrder } from "@/lib/content/neighbors";
import { usePlatformPicker } from "@/lib/usePlatformPicker";
import { useReaderData } from "@/lib/useReaderData";
import { PlatformIcon, IncompleteBadge } from "@/components/shell/PlatformIcon";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Menu sections, by the kind of device a platform runs on. */
const KINDS: { key: "mobile" | "desktop"; platforms: Platform[] }[] = [
  { key: "mobile", platforms: ["android", "ios"] },
  { key: "desktop", platforms: ["windows", "macos", "linux"] },
];

const ITEM =
  "group/item rounded-lg py-2 pr-9 pl-2 focus:bg-surface-2 data-[state=checked]:bg-primary/10 data-[state=checked]:[&>span:first-child_svg]:text-primary";

/**
 * The navbar's "which device are you on" menu. Inside a book with clients it
 * lists the book's clients, grouped into phones and computers, each with how
 * many pages it has and a tag on the reader's own kind of device.
 */
export function PlatformSelector() {
  const { t } = useTranslation();
  const view = useReadingView();
  const reader = useReaderData();
  const { options, active, pick, hasClients } = usePlatformPicker(reader);

  if (!hasClients) return null;

  const device = devicePlatform();
  const pageCount = (option: ClientInfo) =>
    reader
      ? readingOrder(reader.manifest, reader.collection, {
          platform: option.platform,
          clientOverrides: {
            ...view.clientOverrides,
            [reader.collection]: option.id,
          },
        }).length
      : undefined;

  const groups = KINDS.map(({ key, platforms }) => ({
    key,
    options: options.filter((o) => platforms.includes(o.platform)),
  }));
  const grouped = new Set(groups.flatMap((g) => g.options));
  const rest = options.filter((o) => !grouped.has(o));
  const sections = [
    ...groups.filter((g) => g.options.length > 0),
    ...(rest.length ? [{ key: undefined, options: rest }] : []),
  ];
  const labelled = sections.length > 1;

  const item = (option: ClientInfo) => {
    const label = stripPlatformSuffix(option.label);
    const count = pageCount(option);
    // Two clients named alike (TAK Tracker on Android and iOS): say which.
    const twin = options.some(
      (o) => o !== option && stripPlatformSuffix(o.label) === label,
    );
    const meta = [
      twin && PLATFORM_LABELS[option.platform],
      count !== undefined && t("cover.pages", { count }),
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <SelectItem
        key={option.id}
        value={option.id}
        textValue={label}
        className={ITEM}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors group-data-[state=checked]/item:border-primary/40 group-data-[state=checked]/item:text-primary">
            <PlatformIcon platform={option.platform} className="size-4" />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-2 font-medium text-foreground">
              {label}
              {option.underDevelopment && <IncompleteBadge />}
              {option.platform === device && (
                <span
                  aria-hidden
                  className="rounded-full bg-primary/12 px-1.5 py-px text-[10px] font-semibold text-primary"
                >
                  {t("platform.thisDevice")}
                </span>
              )}
            </span>
            {meta && (
              <span aria-hidden className="text-xs text-muted-foreground">
                {meta}
              </span>
            )}
          </span>
        </span>
      </SelectItem>
    );
  };

  return (
    <Select
      value={active?.id ?? view.platform}
      onValueChange={(id) => {
        const next = options.find((o) => o.id === id);
        if (next) pick(next);
      }}
    >
      <SelectTrigger
        size="sm"
        className="gap-2 rounded-lg border-border bg-transparent px-2.5 hover:bg-surface-2 data-[state=open]:border-primary/50 data-[state=open]:bg-surface-2 dark:bg-transparent"
        aria-label={t("platform.label")}
      >
        <PlatformIcon
          platform={active?.platform ?? view.platform}
          className="size-4 text-foreground"
        />
        <span className="max-w-24 truncate font-medium sm:max-w-none">
          {active
            ? stripPlatformSuffix(active.label)
            : PLATFORM_LABELS[view.platform]}
        </span>
      </SelectTrigger>
      <SelectContent
        align="end"
        sideOffset={6}
        className="w-72 rounded-xl shadow-2xl shadow-black/50"
      >
        <p className="px-2 pt-1.5 pb-1 text-xs font-semibold text-foreground">
          {t("platform.menuTitle")}
        </p>
        {sections.map((section, i) => (
          <SelectGroup
            key={section.key ?? "other"}
            className={cn(i > 0 && "mt-1 border-t border-border pt-1")}
          >
            {labelled && section.key && (
              <SelectLabel className="px-2 pt-1.5 pb-1 text-[11px] text-subtle">
                {t(`platform.${section.key}`)}
              </SelectLabel>
            )}
            {section.options.map(item)}
          </SelectGroup>
        ))}
        <p className="mt-1 border-t border-border px-2 pt-2 pb-1 text-[11px] text-subtle">
          {t("platform.remembered")}
        </p>
      </SelectContent>
    </Select>
  );
}
