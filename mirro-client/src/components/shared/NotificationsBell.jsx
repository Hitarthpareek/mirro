import { useNavigate } from 'react-router-dom';
import { Button, Dropdown, Spinner } from '@heroui/react';
import { Bell, CheckCheck } from 'lucide-react';
import { Avatar, colorFor } from '../../ui/Avatar';
import { useNotificationsStore } from '../../store/useNotificationsStore';
import { formatNotificationText } from '../../utils/notificationFormat';

export function NotificationsBell() {
  const navigate = useNavigate();
  const notifications = useNotificationsStore((s) => s.notifications);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const isLoading = useNotificationsStore((s) => s.isLoading);
  const fetchNotifications = useNotificationsStore((s) => s.fetchNotifications);
  const markRead = useNotificationsStore((s) => s.markRead);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);

  async function handleOpenNotification(notification) {
    if (!notification.readAt) {
      await markRead(notification.id);
    }
    const boardId = notification.boardId || notification.board?.id;
    if (boardId) {
      navigate(`/boards/${boardId}`);
    }
  }

  return (
    <Dropdown
      onOpenChange={(open) => {
        if (open) fetchNotifications();
      }}
    >
      <Button
        isIconOnly
        variant="tertiary"
        className="relative rounded-full"
        aria-label="Notifications"
      >
        <Bell className="size-4.5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>

      <Dropdown.Popover placement="bottom end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-separator px-3.5 py-2.5">
          <span className="text-sm font-semibold">Notifications</span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="flex cursor-pointer items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all read
            </button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {isLoading && notifications.length === 0 ? (
            <div className="flex justify-center py-8">
              <Spinner size="sm" />
            </div>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">No notifications yet.</p>
          ) : (
            <ul className="divide-y divide-separator">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(n)}
                    className={`flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-secondary ${
                      n.readAt ? 'opacity-75' : 'bg-accent/5'
                    }`}
                  >
                    <Avatar
                      name={n.actor?.name || '?'}
                      src={n.actor?.avatarUrl || undefined}
                      color={colorFor(n.actor?.name || '')}
                      size="sm"
                      variant="soft"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-medium leading-snug">
                        {formatNotificationText(n)}
                      </p>
                      {n.payload?.preview && (
                        <p className="line-clamp-2 text-xs text-muted">
                          &ldquo;{n.payload.preview}&rdquo;
                        </p>
                      )}
                      <p className="text-[11px] text-muted">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {!n.readAt && (
                      <span
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dropdown.Popover>
    </Dropdown>
  );
}
