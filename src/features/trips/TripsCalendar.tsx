import { useState, useMemo, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { localToday } from '@/lib/date'
import type { Trip } from '@/types'

/** Height of one day row, in px. The month scrolls vertically, like a feed. */
const ROW_H = 26

const STATUS_BAR: Record<Trip['status'], string> = {
  planned: 'bg-sky-500',
  active: 'bg-amber-500',
  completed: 'bg-[#2f6b4f]',
  cancelled: 'bg-gray-400',
}

/** 'YYYY-MM-DD' → local Date (plain parsing treats it as UTC and shifts a day). */
function parse(d: string) {
  return new Date(d + 'T00:00:00')
}

function ymd(d: Date) {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

/**
 * Month-by-month timeline. Days run *down* the page (one row each) and every
 * camping is a vertical bar spanning the days it occupies, so a month reads
 * like a project schedule without any horizontal scrolling.
 */
export function TripsCalendar({ trips }: { trips: Trip[] }) {
  const navigate = useNavigate()
  const today = localToday()
  const todayDate = parse(today)

  // Cursor = first day of the displayed month.
  const [month, setMonth] = useState(() => new Date(todayDate.getFullYear(), todayDate.getMonth(), 1))
  const scrollRef = useRef<HTMLDivElement>(null)

  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const daysInMonth = monthEnd.getDate()
  const monthStartStr = ymd(month)
  const monthEndStr = ymd(monthEnd)

  // Trips overlapping this month, packed into as few side-by-side lanes as
  // possible: a trip reuses a lane whose previous trip has already ended.
  const { rows, laneCount } = useMemo(() => {
    const laneEnds: number[] = []
    const rows = trips
      .filter(t => t.status !== 'cancelled' && t.startDate <= monthEndStr && t.endDate >= monthStartStr)
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title))
      .map(t => {
        const startsBefore = t.startDate < monthStartStr
        const endsAfter = t.endDate > monthEndStr
        const startDay = startsBefore ? 1 : parse(t.startDate).getDate()
        const endDay = endsAfter ? daysInMonth : parse(t.endDate).getDate()
        let lane = laneEnds.findIndex(end => end < startDay)
        if (lane === -1) lane = laneEnds.length
        laneEnds[lane] = endDay
        return { trip: t, startDay, endDay, startsBefore, endsAfter, lane }
      })
    return { rows, laneCount: Math.max(laneEnds.length, 1) }
  }, [trips, monthStartStr, monthEndStr, daysInMonth])

  const isCurrentMonth = today >= monthStartStr && today <= monthEndStr
  const todayDay = isCurrentMonth ? todayDate.getDate() : null

  // Scroll today (or the month's first trip) into view when the month changes.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const focusDay = todayDay ?? rows[0]?.startDay ?? 1
    el.scrollTop = Math.max(0, (focusDay - 3) * ROW_H)
  }, [monthStartStr, todayDay, rows.length])

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const date = new Date(month.getFullYear(), month.getMonth(), i + 1)
    return { day: i + 1, dow: date.getDay(), weekend: date.getDay() === 0 || date.getDay() === 6 }
  })

  return (
    <div className="flex flex-col min-h-0 flex-1">
      {/* Month navigation */}
      <div className="flex items-center justify-between px-4 mb-2">
        <button
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="p-1.5 rounded-full bg-gray-100 text-gray-600 active:bg-gray-200"
          aria-label="Previous month"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-800">
            {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </span>
          {!isCurrentMonth && (
            <button
              onClick={() => setMonth(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1))}
              className="text-xs font-semibold text-[#2f6b4f] px-2 py-0.5 rounded-full bg-emerald-50"
            >
              Today
            </button>
          )}
        </div>
        <button
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="p-1.5 rounded-full bg-gray-100 text-gray-600 active:bg-gray-200"
          aria-label="Next month"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="relative" style={{ height: daysInMonth * ROW_H }}>
          {/* Day rows: gutter with the date, plus weekend / today shading */}
          {days.map(({ day, dow, weekend }) => (
            <div
              key={day}
              style={{ height: ROW_H }}
              className={`flex items-center gap-2 border-t border-gray-200/70 ${
                day === todayDay ? 'bg-emerald-100/70' : weekend ? 'bg-black/[0.03]' : ''
              }`}
            >
              <span
                className={`w-6 text-center text-xs font-semibold shrink-0 rounded-full ${
                  day === todayDay ? 'bg-[#2f6b4f] text-white' : weekend ? 'text-gray-400' : 'text-gray-700'
                }`}
              >
                {day}
              </span>
              <span className={`text-[10px] w-3 shrink-0 ${weekend ? 'text-gray-400' : 'text-gray-500'}`}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'][dow]}
              </span>
            </div>
          ))}

          {/* Trip bars, laid over the rows they span */}
          <div className="absolute inset-y-0 left-14 right-0">
            {rows.map(({ trip, startDay, endDay, startsBefore, endsAfter, lane }) => {
              const span = endDay - startDay + 1
              return (
                <button
                  key={trip.id}
                  onClick={() => navigate(`/trips/${trip.id}`)}
                  style={{
                    top: (startDay - 1) * ROW_H + 2,
                    height: span * ROW_H - 4,
                    left: `${(lane * 100) / laneCount}%`,
                    width: `${100 / laneCount}%`,
                  }}
                  className={`absolute px-1.5 text-left text-white shadow-sm active:opacity-80 ${
                    STATUS_BAR[trip.status]
                  } ${startsBefore ? 'rounded-t-none' : 'rounded-t-xl'} ${
                    endsAfter ? 'rounded-b-none' : 'rounded-b-xl'
                  } ${laneCount > 1 ? 'mr-1' : ''}`}
                >
                  <div className="text-xs font-semibold leading-tight line-clamp-2 pt-0.5">
                    {startsBefore && '↑ '}
                    {trip.title}
                  </div>
                  {span > 2 && (
                    <div className="text-[10px] opacity-80 leading-tight">
                      {span} {span === 1 ? 'day' : 'days'}
                      {endsAfter && ' ↓'}
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {rows.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 pointer-events-none">
              <CalendarDays className="w-12 h-12 mb-2" strokeWidth={1.2} />
              <p className="text-sm">Nothing planned this month</p>
            </div>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-3 px-4 pb-3 text-[11px] text-gray-500">
        {(['planned', 'active', 'completed'] as const).map(s => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${STATUS_BAR[s]}`} />
            {s[0].toUpperCase() + s.slice(1)}
          </span>
        ))}
      </div>
    </div>
  )
}
