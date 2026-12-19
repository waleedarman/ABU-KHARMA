import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

export const MI_COLORS = {
  burgundy: '#7a2e3a',
  olive: '#43563a',
  gold: '#b08d3a',
  ink: '#202820',
  muted: '#737b73',
  line: '#e3e7e0',
  sage: '#e9efe5',
  soft: '#f7e8eb',
  b2c: '#7a2e3a',
  b2b: '#516847',
  forecast: '#b08d3a',
}

const tipStyle = {
  background: '#ffffff',
  border: `1px solid ${MI_COLORS.line}`,
  borderRadius: 10,
  fontSize: 12.5,
  color: MI_COLORS.ink,
  boxShadow: '0 8px 24px rgba(32,40,32,0.08)',
}

function formatAxisEuro(n) {
  const v = Number(n) || 0
  if (Math.abs(v) >= 1000) return `€${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`
  return `€${Math.round(v)}`
}

function formatDayLabel(iso) {
  if (!iso) return ''
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`)
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** Historical solid + forecast dashed demand chart */
export function MiForecastLine({ series, labels, emptyTitle, unitLabel = 'units' }) {
  const rows = (series || []).map((r) => ({
    day: r.day,
    label: formatDayLabel(r.day),
    actual: r.actual == null ? null : Number(r.actual),
    forecast: r.forecast == null ? null : Number(r.forecast),
  }))

  // Visual bridge so the dashed forecast continues from the last actual point
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i].actual != null) {
      if (rows[i].forecast == null) rows[i].forecast = rows[i].actual
      break
    }
  }

  if (!rows.length) {
    return (
      <div className="ak-mi-empty">
        <strong>{emptyTitle}</strong>
      </div>
    )
  }

  return (
    <div className="ak-mi-chart ak-mi-chart--tall">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 12, right: 16, left: 8, bottom: 8 }}>
          <CartesianGrid stroke={MI_COLORS.line} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: MI_COLORS.muted, fontSize: 11 }}
            tickMargin={10}
            interval="preserveStartEnd"
            minTickGap={32}
            axisLine={{ stroke: MI_COLORS.line }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: MI_COLORS.muted, fontSize: 11 }}
            width={46}
            axisLine={false}
            tickLine={false}
            label={{
              value: unitLabel,
              angle: -90,
              position: 'insideLeft',
              fill: MI_COLORS.muted,
              fontSize: 11,
              offset: 2,
            }}
          />
          <Tooltip
            contentStyle={tipStyle}
            labelFormatter={(_, payload) => {
              const day = payload?.[0]?.payload?.day
              return day ? formatDayLabel(day) : ''
            }}
            formatter={(value, name) => [
              value == null ? '—' : Number(value).toFixed(1),
              name === 'actual' ? labels.actual : labels.forecast,
            ]}
          />
          <Legend
            wrapperStyle={{ fontSize: 12.5, paddingTop: 10 }}
            formatter={(value) => (value === 'actual' ? labels.actual : labels.forecast)}
          />
          <Line
            type="monotone"
            dataKey="actual"
            name="actual"
            stroke={MI_COLORS.burgundy}
            strokeWidth={2.5}
            connectNulls={false}
            dot={false}
            activeDot={{ r: 4 }}
          />
          <Line
            type="monotone"
            dataKey="forecast"
            name="forecast"
            stroke={MI_COLORS.gold}
            strokeWidth={2.5}
            strokeDasharray="7 5"
            connectNulls={false}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Stacked B2C / B2B revenue bars */
export function MiStackedBars({ points, formatEuro, labels, emptyTitle }) {
  const data = (points || []).map((p) => ({
    ...p,
    name: p.label,
  }))
  if (!data.length || !data.some((d) => d.total > 0)) {
    return (
      <div className="ak-mi-empty">
        <strong>{emptyTitle}</strong>
      </div>
    )
  }
  return (
    <div className="ak-mi-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }} barCategoryGap="28%">
          <CartesianGrid stroke={MI_COLORS.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: MI_COLORS.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatAxisEuro} tick={{ fill: MI_COLORS.muted, fontSize: 11 }} width={48} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={tipStyle}
            formatter={(value, name) => [formatEuro(value), name === 'b2c' ? labels.b2c : labels.b2b]}
            labelFormatter={(label, payload) => payload?.[0]?.payload?.tipLabel || label}
          />
          <Legend
            wrapperStyle={{ fontSize: 12.5 }}
            formatter={(value) => (value === 'b2c' ? labels.b2c : labels.b2b)}
          />
          <Bar dataKey="b2c" name="b2c" stackId="rev" fill={MI_COLORS.b2c} radius={[0, 0, 0, 0]} maxBarSize={36} />
          <Bar dataKey="b2b" name="b2b" stackId="rev" fill={MI_COLORS.b2b} radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Horizontal ranking bars */
export function MiSimpleBars({ items, valueKey = 'value', labelKey = 'label', formatValue }) {
  const data = (items || []).map((item) => ({
    name: item[labelKey],
    value: Number(item[valueKey]) || 0,
    id: item.id || item[labelKey],
  }))
  if (!data.length) return null
  const height = Math.max(220, data.length * 40)
  const shortLabel = (v) => {
    const s = String(v || '')
    return s.length > 18 ? `${s.slice(0, 17)}…` : s
  }
  const chartData = data.map((d) => ({ ...d, short: shortLabel(d.name) }))
  return (
    <div className="ak-mi-chart" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
        >
          <CartesianGrid stroke={MI_COLORS.line} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={formatValue ? (v) => formatValue(v).replace(/\s/g, '') : undefined}
            tick={{ fill: MI_COLORS.muted, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="short"
            width={128}
            tick={{ fill: MI_COLORS.ink, fontSize: 11.5 }}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <Tooltip
            contentStyle={tipStyle}
            formatter={(value) => [formatValue ? formatValue(value) : value, '']}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
          />
          <Bar dataKey="value" fill={MI_COLORS.burgundy} radius={[0, 6, 6, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Campaign spend vs revenue grouped bars */
export function MiCampaignCompare({ rows, formatEuro, labels }) {
  const data = (rows || [])
    .filter((r) => r.budgetCents > 0 || r.attributedRevenueCents > 0)
    .slice(0, 8)
    .map((r) => ({
      name: r.name.length > 18 ? `${r.name.slice(0, 16)}…` : r.name,
      full: r.name,
      spend: r.budgetCents / 100,
      revenue: r.attributedRevenueCents / 100,
    }))
  if (!data.length) {
    return (
      <div className="ak-mi-empty">
        <strong>{labels.empty}</strong>
      </div>
    )
  }
  return (
    <div className="ak-mi-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }} barGap={4}>
          <CartesianGrid stroke={MI_COLORS.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: MI_COLORS.muted, fontSize: 11 }} interval={0} angle={0} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatAxisEuro} tick={{ fill: MI_COLORS.muted, fontSize: 11 }} width={48} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={tipStyle}
            labelFormatter={(_, p) => p?.[0]?.payload?.full || ''}
            formatter={(value, name) => [formatEuro(value), name === 'spend' ? labels.spend : labels.revenue]}
          />
          <Legend wrapperStyle={{ fontSize: 12.5 }} formatter={(v) => (v === 'spend' ? labels.spend : labels.revenue)} />
          <Bar dataKey="spend" name="spend" fill={MI_COLORS.gold} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="revenue" name="revenue" fill={MI_COLORS.burgundy} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Platform conversion / revenue line */
export function MiPlatformLines({ platforms, formatEuro, labels }) {
  const data = (platforms || []).map((p) => ({
    name: p.platform,
    revenue: p.revenue,
    conversions: p.conversions,
  }))
  if (!data.length) return null
  return (
    <div className="ak-mi-chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke={MI_COLORS.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: MI_COLORS.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis yAxisId="left" tickFormatter={formatAxisEuro} tick={{ fill: MI_COLORS.muted, fontSize: 11 }} width={48} axisLine={false} tickLine={false} />
          <YAxis yAxisId="right" orientation="right" tick={{ fill: MI_COLORS.muted, fontSize: 11 }} width={36} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={tipStyle}
            formatter={(value, name) => [
              name === 'revenue' ? formatEuro(value) : value,
              name === 'revenue' ? labels.revenue : labels.conversions,
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12.5 }} />
          <Line yAxisId="left" type="monotone" dataKey="revenue" name={labels.revenue} stroke={MI_COLORS.burgundy} strokeWidth={2.25} dot={{ r: 3 }} />
          <Line yAxisId="right" type="monotone" dataKey="conversions" name={labels.conversions} stroke={MI_COLORS.olive} strokeWidth={2.25} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Donut for new vs returning */
export function MiCustomerDonut({ newCustomers, returningCustomers, labels }) {
  const data = [
    { name: labels.new, value: newCustomers || 0, color: MI_COLORS.burgundy },
    { name: labels.returning, value: returningCustomers || 0, color: MI_COLORS.olive },
  ]
  const total = data.reduce((s, d) => s + d.value, 0)
  if (!total) return null
  return (
    <div className="ak-mi-chart ak-mi-chart--donut">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="78%" paddingAngle={2}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tipStyle} formatter={(value, name) => [value, name]} />
          <Legend wrapperStyle={{ fontSize: 12.5 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

export function MiChannelArea({ points, formatEuro, labels }) {
  const data = (points || []).map((p) => ({ name: p.label, b2c: p.b2c, b2b: p.b2b }))
  if (!data.length) return null
  return (
    <div className="ak-mi-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid stroke={MI_COLORS.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: MI_COLORS.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={formatAxisEuro} tick={{ fill: MI_COLORS.muted, fontSize: 11 }} width={48} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tipStyle} formatter={(v, n) => [formatEuro(v), n === 'b2c' ? labels.b2c : labels.b2b]} />
          <Legend
            wrapperStyle={{ fontSize: 12.5 }}
            formatter={(value) => (value === 'b2c' ? labels.b2c : labels.b2b)}
          />
          <Area type="monotone" dataKey="b2c" name="b2c" stackId="1" stroke={MI_COLORS.b2c} fill={MI_COLORS.soft} strokeWidth={1.75} />
          <Area type="monotone" dataKey="b2b" name="b2b" stackId="1" stroke={MI_COLORS.b2b} fill={MI_COLORS.sage} strokeWidth={1.75} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
