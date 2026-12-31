import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

const PALETTE = ['#0D9488', '#0F172A', '#F59E0B', '#2563EB', '#16A34A', '#DC2626'];

export function RevenueBarChart({ data = [], height = 240 }) {
  if (!data.length) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B]">
        No revenue data available for chart rendering.
      </div>
    );
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              borderRadius: '12px',
              borderColor: '#E2E8F0',
              fontSize: '12px',
              boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)'
            }}
          />
          <Bar dataKey="value" fill="#0D9488" radius={[6, 6, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendAreaChart({ data = [], dataKey = 'value', color = '#0D9488', height = 240 }) {
  if (!data.length) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B]">
        No trend points recorded yet.
      </div>
    );
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="busgoAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.25} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              borderRadius: '12px',
              borderColor: '#E2E8F0',
              fontSize: '12px'
            }}
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={2.5}
            fill="url(#busgoAreaGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BreakdownPieChart({ data = [], height = 220 }) {
  const nonZero = data.filter((d) => Number(d.value) > 0);
  if (!nonZero.length) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
        No recorded distribution events yet.
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex-1" style={{ width: '100%', height }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={nonZero}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={78}
              paddingAngle={3}
            >
              {nonZero.map((entry, idx) => (
                <Cell key={entry.name} fill={entry.color || PALETTE[idx % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                borderRadius: '12px',
                borderColor: '#E2E8F0',
                fontSize: '12px'
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-2 text-xs">
        {nonZero.map((entry, idx) => (
          <li key={entry.name} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-[#0F172A]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: entry.color || PALETTE[idx % PALETTE.length] }}
              />
              {entry.name}
            </span>
            <strong className="font-mono text-[#0F172A]">{entry.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
