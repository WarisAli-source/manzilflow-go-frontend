import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, LinearProgress, MenuItem, Rating, Stack, TextField, Typography } from '@mui/material'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import MyLocationRoundedIcon from '@mui/icons-material/MyLocationRounded'
import { api } from '../api'
import GoMap from '../components/GoMap'
import AddressSearch from '../components/AddressSearch'
import { reversePlace } from '../places'
import { goStatusLabels, goVehicleLabels, money, type GoOrder, type GoQuoteLine } from '../go'
import { formatDateTime } from '../utils'

type Pin = { lat: number; lng: number } | null

function StatusBanner({ status, driverName }: { status: string; driverName?: string | null }) {
  const requested = status === 'REQUESTED'
  const text = requested ? 'Finding a driver near you…' : status === 'ASSIGNED' ? `${driverName ?? 'Your driver'} is heading to the pickup point` : 'Your parcel is on the way'
  const hint = requested ? 'This usually takes a few minutes. You can keep this screen open, we will update it as soon as a driver accepts.' : undefined
  return (
    <Box sx={{ mb: 2, p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Box sx={{ position: 'relative', width: 20, height: 20, flexShrink: 0, '&::before': requested ? { content: '""', position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: 'primary.main', animation: 'goPulse 1.4s ease-out infinite' } : undefined, '@keyframes goPulse': { '0%': { transform: 'scale(1)', opacity: 0.7 }, '100%': { transform: 'scale(2.6)', opacity: 0 } } }}>
          <Box sx={{ position: 'absolute', inset: 4, borderRadius: '50%', bgcolor: requested ? 'primary.main' : 'success.main' }} />
        </Box>
        <Box><Typography sx={{ fontWeight: 700 }}>{text}</Typography>{hint && <Typography variant="body2" color="text.secondary">{hint}</Typography>}</Box>
      </Stack>
      {requested && <LinearProgress sx={{ mt: 1.5, borderRadius: 1 }} />}
    </Box>
  )
}

function OrderDetail({ order, token, onChange }: { order: GoOrder; token: string; onChange: () => void }) {
  const [error, setError] = useState('')
  const active = order.status === 'REQUESTED' || order.status === 'ASSIGNED' || order.status === 'PICKED_UP'
  const driverPin = order.driverLat != null && order.driverLng != null ? { lat: order.driverLat, lng: order.driverLng } : null

  async function act(path: string, body?: unknown) {
    setError('')
    try { await api.raw('POST', path, body ?? {}, token); onChange() } catch (e) { setError(e instanceof Error ? e.message : 'Action failed') }
  }

  return (
    <Card variant="outlined" sx={{ mb: 2 }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6">Order #{order.id} · {goVehicleLabels[order.vehicleType] ?? order.vehicleType}</Typography>
          <Chip color={order.status === 'DELIVERED' ? 'success' : order.status === 'CANCELLED' ? 'default' : 'primary'} label={goStatusLabels[order.status]} />
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {active && <StatusBanner status={order.status} driverName={order.driverName} />}
        <Typography variant="body2">From: {order.pickupAddress}</Typography>
        <Typography variant="body2">To: {order.dropAddress} ({order.receiverName}, {order.receiverPhone})</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{order.distanceKm} km · {money(order.fare)} · pay {order.paymentMode.toLowerCase()} to the driver · {formatDateTime(order.createdAt)}</Typography>
        {active && (
          <>
            <GoMap pickup={{ lat: order.pickupLat, lng: order.pickupLng }} drop={{ lat: order.dropLat, lng: order.dropLng }} driver={order.status === 'DELIVERED' ? null : driverPin} height={260} />
            {order.driverName && <Typography sx={{ mt: 1 }}>Driver: <b>{order.driverName}</b> · {order.driverPhone}{driverPin ? '' : ' (location not shared yet)'}</Typography>}
            {order.deliveryCode && <Alert severity="info" sx={{ mt: 1 }}>Delivery code <b style={{ fontSize: 20, letterSpacing: 4 }}>{order.deliveryCode}</b>. Give it to the driver only when your parcel is handed over.</Alert>}
          </>
        )}
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center' }}>
          {(order.status === 'REQUESTED' || order.status === 'ASSIGNED') && <Button color="error" onClick={() => void act(`/go/orders/${order.id}/cancel`)}>Cancel order</Button>}
          {order.status === 'DELIVERED' && (order.rating
            ? <Typography variant="body2">You rated {order.rating}/5</Typography>
            : <><Typography variant="body2">Rate the driver</Typography><Rating onChange={(_, value) => value && void act(`/go/orders/${order.id}/rating`, { rating: value })} /></>)}
          {order.status === 'CANCELLED' && <Typography variant="body2" color="text.secondary">{order.cancelReason}</Typography>}
        </Stack>
      </CardContent>
    </Card>
  )
}

export default function GoCustomerPage({ token, onBack, backLabel = 'Back to my deliveries' }: { token: string; onBack: () => void; backLabel?: string }) {
  const [orders, setOrders] = useState<GoOrder[]>([])
  const [pickup, setPickup] = useState<Pin>(null)
  const [drop, setDrop] = useState<Pin>(null)
  const [pickupAddress, setPickupAddress] = useState('')
  const [dropAddress, setDropAddress] = useState('')
  const [quote, setQuote] = useState<GoQuoteLine[]>([])
  const [vehicle, setVehicle] = useState('')
  const [item, setItem] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locating, setLocating] = useState(false)
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    try { setOrders(await api.raw<GoOrder[]>('GET', '/go/orders', undefined, token)) } catch { /* keep the last list */ }
  }, [token])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => void load(), 5000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [load])

  useEffect(() => {
    if (!pickup || !drop) return
    api.raw<GoQuoteLine[]>('POST', '/go/quote', { pickupLat: pickup.lat, pickupLng: pickup.lng, dropLat: drop.lat, dropLng: drop.lng }, token)
      .then((lines) => { setQuote(lines); setVehicle((current) => current || lines[0]?.vehicleType || '') })
      .catch(() => setQuote([]))
  }, [pickup, drop, token])

  function pickOnMap(lat: number, lng: number) {
    const pin = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
    if (!pickup) {
      setPickup(pin)
      if (!pickupAddress.trim()) void reversePlace(pin.lat, pin.lng).then((name) => name && setPickupAddress((current) => current || name))
    } else if (!drop) {
      setDrop(pin)
      if (!dropAddress.trim()) void reversePlace(pin.lat, pin.lng).then((name) => name && setDropAddress((current) => current || name))
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) { setError('Your browser cannot share location. Search an address or tap the map.'); return }
    setLocating(true); setError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const pin = { lat: Number(position.coords.latitude.toFixed(6)), lng: Number(position.coords.longitude.toFixed(6)) }
        setPickup(pin)
        setPickupAddress(`Current location (${pin.lat}, ${pin.lng})`)
        void reversePlace(pin.lat, pin.lng).then((name) => { if (name) setPickupAddress(name) }).finally(() => setLocating(false))
      },
      () => { setLocating(false); setError('Could not read your location. Allow location access, search an address, or tap the map.') },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  async function place() {
    setError('')
    if (!pickup || !drop) { setError('Tap the map to set pickup, then drop.'); return }
    if (!pickupAddress.trim() || !dropAddress.trim() || !receiverName.trim() || !receiverPhone.trim()) { setError('Fill the addresses and receiver details.'); return }
    setBusy(true)
    try {
      await api.raw('POST', '/go/orders', {
        vehicleType: vehicle, pickupAddress, pickupLat: pickup.lat, pickupLng: pickup.lng,
        dropAddress, dropLat: drop.lat, dropLng: drop.lng, itemDescription: item || undefined, receiverName, receiverPhone,
      }, token)
      setPickup(null); setDrop(null); setQuote([]); setVehicle(''); setItem(''); setPickupAddress(''); setDropAddress('')
      setShowForm(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not place the order')
    } finally { setBusy(false) }
  }

  const activeOrders = orders.filter((o) => o.status === 'REQUESTED' || o.status === 'ASSIGNED' || o.status === 'PICKED_UP')
  const pastOrders = orders.filter((o) => !activeOrders.includes(o))
  const tracking = activeOrders.length > 0 && !showForm
  const lines = pickup && drop ? quote : []
  const chosen = lines.find((line) => line.vehicleType === vehicle)

  return (
    <Box sx={{ maxWidth: 760, mx: 'auto', p: 2 }}>
      <Button startIcon={<ArrowBackRoundedIcon />} onClick={onBack} sx={{ mb: 1 }}>{backLabel}</Button>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>ManzilFlow Go</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>Send something across town today. Pick the two points on the map, choose a vehicle and book.</Typography>

      {tracking && (
        <>
          <Typography variant="h6" sx={{ mb: 1 }}>Your delivery</Typography>
          {activeOrders.map((order) => <OrderDetail key={order.id} order={order} token={token} onChange={() => void load()} />)}
          <Button variant="outlined" onClick={() => setShowForm(true)} sx={{ mb: 3 }}>Book another delivery</Button>
        </>
      )}
      {!tracking && <>
      {activeOrders.length > 0 && <Button onClick={() => setShowForm(false)} sx={{ mb: 1 }}>Back to my live delivery</Button>}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{!pickup ? '1. Tap the map to set the pickup point' : !drop ? '2. Tap the map to set the drop point' : 'Pickup and drop set'}</Typography>
          <Box sx={{ my: 1 }}><GoMap pickup={pickup} drop={drop} onMapClick={pickOnMap} /></Box>
          <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
            <Button size="small" startIcon={<MyLocationRoundedIcon />} disabled={locating} onClick={useMyLocation}>{locating ? 'Finding your location…' : 'Use my location as pickup'}</Button>
            <Button size="small" onClick={() => { setPickup(null); setDrop(null); setQuote([]) }}>Reset pins</Button>
          </Stack>
          <Stack spacing={2}>
            <AddressSearch label="Pickup address (type and search, or tap the map)" value={pickupAddress} onChange={setPickupAddress} onPick={(place) => { setPickup({ lat: place.lat, lng: place.lng }); setPickupAddress(place.address) }} />
            <AddressSearch label="Drop address (type and search, or tap the map)" value={dropAddress} onChange={setDropAddress} onPick={(place) => { setDrop({ lat: place.lat, lng: place.lng }); setDropAddress(place.address) }} />
            {lines.length > 0 && (
              <TextField select label="Vehicle" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
                {lines.map((line) => <MenuItem key={line.vehicleType} value={line.vehicleType}>{goVehicleLabels[line.vehicleType] ?? line.vehicleType} · {money(line.fare)}</MenuItem>)}
              </TextField>
            )}
            <TextField label="What are you sending? (optional)" value={item} onChange={(e) => setItem(e.target.value)} />
            <TextField label="Receiver name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
            <TextField label="Receiver phone" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
            {error && <Alert severity="error">{error}</Alert>}
            <Button variant="contained" size="large" disabled={busy || !chosen} onClick={() => void place()}>
              {chosen ? `Book ${goVehicleLabels[chosen.vehicleType] ?? chosen.vehicleType} · ${money(chosen.fare)} (${chosen.distanceKm} km)` : 'Set pickup and drop to see the price'}
            </Button>
            <Typography variant="caption" color="text.secondary">Payment is cash to the driver. Price is an estimate from straight-line distance.</Typography>
          </Stack>
        </CardContent>
      </Card>
      </>}
      {pastOrders.length > 0 && <Typography variant="h6" sx={{ mb: 1 }}>{tracking ? 'Earlier orders' : 'Your Go orders'}</Typography>}
      {orders.length === 0 && !tracking && <Typography color="text.secondary">No orders yet.</Typography>}
      {pastOrders.map((order) => <OrderDetail key={order.id} order={order} token={token} onChange={() => void load()} />)}
    </Box>
  )
}
