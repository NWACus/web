'use client'

// PROTOTYPE: 24-hour station summary ("Big Sheet"). Throwaway; see ./README.md.
// Variant A: the faithful port. One wide sheet, BTAC's column groups, a header row per zone.
import { cn } from '@/utilities/ui'
import { Fragment } from 'react'
import type { VariantProps } from './shared'
import { elevation, groupByZone, hourLabel, num } from './shared'
import type { StationSummary } from './summary'
import { degToCompass } from './summary'

export const name = 'Big Sheet'

const TEMP_HEADS = ['Cur', 'Max', 'Min']
const WIND_HEADS = [
  'Cur Spd',
  'Cur Dir',
  '24H Avg Spd',
  '24H Avg Dir',
  'Total',
  'HHr Time',
  'HHr Spd',
  'HHr Dir',
  'Max Gust',
]
const SNOW_HEADS = ['New Snow', 'SWE', '%', 'Depth']
const SUB_HEADS = [...TEMP_HEADS, ...WIND_HEADS, ...SNOW_HEADS, 'RH']
// The first column of each group carries the divider between groups.
const GROUP_STARTS = new Set([0, TEMP_HEADS.length, TEMP_HEADS.length + WIND_HEADS.length])
const RH_INDEX = SUB_HEADS.length - 1

const cell = 'whitespace-nowrap px-2 py-1 text-right tabular-nums'
const divider = 'border-l-2 border-l-border'

function Missing({ span, label }: { span: number; label: string }) {
  return (
    <td colSpan={span} className={cn('bg-muted px-2 py-1 text-left', divider)}>
      <span className="sr-only">{label}</span>
    </td>
  )
}

function TempCells({ station }: { station: StationSummary }) {
  if (!station.temp) return <Missing span={TEMP_HEADS.length} label="No temperature sensor" />
  return (
    <>
      <td className={cn(cell, divider)}>{num(station.temp.cur)}</td>
      <td className={cell}>{num(station.temp.max)}</td>
      <td className={cell}>{num(station.temp.min)}</td>
    </>
  )
}

function WindCells({ station, timeZone }: { station: StationSummary; timeZone: string }) {
  const wind = station.wind
  if (!wind) return <Missing span={WIND_HEADS.length} label="No wind sensor" />
  return (
    <>
      <td className={cn(cell, divider)}>{num(wind.curSpd)}</td>
      <td className={cn(cell, 'text-left')}>{degToCompass(wind.curDir)}</td>
      <td className={cell}>{num(wind.avgSpd)}</td>
      <td className={cn(cell, 'text-left')}>{degToCompass(wind.avgDir)}</td>
      <td className={cell} title={`${wind.hours} of 24 hours reported`}>
        {num(wind.run)}
      </td>
      <td className={cell}>{hourLabel(wind.hhrTime, timeZone)}</td>
      <td className={cell}>{num(wind.hhrSpd)}</td>
      <td className={cn(cell, 'text-left')}>{degToCompass(wind.hhrDir)}</td>
      <td className={cn(cell, 'font-semibold')}>{num(wind.maxGust)}</td>
    </>
  )
}

function SnowCells({ station }: { station: StationSummary }) {
  const snow = station.snow
  if (!snow) return <Missing span={SNOW_HEADS.length} label="No snow or precipitation sensor" />
  return (
    <>
      <td
        className={cn(cell, divider, 'font-semibold')}
        title="Change in total snow depth over the window"
      >
        {num(snow.newSnow, 1)}
        {snow.newSnow !== null && snow.newSnowEstimated && (
          <span className="font-normal text-muted-foreground">*</span>
        )}
      </td>
      <td className={cell} title={snow.waterSource ? `From ${snow.waterSource}` : undefined}>
        {num(snow.water, 2)}
      </td>
      <td className={cell}>{num(snow.density)}</td>
      <td className={cell}>{num(snow.depth)}</td>
    </>
  )
}

export function VariantA({
  data,
  stations,
  linkStations,
  tracked,
  onToggle,
}: VariantProps & { tracked: string[]; onToggle: (key: string) => void }) {
  const groups = groupByZone(stations, data.zoneNames)

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm italic text-muted-foreground">
        Touch or click a station to track it; tracked rows feed the Tracker tab.
      </p>
      <div className="max-h-[75vh] overflow-auto rounded-md border">
        <table className="w-full border-separate border-spacing-0 text-xs sm:text-sm">
          <thead className="sticky top-0 z-20 bg-card">
            <tr>
              <th
                rowSpan={2}
                className="sticky left-0 z-30 border-b bg-card px-2 py-1 text-left align-bottom"
              >
                Station
              </th>
              <th colSpan={TEMP_HEADS.length} className={cn('px-2 py-1 text-center', divider)}>
                Temperatures ({data.units.temp})
              </th>
              <th colSpan={WIND_HEADS.length} className={cn('px-2 py-1 text-center', divider)}>
                Winds ({data.units.speed})
              </th>
              <th colSpan={SNOW_HEADS.length} className={cn('px-2 py-1 text-center', divider)}>
                Estimated Precipitation ({data.units.snow})
              </th>
              <th rowSpan={2} className={cn('border-b px-2 py-1 align-bottom', divider)}>
                RH
              </th>
            </tr>
            <tr>
              {SUB_HEADS.slice(0, RH_INDEX).map((head, i) => (
                <th
                  key={head}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap border-b px-2 py-1 text-right font-medium',
                    GROUP_STARTS.has(i) && divider,
                  )}
                >
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group, groupIndex) => (
              <Fragment key={group.zone}>
                <tr className="font-bold">
                  <th
                    scope="rowgroup"
                    className="sticky left-0 z-10 whitespace-nowrap border-b border-t-2 bg-card px-2 pb-1 pt-4 text-left text-primary"
                  >
                    {group.zone}
                  </th>
                  {/* BTAC repeats the column heads on every area after the first. */}
                  {SUB_HEADS.map((head, i) => (
                    <td
                      key={head}
                      className={cn(
                        'whitespace-nowrap border-b border-t-2 px-2 pb-1 pt-4 text-right text-xs font-medium text-muted-foreground',
                        (GROUP_STARTS.has(i) || i === RH_INDEX) && divider,
                      )}
                    >
                      {groupIndex > 0 ? head : ''}
                    </td>
                  ))}
                </tr>
                {group.stations.map((station) => {
                  const active = tracked.includes(station.key)
                  const rowBg = active ? 'bg-secondary' : 'bg-card'
                  return (
                    <tr
                      key={station.key}
                      onClick={() => onToggle(station.key)}
                      aria-selected={active}
                      className={cn('cursor-pointer [&>td]:border-b', rowBg)}
                    >
                      <th
                        scope="row"
                        title={station.name}
                        className={cn(
                          'sticky left-0 z-10 max-w-[11rem] truncate border-b px-2 py-1 text-left font-medium sm:max-w-[18rem]',
                          rowBg,
                        )}
                      >
                        {linkStations ? (
                          <a
                            href={station.href}
                            onClick={(e) => e.stopPropagation()}
                            className="hover:underline"
                          >
                            {station.name}
                          </a>
                        ) : (
                          station.name
                        )}{' '}
                        <span className="font-normal text-muted-foreground">
                          {elevation(station.elevation)}
                        </span>
                      </th>
                      <TempCells station={station} />
                      <WindCells station={station} timeZone={data.timeZone} />
                      <SnowCells station={station} />
                      <td className={cn(cell, divider)}>{num(station.rh)}</td>
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        * New snow is the change in total snow depth over the window, so settlement hides some. Grey
        cells: the station has no sensor of that kind. HHr is the hour with the highest average wind
        speed.
      </p>
    </div>
  )
}
