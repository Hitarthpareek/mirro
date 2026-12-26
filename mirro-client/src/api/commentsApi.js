import { apiRequest } from './authApi';

export const commentsApi = {
  list: (boardId, { objectId, includeResolved = false } = {}) => {
    const params = new URLSearchParams();
    if (objectId) params.set('objectId', objectId);
    if (includeResolved) params.set('includeResolved', 'true');
    const qs = params.toString();
    return apiRequest(`/boards/${boardId}/comments${qs ? `?${qs}` : ''}`);
  },

  create: (boardId, payload) =>
    apiRequest(`/boards/${boardId}/comments`, { method: 'POST', body: payload }),

  resolve: (boardId, commentId, resolved) =>
    apiRequest(`/boards/${boardId}/comments/${commentId}/resolve`, {
      method: 'PATCH',
      body: { resolved },
    }),

  remove: (boardId, commentId) =>
    apiRequest(`/boards/${boardId}/comments/${commentId}`, { method: 'DELETE' }),
};
