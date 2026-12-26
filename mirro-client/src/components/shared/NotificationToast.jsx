import { useNavigate } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { useNotificationsStore } from '../../store/useNotificationsStore';
import { formatNotificationText } from '../../utils/notificationFormat';

export function NotificationToast() {
  const navigate = useNavigate();
  const popup = useNotificationsStore((s) => s.activePopup);
  const dismissPopup = useNotificationsStore((s) => s.dismissPopup);
  const markRead = useNotificationsStore((s) => s.markRead);

  if (!popup) return null;

  async function handleClick() {
    dismissPopup();
    if (!popup.readAt) {
      await markRead(popup.id);
    }
    const boardId = popup.boardId || popup.board?.id;
    if (boardId) {
      navigate(`/boards/${boardId}`);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 w-80 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-separator bg-background p-3.5 shadow-lg"
    >
      <div className="flex items-start gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Bell className="size-4" aria-hidden="true" />
        </div>

        <button
          type="button"
          onClick={handleClick}
          className="min-w-0 flex-1 cursor-pointer text-left"
        >
          <p className="text-xs font-semibold leading-snug">{formatNotificationText(popup)}</p>
          {popup.payload?.preview && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted">
              &ldquo;{popup.payload.preview}&rdquo;
            </p>
          )}
        </button>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={dismissPopup}
          className="shrink-0 cursor-pointer text-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
