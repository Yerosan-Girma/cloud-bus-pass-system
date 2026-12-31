import { RefreshCw, Server, Database, Cloud } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { useHealthCheck } from '../../hooks/useHealthCheck.js';

export function SystemHealthPanel() {
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthCheck({ deep: true });
  const health = data?.data;
  const endpoint = health?.checks?.aws?.endpoint || '';
  const isLocalStack =
    endpoint.includes('localhost') ||
    endpoint.includes('127.0.0.1') ||
    endpoint.includes('host.docker.internal');

  return (
    <Card
      title="Live Infrastructure Health"
      subtitle="API availability, PostgreSQL connection, and cloud integration status."
      actions={
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      }
    >
      {isLoading && <p className="text-sm text-[#64748B]">Checking API, PostgreSQL, and AWS services...</p>}

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
          Backend health check unreachable: {error?.message}
        </div>
      )}

      {health && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Server className="h-4 w-4 text-[#0D9488]" />
                Express API
              </span>
              <StatusBadge status={health.status} />
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Environment: <strong className="text-[#0F172A]">{health.environment}</strong> &middot; Uptime:{' '}
              {health.uptimeSeconds}s
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Database className="h-4 w-4 text-[#0D9488]" />
                PostgreSQL
              </span>
              <StatusBadge status={health.checks?.database?.status} />
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Schema: <strong className="text-[#0F172A]">{health.checks?.database?.schemaPhase || 'verified'}</strong>
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Cloud className="h-4 w-4 text-[#0D9488]" />
                {isLocalStack ? 'LocalStack Emulator' : 'AWS Cloud Services'}
              </span>
              <StatusBadge status={health.checks?.aws?.status} />
            </div>
            <p className="mt-2 text-xs text-[#64748B] truncate">
              {isLocalStack ? 'LocalStack Dev Endpoint' : 'Production AWS Region'}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
