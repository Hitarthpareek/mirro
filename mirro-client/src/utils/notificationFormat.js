export function formatNotificationText(notification) {
  const actorName = notification.actor?.name || 'Someone';
  const boardTitle = notification.payload?.boardTitle || notification.board?.title || 'a board';

  if (notification.type === 'MENTION') {
    return `${actorName} mentioned you in ${boardTitle}`;
  }
  if (notification.type === 'COMMENT_REPLY') {
    return `${actorName} replied to your thread in ${boardTitle}`;
  }
  if (notification.type === 'BOARD_SHARED') {
    return `${actorName} shared ${boardTitle} with you`;
  }
  if (notification.type === 'AI_JOB_COMPLETED') {
    return `AI finished on ${boardTitle}`;
  }
  if (notification.type === 'AI_JOB_FAILED') {
    return `AI job failed on ${boardTitle}`;
  }
  return `New update in ${boardTitle}`;
}
