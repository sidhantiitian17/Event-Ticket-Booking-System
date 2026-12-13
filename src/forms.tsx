import { GoogleLogin } from './GoogleLogin'
import { useState, type ReactNode } from 'react'
import { categories, request, type Session, type Show } from './lib'
import { ArrowUpRight, AudioLines } from 'lucide-react'
export const Brand = () => (
  <strong className="brand flex items-center gap-2">
    <AudioLines size={32} />
    encore
  </strong>
)
export function Submit({
  disabled = false,
  errorScope = '',
  children,
  action,
  label,
}: {
  disabled?: boolean
  errorScope?: string
  children?: ReactNode
  action: (data: FormData) => Promise<void>
  label: string
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<{ scope: string; message: string }>()
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy || disabled) return
        setBusy(true)
        setError(undefined)
        try {
          await action(new FormData(e.currentTarget))
        } catch (err) {
          setError({ scope: errorScope, message: (err as Error).message })
        } finally {
          setBusy(false)
        }
      }}
    >
      {children}
      {error?.scope === errorScope && <p role="alert">{error.message}</p>}
      <button className="accent" type="submit" disabled={busy || disabled}>
        {busy ? 'Working…' : label}
        <ArrowUpRight size={18} />
      </button>
    </form>
  )
}
export function Auth({ enter }: { enter: (s: Session) => void }) {
  const [join, setJoin] = useState(false)
  return (
    <main className={join ? 'auth registering' : 'auth'}>
      <section>
        <Brand />
        <div>
          <h1>BE THERE.</h1>
          <p>Live music, theatre, sport and ideas. All in one place.</p>
        </div>
      </section>
      <aside>
        <div>
          <h2>{join ? 'Create account' : 'Welcome back'}</h2>
          <div className="account-switch">
            {join ? 'Already a member?' : 'New to Encore?'}{' '}
            <button
              type="button"
              onClick={(event) => {
                const heading = event.currentTarget.closest('aside')?.querySelector('h2')
                if (heading && heading.getBoundingClientRect().top < 0) heading.scrollIntoView()
                setJoin(!join)
              }}
            >
              {join ? 'Sign in' : 'Create account'}
            </button>
          </div>
          <Submit
            key={String(join)}
            label={join ? 'Create account' : 'Sign in'}
            action={async (data) =>
              enter(
                await request<Session>(
                  'auth/' + (join ? 'register' : 'login'),
                  Object.fromEntries(data),
                ),
              )
            }
          >
            {join && (
              <>
                <label>
                  Full name
                  <input
                    name="name"
                    autoComplete="name"
                    placeholder="Your name"
                    maxLength={100}
                    required
                  />
                </label>
                <label>
                  City (optional)
                  <input
                    name="city"
                    autoComplete="address-level2"
                    placeholder="Your city"
                    maxLength={80}
                  />
                </label>
              </>
            )}
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                name="email"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete={join ? 'new-password' : 'current-password'}
                placeholder="At least 8 characters"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
          </Submit>
          <GoogleLogin enter={enter} />
        </div>
      </aside>
    </main>
  )
}
export function EventForm({ show, done }: { show?: Show; done: () => void }) {
  const date = show ? new Date(Date.parse(show.date) + 19800000).toISOString().slice(0, 16) : ''
  return (
    <Submit
      label="Save event"
      action={async (data) => {
        const values = Object.fromEntries(data)
        await request(
          show ? 'events/' + show.id : 'events',
          {
            ...values,
            expectedSeats: show?.seats,
            date: new Date(values.date + '+05:30').toISOString(),
            seats: Number(values.seats),
            price: Number(values.price),
          },
          show ? 'PUT' : 'POST',
        )
        done()
      }}
    >
      <label>
        Event name
        <input name="name" required defaultValue={show?.name} />
      </label>
      <label>
        Venue
        <input name="venue" placeholder="Venue, City" required defaultValue={show?.venue} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Code
          <input name="code" required defaultValue={show?.code} />
        </label>
        <label>
          Category
          <select name="category" defaultValue={show?.category}>
            {Array.from(new Set([...categories, show?.category].filter(Boolean))).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Start (IST)
        <input type="datetime-local" name="date" required defaultValue={date} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Price (₹)
          <input
            type="number"
            name="price"
            min={0}
            required
            step=".01"
            defaultValue={show?.price}
          />
        </label>
        <label>
          Available seats
          <input type="number" name="seats" min={0} required defaultValue={show?.seats} />
        </label>
      </div>
    </Submit>
  )
}
