import { useQuery } from '@tanstack/react-query';
import { fetchSystemHealth } from '../services/healthService.js';

export function useHealthCheck({ deep = true } = {}) {
  return useQuery({
    queryKey: ['system-health', deep],
    queryFn: () => fetchSystemHealth({ deep }),
    refetchInterval: 30000,
    retry: 1
  });
}
