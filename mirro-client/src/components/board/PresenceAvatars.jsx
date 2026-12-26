import { Avatar } from '../../ui/Avatar';

const MAX_VISIBLE = 4;

export function PresenceAvatars({ peers }) {
  if (!peers || peers.length === 0) return null;

  const visible = peers.slice(0, MAX_VISIBLE);
  const overflow = peers.length - visible.length;

  return (
    <div className="hidden items-center -space-x-2 sm:flex" aria-label="Active collaborators">
      {visible.map((peer) => (
        <div
          key={peer.clientId}
          title={peer.user.name}
          className="rounded-full ring-2 ring-offset-1 ring-offset-background"
          style={{ '--tw-ring-color': peer.user.color }}
        >
          <Avatar
            name={peer.user.name}
            src={peer.user.avatarUrl || undefined}
            size="sm"
            variant="soft"
          />
        </div>
      ))}

      {overflow > 0 && (
        <div
          className="flex size-8 items-center justify-center rounded-full border border-separator bg-surface-secondary text-xs font-medium text-foreground ring-2 ring-background"
          title={`${overflow} more online`}
        >
          +{overflow}
        </div>
      )}
    </div>
  );
}
