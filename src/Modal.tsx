import { availability, started } from './lib'
import { useState, type ReactNode } from 'react'
import { X, Minus, Plus } from 'lucide-react'
import { money, when, photo, request, type Show, type Receipt } from './lib'
import { Submit, EventForm } from './forms'
export type Action =
  | { kind: 'Book tickets' | 'Edit event' | 'Delete event' | 'Add seats'; show: Show }
  | { kind: 'Cancel booking'; receipt: Receipt }
  | { kind: 'New event' }
export function Modal({
  action,
  currentShow,
  refreshInventory,
  close,
  done,
}: {
  action: Action
  currentShow?: Show
  refreshInventory: () => void
  close: () => void
  done: (tickets?: boolean) => void
}) {
  const [qty, setQty] = useState(1)
  const [acceptedPrice, acceptPrice] = useState(
    action.kind === 'Book tickets' ? action.show.price : undefined,
  )
  function content(): ReactNode {
    if (
      (action.kind === 'Book tickets' && started(currentShow?.date ?? action.show.date)) ||
      (action.kind === 'Cancel booking' && started(action.receipt.date))
    )
      return <p role="status">Event has started. This action is no longer available.</p>
    if (action.kind === 'New event' || action.kind === 'Edit event')
      return <EventForm show={'show' in action ? action.show : undefined} done={() => done()} />
    if (action.kind === 'Cancel booking')
      return (
        <Submit
          label="Confirm cancellation"
          action={async () => {
            await request('bookings/' + action.receipt.id + '/cancel', {})
            done()
          }}
        >
          <p>Release your tickets for {action.receipt.name}? This cannot be undone.</p>
        </Submit>
      )
    if (action.kind === 'Book tickets' && !currentShow)
      return (
        <p role="status">
          This event is no longer available. Close checkout and refresh the list.
        </p>
      )
    const show = currentShow ?? action.show,
      path = 'events/' + show.id
    if (action.kind === 'Delete event')
      return (
        <Submit
          label="Confirm deletion"
          action={async () => {
            await request(path, undefined, 'DELETE')
            done()
          }}
        >
          <p>
            Remove {show.name} from the lineup? Confirmed tickets block removal. Cancelled
            receipts remain available.
          </p>
        </Submit>
      )
    if (action.kind === 'Add seats')
      return (
        <Submit
          label="Add seats"
          action={async (data) => {
            await request(path + '/add-seats', { seats: Number(data.get('seats')) })
            done()
          }}
        >
          <label>
            Extra seats for {show.name}
            <input name="seats" type="number" min={1} required />
          </label>
        </Submit>
      )
    const changed = acceptedPrice !== show.price
    const insufficient = qty > show.seats
    return (
      <Submit
        errorScope={show.price + '-' + show.seats}
        disabled={changed || insufficient}
        label="Confirm booking"
        action={async () => {
          try {
            await request(path + '/book', { tickets: qty, expectedPrice: show.price })
          } catch (error) {
            refreshInventory()
            throw error
          }
          done(true)
        }}
      >
        <img src={photo(show)} className="w-full h-36 object-cover rounded-xl" alt="" />
        <div>
          <h3>{show.name}</h3>
          <small>
            {show.category} · {show.code} · ID {show.id}
          </small>
          <p>
            {when(show.date)}
            <br />
            {show.venue}
          </p>
        </div>
        <div className="stock" aria-live="polite">
          <b>{show.seats ? availability(show.seats) : 'Sold out'}</b>
          {insufficient ? (
            <span>{show.seats ? 'Reduce your quantity' : 'No tickets left'}</span>
          ) : (
            <span>{show.seats - qty} left after booking</span>
          )}
        </div>
        <div className="spread">
          <span>Tickets · {money(show.price)} each</span>
          <div className="flex gap-3 items-center">
            <button
              type="button"
              aria-label="Decrease quantity"
              disabled={qty === 1}
              onClick={() => setQty(qty - 1)}
            >
              <Minus />
            </button>
            {qty}
            <button
              type="button"
              aria-label="Increase quantity"
              disabled={qty >= show.seats}
              onClick={() => setQty(qty + 1)}
            >
              <Plus />
            </button>
          </div>
        </div>
        {changed && (
          <div className="price-review" role="status">
            <p>
              Price changed from {money(acceptedPrice ?? action.show.price)} to{' '}
              {money(show.price)} per ticket. New total:{' '}
              <strong>{money(show.price * qty)}</strong>.
            </p>
            {!insufficient && (
              <button
                type="button"
                className="outline-btn"
                onClick={() => acceptPrice(show.price)}
              >
                Accept new price
              </button>
            )}
          </div>
        )}
        <div className="spread border-t border-white/20 pt-4">
          <b>Total</b>
          <h3>{money(qty * show.price)}</h3>
        </div>
      </Submit>
    )
  }
  return (
    <dialog
      aria-label={action.kind}
      ref={(el) => {
        if (el && !el.open) el.showModal()
      }}
      onCancel={close}
    >
      <div className="spread mb-5">
        <h3>{action.kind}</h3>
        <button type="button" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {content()}
    </dialog>
  )
}
