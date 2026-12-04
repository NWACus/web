'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// What the tracker views' charts share: the lazy chart, one grid so stacked panels line up, and
// the panel frame with its station picker.
import type { EChartOption } from '@/components/charts/EChart'
import { cn } from '@/utilities/ui'
import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'

export const EChart = dynamic(() => import('@/components/charts/EChart').then((m) => m.EChart), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-md bg-muted" />,
})

/** Left and right gutters every panel shares, so days line up down the page. */
export const GUTTER = 56
export const GRID = { left: GUTTER, right: GUTTER, top: 34, bottom: 30 }

export const STATION_COLORS = ['#1f77b4', '#d62728', '#2ca02c', '#9467bd', '#ff7f0e', '#8c564b']

export const BLUE = '#1d4ed8'
export const LIGHT_BLUE = '#93c5fd'
export const RED = '#dc2626'
export const ORANGE = '#f59e0b'
export const GREEN = '#16a34a'

/** A y-axis with its name down the side, clear of the legend above the plot. */
export function yAxis(name: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: 'value',
    name,
    nameLocation: 'middle',
    nameGap: 38,
    nameTextStyle: { fontSize: 11 },
    ...extra,
  }
}

/** `2026-12-03` as `12/03`, the reference charts' tick. */
export function shortDay(day: string): string {
  return `${day.slice(5, 7)}/${day.slice(8, 10)}`
}

/** How many trailing days a daily chart shows, and the day an open observation marks on it. */
export type DailyView = { span: number; markDay: string | null }

/** A series that draws only a vertical rule on the marked day; nothing when the day is off-chart. */
export function markDaySeries(days: string[], view: DailyView): Record<string, unknown>[] {
  const visible = days.slice(-view.span)
  if (!view.markDay || !visible.includes(view.markDay)) return []
  return [
    {
      type: 'line',
      data: days.map(() => null),
      silent: true,
      markLine: {
        silent: true,
        symbol: 'none',
        label: { show: false },
        lineStyle: { color: '#111827', type: 'solid', width: 1.5 },
        data: [{ xAxis: shortDay(view.markDay) }],
      },
    },
  ]
}

export function dailyBase(days: string[], view: DailyView): EChartOption {
  return {
    animation: false,
    // A locked zoom is the window: it filters the series, so the y-axes fit the days in view.
    dataZoom: [
      {
        type: 'inside',
        startValue: Math.max(0, days.length - view.span),
        endValue: days.length - 1,
        zoomLock: true,
        zoomOnMouseWheel: false,
        moveOnMouseMove: false,
        moveOnMouseWheel: false,
        filterMode: 'filter',
      },
    ],
    grid: GRID,
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, confine: true },
    legend: { top: 0, left: GUTTER, itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11 } },
    xAxis: {
      type: 'category',
      data: days.map(shortDay),
      axisTick: { alignWithLabel: true },
      axisLabel: { fontSize: 11 },
    },
  }
}

export type Option = { key: string; name: string }

export function Pick({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Option[]
  value: string | null
  onChange: (key: string) => void
}) {
  if (options.length < 2) return null
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-md border">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
          className={cn(
            'px-3 py-1 text-xs first:rounded-l-md last:rounded-r-md',
            value === option.key ? 'bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
          )}
        >
          {option.name}
        </button>
      ))}
    </div>
  )
}

export function Panel({
  title,
  aside,
  picker,
  note,
  children,
}: {
  title: string
  aside?: ReactNode
  picker?: ReactNode
  note?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-1">
      {picker}
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">{title}</h3>
        {aside && <span className="text-xs italic text-muted-foreground">{aside}</span>}
      </div>
      {children}
      {note && <p className="text-xs italic text-muted-foreground">{note}</p>}
    </section>
  )
}

export function Empty({ children }: { children: string }) {
  return (
    <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{children}</p>
  )
}

/** D-size classes standing in for the reference's crown-depth classes, which NAC rarely carries. */
export const SIZE_CLASSES = [
  {
    key: 'small',
    label: 'D1 to D1.5',
    color: GREEN,
    test: (d: number | null) => d === null || d < 2,
  },
  {
    key: 'medium',
    label: 'D2 to D2.5',
    color: ORANGE,
    test: (d: number | null) => d !== null && d >= 2 && d < 3,
  },
  {
    key: 'large',
    label: 'D3 and up',
    color: RED,
    test: (d: number | null) => d !== null && d >= 3,
  },
]

export function sizeClassOf(dSize: number | null) {
  return SIZE_CLASSES.find((c) => c.test(dSize)) ?? SIZE_CLASSES[0]
}
