import { House, Mail, MapPin, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Session } from './lib'

type ProfileDetails = Pick<Session, 'name' | 'email' | 'city' | 'discoveryCity' | 'role'>

export function Profile({ name, email, city, discoveryCity, role }: ProfileDetails) {
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    if (open) panel.current?.showModal()
  }, [open])
  function close() {
    panel.current?.close()
    setOpen(false)
  }
  const initial = Array.from(name || email)[0].toUpperCase()
  return (
    <>
      <button
        type="button"
        className="avatar"
        aria-label="Open profile"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {initial}
      </button>
      {open && (
        <dialog className="profile" aria-labelledby="profile-title" ref={panel} onCancel={close}>
          <div className="spread">
            <h2 id="profile-title">My profile</h2>

            <button type="button" onClick={close} aria-label="Close profile">
              <X size={21} />
            </button>
          </div>
          <div className="profile-identity">
            <span className="avatar" aria-hidden="true">
              {initial}
            </span>
            <div>
              <strong>{name || 'Name not provided'}</strong>
              <p>{role === 'admin' ? 'Administrator' : 'Buyer'}</p>
            </div>
          </div>
          <dl>
            <div>
              <dt>
                <Mail size={17} aria-hidden="true" />
                Email
              </dt>
              <dd>{email}</dd>
            </div>
            <div>
              <dt>
                <MapPin size={17} aria-hidden="true" />
                Selected city
              </dt>
              <dd>{discoveryCity || 'All cities'}</dd>
            </div>
            {city && city.toLowerCase() !== discoveryCity?.toLowerCase() && (
              <div>
                <dt>
                  <House size={17} aria-hidden="true" />
                  Home city
                </dt>
                <dd>{city}</dd>
              </div>
            )}
          </dl>
        </dialog>
      )}
    </>
  )
}
