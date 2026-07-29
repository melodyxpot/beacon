import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { RiskLevel, Severity } from '@shared/types'
import { format, formatDistanceToNow, isToday, parseISO } from 'date-fns'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

export function riskLevelColor(level: RiskLevel): string {
  switch (level) {
    case 'SAFE':
      return 'text-beacon-safe'
    case 'WARNING':
      return 'text-beacon-warn'
    case 'HIGH_RISK':
      return 'text-beacon-danger'
  }
}

export function riskLevelBg(level: RiskLevel): string {
  switch (level) {
    case 'SAFE':
      return 'bg-beacon-safe/15 border-beacon-safe/30'
    case 'WARNING':
      return 'bg-beacon-warn/15 border-beacon-warn/30'
    case 'HIGH_RISK':
      return 'bg-beacon-danger/15 border-beacon-danger/30'
  }
}

export function severityColor(severity: Severity): string {
  switch (severity) {
    case 'LOW':
      return 'text-beacon-info'
    case 'MEDIUM':
      return 'text-beacon-warn'
    case 'HIGH':
      return 'text-orange-400'
    case 'CRITICAL':
      return 'text-beacon-danger'
  }
}

export function severityBadge(severity: Severity): string {
  switch (severity) {
    case 'LOW':
      return 'bg-beacon-info/15 text-beacon-info border-beacon-info/30'
    case 'MEDIUM':
      return 'bg-beacon-warn/15 text-beacon-warn border-beacon-warn/30'
    case 'HIGH':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/30'
    case 'CRITICAL':
      return 'bg-beacon-danger/15 text-beacon-danger border-beacon-danger/30'
  }
}

export function formatTime(iso: string): string {
  try {
    return format(parseISO(iso), 'HH:mm')
  } catch {
    return iso
  }
}

export function formatDateTime(iso: string): string {
  try {
    return format(parseISO(iso), 'MMM d, HH:mm:ss')
  } catch {
    return iso
  }
}

export function formatRelative(iso: string): string {
  try {
    return formatDistanceToNow(parseISO(iso), { addSuffix: true })
  } catch {
    return iso
  }
}

export function dayLabel(iso: string): string {
  try {
    const d = parseISO(iso)
    if (isToday(d)) return 'Today'
    return format(d, 'EEEE, MMM d')
  } catch {
    return 'Unknown'
  }
}

export function scoreRingColor(score: number): string {
  if (score >= 70) return '#22c55e'
  if (score >= 30) return '#f5a623'
  return '#ff4d6a'
}
