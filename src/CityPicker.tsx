import { useRef, useState } from 'react'
import { MapPin, LocateFixed, Globe2, ChevronDown, X } from 'lucide-react'
import { request } from './lib'

type Props = {
  city?: string | null
  home?: string | null
  options: string[]
  onChange: (city: string) => void
}

export function CityPicker({ city, home, options, onChange }: Props) {
  const [open, setOpen] = useState(city == null)
  const label = city || 'All cities'
  return (
    <>
      <button
        type="button"
        aria-label={'Change city: ' + label}
        aria-haspopup="dialog"
        className="city-switch"
        onClick={() => setOpen(true)}
      >
        <MapPin size={17} />
        <span>{label}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <CityDialog
          city={city}
          home={home}
          options={options}
          onChange={onChange}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}
function CityDialog({ city, home, options, onChange, close }: Props & { close: () => void }) {
  const [draft, edit] = useState(city ?? home ?? '')
  const [message, notify] = useState('')
  const [finding, locating] = useState(false)
  const [saving, pending] = useState(false)
  const locationRequest = useRef(0)
  const dialog = useRef<HTMLDialogElement>(null)
  function dismiss() {
    locationRequest.current++
    dialog.current?.close()
    close()
  }
  async function choose(value: string) {
    if (saving) return
    locationRequest.current++
    locating(false)
    pending(true)
    notify('')
    try {
      const saved = await request<{ discoveryCity: string }>(
        'me/discovery-city',
        { city: value },
        'PUT',
      )
      onChange(saved.discoveryCity)
      dismiss()
    } catch (error) {
      notify((error as Error).message)
      pending(false)
    }
  }
  function cancel() {
    if (saving) return
    if (city == null && !message) void choose('')
    else dismiss()
  }
  function detect() {
    const id = ++locationRequest.current
    notify('')
    locating(true)
    function finish(suggestion: string) {
      if (id !== locationRequest.current) return
      locating(false)
      if (suggestion) edit(suggestion)
      else notify('Location unavailable. Choose your city manually.')
    }
    if (!navigator.geolocation) return finish('')
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { nearestCity } = await import('./nearby')
          finish(nearestCity(position.coords))
        } catch {
          finish('')
        }
      },
      () => finish(''),
      { timeout: 8000, maximumAge: 60000 },
    )
  }
  return (
    <dialog
      className="city-dialog"
      ref={(node) => {
        dialog.current = node
        if (node && !node.open) node.showModal()
      }}
      aria-labelledby="choose-city"
      onCancel={(event) => {
        event.preventDefault()
        cancel()
      }}
    >
      <div className="spread">
        <h2 id="choose-city">Select your city</h2>
        <button type="button" aria-label="Close city picker" disabled={saving} onClick={cancel}>
          <X size={20} />
        </button>
      </div>
      <p>See events in your city first. You can still explore every show.</p>
      <button type="button" className="locate" disabled={finding || saving} onClick={detect}>
        <LocateFixed size={18} />
        {finding ? 'Finding your city…' : 'Use my current location'}
      </button>
      <small>
        India only. Coordinates stay on this device. Confirm the suggested city before saving.
      </small>
      {message && <p role="alert">{message}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (draft.trim()) void choose(draft.trim())
        }}
      >
        <label>
          City name
          <input
            placeholder="Enter a city"
            autoComplete="address-level2"
            maxLength={80}
            value={draft}
            onChange={(event) => {
              locationRequest.current++
              locating(false)
              edit(event.target.value)
            }}
          />
        </label>
        <div className="city-chips">
          {options.map((option) => (
            <button
              type="button"
              key={option}
              disabled={saving}
              aria-pressed={city === option}
              onClick={() => choose(option)}
            >
              {option}
            </button>
          ))}
        </div>
        <button className="accent" type="submit" disabled={saving || finding || !draft.trim()}>
          {saving ? 'Saving…' : 'Apply city'}
        </button>
      </form>
      <div className="spread">
        <button type="button" disabled={saving} onClick={() => choose('')}>
          <Globe2 size={16} />
          All cities
        </button>
        <button type="button" disabled={saving} onClick={cancel}>
          {city == null ? 'Skip' : 'Cancel'}
        </button>
      </div>
    </dialog>
  )
}
