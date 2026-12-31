import { apiClient } from './apiClient.js';

export async function fetchSystemHealth({ deep = true } = {}) {
  const response = await apiClient.get('/health', {
    params: { deep }
  });
  return response.data;
}
