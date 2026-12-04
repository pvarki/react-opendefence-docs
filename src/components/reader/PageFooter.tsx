import { useTranslation } from "react-i18next";
import { GuideIssuesLink } from "@/components/shell/GuideIssuesLink";
import { SuggestEditLink } from "@/components/shell/SuggestEditLink";

interface PageFooterProps {
  collection: string;
  /** This page's title + Outline doc id, for the "Suggest an edit" link. */
  title?: string;
  docId?: string;
  /** ISO time of the page's last edit in Outline. */
  updatedAt?: string;
}

/** Under a page: how to improve it, and when it last changed. */
export function PageFooter({
  collection,
  title,
  docId,
  updatedAt,
}: PageFooterProps) {
  const { t, i18n } = useTranslation();
  const updated = formatDate(updatedAt, i18n.language);

  return (
    <footer className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 md:mt-12 [&_a]:py-1.5">
      <div className="flex flex-wrap gap-x-5">
        {title && (
          <SuggestEditLink
            collection={collection}
            title={title}
            docId={docId}
          />
        )}
        <GuideIssuesLink collection={collection} />
      </div>
      {updated && (
        <p className="text-xs text-subtle">
          {t("reader.updated", { date: updated })}
        </p>
      )}
    </footer>
  );
}

function formatDate(iso: string | undefined, locale: string) {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}
