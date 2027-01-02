import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

interface LightboxProps {
  src?: string;
  alt?: string;
  /** A desk screenshot: on a narrow screen it is read by scrolling sideways. */
  wide?: boolean;
  onClose: () => void;
}

/** Fullscreen image enlarger shared by the slide deck and the step list. */
export function Lightbox({ src, alt, wide, onClose }: LightboxProps) {
  return (
    <Dialog open={!!src} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-swipe-scope="lightbox"
        // Only the fullscreen element's subtree is painted while one is up.
        container={document.fullscreenElement}
        showCloseButton
        className="flex h-[95dvh] w-[95vw] max-w-none items-center justify-center border-none bg-black/95 p-0 shadow-none sm:max-w-none"
        onClick={onClose}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogTitle className="sr-only">{alt ?? ""}</DialogTitle>
        <DialogDescription className="sr-only" />
        {src && !wide && (
          <img
            src={src}
            alt={alt ?? ""}
            className="max-h-[90dvh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
          />
        )}
        {src && wide && (
          // `m-auto` centres a picture that fits and leaves both ends of a
          // wider one reachable by scrolling.
          <div className="flex size-full overflow-auto">
            <img
              src={src}
              alt={alt ?? ""}
              className="m-auto max-h-[90dvh] max-w-[90vw] rounded-lg object-contain shadow-2xl max-md:w-[62rem] max-md:max-w-none max-md:shrink-0"
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
