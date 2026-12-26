import { apiRequest } from './authApi';

export const aiApi = {
  createJob: (boardId, payload) =>
    apiRequest(`/boards/${boardId}/ai/jobs`, { method: 'POST', body: payload }),

  listJobs: (boardId) =>
    apiRequest(`/boards/${boardId}/ai/jobs`),

  getJob: (boardId, jobId) =>
    apiRequest(`/boards/${boardId}/ai/jobs/${jobId}`),

  cancelJob: (boardId, jobId) =>
    apiRequest(`/boards/${boardId}/ai/jobs/${jobId}/cancel`, { method: 'POST' }),

  markApplied: (boardId, jobId, payload) =>
    apiRequest(`/boards/${boardId}/ai/jobs/${jobId}/applied`, { method: 'POST', body: payload }),

  undoJob: (boardId, jobId) =>
    apiRequest(`/boards/${boardId}/ai/jobs/${jobId}/undo`, { method: 'POST' }),
};
