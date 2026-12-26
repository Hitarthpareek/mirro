/* eslint-disable react-refresh/only-export-components */
import { Avatar as HeroAvatar } from "@heroui/react";

/**
 * Avatar: a person's picture, built on HeroUI's Avatar. Three looks:
 *   photo     src="…"            (falls back to the initials if the image is missing or fails)
 *   initials  name="Ananya Sharma"  -> "AS"
 *   gradient  gradient="from-pink-400 to-rose-600"  (a colour circle; initials on top when a name is given)
 *
 * Copy:  this file only
 * Needs: @heroui/react, @heroui/styles, Tailwind v4
 *
 * <Avatar name="Ananya Sharma" src="/avatars/ananya-sharma.jpg" />
 * <Avatar name="Ananya Sharma" color="accent" variant="soft" />
 * <Avatar gradient="from-pink-400 to-rose-600" size="lg" />
 *
 * Next to a visible name, add aria-hidden so screen readers don't read the name twice.
 * Any other prop goes to HeroUI's Avatar.
 */
export function Avatar({ name = "", src, gradient, size = "md", color = "default", variant, className = "", ...props }) {
  return (
    <HeroAvatar size={size} color={color} variant={variant} className={className} {...props}>
      {src && <HeroAvatar.Image src={src} alt={name} />}
      <HeroAvatar.Fallback
        delayMs={src ? 300 : undefined}
        className={gradient ? `bg-linear-to-br text-white ${gradient}` : ""}
      >
        {initials(name)}
      </HeroAvatar.Fallback>
    </HeroAvatar>
  );
}

/** "Ananya Sharma" -> "AS", "Priya" -> "P" */
export function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1 ? words[0][0] + words.at(-1)[0] : (words[0]?.[0] ?? "");
}

/** A stable colour per person, so the same name always gets the same avatar colour.
 *  (No "danger": red reads as an error, not as a person.) */
const COLORS = ["accent", "success", "warning", "default"];
export function colorFor(name) {
  let sum = 0;
  for (const ch of name) sum += ch.charCodeAt(0);
  return COLORS[sum % COLORS.length];
}
