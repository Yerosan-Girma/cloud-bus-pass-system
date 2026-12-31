import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from './UiFeedback.jsx';

export function Pagination({ page = 1, totalPages = 1, totalItems = null, onPageChange }) {
  if (totalPages <= 1) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
      <span>
        Page <strong className="text-[#0F172A]">{page}</strong> of{' '}
        <strong className="text-[#0F172A]">{totalPages}</strong>
        {totalItems != null ? ` · ${totalItems} total records` : ''}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function DataTable({
  columns = [],
  data = [],
  keyField = 'id',
  emptyTitle = 'No records available',
  emptyDescription = '',
  emptyIcon = null,
  renderMobileCard = null
}) {
  if (!data || data.length === 0) {
    return <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div>
      {/* Mobile card list when custom renderer provided, else responsive scrollable table */}
      {renderMobileCard && (
        <div className="space-y-3 md:hidden">
          {data.map((row, idx) => (
            <div key={row[keyField] ?? idx}>{renderMobileCard(row, idx)}</div>
          ))}
        </div>
      )}

      <div className={`${renderMobileCard ? 'hidden md:block' : 'block'} overflow-x-auto rounded-xl border border-[#E2E8F0]`}>
        <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
          <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3 whitespace-nowrap ${col.headerClassName || ''}`}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] bg-white">
            {data.map((row, idx) => (
              <tr
                key={row[keyField] ?? idx}
                className="transition-colors hover:bg-[#F8FAFC]/80"
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-3 align-middle text-[#0F172A] ${col.cellClassName || ''}`}>
                    {col.render ? col.render(row, idx) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
