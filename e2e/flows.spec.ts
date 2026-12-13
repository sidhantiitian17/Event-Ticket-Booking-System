import { test, expect, type Page } from '@playwright/test'
async function enter(p: Page, admin = false, chooseCity = false) {
  await p.goto('/')
  if (!admin) await p.getByText('Create account', { exact: true }).first().click()
  if (!admin) await p.getByLabel('Full name').fill('Riya Sen')
  await p
    .getByLabel('Email')
    .fill(admin ? 'admin@example.org' : 'test' + Date.now() + '@example.org')
  await p.getByLabel('Password').fill('test-pass-987')
  await p.locator('form button[type=submit]').click()
  if (chooseCity) return
  await p.locator('header').waitFor()
  // The shared organizer may have already saved a preference during a repeated suite.
  if (!admin || (await p.getByRole('dialog', { name: 'Select your city' }).isVisible()))
    await p.getByRole('button', { name: 'Skip', exact: true }).click()
  await expect(p.getByRole('dialog', { name: 'Select your city' })).toHaveCount(0)
  await expect(p.getByText('Upcoming events', { exact: true })).toBeVisible()
}
test('register, filter, reserve two tickets, reload and cancel', async ({ page: p }) => {
  await enter(p)
  await p.getByPlaceholder('Search events').fill('afterglow')
  await expect(p.locator('article')).toHaveCount(1)
  await p.locator('article button').click()
  await p.getByLabel('Increase quantity').click()
  await p.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(p.getByText('2 tickets', { exact: true })).toBeVisible()
  await p.reload()
  await p.getByRole('button', { name: 'My bookings' }).click()
  await p.getByRole('button', { name: 'Cancel booking' }).click()
  await p.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(p.getByText('cancelled', { exact: true })).toBeVisible()
})
test('mobile admin manages inventory', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await enter(p, true)
  await p.getByRole('button', { name: 'Open profile' }).click()
  const profile = p.getByRole('dialog', { name: 'My profile' })
  await expect(profile).toContainText('Administrator')
  await expect(profile).toContainText('admin@example.org')
  await profile.getByRole('button', { name: 'Close profile' }).click()
  expect(await p.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390)
  await p.getByText('Manage', { exact: true }).click()
  await p.getByText('New event', { exact: true }).click()
  for (const [key, value] of Object.entries({
    name: 'Test Show',
    venue: 'Hall',
    price: '125',
    code: 'TEST',
    date: '2035-04-01T19:00',
    seats: '0',
  }))
    await p.locator('dialog [name=' + key + ']').fill(value)
  await p.getByText('Save event', { exact: true }).click()
  const row = p.locator('article').filter({ hasText: 'Test Show' })
  await row.getByText('Add seats').click()
  await p.locator('dialog input').fill('12')
  await p.locator('dialog button[type=submit]').click()
  await expect(row).toContainText('12 seats')
  await row.getByText('Edit').click()
  await p.locator('dialog [name=venue]').fill('East Wing')
  await p.getByText('Save event', { exact: true }).click()
  await expect(row).toContainText('East Wing')
  await row.getByText('Delete').click()
  await p.getByText('Confirm deletion', { exact: true }).click()
  await expect(row).toHaveCount(0)
})

test('sold out shows stay disabled and venue filters can be reset', async ({ page: p }) => {
  await enter(p)
  await p.getByText('Filters', { exact: true }).click()
  await p.getByLabel('Venue').fill('India Habitat')
  await expect(p.locator('article')).toHaveCount(1)
  await expect(p.getByRole('button', { name: 'Sold out' })).toBeDisabled()
  await p.getByText('Clear all', { exact: true }).click()
  await expect(p.locator('article')).toHaveCount(6)
  await p.getByLabel('Sign out').click()
  await expect(p.getByText('Welcome back')).toBeVisible()
})
test('buyer sees the seat count, price and identifiers from search through checkout', async ({
  page: p,
}) => {
  await enter(p)
  await p.getByPlaceholder('Search events').fill('LIVE-01')
  const card = p.locator('article')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('82 seats available')
  await expect(card).toContainText('LIVE-01')
  await expect(card).toContainText('ID 1')
  await card.getByText('Book', { exact: true }).click()
  await expect(p.locator('dialog')).toContainText('82 seats available')
  await p.getByLabel('Increase quantity').click()
  await expect(p.locator('dialog')).toContainText('80 left after booking')
})
test('configured Google button obtains a credential and opens Discover', async ({ page: p }) => {
  await p.route('**/api/auth/config', (route) =>
    route.fulfill({ json: { googleClientId: 'test.apps.googleusercontent.com' } }),
  )
  await p.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `let receive;
 window.google={accounts:{id:{initialize:({callback})=>receive=callback,renderButton:(el)=>{const b=document.createElement('button');b.innerText='Continue with Google';b.onclick=()=>receive({credential:'google-test'});el.appendChild(b)}}}}`,
    }),
  )
  await p.route('**/api/auth/google', async (route) => {
    expect(route.request().postDataJSON().credential).toBe('google-test')
    await route.fulfill({
      json: {
        name: 'Test Buyer',
        email: 'test@example.org',
        role: 'user',
        token: 'test-session',
      },
    })
  })
  await p.route('**/api/events', (route) => route.fulfill({ json: [] }))
  await p.goto('/')
  await p.getByText('Continue with Google').click()
  await p.route('**/api/me/discovery-city', (route) =>
    route.fulfill({ json: { discoveryCity: '' } }),
  )
  await p.getByRole('button', { name: 'Skip' }).click()
  await expect(p.getByText('Upcoming events')).toBeVisible()
  await p.getByRole('button', { name: 'Open profile' }).click({ timeout: 2000 })
  const profile = p.getByRole('dialog', { name: 'My profile' })
  await expect(profile).toContainText('Test Buyer')
  await expect(profile).toContainText('All cities')
  await expect(profile).not.toContainText('test-session')
})

test('mobile Google frame stays inside a rounded boundary on both auth screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route('**/api/auth/config', (route) =>
    route.fulfill({ json: { googleClientId: 'test' } }),
  )
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.google={accounts:{id:{initialize(){},renderButton(el, opts){
      const frame=document.createElement('iframe')
      frame.style.cssText='background:white;height:44px;width:'+(opts.width+20)+'px;margin:0 -10px'
      el.appendChild(frame)
    }}}}`,
    }),
  )
  await page.goto('/')
  const wrapper = page.locator('.google-login')
  await expect(wrapper.locator('iframe')).toBeVisible()
  for (const mode of ['login', 'register']) {
    if (mode === 'register') await page.getByText('Create account', { exact: true }).click()
    await expect(wrapper).toHaveCSS('overflow', 'hidden', { timeout: 1500 })
    expect(
      await wrapper.evaluate((el) => parseFloat(getComputedStyle(el).borderRadius)),
    ).toBeGreaterThanOrEqual(22)
    expect((await wrapper.boundingBox())?.width).toEqual(
      (await page.locator('form button[type=submit]').boundingBox())?.width,
    )
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360)
  }
})

for (const mode of ['booking', 'cancellation']) {
  test('showtime expires the open ' + mode + ' and its page action', async ({ page }) => {
    await page.clock.install()
    const start = new Date(Date.now() + 15000).toISOString()
    const show = {
      id: 71,
      name: 'Curtain Call',
      code: 'CC',
      venue: 'Hall',
      category: 'Theatre',
      seats: 4,
      date: start,
      price: 800,
    }
    await page.route('**/api/events', (route) => route.fulfill({ json: [show] }))
    await page.route('**/api/bookings/me', (route) =>
      route.fulfill({
        json: [
          {
            ...show,
            eventId: 71,
            tickets: 1,
            totalPrice: 800,
            status: 'confirmed',
            bookedAt: new Date().toISOString(),
          },
        ],
      }),
    )
    await enter(page)
    const cancel = mode === 'cancellation'
    if (cancel) await page.getByRole('button', { name: 'My bookings' }).click()
    const action = page.locator('article button')
    await action.click()
    const confirm = page.getByRole('button', { name: 'Confirm ' + mode })
    await expect(confirm).toBeEnabled()
    await page.clock.fastForward(16000)
    await expect(confirm).toHaveCount(0, { timeout: 1500 })
    await expect(page.locator('dialog')).toContainText('Event has started')
    await page.getByLabel('Close', { exact: true }).click()
    if (cancel) await expect(action).toHaveCount(0)
    else {
      await expect(action).toBeDisabled()
      await expect(page.getByText('Book tickets', { exact: true })).toHaveCount(0)
    }
  })
}

test('login, registration, discovery, checkout and history meet automated WCAG checks', async ({
  page,
}) => {
  async function check() {
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const violations = await page.evaluate(async () => {
      const { violations } = await (
        window as unknown as Window & { axe: typeof import('axe-core') }
      ).axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
      return violations.map((rule) => [
        rule.id,
        rule.nodes.map((node) => node.target).slice(0, 3),
      ])
    })
    expect.soft(violations).toEqual([])
  }
  await page.goto('/')
  await check()
  await page.getByText('Create account', { exact: true }).first().click()
  await check()
  await enter(page, false, true)
  await page.getByRole('button', { name: 'Skip' }).waitFor()
  await check()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.locator('article').first().waitFor()
  await check()
  await page.getByRole('button', { name: 'Open profile' }).click()
  await check()
  await page.getByRole('button', { name: 'Close profile' }).click()
  await page.locator('article button').first().click()
  await check()
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await page.locator('.pass').first().waitFor()
  await check()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(page.getByText('cancelled', { exact: true })).toBeVisible()
})

test('mobile profile opens from the initial, survives reload and closes without losing search', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 })
  const email = 'profile-' + Date.now() + '-long-email-example@example.org'
  await page.goto('/')
  await page.getByText('Create account', { exact: true }).first().click()
  await page.getByLabel('Full name').fill('Priya Sen')
  await page.getByLabel('City').fill('Raipur')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('test-pass-987')
  await page.locator('form button[type=submit]').click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.locator('header').waitFor()
  await page.reload()
  await page.getByLabel('Search events').fill('Afterglow')
  const avatar = page.getByRole('button', { name: 'Open profile' })
  await expect(avatar).toHaveText('P', { timeout: 2000 })
  await avatar.click()
  const profile = page.getByRole('dialog', { name: 'My profile' })
  for (const detail of ['Priya Sen', email, 'Raipur', 'Buyer'])
    await expect(profile.getByText(detail, { exact: true })).toBeVisible()
  expect(await profile.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await profile.getByRole('button', { name: 'Close profile' }).click()
  await expect(profile).toBeHidden()
  await expect(page.getByLabel('Search events')).toHaveValue('Afterglow')
  await avatar.focus()
  await page.keyboard.press('Enter')
  await expect(profile).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(avatar).toBeFocused()
  await page.getByRole('button', { name: 'Change city: All cities' }).click()
  await page.getByLabel('City name').fill('Delhi')
  await page.getByRole('button', { name: 'Apply city' }).click()
  await expect(page.getByRole('button', { name: 'Change city: Delhi' })).toBeVisible()
  await avatar.click()
  await expect(profile).toContainText('Delhi', { timeout: 1500 })
  await expect(profile).toContainText('Home city')
  await expect(profile).toContainText('Raipur')
})

test('mobile city preference ranks local events first and All cities restores date order', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await enter(page, false, true)
  const picker = page.getByRole('dialog', { name: 'Select your city' })
  await expect(picker).toBeVisible({ timeout: 2500 })
  expect(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await picker.getByRole('button', { name: 'Pune', exact: true }).click()
  await expect(picker).toHaveCount(0)
  await expect(page.locator('article')).toHaveCount(6)
  await expect(page.locator('article').first()).toContainText('Electric Bloom')
  await expect(page.locator('h1')).toHaveText('Electric Bloom')
  await page.reload()
  await expect(page.locator('article').first()).toContainText('Electric Bloom')
  await expect(picker).toHaveCount(0)
  await page.getByRole('button', { name: 'Change city: Pune' }).click()
  await picker.getByRole('button', { name: 'All cities' }).click()
  await expect(page.locator('article').first()).toContainText('Afterglow')
})

test('location is opt-in, resolved locally and confirmed before saving', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 18.52, longitude: 73.856 })
  await page.addInitScript(() => {
    const locate = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
    navigator.geolocation.getCurrentPosition = (...args) => {
      sessionStorage.setItem('requested', 'yes')
      locate(...args)
    }
  })
  await enter(page, false, true)
  expect(await page.evaluate(() => sessionStorage.getItem('requested'))).toBeNull()
  await page.getByRole('button', { name: 'Use my current location' }).click({ timeout: 2500 })
  await expect(page.getByLabel('City name')).toHaveValue('Pune')
  const save = page.waitForRequest('**/api/me/discovery-city')
  await page.getByRole('button', { name: 'Apply city' }).click()
  expect((await save).postDataJSON()).toEqual({ city: 'Pune' })
  await expect(page.getByRole('button', { name: 'Change city: Pune' })).toBeVisible()
})

test('denied location retains manual choice, empty matches never hide the catalog', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_: unknown, deny: () => void) => deny() },
    })
  })
  await enter(page, false, true)
  await page.getByRole('button', { name: 'Use my current location' }).click({ timeout: 2500 })
  await expect(page.getByRole('alert')).toContainText('manually')
  await page.getByLabel('City name').fill('Raipur')
  await page.getByRole('button', { name: 'Apply city' }).click()
  await expect(page.getByText(/No events in Raipur/)).toBeVisible()
  await expect(page.locator('article')).toHaveCount(6)
})

test('Skip after denied location is remembered without requesting permission on reload', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_: unknown, deny: () => void) => deny() },
    })
  })
  await enter(page, false, true)
  await page.getByRole('button', { name: 'Use my current location' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await page.locator('article').first().waitFor()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 1200 })
})

test('profile follows Delhi in the header without a signup city and updates after switching', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await enter(page, false, true)
  for (const city of ['Delhi', 'Mumbai', 'All cities']) {
    await page
      .getByRole('dialog', { name: 'Select your city' })
      .getByRole('button', { name: city, exact: true })
      .click()
    await expect(page.getByRole('button', { name: 'Change city: ' + city })).toBeVisible()
    if (city === 'Delhi') await page.reload()
    await page.getByRole('button', { name: 'Open profile' }).click()
    const profile = page.getByRole('dialog', { name: 'My profile' })
    await expect(profile.getByText(city, { exact: true })).toBeVisible({ timeout: 1500 })
    await expect(profile).not.toContainText('Not provided')
    await profile.getByLabel('Close profile').click()
    if (city !== 'All cities')
      await page.getByRole('button', { name: 'Change city: ' + city }).click()
  }
})

test('mobile account switch stays in view when Google finishes loading and the keyboard reduces space', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  let release!: () => void
  const delay = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auth/config', async (route) => {
    await delay
    await route.fulfill({ json: { googleClientId: 'test' } })
  })
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "window.google={accounts:{id:{initialize(){},renderButton(el){el.appendChild(document.createElement('iframe'))}}}}",
    }),
  )
  await page.goto('/')
  const signup = page.getByRole('button', { name: 'Create account', exact: true })
  await page.evaluate(() => document.fonts.ready)
  const before = await signup.boundingBox()
  release()
  await page.locator('.google-login iframe').waitFor()
  const after = await signup.boundingBox()
  expect(after?.y).toBe(before?.y)
  await expect(signup).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 360, height: 380 })
  await page.getByLabel('Password').focus()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(signup).toBeInViewport({ ratio: 1 })
  await signup.click()
  await expect(page.getByLabel('Full name')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeInViewport({
    ratio: 1,
  })
})

test('mobile registration submit is completely visible at 360 by 740', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('form button[type=submit]')).toBeInViewport({
    ratio: 1,
    timeout: 1200,
  })
})

async function openLiveCheckout(page: Page) {
  const admin = await page.request.post('/api/auth/login', {
    data: { email: 'admin@example.org', password: 'test-pass-987' },
  })
  const headers = { authorization: 'Bearer ' + (await admin.json()).token }
  const data = {
    name: 'Price check',
    code: 'CHECK-' + Date.now(),
    venue: 'Hall, Pune',
    date: '2035-10-01T19:00:00Z',
    category: 'Music',
    price: 100,
    seats: 2,
  }
  const created = await page.request.post('/api/events', { data, headers })
  expect(created.status()).toBe(201)
  const path = '/api/events/' + (await created.json()).id
  await enter(page)
  await page.getByLabel('Search events').fill(data.code)
  await expect(page.locator('article')).toHaveCount(1)
  await page.locator('article button').click()
  await page.getByLabel('Increase quantity').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('₹200')
  return {
    dialog,
    headers,
    path,
    data,
    confirm: dialog.getByRole('button', { name: 'Confirm booking' }),
  }
}

test('checkout follows partial inventory loss and sellout while open', async ({ page }) => {
  await page.clock.install()
  const { dialog, path, headers, confirm } = await openLiveCheckout(page)
  for (const seats of [1, 0]) {
    const sale = await page.request.post(path + '/book', { headers, data: { tickets: 1 } })
    expect(sale.status()).toBe(201)
    await page.clock.fastForward(31000)
    await expect(dialog).toContainText(seats ? '1 seat available' : 'Sold out', { timeout: 3000 })
    await expect(confirm).toBeDisabled()
    await expect(dialog).not.toContainText('-1 left')
  }
  await page.request.post(path + '/add-seats', { headers, data: { seats: 2 } })
  await page.clock.fastForward(31000)
  await expect(confirm).toBeEnabled()
})

test('price race requires explicit acceptance before booking the revised total', async ({
  page,
}) => {
  const { dialog, path, headers, data, confirm } = await openLiveCheckout(page)
  const edit = await page.request.put(path, { headers, data: { ...data, price: 250 } })
  expect(edit.status()).toBe(200)
  const response = page.waitForResponse((r) => r.url().endsWith(path + '/book'))
  await confirm.click()
  expect((await response).status()).toBe(409)
  await expect(dialog).toContainText('₹500')
  await expect(confirm).toBeDisabled()
  await dialog.getByRole('button', { name: 'Accept new price' }).click()
  await confirm.click()
  await expect(page.locator('.pass')).toContainText('₹500')
})
