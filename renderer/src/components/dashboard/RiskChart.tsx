import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import type { RiskHistoryPoint } from '@shared/types'
import { formatTime } from '../../lib/utils'

export function RiskChart({ data }: { data: RiskHistoryPoint[] }): JSX.Element {
  const chartData = data.map((d) => ({
    time: formatTime(d.timestamp),
    score: d.score
  }))

  return (
    <div className="glass-panel p-5">
      <h3 className="mb-4 font-display text-base font-semibold">Security Score Trend</h3>
      {chartData.length < 2 ? (
        <div className="flex h-40 items-center justify-center text-sm text-beacon-muted">
          Collecting baseline…
        </div>
      ) : (
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00d4aa" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#00d4aa" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="time"
                tick={{ fill: '#6b7c93', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: '#6b7c93', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip
                contentStyle={{
                  background: '#111c2a',
                  border: '1px solid #1e2d42',
                  borderRadius: 8,
                  fontSize: 12
                }}
              />
              <Area
                type="monotone"
                dataKey="score"
                stroke="#00d4aa"
                fill="url(#scoreFill)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
