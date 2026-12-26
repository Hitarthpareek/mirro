import { apiRequest } from './authApi';

export const boardsApi = {
  list: () =>
    apiRequest('/boards'),

  getById: (boardId) =>
    apiRequest(`/boards/${boardId}`),

  create: (payload) =>
    apiRequest('/boards', { method: 'POST', body: payload }),

  update: (boardId, payload) =>
    apiRequest(`/boards/${boardId}`, { method: 'PATCH', body: payload }),

  remove: (boardId) =>
    apiRequest(`/boards/${boardId}`, { method: 'DELETE' }),

  listMembers: (boardId) =>
    apiRequest(`/boards/${boardId}/members`),

  searchUsers: (boardId, query = '') =>
    apiRequest(`/boards/${boardId}/members/search?q=${encodeURIComponent(query)}`),

  addMember: (boardId, { userId, role }) =>
    apiRequest(`/boards/${boardId}/members`, { method: 'POST', body: { userId, role } }),

  updateMemberRole: (boardId, memberUserId, role) =>
    apiRequest(`/boards/${boardId}/members/${memberUserId}`, { method: 'PATCH', body: { role } }),

  removeMember: (boardId, memberUserId) =>
    apiRequest(`/boards/${boardId}/members/${memberUserId}`, { method: 'DELETE' }),

  listVersions: (boardId) =>
    apiRequest(`/boards/${boardId}/versions`),

  saveVersion: (boardId, payload = {}) =>
    apiRequest(`/boards/${boardId}/versions`, { method: 'POST', body: payload }),

  restoreVersion: (boardId, versionId) =>
    apiRequest(`/boards/${boardId}/versions/${versionId}/restore`, { method: 'POST' }),
};
