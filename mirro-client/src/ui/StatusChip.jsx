import { Chip } from "@heroui/react";

/**
 * StatusChip: a status label (Active, Pending…) with an optional icon, in one tag.
 * Soft by default, the usual look for statuses in tables. With an icon, the text is wrapped in
 * Chip.Label for you, so the spacing matches HeroUI's.
 *
 * Copy:  this file only
 * Needs: @heroui/react, @heroui/styles, Tailwind v4 (+ an icon library for icons, e.g. lucide-react)
 *
 * <StatusChip color="success">Active</StatusChip>
 * <StatusChip color="danger" icon={CircleX}>Rejected</StatusChip>
 * <StatusChip color="accent" variant="primary" size="sm">New</StatusChip>
 *
 * icon: an icon component (not an element), drawn 12px and hidden from screen readers.
 * Any other prop goes to HeroUI's Chip (className, render…).
 */
export function StatusChip({ children, icon: Icon, color = "default", variant = "soft", size = "md", ...props }) {
  return (
    <Chip color={color} variant={variant} size={size} {...props}>
      {Icon && <Icon className="size-3" aria-hidden="true" />}
      <Chip.Label>{children}</Chip.Label>
    </Chip>
  );
}
