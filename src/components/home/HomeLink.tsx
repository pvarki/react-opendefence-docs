import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

/** A home-page link target: a reader page/book or a fixed route. */
export type HomeTarget =
  /** Reader splat, English slug ("deploy-app/joining-…"); localized by the caller. */
  | { splat: string }
  /** Fixed route under the locale, e.g. "/$locale/guides". */
  | { to: string };

export function HomeLink({
  locale,
  target,
  className,
  children,
  ...rest
}: {
  locale: string;
  target: HomeTarget;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  if ("splat" in target) {
    return (
      <Link
        to="/$locale/$"
        params={{ locale, _splat: target.splat }}
        className={className}
        {...rest}
      >
        {children}
      </Link>
    );
  }
  return (
    <Link to={target.to} params={{ locale }} className={className} {...rest}>
      {children}
    </Link>
  );
}
