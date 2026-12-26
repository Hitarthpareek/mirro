/**
 * PageHeader: sticky top bar with a leading slot (e.g. sidebar toggle),
 * a title (visually hidden on phones, still read by screen readers) and actions on the right.
 *
 * Copy:  this file only
 * Needs: Tailwind v4 (+ @heroui/styles for the bg-background colour)
 *
 * <PageHeader
 *   leading={<Button isIconOnly variant="ghost"><PanelLeft /></Button>}
 *   title="Good morning, Ananya"
 *   actions={<><Button isIconOnly><Search /></Button><Button>Invite</Button></>}
 * />
 */
export function PageHeader({ leading, title, actions, className = "" }) {
  return (
    <header
      className={`sticky top-0 z-10 flex w-full items-center justify-between gap-3 bg-background px-3 py-4 sm:px-5 ${className}`}
    >
      {leading}
      <div className="flex w-full min-w-0 justify-between gap-4">
        <h1 className="max-sm:sr-only min-w-0 flex-1 truncate text-xl font-medium sm:text-2xl">{title}</h1>
        <div className="ml-auto flex gap-2">{actions}</div>
      </div>
    </header>
  );
}
