import { expect, test } from '@playwright/test'

test('customer books a delivery, driver accepts, picks up and delivers it', async ({ page, context }) => {
  const customer = { accessToken: 'customer-e2e-token', phoneNumber: '+919876543210', role: 'CUSTOMER' }
  const driver = { accessToken: 'driver-e2e-token', companyId: 1, email: 'driver@example.test', firstName: 'Test', lastName: 'Driver', role: 'DRIVER' }
  let order: Record<string, unknown> | null = null
  let nextId = 701

  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 26.8467, longitude: 80.9462 })
  await page.addInitScript((session) => { if (location.pathname !== '/driver') localStorage.setItem('manzilgo.customer', JSON.stringify(session)) }, customer)

  await page.route('**/nominatim.openstreetmap.org/reverse**', (route) => route.fulfill({ json: { display_name: 'Hazratganj, Lucknow' } }))
  await page.route('**/nominatim.openstreetmap.org/search**', (route) => route.fulfill({ json: [{ display_name: 'Gomti Nagar, Lucknow', lat: '26.8560', lon: '80.9900' }] }))
  await page.route('**/api/v1/go/events', (route) => route.abort())
  await page.route('**/api/v1/go/orders/*/messages', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/go/driver/jobs/*/messages', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/go/me', (route) => route.fulfill({ json: { phoneNumber: customer.phoneNumber, fullName: 'Test Customer', complete: true, places: [] } }))
  await page.route('**/api/v1/go/quote', (route) => route.fulfill({ json: [{ vehicleType: 'BIKE', distanceKm: 7.2, fare: 95, surge: 1 }] }))
  await page.route('**/api/v1/go/orders', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      order = {
        id: nextId++, status: 'REQUESTED', vehicleType: body.vehicleType,
        pickupAddress: body.pickupAddress, pickupLat: body.pickupLat, pickupLng: body.pickupLng,
        dropAddress: body.dropAddress, dropLat: body.dropLat, dropLng: body.dropLng,
        stops: body.stops ?? [], itemDescription: body.itemDescription ?? null,
        receiverName: body.receiverName, receiverPhone: body.receiverPhone,
        distanceKm: 7.2, fare: 95, paymentMode: 'CASH', deliveryCode: '123456',
        customerPhone: customer.phoneNumber, driverName: null, driverPhone: null,
        driverLat: null, driverLng: null, createdAt: new Date().toISOString(),
      }
      await route.fulfill({ status: 201, json: order })
    } else {
      await route.fulfill({ json: order ? [order] : [] })
    }
  })

  await page.goto('/')
  await page.getByLabel('Deliver to').fill('Gomti Nagar')
  await expect(page.getByText('Gomti Nagar, Lucknow')).toBeVisible({ timeout: 10_000 })
  await page.getByText('Gomti Nagar, Lucknow').click()
  await page.getByLabel('Receiver name').fill('Receiver One')
  await page.getByLabel('Receiver phone').fill('9876543210')
  await page.getByRole('button', { name: /Book now/ }).click()
  await expect(page.getByText(/Finding a driver near you/)).toBeVisible({ timeout: 15_000 })

  await page.evaluate((session) => {
    localStorage.removeItem('manzilgo.customer')
    localStorage.setItem('manzilgo.driver', JSON.stringify(session))
  }, driver)
  await page.route('**/api/v1/go/driver/me', (route) => route.fulfill({ json: { id: 8, name: 'Test Driver', phone: '+911111111111', email: driver.email, vehicleType: 'BIKE', vehicleNumber: 'UP32AB1234', independent: true, online: true, rating: null, ratingCount: 0, trips: 0 } }))
  await page.route('**/api/v1/go/driver/earnings', (route) => route.fulfill({ json: { today: 0, week: 0, month: 0, total: 0, trips: 0, ratings: 0, recent: [], commission: 0, net: 0, settled: 0, due: 0, settlements: [] } }))
  await page.route('**/api/v1/go/driver/available', (route) => route.fulfill({ json: order && order.status === 'REQUESTED' ? [{
    id: order.id, vehicleType: 'BIKE', pickupAddress: order.pickupAddress, pickupLat: order.pickupLat, pickupLng: order.pickupLng,
    dropAddress: order.dropAddress, dropLat: order.dropLat, dropLng: order.dropLng, itemDescription: null,
    distanceKm: 7.2, fare: 95, youEarn: 85, pickupDistanceKm: 0.5, paymentMode: 'CASH', createdAt: new Date().toISOString(),
  }] : [] }))
  await page.route('**/api/v1/go/driver/jobs', (route) => route.fulfill({ json: order && ['ASSIGNED', 'PICKED_UP'].includes(String(order.status)) ? [order] : [] }))
  await page.route('**/api/v1/go/driver/online', (route) => route.fulfill({ json: { id: 8, name: 'Test Driver', phone: '+911111111111', email: driver.email, vehicleType: 'BIKE', vehicleNumber: 'UP32AB1234', independent: true, online: true, rating: null, ratingCount: 0, trips: 0 } }))
  await page.route('**/api/v1/go/driver/jobs/*/accept', async (route) => {
    if (order) order = { ...order, status: 'ASSIGNED', driverName: 'Test Driver', driverPhone: '+911111111111', driverLat: 26.8467, driverLng: 80.9462 }
    await route.fulfill({ json: order })
  })
  await page.route('**/api/v1/go/driver/jobs/*/pickup', async (route) => {
    if (order) order = { ...order, status: 'PICKED_UP' }
    await route.fulfill({ json: order })
  })
  await page.route('**/api/v1/go/driver/jobs/*/deliver', async (route) => {
    if (order) order = { ...order, status: 'DELIVERED' }
    await route.fulfill({ json: order })
  })

  await page.goto('/driver')
  await expect(page.getByRole('button', { name: 'Accept request' })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Accept request' }).click()
  await page.getByRole('button', { name: 'Picked up the parcel' }).click()
  await page.getByLabel("Receiver's 6-digit code").fill('123456')
  await page.getByRole('button', { name: 'Deliver', exact: true }).click()
  await expect(page.getByText("You're online")).toBeVisible({ timeout: 15_000 })
  expect(order?.status).toBe('DELIVERED')
})
