import { CityPicker } from './CityPicker'
import { Profile } from './Profile'
import { BookingHistory, EventGrid } from './EventLists'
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
  CalendarDays,
} from 'lucide-react'
import {
  money,
  suggestedCities,
  sameCity,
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
function Explorer({
  session,
  leave,
  changeCity,
}: {
  session: Session
  leave: () => void
  changeCity: (city: string) => void
}) {
  const [cityOptions, setCityOptions] = useState<string[]>([])
  const [page, setPage] = useState('Discover'),
    [events, setEvents] = useState<Show[]>([]),
    [tickets, setTickets] = useState<Receipt[]>([])
  const [filters, setFilters] = useState(blank),
    [expanded, expand] = useState(false),
    [modal, setModal] = useState<Action>(),
    [rev, refresh] = useState(0)
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(true)
  const checkout = modal?.kind === 'Book tickets'
  const currentShow = checkout ? events.find((event) => event.id === modal.show.id) : undefined
  useShowtime(events, tickets, modal)
  const history = page === 'My bookings',
    manage = page === 'Manage'
  const filtered = Object.values(filters).some(Boolean)
  // biome-ignore lint/correctness/useExhaustiveDependencies: rev explicitly invalidates the request on edits and inventory polls.
  useEffect(() => {
    // Each revision invalidates outstanding requests, including a background refresh.
    let active = true
    const timer = setTimeout(async () => {
      setError('')
      setLoading(true)
      const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v))
      try {
        if (page === 'My bookings') {
          const data = await request<Receipt[]>('bookings/me')
          if (active) setTickets(data)
        } else {
          const data = await request<Show[]>(filtered ? 'events/search?' + query : 'events')
          if (active) {
            setEvents(data)
            if (!filtered) setCityOptions(suggestedCities(data))
          }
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
  }, [page, filters, filtered, rev])
  useEffect(() => {
    const sync = () => refresh((n) => n + 1)
    const id = setInterval(sync, checkout ? 10000 : 30000)
    if (checkout) window.addEventListener('focus', sync)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', sync)
    }
  }, [checkout])
  function navigate(target: string) {
    setPage(target)
    setLoading(true)
    setFilters(blank)
    expand(false)
    window.scrollTo(0, 0)
  }
  const city = page === 'Discover' ? session.discoveryCity : ''
  const ordered = city
    ? events.toSorted((a, b) => Number(sameCity(b.venue, city)) - Number(sameCity(a.venue, city)))
    : events
  const featured = ordered.find((e) => e.seats > 0 && !started(e.date))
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
                  type="button"
                  key={item}
                  aria-current={page === item ? 'page' : undefined}
                  onClick={() => navigate(item)}
                >
                  {item}
                </button>
              ),
            )}
          </nav>
          <div className="account-controls flex items-center gap-4">
            <CityPicker
              city={session.discoveryCity}
              home={session.city}
              options={cityOptions}
              onChange={changeCity}
            />
            <Profile
              name={session.name}
              email={session.email}
              city={session.city}
              discoveryCity={session.discoveryCity}
              role={session.role}
            />
            <button type="button" aria-label="Sign out" title="Sign out" onClick={leave}>
              <LogOut size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap pb-16">
        {city && !loading && !error && (
          <p className="mt-4 text-sm" role="status">
            {ordered.some((show) => sameCity(show.venue, city))
              ? 'Showing ' + city + ' first'
              : filtered
                ? 'No matches in ' + city + '. Showing results from other cities.'
                : 'No events in ' + city + ' right now. Showing all cities.'}
          </p>
        )}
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
            <button type="button" className="accent" onClick={() => book(featured)}>
              Book tickets <ArrowUpRight size={19} />
            </button>
          </section>
        )}
        <div className="toolbar spread">
          <h2>{history ? page : manage ? 'Manage events' : 'Upcoming events'}</h2>
          {manage && (
            <button
              type="button"
              className="accent"
              onClick={() => setModal({ kind: 'New event' })}
            >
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
                type="button"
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
                  type="button"
                  key={c}
                  aria-pressed={filters.category === c}
                  onClick={() => setFilters({ ...filters, category: c })}
                >
                  {c || 'All events'}
                </button>
              ))}
              {filtered && (
                <button type="button" onClick={() => setFilters(blank)}>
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
                  filters.venue && 'Venue ' + filters.venue,
                  filters.from && 'From ' + filters.from,
                  filters.to && 'Through ' + filters.to,
                  filters.minPrice && 'Min ₹' + filters.minPrice,
                  filters.maxPrice && 'Max ₹' + filters.maxPrice,
                ]
                  .filter(Boolean)
                  .map((v) => (
                    <span key={v}>{v}</span>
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
          <BookingHistory tickets={tickets} setModal={setModal} />
        ) : (
          <EventGrid events={ordered} manage={manage} setModal={setModal} book={book} />
        )}
      </main>
      {modal && (
        <Modal
          action={modal}
          currentShow={currentShow}
          refreshInventory={() => refresh((n) => n + 1)}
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
  function remember(account: Session) {
    sessionStorage.setItem('session', JSON.stringify(account))
    set(account)
  }
  return session ? (
    <Explorer
      session={session}
      changeCity={(discoveryCity) => remember({ ...session, discoveryCity })}
      leave={() => {
        sessionStorage.removeItem('session')
        set(null)
      }}
    />
  ) : (
    <Auth enter={remember} />
  )
}
createRoot(document.getElementById('root')!).render(<App />)
