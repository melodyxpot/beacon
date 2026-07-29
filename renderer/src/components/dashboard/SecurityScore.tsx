import { motion } from 'framer-motion'
import { scoreRingColor, riskLevelColor, riskLevelBg, cn } from '../../lib/utils'
import type { RiskLevel } from '@shared/types'

export function SecurityScore({
  score,
  level,
  message
}: {
  score: number
  level: RiskLevel
  message: string
}): JSX.Element {
  const radius = 70
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (score / 100) * circumference
  const color = scoreRingColor(score)

  return (
    <div className="glass-panel relative overflow-hidden p-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,212,170,0.08),transparent_60%)]" />
      <div className="relative flex flex-col items-center text-center">
        <div className="stat-label mb-4">Beacon Security Status</div>
        <div className="relative mb-4">
          <svg width="180" height="180" className="-rotate-90">
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke="#1e2d42"
              strokeWidth="10"
            />
            <motion.circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset: offset }}
              transition={{ duration: 1, ease: 'easeOut' }}
              style={{ filter: `drop-shadow(0 0 8px ${color}66)` }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <motion.span
              className="font-display text-4xl font-bold tabular-nums"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {score}
              <span className="text-lg text-beacon-muted">/100</span>
            </motion.span>
          </div>
        </div>
        <span
          className={cn(
            'mb-3 rounded-md border px-3 py-1 font-display text-sm font-semibold tracking-wide',
            riskLevelBg(level),
            riskLevelColor(level)
          )}
        >
          {level.replace('_', ' ')}
        </span>
        <p className="max-w-xs text-sm text-beacon-muted">{message}</p>
      </div>
    </div>
  )
}
