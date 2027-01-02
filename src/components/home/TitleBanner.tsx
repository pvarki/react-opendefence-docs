import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Forest } from "./titles/Forest";
import { splitAccent } from "./titles/looks";
import "./titles/titleBanner.css";
import "./titles/forest.css";

/** The banners in page order. */
const NAMES = ["what", "can", "videos", "guides", "involve"] as const;

/**
 * A title banner of the home page: one centred, large title and nothing else in
 * words. The page uses it five times. The banner draws its own backsplash and
 * is told the colours of its neighbours, so that it meets them without an edge.
 */
export function TitleBanner({
  id,
  name,
  over,
  under,
}: {
  id: string;
  /** Which of `home.titles` it says. */
  name: (typeof NAMES)[number];
  /** The colour of the section above. The page's own if left out. */
  over?: string;
  /** The colour of the section below. The page's own if left out. */
  under?: string;
}) {
  const { t } = useTranslation();
  const [before, accent, after] = splitAccent(
    t(`home.titles.${name}`),
    t(`home.titles.accent.${name}`),
  );
  const title: ReactNode = (
    <h2 id={id}>
      {before}
      {accent && <span>{accent}</span>}
      {after}
    </h2>
  );

  return (
    <div
      data-title-banner
      data-title-name={name}
      // A section without a colour of its own: its ground is the page's.
      data-title-open={under ? undefined : ""}
      className="od-title od-forest"
      style={{ "--over": over, "--under": under } as CSSProperties}
    >
      <Forest index={NAMES.indexOf(name)} />
      {title}
    </div>
  );
}
