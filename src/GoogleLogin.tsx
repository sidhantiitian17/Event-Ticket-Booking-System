import { useEffect, useRef, useState } from 'react'
import { request, type Session } from './lib'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(config: {
            client_id: string
            callback: (result: { credential: string }) => void
          }): void
          renderButton(el: HTMLElement, options: Record<string, string | number>): void
        }
      }
    }
  }
}

export function GoogleLogin({ enter }: { enter: (session: Session) => void }) {
  const mount = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const script = document.createElement('script')
    async function login({ credential }: { credential: string }) {
      try {
        const session = await request<Session>('auth/google', { credential })
        if (active) enter(session)
      } catch (e) {
        if (active) setError((e as Error).message)
      }
    }
    request<{ googleClientId: string | null }>('auth/config')
      .then(({ googleClientId }) => {
        if (!active || !googleClientId) return
        script.src = 'https://accounts.google.com/gsi/client'
        script.onload = () => {
          const id = window.google?.accounts.id
          if (!active || !mount.current || !id) return
          id.initialize({ client_id: googleClientId, callback: login })
          id.renderButton(mount.current, {
            theme: 'outline',
            size: 'large',
            shape: 'pill',
            text: 'continue_with',
            width: Math.min(360, mount.current.clientWidth),
          })
        }
        script.onerror = () => setError('Google is unavailable. Use email sign-in.')
        document.head.append(script)
      })
      .catch(() => {
        if (active) setError('Google is unavailable. Use email sign-in.')
      })
    return () => {
      active = false
      script.remove()
    }
  }, [enter])
  return (
    <>
      <div ref={mount} className="google-login" />
      {error && <p role="alert">{error}</p>}
    </>
  )
}
