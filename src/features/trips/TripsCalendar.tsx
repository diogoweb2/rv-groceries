import { useState, useMemo, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { localToday } from '@/lib/date'
import type { Trip } from '@/types'

/** Width of one day column, in px. Small enough that a month fits ~2 swipes. */
const DAY_W = 30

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
 * Month-by-month timeline: each camping is one horizontal bar spanning the days
 * it occupies, so a month reads like a project schedule.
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

  // Trips overlapping this month, earliest first; each mapped to its day span.
  const rows = useMemo(() => {
    return trips
      .filter(t => t.status !== 'cancelled' && t.startDate <= monthEndStr && t.endDate >= monthStartStr)
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title))
      .map(t => {
        const startsBefore = t.startDate < monthStartStr
        const endsAfter = t.endDate > monthEndStr
        return {
          trip: t,
          startDay: startsBefore ? 1 : parse(t.startDate).getDate(),
          endDay: endsAfter ? daysInMonth : parse(t.endDate).getDate(),
          startsBefore,
          endsAfter,
        }
      })
  }, [trips, monthStartStr, monthEndStr, daysInMonth])

  const isCurrentMonth = today >= monthStartStr && today <= monthEndStr
  const todayDay = isCurrentMonth ? todayDate.getDate() : null

  // Scroll today (or the month's first trip) into view when the month changes.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const focusDay = todayDay ?? rows[0]?.startDay ?? 1
    el.scrollLeft = Math.max(0, (focusDay - 2) * DAY_W)
  }, [monthStartStr, todayDay, rows.length])

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const date = new Date(month.getFullYear(), month.getMonth(), i + 1)
    return { day: i + 1, dow: date.getDay(), weekend: date.getDay() === 0 || date.getDay() === 6 }
  })

  return (
    <div className="flex flex-col min-h-0 flex-1">
      {/* Month navigation */}
      <div className="flex items-center justify-between px-4 mb-3">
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

      {rows.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-16 text-gray-400">
          <CalendarDays className="w-12 h-12 mb-2" strokeWidth={1.2} />
          <p className="text-sm">Nothing planned this month</p>
        </div>
      ) : (
        <div ref={scrollRef} className="flex-1 overflow-auto px-4 pb-4">
          <div style={{ width: daysInMonth * DAY_W }}>
            {/* Day header */}
            <div className="flex sticky top-0 z-10 bg-[#fbf7f0] pb-1">
              {days.map(({ day, dow, weekend }) => (
                <div key={day} style={{ width: DAY_W }} className="shrink-0 text-center">
                  <div className={`text-[10px] ${weekend ? 'text-gray-400' : 'text-gray-500'}`}>
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'][dow]}
                  </div>
                  <div
                    className={`text-xs font-medium mx-auto w-6 h-6 leading-6 rounded-full ${
                      day === todayDay
                        ? 'bg-[#2f6b4f] text-white'
                        : weekend
                          ? 'text-gray-400'
                          : 'text-gray-700'
                    }`}
                  >
                    {day}
                  </div>
                </div>
              ))}
            </div>

            <div className="relative flex flex-col gap-2 pt-1">
              {/* Weekend + today background columns */}
              <div className="absolute inset-0 flex pointer-events-none">
                {days.map(({ day, weekend }) => (
                  <div
                    key={day}
                    style={{ width: DAY_W }}
                    className={`shrink-0 ${day === todayDay ? 'bg-emerald-100/70' : weekend ? 'bg-black/[0.03]' : ''}`}
                  />
                ))}
              </div>

              {rows.map(({ trip, startDay, endDay, startsBefore, endsAfter }) => (
                <button
                  key={trip.id}
                  onClick={() => navigate(`/trips/${trip.id}`)}
                  style={{
                    marginLeft: (startDay - 1) * DAY_W,
                    width: (endDay - startDay + 1) * DAY_W,
                  }}
                  className={`relative h-9 shrink-0 flex items-center px-2.5 text-white text-xs font-semibold shadow-sm active:opacity-80 ${
                    STATUS_BAR[trip.status]
                  } ${startsBefore ? 'rounded-l-none' : 'rounded-l-full'} ${
                    endsAfter ? 'rounded-r-none' : 'rounded-r-full'
                  }`}
                >
                  <span className="truncate">
                    {startsBefore && '‹ '}
                    {trip.title}
                    {endsAfter && ' ›'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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
