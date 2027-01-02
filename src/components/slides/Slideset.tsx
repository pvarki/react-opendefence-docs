import { getCollectionBySlug } from "@config/collections";
import { useIsMobile } from "@/hooks/use-mobile";
import type { SlidesetBlock } from "@shared/content-schema";
import { usePane } from "@/components/reader/paneContext";
import { SlideDeck } from "@/components/slides/SlideDeck";
import { MobileSlideShow } from "@/components/slides/MobileSlideShow";

interface SlidesetProps {
  block: SlidesetBlock;
  bindSlideParam?: boolean;
}

/**
 * Step-by-step guide block. Both form factors are swipable slideshows that
 * own their gestures (data-swipe-scope): desktop shows image-left/text-right
 * slides, mobile maximizes the screen so image and caption are both visible
 * at one glance. The books of the Capabilities shelf use the same decks and
 * tell a story on them: a ring where to tap, clips, taps on the picture.
 */
export function Slideset({ block, bindSlideParam }: SlidesetProps) {
  const isMobile = useIsMobile();
  const collection = usePane()?.position.page.collection;
  const story =
    !!collection && getCollectionBySlug(collection)?.section === "capabilities";

  return isMobile ? (
    <MobileSlideShow
      block={block}
      bindSlideParam={bindSlideParam}
      story={story}
    />
  ) : (
    <SlideDeck block={block} bindSlideParam={bindSlideParam} story={story} />
  );
}
