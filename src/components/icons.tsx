import type { HTMLAttributes } from "react";
import {
  ICON_VIEW_BOX,
  arrow_forward,
  autorenew,
  check,
  check_circle_bold,
  download,
  extension,
  forum_bold,
  info,
  mark_email_read,
  restart_alt,
  rocket_launch,
  star_bold,
  trending_up,
  verified_user,
  verified_user_bold,
} from "../lib/icon-paths";

// Nur die Icons der React-Komponenten: Diese Liste landet im Browser-Bundle.
// Astro-Seiten verwenden Icon.astro.
export const islandIconPaths = {
  arrow_forward,
  autorenew,
  check,
  check_circle_bold,
  download,
  extension,
  forum_bold,
  info,
  mark_email_read,
  restart_alt,
  rocket_launch,
  star_bold,
  trending_up,
  verified_user,
  verified_user_bold,
};

export type IslandIconName = keyof typeof islandIconPaths;

type IconProps = HTMLAttributes<HTMLSpanElement> & { size?: number };

export function MaterialIcon({ name, size = 20, className = "", style, ...props }: IconProps & { name: IslandIconName }) {
  return (
    <span
      className={`material-symbols-rounded ${className}`.trim()}
      aria-hidden="true"
      style={{ fontSize: size, ...style }}
      {...props}
    >
      <svg viewBox={ICON_VIEW_BOX}>
        <path d={islandIconPaths[name]} />
      </svg>
    </span>
  );
}

export function ArrowRight(props: IconProps) {
  return <MaterialIcon name="arrow_forward" {...props} />;
}
