import { useShowtime } from './useShowtime'
import { Plus, Armchair } from 'lucide-react'
import { Modal, type Action } from './Modal'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
  LogOut,
  Ticket,
  CalendarDays,
} from 'lucide-react'
import {
  money,
  when,
  started,
  photo,
  request,
  categories,
  availability,
  type Session,
  type Show,
  type Receipt,
} from './lib'
import { Brand, Auth } from './forms'
import '@fontsource-variable/space-grotesk'
import '@fontsource/anton'
import './style.css'

const blank = { q: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' }
function Explorer({ session, leave }: { session: Session; leave: () => void }) {
  const [page, setPage] = useState('Discover'),
    [events, setEvents] = useState<Show[]>([]),
    [tickets, setTickets] = useState<Receipt[]>([])
  const [filters, setFilters] = useState(blank),
    [expanded, expand] = useState(false),
    [modal, setModal] = useState<Action>(),
    [rev, refresh] = useState(0)
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(true)
  useShowtime(events, tickets, modal)
  const history = page === 'My bookings',
    manage = page === 'Manage'
  const filtered = Object.values(filters).some(Boolean)
  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setError('')
      setLoading(true)
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v))
      try {
        if (history) {
          const data = await request<Receipt[]>('bookings/me')
          if (active) setTickets(data)
        } else {
          const data = await request<Show[]>(filtered ? 'events/search?' + qs : 'events')
          if (active) setEvents(data)
        }
      } catch (e) {
        if (active) setError((e as Error).message)
      } finally {
        if (active) setLoading(false)
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [page, filters, rev])
  useEffect(() => {
    const id = setInterval(() => refresh((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])
  function navigate(target: string) {
    setPage(target)
    setLoading(true)
    setFilters(blank)
    expand(false)
    window.scrollTo(0, 0)
  }
  const featured = events.find((e) => e.seats > 0 && !started(e.date))
  const book = (show: Show) => setModal({ kind: 'Book tickets', show })
  return (
    <>
      <header>
        <div className="wrap spread">
          <Brand />
          <nav>
            {['Discover', 'My bookings', ...(session.role === 'admin' ? ['Manage'] : [])].map(
              (item) => (
                <button
                  key={item}
                  aria-current={page === item ? 'page' : undefined}
                  onClick={() => navigate(item)}
                >
                  {item}
                </button>
              ),
            )}
          </nav>
          <div className="flex items-center gap-4">
            <b
              className="avatar"
              title={[session.name, session.city, session.email].filter(Boolean).join(' · ')}
            >
              {(session.name || session.email)[0].toUpperCase()}
            </b>
            <button aria-label="Sign out" title="Sign out" onClick={leave}>
              <LogOut size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap pb-16">
        {!manage && !history && !filtered && featured && !error && (
          <section
            className="hero"
            style={{
              backgroundImage:
                'linear-gradient(90deg,rgba(6,7,5,.89),transparent 90%),linear-gradient(0deg,#08090999,transparent),url(' +
                photo(featured) +
                ')',
            }}
          >
            <span className="live">
              <i /> Featured event
            </span>
            <h1>{featured.name}</h1>
            <div className="facts">
              <span>
                <CalendarDays />
                {when(featured.date)}
              </span>
              <span>
                <MapPin />
                {featured.venue}
              </span>
            </div>
            <div className="seat-summary">
              <Armchair size={17} />
              {availability(featured.seats)} <span>·</span> {money(featured.price)} per ticket
            </div>
            <button className="accent" onClick={() => book(featured)}>
              Book tickets <ArrowUpRight size={19} />
            </button>
          </section>
        )}
        <div className="toolbar spread">
          <h2>{history ? page : manage ? 'Manage events' : 'Upcoming events'}</h2>
          {manage && (
            <button className="accent" onClick={() => setModal({ kind: 'New event' })}>
              <Plus />
              New event
            </button>
          )}
          {!history && (
            <div className="search flex gap-2">
              <label>
                <Search size={18} />
                <input
                  aria-label="Search events"
                  placeholder="Search events"
                  aria-describedby="search-help"
                  value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                />
              </label>
              <button
                className="outline-btn"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                <SlidersHorizontal size={16} />
                Filters
              </button>
            </div>
          )}
        </div>
        {!history && (
          <>
            <p id="search-help" className="search-help">
              Search by name, venue, category or event code. Filter by date (IST) and ticket
              price.
            </p>
            <div className="chips flex gap-2 flex-wrap">
              {['', ...categories].map((c) => (
                <button
                  key={c}
                  aria-pressed={filters.category === c}
                  onClick={() => setFilters({ ...filters, category: c })}
                >
                  {c || 'All events'}
                </button>
              ))}
              {filtered && (
                <button onClick={() => setFilters(blank)}>
                  Clear all <X size={14} />
                </button>
              )}
            </div>
            {filtered && !loading && !error && (
              <div className="results-line" role="status">
                <b>
                  {events.length} {events.length === 1 ? 'event' : 'events'} found
                </b>
                {[
                  filters.venue,
                  filters.from && 'From ' + filters.from,
                  filters.to && 'Through ' + filters.to,
                  filters.minPrice && 'Min ₹' + filters.minPrice,
                  filters.maxPrice && 'Max ₹' + filters.maxPrice,
                ]
                  .filter(Boolean)
                  .map((v, i) => (
                    <span key={i}>{v}</span>
                  ))}
              </div>
            )}
            {expanded && (
              <div className="grid gap-3 grid-cols-2 lg:grid-cols-5 mt-4">
                {(
                  [
                    ['venue', 'Venue', 'text'],
                    ['from', 'From', 'date'],
                    ['to', 'Until', 'date'],
                    ['minPrice', 'Min ₹', 'number'],
                    ['maxPrice', 'Max ₹', 'number'],
                  ] as const
                ).map(([key, label, type]) => (
                  <label key={key}>
                    {label}
                    <input
                      type={type}
                      step={type === 'number' ? '0.01' : undefined}
                      min={type === 'number' ? 0 : undefined}
                      value={filters[key]}
                      onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
            )}
          </>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : loading ? (
          <p role="status" className="mt-8">
            Loading…
          </p>
        ) : history ? (
          <div className="grid gap-4">
            {tickets.length === 0 && <p>No bookings yet. Choose a show in Discover.</p>}
            {tickets.map((t) => (
              <article className="pass" key={t.id}>
                <Ticket />
                <div>
                  <p>
                    #{t.id} · {t.code}
                  </p>
                  <h3>{t.name}</h3>
                  <p>
                    {when(t.date)} · {t.venue}
                  </p>
                  <small>Booked {when(t.bookedAt)}</small>
                </div>
                <div>
                  <b>
                    {t.tickets} {t.tickets === 1 ? 'ticket' : 'tickets'}
                  </b>
                  <p>{money(t.totalPrice)}</p>
                  <span className="status">{t.status}</span>
                </div>
                {t.status === 'confirmed' && !started(t.date) && (
                  <button
                    className="outline-btn"
                    onClick={() => setModal({ kind: 'Cancel booking', receipt: t })}
                  >
                    Cancel booking
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10 mt-6">
            {!events.length && <p>No upcoming events found.</p>}
            {events.map((s) => (
              <article className="card" key={s.id}>
                <figure>
                  <img src={photo(s)} alt="" />
                  <span>{s.category}</span>
                </figure>
                <time>{when(s.date)}</time>
                <h3>{s.name}</h3>
                <p className="flex gap-1 items-center">
                  <MapPin size={16} />
                  {s.venue}
                </p>
                {!manage && (
                  <>
                    <div className="seat-summary">
                      <Armchair size={17} />
                      {availability(s.seats)}
                    </div>
                    <div className="reference">
                      {s.code} · ID {s.id}
                    </div>
                  </>
                )}
                <div className="spread mt-4">
                  <b>
                    {money(s.price)}
                    {!manage && <small className="unit"> / ticket</small>}
                  </b>
                  {manage ? (
                    <small>
                      {s.seats} seats · {s.code}
                    </small>
                  ) : (
                    <button
                      className="outline-btn"
                      disabled={!s.seats || started(s.date)}
                      onClick={() => book(s)}
                    >
                      {started(s.date) ? 'Started' : s.seats ? 'Book' : 'Sold out'}
                      <ArrowUpRight size={16} />
                    </button>
                  )}
                </div>
                {manage && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {(['Edit event', 'Add seats', 'Delete event'] as const).map((kind) => (
                      <button
                        className="outline-btn"
                        key={kind}
                        onClick={() => setModal({ kind, show: s })}
                      >
                        {kind.replace(' event', '')}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
      {modal && (
        <Modal
          action={modal}
          close={() => setModal(undefined)}
          done={(toTickets) => {
            setModal(undefined)
            if (toTickets) navigate('My bookings')
            refresh((n) => n + 1)
          }}
        />
      )}
    </>
  )
}
function App() {
  const [session, set] = useState<Session | null>(() =>
    JSON.parse(sessionStorage.getItem('session') || 'null'),
  )
  return session ? (
    <Explorer
      session={session}
      leave={() => {
        sessionStorage.removeItem('session')
        set(null)
      }}
    />
  ) : (
    <Auth
      enter={(s) => {
        sessionStorage.setItem('session', JSON.stringify(s))
        set(s)
      }}
    />
  )
}
createRoot(document.getElementById('root')!).render(<App />)
