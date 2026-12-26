import { apiRequest } from './authApi';

export const workspacesApi = {
  list() {
    return apiRequest('/workspaces');
  },

  getById(workspaceId) {
    return apiRequest(`/workspaces/${workspaceId}`);
  },

  create({ name, description }) {
    return apiRequest('/workspaces', {
      method: 'POST',
      body: { name, description },
    });
  },

  update(workspaceId, { name, description }) {
    return apiRequest(`/workspaces/${workspaceId}`, {
      method: 'PATCH',
      body: { name, description },
    });
  },

  remove(workspaceId) {
    return apiRequest(`/workspaces/${workspaceId}`, {
      method: 'DELETE',
    });
  },

  addBoard(workspaceId, boardId) {
    return apiRequest(`/workspaces/${workspaceId}/boards`, {
      method: 'POST',
      body: { boardId },
    });
  },

  removeBoard(workspaceId, boardId) {
    return apiRequest(`/workspaces/${workspaceId}/boards/${boardId}`, {
      method: 'DELETE',
    });
  },

  listAccess(workspaceId) {
    return apiRequest(`/workspaces/${workspaceId}/access`);
  },

  searchUsers(workspaceId, query = '') {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    const qs = params.toString();
    return apiRequest(`/workspaces/${workspaceId}/access/search${qs ? `?${qs}` : ''}`);
  },

  addAccess(workspaceId, { userId, role }) {
    return apiRequest(`/workspaces/${workspaceId}/access`, {
      method: 'POST',
      body: { userId, role },
    });
  },

  updateAccessRole(workspaceId, userId, role) {
    return apiRequest(`/workspaces/${workspaceId}/access/${userId}`, {
      method: 'PATCH',
      body: { role },
    });
  },

  removeAccess(workspaceId, userId) {
    return apiRequest(`/workspaces/${workspaceId}/access/${userId}`, {
      method: 'DELETE',
    });
  },
};
