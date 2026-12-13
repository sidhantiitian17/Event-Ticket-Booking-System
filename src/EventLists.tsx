import { Ticket, Armchair, ArrowUpRight, MapPin } from 'lucide-react'
import { money, when, started, photo, availability, type Show, type Receipt } from './lib'
import type { Action } from './Modal'
type OpenModal = (action: Action) => void
export function BookingHistory({
  tickets,
  setModal,
}: {
  tickets: Receipt[]
  setModal: OpenModal
}) {
  return (
    <div className="grid gap-4">
      {tickets.length === 0 && <p>No bookings yet. Choose a show in Discover.</p>}
      {tickets.map((receipt) => (
        <article className="pass" key={receipt.id}>
          <Ticket />
          <div>
            <p>
              #{receipt.id} · {receipt.code}
            </p>
            <h3>{receipt.name}</h3>
            <p>
              {when(receipt.date)} · {receipt.venue}
            </p>
            <small>Booked {when(receipt.bookedAt)}</small>
          </div>
          <div>
            <b>
              {receipt.tickets} {receipt.tickets === 1 ? 'ticket' : 'tickets'}
            </b>
            <p>{money(receipt.totalPrice)}</p>
            <span className="status">{receipt.status}</span>
          </div>
          {receipt.status === 'confirmed' && !started(receipt.date) && (
            <button
              type="button"
              className="outline-btn"
              onClick={() => setModal({ kind: 'Cancel booking', receipt: receipt })}
            >
              Cancel booking
            </button>
          )}
        </article>
      ))}
    </div>
  )
}
export function EventGrid({
  events,
  manage,
  setModal,
  book,
}: {
  events: Show[]
  manage: boolean
  setModal: OpenModal
  book: (event: Show) => void
}) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10 mt-6">
      {!events.length && <p>No upcoming events found.</p>}
      {events.map((event) => (
        <article className="card" key={event.id}>
          <figure>
            <img src={photo(event)} alt="" />
            <span>{event.category}</span>
          </figure>
          <time>{when(event.date)}</time>
          <h3>{event.name}</h3>
          <p className="flex gap-1 items-center">
            <MapPin size={16} />
            {event.venue}
          </p>
          {!manage && (
            <>
              <div className="seat-summary">
                <Armchair size={17} />
                {availability(event.seats)}
              </div>
              <div className="reference">
                {event.code} · ID {event.id}
              </div>
            </>
          )}
          <div className="spread mt-4">
            <b>
              {money(event.price)}
              {!manage && <small className="unit"> / ticket</small>}
            </b>
            {manage ? (
              <small>
                {event.seats} seats · {event.code}
              </small>
            ) : (
              <button
                type="button"
                className="outline-btn"
                disabled={!event.seats || started(event.date)}
                onClick={() => book(event)}
              >
                {started(event.date) ? 'Started' : event.seats ? 'Book' : 'Sold out'}
                <ArrowUpRight size={16} />
              </button>
            )}
          </div>
          {manage && (
            <div className="flex flex-wrap gap-2 mt-3">
              {(['Edit event', 'Add seats', 'Delete event'] as const).map((kind) => (
                <button
                  type="button"
                  className="outline-btn"
                  key={kind}
                  onClick={() => setModal({ kind, show: event })}
                >
                  {kind.replace(' event', '')}
                </button>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  )
}
