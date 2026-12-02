"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock3, Moon, Plus,
  Settings, Sun, Trash2, X, Pencil, Check, Volume2, VolumeX
} from "lucide-react";

type BarupEvent = {
  id: string;
  title: string;
  dateTime: string;
};

type Tab = "clock" | "calendar" | "settings";
type Theme = "dark" | "light";

const EVENTS_KEY = "baruptime-events";
const THEME_KEY = "baruptime-theme";
const DISPLAY_KEY = "baruptime-display-countdowns";
const CHIME_KEY = "baruptime-hourly-chime";
const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function toLocalInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function countdownParts(target: number, now: number) {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    days: pad(Math.floor(total / 86400)),
    hours: pad(Math.floor((total % 86400) / 3600)),
    minutes: pad(Math.floor((total % 3600) / 60)),
    seconds: pad(total % 60),
  };
}

function AnimatedNumber({ value }: { value: string }) {
  return <span key={value} className="time-digit">{value}</span>;
}

function readEvents(): BarupEvent[] {
  try {
    const raw = localStorage.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.dateTime === "string" &&
        !Number.isNaN(new Date(item.dateTime).getTime())
    );
  } catch {
    return [];
  }
}

/** Soft synthesized chime (no external audio file needed) */
/** Soft synthesized chime (no external audio file needed) */
function playChimeTone(audioCtx: AudioContext, when = 0) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(880, when); // A5
  osc.frequency.exponentialRampToValueAtTime(660, when + 0.35);

  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(0.22, when + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.55);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(when);
  osc.stop(when + 0.6);
}

/** Play N sequential chimes */
async function playHourlyChimes(count: number) {
  try {
    // Proper typing instead of `any`
    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) return;

    const audioCtx = new AudioContextClass();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    for (let i = 0; i < count; i++) {
      playChimeTone(audioCtx, now + i * 0.72);
    }

    // Close context after the sequence finishes
    setTimeout(() => {
      audioCtx.close().catch(() => {});
    }, count * 720 + 800);
  } catch (err) {
    console.warn("BarupTime chime failed:", err);
  }
}

export function BarupTimeApp() {
  const [now, setNow] = useState<number | null>(null);
  const [events, setEvents] = useState<BarupEvent[]>([]);
  const [theme, setTheme] = useState<Theme>("dark");
  const [displayCountdowns, setDisplayCountdowns] = useState(false);
  const [hourlyChimeEnabled, setHourlyChimeEnabled] = useState(false);
  const [tab, setTab] = useState<Tab>("clock");
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDateTime, setEventDateTime] = useState("");

  // Prevent playing the same hour more than once
  const lastChimedHourRef = useRef<string | null>(null);

  useEffect(() => {
    setEvents(readEvents());
    const savedTheme = localStorage.getItem(THEME_KEY);
    const savedDisplay = localStorage.getItem(DISPLAY_KEY);
    const savedChime = localStorage.getItem(CHIME_KEY);

    if (savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
    if (savedDisplay !== null) setDisplayCountdowns(savedDisplay === "true");
    if (savedChime !== null) setHourlyChimeEnabled(savedChime === "true");

    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (now !== null) localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  }, [events, now]);

  useEffect(() => {
    localStorage.setItem(DISPLAY_KEY, String(displayCountdowns));
  }, [displayCountdowns]);

  useEffect(() => {
    localStorage.setItem(CHIME_KEY, String(hourlyChimeEnabled));
  }, [hourlyChimeEnabled]);

  // ─── Hourly chime logic ───────────────────────────────────────────────
  useEffect(() => {
    if (!hourlyChimeEnabled || now === null) return;

    const date = new Date(now);
    const minutes = date.getMinutes();
    const seconds = date.getSeconds();

    // Only trigger in the first 2 seconds of a new hour
    if (minutes !== 0 || seconds > 1) return;

    const hour24 = date.getHours(); // 0–23
    const hour12 = hour24 % 12 || 12; // 1–12
    const hourKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${hour24}`;

    // Already chimed this hour?
    if (lastChimedHourRef.current === hourKey) return;
    lastChimedHourRef.current = hourKey;

    playHourlyChimes(hour12);
  }, [now, hourlyChimeEnabled]);

  const sortedEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime()
      ),
    [events]
  );

  const upcomingEvents = useMemo(
    () =>
      sortedEvents.filter(
        (event) => new Date(event.dateTime).getTime() > (now ?? Date.now())
      ),
    [sortedEvents, now]
  );

  const eligibleEvents = useMemo(() => {
    if (!displayCountdowns || now === null) return [];
    return upcomingEvents.filter((event) => {
      const remaining = new Date(event.dateTime).getTime() - now;
      return remaining <= TEN_DAYS_MS;
    });
  }, [displayCountdowns, now, upcomingEvents]);

  const activeCountdown = eligibleEvents[0] ?? null;
  const activeTarget = activeCountdown
    ? new Date(activeCountdown.dateTime).getTime()
    : 0;
  const countdown =
    activeCountdown && now !== null
      ? countdownParts(activeTarget, now)
      : null;

  const liveTime = useMemo(() => {
    if (now === null) return null;
    const d = new Date(now);
    return {
      hours: new Intl.DateTimeFormat(undefined, {
        hour: "2-digit",
        hour12: false,
      }).format(d),
      minutes: new Intl.DateTimeFormat(undefined, {
        minute: "2-digit",
      }).format(d),
      seconds: new Intl.DateTimeFormat(undefined, {
        second: "2-digit",
      }).format(d),
      date: new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(d),
    };
  }, [now]);

  const calendarCells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - mondayOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);

  const selectedEvents = sortedEvents.filter(
    (event) => dateKey(new Date(event.dateTime)) === selectedDate
  );

  function persistEvent() {
    const cleanTitle = eventTitle.trim();
    if (
      !cleanTitle ||
      !eventDateTime ||
      new Date(eventDateTime).getTime() <= Date.now()
    )
      return;

    if (editingId) {
      setEvents((current) =>
        current.map((event) =>
          event.id === editingId
            ? { ...event, title: cleanTitle, dateTime: eventDateTime }
            : event
        )
      );
    } else {
      const newEvent: BarupEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: cleanTitle,
        dateTime: eventDateTime,
      };
      setEvents((current) => [...current, newEvent]);
    }
    setSelectedDate(dateKey(new Date(eventDateTime)));
    setMonth(
      new Date(
        new Date(eventDateTime).getFullYear(),
        new Date(eventDateTime).getMonth(),
        1
      )
    );
    setEditorOpen(false);
  }

  function openNewEvent() {
    const selected = new Date(`${selectedDate}T12:00:00`);
    const initial = new Date(selected.getTime());
    initial.setHours(12, 0, 0, 0);
    if (initial.getTime() <= Date.now()) {
      const soon = new Date(Date.now() + 60 * 60 * 1000);
      setEventDateTime(toLocalInput(soon));
    } else {
      setEventDateTime(toLocalInput(initial));
    }
    setEventTitle("");
    setEditingId(null);
    setEditorOpen(true);
  }

  function openEditEvent(event: BarupEvent) {
    setEditingId(event.id);
    setEventTitle(event.title);
    setEventDateTime(event.dateTime);
    setEditorOpen(true);
  }

  function deleteEvent(id: string) {
    setEvents((current) => current.filter((event) => event.id !== id));
  }

  function formatEventDate(
    value: string,
    options: Intl.DateTimeFormatOptions = {}
  ) {
    return new Date(value).toLocaleString([], {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...options,
    });
  }

  return (
    <main className="app-shell mx-auto flex min-h-screen w-full max-w-5xl flex-col px-5 py-7 pb-32 sm:px-8 sm:py-9 sm:pb-32">
      <header
        className="sticky top-0 z-30 -mx-5 mb-5 flex items-center justify-between border-b px-5 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--background) 90%, transparent)",
          borderColor: "var(--border)",
        }}
      >
        <button
          type="button"
          onClick={() => setTab("clock")}
          className="flex items-center gap-3 text-left transition-opacity hover:opacity-80"
          aria-label="Go to BarupTime home"
        >
          <img
            src="/icons/icon-192.png"
            alt="BarupTime"
            className="h-11 w-11 rounded-2xl object-cover shadow-lg"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-extrabold tracking-[0.12em]">
              BARUPTIME
            </span>
            <span className="muted text-[10px] font-medium tracking-wide">
              Your time. Your moments.
            </span>
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="ghost-button flex h-11 w-11 items-center justify-center rounded-2xl transition-all hover:scale-105 active:scale-95"
          >
            {theme === "dark" ? (
              <Sun size={19} strokeWidth={2} />
            ) : (
              <Moon size={19} strokeWidth={2} />
            )}
          </button>
        </div>
      </header>

      {tab === "clock" && (
        <>
          <section className="flex flex-1 flex-col items-center justify-center py-16 text-center sm:py-24">
            <p className="muted mb-10 text-[10px] tracking-[0.38em]">
              {activeCountdown
                ? "COUNTING DOWN TO YOUR MOMENT"
                : "YOUR LOCAL TIME"}
            </p>
            {countdown ? (
              <>
                <h1 className="mb-5 max-w-full truncate text-lg font-medium sm:text-xl">
                  {activeCountdown?.title}
                </h1>
                <div className="grid w-full max-w-3xl grid-cols-4 items-start gap-1 sm:gap-4">
                  {(
                    [
                      ["days", "DAYS"],
                      ["hours", "HOURS"],
                      ["minutes", "MINUTES"],
                      ["seconds", "SECONDS"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="min-w-0">
                      <div
                        className="clock-value"
                        style={{ fontSize: "clamp(2.4rem, 10vw, 6.4rem)" }}
                      >
                        <AnimatedNumber value={countdown[key]} />
                      </div>
                      <div className="muted mt-4 text-[9px] tracking-[0.16em] sm:text-[10px]">
                        {label}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="muted mt-9 text-xs">
                  {formatEventDate(activeCountdown!.dateTime)}
                </p>
                <p className="muted mt-3 text-[10px]">
                  {eligibleEvents.length > 1
                    ? `${eligibleEvents.length} events within 10 days`
                    : "Your next upcoming event"}
                </p>
              </>
            ) : (
              <>
                <div
                  className="flex items-center justify-center gap-1 whitespace-nowrap sm:gap-3"
                  aria-label="Current local time"
                >
                  <div
                    className="clock-value"
                    style={{ fontSize: "clamp(3.1rem, 13vw, 7.5rem)" }}
                  >
                    <AnimatedNumber value={liveTime?.hours ?? "--"} />
                  </div>
                  <span
                    className="clock-separator"
                    style={{ fontSize: "clamp(2.5rem, 10vw, 6rem)" }}
                  >
                    :
                  </span>
                  <div
                    className="clock-value"
                    style={{ fontSize: "clamp(3.1rem, 13vw, 7.5rem)" }}
                  >
                    <AnimatedNumber value={liveTime?.minutes ?? "--"} />
                  </div>
                  <span
                    className="clock-separator"
                    style={{ fontSize: "clamp(2.5rem, 10vw, 6rem)" }}
                  >
                    :
                  </span>
                  <div
                    className="clock-value"
                    style={{ fontSize: "clamp(3.1rem, 13vw, 7.5rem)" }}
                  >
                    <AnimatedNumber value={liveTime?.seconds ?? "--"} />
                  </div>
                </div>
                <p className="muted mt-5 text-[9px] tracking-[0.18em]">
                  HOURS : MINUTES : SECONDS
                </p>
                <p className="muted mt-8 text-xs">
                  {liveTime?.date ?? "Loading local time…"}
                </p>
                <p className="mt-3 text-[10px] tracking-[0.22em] text-[var(--accent)]">
                  LIVE LOCAL TIME
                </p>
                {upcomingEvents.length > 0 && (
                  <p className="muted mt-5 max-w-sm text-xs">
                    {displayCountdowns
                      ? "Your next event will appear here automatically when it is within 10 days."
                      : "Countdown display is currently turned off in Settings."}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setTab("calendar")}
                  className="action-button mt-8 inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-semibold"
                >
                  <Plus size={15} /> Add an event
                </button>
              </>
            )}
          </section>

          <section className="border-t line pt-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium">Your upcoming events</h2>
              <button
                type="button"
                onClick={() => setTab("calendar")}
                className="muted text-[10px] hover:text-[var(--accent)]"
              >
                Open calendar
              </button>
            </div>
            <div className="panel rounded-2xl p-4 sm:p-5">
              {upcomingEvents.length === 0 ? (
                <div className="flex items-center gap-3">
                  <CalendarDays className="muted" size={17} />
                  <p className="muted text-xs">
                    Your saved events will appear here.
                  </p>
                </div>
              ) : (
                upcomingEvents.slice(0, 3).map((event) => (
                  <div
                    key={event.id}
                    className="flex items-center gap-3 border-b line py-3 last:border-0 last:pb-0 first:pt-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">
                        {event.title}
                      </p>
                      <p className="muted mt-1 text-[11px]">
                        {formatEventDate(event.dateTime)}
                      </p>
                    </div>
                    {eligibleEvents.some((item) => item.id === event.id) && (
                      <span className="rounded-full bg-[var(--accent)]/10 px-2 py-1 text-[9px] text-[var(--accent)]">
                        Within 10 days
                      </span>
                    )}
                  </div>
                ))
              )}
              <button
                type="button"
                onClick={() => setTab("calendar")}
                className="action-button mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold"
              >
                <Plus size={15} /> Manage events
              </button>
            </div>
          </section>
        </>
      )}

      {tab === "calendar" && (
        <section className="flex-1 py-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="muted text-[10px] tracking-[0.3em]">
                PLAN YOUR MOMENTS
              </p>
              <h1 className="mt-2 text-2xl font-medium">Calendar</h1>
            </div>
            <button
              type="button"
              onClick={openNewEvent}
              className="action-button inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold"
            >
              <Plus size={15} /> Add event
            </button>
          </div>

          {!displayCountdowns && (
            <div className="panel mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">
                  Show event countdowns on your clock?
                </p>
                <p className="muted mt-1 text-[11px]">
                  Enable this to automatically display events during their final
                  10 days.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab("settings")}
                className="action-button rounded-xl px-3 py-2.5 text-[11px] font-semibold"
              >
                Enable in settings
              </button>
            </div>
          )}

          <div className="panel rounded-2xl p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() - 1, 1)
                  )
                }
                className="ghost-button rounded-full p-2"
              >
                <ChevronLeft size={18} />
              </button>
              <h2 className="text-sm font-semibold">
                {month.toLocaleDateString([], {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() + 1, 1)
                  )
                }
                className="ghost-button rounded-full p-2"
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
                <div key={`${day}-${i}`} className="muted pb-2 text-[10px]">
                  {day}
                </div>
              ))}
              {calendarCells.map((date) => {
                const key = dateKey(date);
                const hasEvents = events.some(
                  (event) => dateKey(new Date(event.dateTime)) === key
                );
                const selected = key === selectedDate;
                const inMonth = date.getMonth() === month.getMonth();
                const today =
                  key === dateKey(new Date(now ?? Date.now()));
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => setSelectedDate(key)}
                    className={`calendar-day relative flex aspect-square flex-col items-center justify-center rounded-xl text-xs transition ${
                      selected ? "calendar-day-selected" : ""
                    } ${!inMonth ? "calendar-day-outside" : ""} ${
                      today && !selected ? "calendar-day-today" : ""
                    }`}
                  >
                    {date.getDate()}
                    {hasEvents && (
                      <span className="mt-1 h-1 w-1 rounded-full bg-[var(--accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">
                  {new Date(`${selectedDate}T12:00:00`).toLocaleDateString([], {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </h2>
                <p className="muted mt-1 text-[10px]">
                  {selectedEvents.length}{" "}
                  {selectedEvents.length === 1 ? "event" : "events"}
                </p>
              </div>
              <button
                type="button"
                onClick={openNewEvent}
                className="ghost-button rounded-lg px-3 py-2 text-[11px]"
              >
                <Plus size={13} className="mr-1 inline" /> Add
              </button>
            </div>
            {selectedEvents.length === 0 ? (
              <div className="panel rounded-2xl p-5 text-center">
                <CalendarDays className="muted mx-auto mb-3" size={22} />
                <p className="text-xs font-medium">
                  Nothing planned for this day
                </p>
                <p className="muted mt-1 text-[11px]">
                  Add an event to remember this moment.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedEvents.map((event) => (
                  <article
                    key={event.id}
                    className="panel flex items-center gap-3 rounded-2xl p-4"
                  >
                    <div className="h-9 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-xs font-semibold">
                        {event.title}
                      </h3>
                      <p className="muted mt-1 text-[11px]">
                        {formatEventDate(event.dateTime, {
                          weekday: "short",
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditEvent(event)}
                      aria-label="Edit event"
                      className="ghost-button rounded-lg p-2"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEvent(event.id)}
                      aria-label="Delete event"
                      className="ghost-button rounded-lg p-2"
                    >
                      <Trash2 size={14} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="mt-7">
            <h2 className="mb-3 text-sm font-semibold">All upcoming events</h2>
            {upcomingEvents.length === 0 ? (
              <p className="muted text-xs">No upcoming events yet.</p>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((event) => (
                  <button
                    type="button"
                    key={event.id}
                    onClick={() => {
                      const d = new Date(event.dateTime);
                      setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                      setSelectedDate(dateKey(d));
                    }}
                    className="panel flex w-full items-center justify-between gap-3 rounded-xl p-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium">
                        {event.title}
                      </span>
                      <span className="muted mt-1 block text-[10px]">
                        {formatEventDate(event.dateTime)}
                      </span>
                    </span>
                    <ChevronRight className="muted shrink-0" size={16} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "settings" && (
        <section className="flex-1 py-8">
          <p className="muted text-[10px] tracking-[0.3em]">MAKE IT YOURS</p>
          <h1 className="mt-2 text-2xl font-medium">Settings</h1>

          {/* Countdown display */}
          <div className="panel mt-6 rounded-2xl p-5">
            <h2 className="text-sm font-semibold">Countdown display</h2>
            <p className="muted mt-2 text-xs leading-5">
              When enabled, the next event automatically appears on your home
              screen once it is within 10 days. Events further away stay in your
              calendar.
            </p>
            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4">
              <span className="text-xs font-medium">
                Enable countdown display
              </span>
              <input
                type="checkbox"
                checked={displayCountdowns}
                onChange={(e) => setDisplayCountdowns(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)]"
              />
            </label>
          </div>

          {/* Hourly chime */}
          <div className="panel mt-4 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              {hourlyChimeEnabled ? (
                <Volume2 size={16} className="text-[var(--accent)]" />
              ) : (
                <VolumeX size={16} className="muted" />
              )}
              <h2 className="text-sm font-semibold">Hourly chime</h2>
            </div>
            <p className="muted mt-2 text-xs leading-5">
              Play a soft chime at the top of every hour. The number of chimes
              matches the hour (1–12). For example, 3 o’clock plays three times.
            </p>
            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4">
              <span className="text-xs font-medium">Enable hourly chime</span>
              <input
                type="checkbox"
                checked={hourlyChimeEnabled}
                onChange={(e) => setHourlyChimeEnabled(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)]"
              />
            </label>
          </div>

          {/* Appearance */}
          <div className="panel mt-4 rounded-2xl p-5">
            <h2 className="text-sm font-semibold">Appearance</h2>
            <p className="muted mt-2 text-xs">
              Choose how BarupTime looks on this device.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`ghost-button flex flex-1 items-center justify-center gap-2 rounded-xl p-3 text-xs ${
                  theme === "dark" ? "setting-selected" : ""
                }`}
              >
                <Moon size={15} /> Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`ghost-button flex flex-1 items-center justify-center gap-2 rounded-xl p-3 text-xs ${
                  theme === "light" ? "setting-selected" : ""
                }`}
              >
                <Sun size={15} /> Light
              </button>
            </div>
          </div>

          {/* Data */}
          <div className="panel mt-4 rounded-2xl p-5">
            <h2 className="text-sm font-semibold">Your data</h2>
            <p className="muted mt-2 text-xs leading-5">
              Your events and preferences are stored in this browser on this
              device. BarupTime does not use a database or require an account.
            </p>
            <p className="muted mt-2 text-[10px]">
              {events.length} saved{" "}
              {events.length === 1 ? "event" : "events"}
            </p>
          </div>
        </section>
      )}

      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
        style={{
          backgroundColor: "var(--background)",
          borderColor: "var(--border)",
        }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-3 px-5 pt-2">
          <button
            type="button"
            aria-label="Clock"
            aria-current={tab === "clock" ? "page" : undefined}
            onClick={() => setTab("clock")}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl transition-all ${
              tab === "clock"
                ? "text-[var(--accent)]"
                : "muted hover:text-[var(--foreground)]"
            }`}
          >
            <span
              className={`rounded-xl p-1.5 transition-all ${
                tab === "clock" ? "bg-[var(--accent)]/10" : ""
              }`}
            >
              <Clock3
                size={21}
                strokeWidth={tab === "clock" ? 2.5 : 1.8}
              />
            </span>
            <span
              className={`text-[10px] ${
                tab === "clock" ? "font-bold" : "font-medium"
              }`}
            >
              Clock
            </span>
          </button>

          <button
            type="button"
            aria-label="Calendar"
            aria-current={tab === "calendar" ? "page" : undefined}
            onClick={() => setTab("calendar")}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl transition-all ${
              tab === "calendar"
                ? "text-[var(--accent)]"
                : "muted hover:text-[var(--foreground)]"
            }`}
          >
            <span
              className={`rounded-xl p-1.5 transition-all ${
                tab === "calendar" ? "bg-[var(--accent)]/10" : ""
              }`}
            >
              <CalendarDays
                size={21}
                strokeWidth={tab === "calendar" ? 2.5 : 1.8}
              />
            </span>
            <span
              className={`text-[10px] ${
                tab === "calendar" ? "font-bold" : "font-medium"
              }`}
            >
              Calendar
            </span>
          </button>

          <button
            type="button"
            aria-label="Settings"
            aria-current={tab === "settings" ? "page" : undefined}
            onClick={() => setTab("settings")}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl transition-all ${
              tab === "settings"
                ? "text-[var(--accent)]"
                : "muted hover:text-[var(--foreground)]"
            }`}
          >
            <span
              className={`rounded-xl p-1.5 transition-all ${
                tab === "settings" ? "bg-[var(--accent)]/10" : ""
              }`}
            >
              <Settings
                size={21}
                strokeWidth={tab === "settings" ? 2.5 : 1.8}
              />
            </span>
            <span
              className={`text-[10px] ${
                tab === "settings" ? "font-bold" : "font-medium"
              }`}
            >
              Settings
            </span>
          </button>
        </div>
      </nav>

      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditorOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-dialog-title"
            className="panel w-full max-w-md rounded-2xl p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2
                  id="event-dialog-title"
                  className="text-base font-semibold"
                >
                  {editingId ? "Edit event" : "Add an event"}
                </h2>
                <p className="muted mt-1 text-xs">
                  Give this important moment a name.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEditorOpen(false)}
                className="ghost-button rounded-full p-2"
              >
                <X size={17} />
              </button>
            </div>
            <label
              htmlFor="event-title"
              className="mb-2 block text-xs font-medium"
            >
              Event name
            </label>
            <input
              id="event-title"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="e.g. Birthday, graduation, launch"
              maxLength={70}
              className="date-input mb-4"
            />
            <label
              htmlFor="event-date"
              className="mb-2 block text-xs font-medium"
            >
              Date and time
            </label>
            <input
              id="event-date"
              type="datetime-local"
              value={eventDateTime}
              min={toLocalInput(new Date())}
              onChange={(e) => setEventDateTime(e.target.value)}
              className="date-input"
            />
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="ghost-button flex-1 rounded-xl px-4 py-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={persistEvent}
                disabled={
                  !eventTitle.trim() ||
                  !eventDateTime ||
                  new Date(eventDateTime).getTime() <= Date.now()
                }
                className="action-button flex-1 rounded-xl px-4 py-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Check size={14} className="mr-1 inline" />{" "}
                {editingId ? "Save changes" : "Save event"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}