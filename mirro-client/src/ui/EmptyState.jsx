/**
 * EmptyState: centred icon, title, description and optional action.
 * For "no results", "coming soon" and "nothing here yet" screens.
 * Wrap it in a <Card> if you want a card around it.
 *
 * Copy:  this file only
 * Needs: Tailwind v4 (+ @heroui/styles for the text-muted colour)
 *
 * <EmptyState icon={Construction} title="Orders" description="Coming soon."
 *             action={<a href="/dashboard">Back to dashboard</a>} />
 * <EmptyState description="No employees match your filters." />
 */
export function EmptyState({ icon: Icon, title, description, action, className = "" }) {
  return (
    <div className={`flex flex-col items-center gap-3 text-center ${className}`}>
      {Icon && <Icon className="size-10 text-muted" />}
      {title && <h2 className="text-xl font-medium">{title}</h2>}
      {description && <p className="text-sm leading-5 text-muted">{description}</p>}
      {action}
    </div>
  );
}
