import { useEffect, useMemo, useState } from 'react'
import { Alert, Box, ButtonBase, Button, Chip, Divider, FormControlLabel, Paper, Stack, Switch, TextField, Typography } from '@mui/material'
import MyLocationRoundedIcon from '@mui/icons-material/MyLocationRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import WorkRoundedIcon from '@mui/icons-material/WorkRounded'
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded'
import { api } from '../../api'
import GoMap from '../../components/LazyGoMap'
import AddressSearch from '../../components/AddressSearch'
import { reversePlace, type PlaceResult } from '../../places'
import { money, type GoOrder, type GoQuoteLine } from '../../go'
import type { SavedPlace } from '../../savedPlaces'
import { etaMinutes, splitAddress, vehicleInfo } from './vehicles'

type Pin = { lat: number; lng: number } | null
type StopDraft = { address: string; latitude: number | null; longitude: number | null }
export type Prefill = { pickup: PlaceResult; drop: PlaceResult } | null
const itemChips = ['Documents', 'Parcel', 'Food', 'Groceries', 'Clothes', 'Other']

type Props = { token: string; orders: GoOrder[]; saved: SavedPlace[]; prefill: Prefill; hasLive: boolean; onBackToLive: () => void; onPlaced: () => void }

export default function HomeTab({ token, orders, saved, prefill, hasLive, onBackToLive, onPlaced }: Props) {
  const [pickup, setPickup] = useState<Pin>(prefill ? { lat: prefill.pickup.lat, lng: prefill.pickup.lng } : null)
  const [drop, setDrop] = useState<Pin>(prefill ? { lat: prefill.drop.lat, lng: prefill.drop.lng } : null)
  const [pickupText, setPickupText] = useState(prefill?.pickup.address ?? '')
  const [dropText, setDropText] = useState(prefill?.drop.address ?? '')
  const [stops, setStops] = useState<StopDraft[]>([])
  const [target, setTarget] = useState<'pickup' | 'drop'>(prefill ? 'drop' : 'pickup')
  const [quote, setQuote] = useState<GoQuoteLine[]>([])
  const [vehicle, setVehicle] = useState('')
  const [item, setItem] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [promo, setPromo] = useState('')
  const [when, setWhen] = useState('')
  const [scheduleOn, setScheduleOn] = useState(false)
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 20000)
    return () => window.clearInterval(timer)
  }, [])
  const [promoNote, setPromoNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locating, setLocating] = useState(false)

  const recents = useMemo(() => {
    const seen = new Set<string>()
    return orders.filter((o) => !seen.has(o.dropAddress) && !!seen.add(o.dropAddress)).slice(0, 4)
  }, [orders])
  const receivers = useMemo(() => {
    const seen = new Set<string>()
    return orders.filter((o) => !seen.has(o.receiverPhone) && !!seen.add(o.receiverPhone)).slice(0, 3)
  }, [orders])

  function locate(silent: boolean) {
    if (!navigator.geolocation) { setTarget('pickup'); if (!silent) setError('Your browser cannot share location. Search an address or tap the map.'); return }
    setLocating(true); setError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const pin = { lat: Number(position.coords.latitude.toFixed(6)), lng: Number(position.coords.longitude.toFixed(6)) }
        setPickup(pin); setPickupText(`Current location (${pin.lat}, ${pin.lng})`); setTarget('drop')
        void reversePlace(pin.lat, pin.lng).then((name) => { if (name) setPickupText(name) }).finally(() => setLocating(false))
      },
      () => { setLocating(false); setTarget('pickup'); if (!silent) setError('Could not read your location. Allow location access, search an address or tap the map.') },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  useEffect(() => {
    if (pickup) return
    const first = window.setTimeout(() => locate(true), 0)
    return () => window.clearTimeout(first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!pickup || !drop || stops.some((stop) => !stop.address.trim() || stop.latitude == null || stop.longitude == null)) return
    api.raw<GoQuoteLine[]>('POST', '/go/quote', { pickupLat: pickup.lat, pickupLng: pickup.lng, dropLat: drop.lat, dropLng: drop.lng, stops: stops.map((stop) => ({ address: stop.address, latitude: stop.latitude, longitude: stop.longitude })) }, token)
      .then((lines) => { const sorted = [...lines].sort((a, b) => a.fare - b.fare); setQuote(sorted); setVehicle((current) => (sorted.some((l) => l.vehicleType === current) ? current : sorted[0]?.vehicleType ?? '')) })
      .catch(() => setQuote([]))
  }, [pickup, drop, stops, token])

  function setPlace(kind: 'pickup' | 'drop', place: PlaceResult) {
    const pin = { lat: place.lat, lng: place.lng }
    if (kind === 'pickup') { setPickup(pin); setPickupText(place.address); setTarget('drop') } else { setDrop(pin); setDropText(place.address); setTarget('pickup') }
  }
  function choose(place: PlaceResult) { setPlace(!pickup ? 'pickup' : target === 'pickup' ? 'pickup' : 'drop', place) }

  function pickOnMap(lat: number, lng: number) {
    const kind = !pickup ? 'pickup' : !drop ? 'drop' : target
    const pin = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
    setPlace(kind, { address: 'Pinned location', ...pin })
    void reversePlace(pin.lat, pin.lng).then((name) => { if (name) (kind === 'pickup' ? setPickupText : setDropText)(name) })
  }

  function localInput(date: Date) {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  const minWhen = localInput(new Date(clock + 31 * 60000))
  const maxWhen = localInput(new Date(clock + 7 * 24 * 3600000 - 60000))
  const whenTooSoon = !!when && new Date(when).getTime() < clock + 30 * 60000
  const whenLabel = when ? new Date(when).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''

  async function book() {
    setError('')
    if (scheduleOn && !when) { setError('Choose a pickup date and time, or switch to Book now.'); return }
    if (when && new Date(when).getTime() < Date.now() + 30 * 60000) { setError('Pick a time at least 30 minutes from now, or clear it to book now.'); return }
    if (!pickup || !drop) { setError('Set pickup and drop first.'); return }
    if (stops.some((stop) => !stop.address.trim() || stop.latitude == null || stop.longitude == null)) { setError('Choose a location for each added stop or remove the empty stop.'); return }
    if (!receiverName.trim() || receiverPhone.replace(/\D/g, '').length < 10) { setError('Enter the receiver name and a valid 10 digit phone number.'); return }
    setBusy(true)
    try {
      await api.raw('POST', '/go/orders', {
        vehicleType: vehicle, pickupAddress: pickupText, pickupLat: pickup.lat, pickupLng: pickup.lng,
        dropAddress: dropText, dropLat: drop.lat, dropLng: drop.lng, stops: stops.map((stop) => ({ address: stop.address, latitude: stop.latitude, longitude: stop.longitude })), itemDescription: item || undefined, receiverName: receiverName.trim(), receiverPhone: receiverPhone.trim(), promoCode: promo.trim() || undefined, scheduledFor: when ? new Date(when).toISOString() : undefined,
      }, token)
      onPlaced()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not place the order') } finally { setBusy(false) }
  }

  const lines = pickup && drop && stops.every((stop) => stop.address.trim() && stop.latitude != null && stop.longitude != null) ? quote : []
  const chosen = lines.find((line) => line.vehicleType === vehicle)
  const savedIcon = (label: string) => (label === 'Home' ? <HomeRoundedIcon /> : label === 'Work' ? <WorkRoundedIcon /> : <HistoryRoundedIcon />)

  return (
    <Box>
      <Box sx={{ position: 'relative', isolation: 'isolate' }}>
        <GoMap pickup={pickup} drop={drop} stops={stops.filter((stop) => stop.latitude != null && stop.longitude != null).map((stop) => ({ lat: stop.latitude!, lng: stop.longitude! }))} onMapClick={pickOnMap} height="40dvh" />
        <Chip size="small" label={target === 'pickup' ? 'Tap map to set pickup' : 'Tap map to set drop'} sx={{ position: 'absolute', top: 10, left: 56, zIndex: 500, bgcolor: 'background.paper', boxShadow: 2 }} />
      </Box>

      <Paper elevation={6} sx={{ position: 'relative', zIndex: 1100, mt: -3, borderRadius: '24px 24px 0 0', p: 2.5, pb: 3 }}>
        {hasLive && <Button size="small" onClick={onBackToLive} sx={{ mb: 1 }}>← Back to my live delivery</Button>}
        <Typography variant="h5" sx={{ fontWeight: 800, mb: 1.5 }}>Send a parcel</Typography>

        <Stack spacing={1.25}>
          <AddressSearch label="Pickup from" dotColor="#1b8a3a" value={pickupText} onFocus={() => setTarget('pickup')}
            onChange={(text) => { setPickupText(text); if (!text) setPickup(null) }} onPick={(place) => setPlace('pickup', place)} />
          <AddressSearch label="Deliver to" dotColor="#d32f2f" value={dropText} onFocus={() => setTarget('drop')}
            onChange={(text) => { setDropText(text); if (!text) setDrop(null) }} onPick={(place) => setPlace('drop', place)} />
          {stops.map((stop, index) => <Stack key={index} direction="row" spacing={1} sx={{ alignItems: "center" }}><Box sx={{ flex: 1 }}><AddressSearch label={"Stop " + (index + 1)} dotColor="#ed8b00" value={stop.address} onChange={(address) => setStops((current) => current.map((item, i) => i === index ? { address, latitude: null, longitude: null } : item))} onPick={(place) => setStops((current) => current.map((item, i) => i === index ? { address: place.address, latitude: place.lat, longitude: place.lng } : item))} /></Box><Button color="error" size="small" onClick={() => setStops((current) => current.filter((_, i) => i !== index))}>Remove</Button></Stack>)}
          {stops.length < 5 && <Button size="small" onClick={() => setStops((current) => [...current, { address: "", latitude: null, longitude: null }])}>+ Add stop (up to 5)</Button>}
        </Stack>

        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
          <Chip icon={<MyLocationRoundedIcon />} clickable color="primary" variant="outlined" disabled={locating} label={locating ? 'Locating…' : 'Current location'} onClick={() => locate(false)} />
          {saved.map((place) => <Chip key={place.label} icon={savedIcon(place.label)} clickable variant="outlined" label={place.label} onClick={() => choose(place)} />)}
          {(pickup || drop) && <Chip clickable label="Reset" onClick={() => { setPickup(null); setDrop(null); setPickupText(''); setDropText(''); setStops([]); setQuote([]); setTarget('pickup') }} />}
        </Stack>

        {!drop && recents.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="overline" color="text.secondary">Recent places</Typography>
            {recents.map((order) => {
              const text = splitAddress(order.dropAddress)
              return (
                <ButtonBase key={order.id} onClick={() => choose({ address: order.dropAddress, lat: order.dropLat, lng: order.dropLng })} sx={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', py: 1, gap: 1.5, borderRadius: 1 }}>
                  <HistoryRoundedIcon color="action" />
                  <Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600 }}>{text.title}</Typography><Typography noWrap variant="body2" color="text.secondary">{text.sub}</Typography></Box>
                </ButtonBase>
              )
            })}
          </Box>
        )}

        {pickup && drop && (
          <Box sx={{ mt: 2.5 }}>
            <Divider sx={{ mb: 2 }} />
            <Typography sx={{ fontWeight: 700, mb: 1 }}>Choose a vehicle</Typography>
            {lines.length === 0 && <Typography color="text.secondary">Getting prices…</Typography>}
            {!when && lines.some((l) => l.surge > 1) && <Alert severity="warning" sx={{ mb: 1 }}>High demand right now: prices are up to {Math.round(((lines[0]?.surge ?? 1) - 1) * 100)}%. Schedule for later to avoid it.</Alert>}
            <Stack spacing={1}>
              {lines.map((line) => {
                const info = vehicleInfo[line.vehicleType]; const Icon = info?.Icon; const on = line.vehicleType === vehicle
                return (
                  <ButtonBase key={line.vehicleType} onClick={() => setVehicle(line.vehicleType)} sx={{ width: '100%', display: 'flex', justifyContent: 'flex-start', textAlign: 'left', gap: 2, p: 1.5, borderRadius: 2, border: 2, borderColor: on ? 'primary.main' : 'divider', bgcolor: on ? 'action.selected' : 'transparent' }}>
                    {Icon && <Icon sx={{ fontSize: 40 }} color={on ? 'primary' : 'action'} />}
                    <Box sx={{ flex: 1 }}>
                      <Typography sx={{ fontWeight: 700 }}>{info?.label ?? line.vehicleType}</Typography>
                      <Typography variant="body2" color="text.secondary">{info?.blurb} · ~{etaMinutes(line.vehicleType, line.distanceKm)} min</Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}><Typography sx={{ fontWeight: 800, fontSize: 18 }}>{money(line.fare)}</Typography><Typography variant="caption" color="text.secondary">{line.distanceKm} km</Typography></Box>
                  </ButtonBase>
                )
              })}
            </Stack>

            <Typography sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>What are you sending?</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {itemChips.map((chip) => <Chip key={chip} label={chip} clickable color={item === chip ? 'primary' : 'default'} variant={item === chip ? 'filled' : 'outlined'} onClick={() => setItem(item === chip ? '' : chip)} />)}
            </Stack>

            <Typography sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>Who is receiving it?</Typography>
            {receivers.length > 0 && (
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                {receivers.map((o) => <Chip key={o.receiverPhone} label={o.receiverName} clickable variant="outlined" onClick={() => { setReceiverName(o.receiverName); setReceiverPhone(o.receiverPhone) }} />)}
              </Stack>
            )}
            <Stack spacing={1.5}>
              <TextField label="Receiver name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
              <TextField label="Receiver phone" type="tel" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <FormControlLabel sx={{ m: 0, width: '100%', justifyContent: 'space-between' }} labelPlacement="start"
                  label={<Box><Typography sx={{ fontWeight: 600 }}>{scheduleOn ? 'Schedule for later' : 'Book now'}</Typography><Typography variant="caption" color="text.secondary">{scheduleOn ? 'Pick a time 30 minutes to 7 days ahead.' : 'A driver is found right away.'}</Typography></Box>}
                  control={<Switch checked={scheduleOn} onChange={(_, on) => { setScheduleOn(on); setWhen(on ? localInput(new Date(Date.now() + 60 * 60000)) : '') }} />} />
                {scheduleOn && (
                  <TextField fullWidth size="small" type="datetime-local" label="Pickup date and time" value={when} onChange={(e) => setWhen(e.target.value)} error={whenTooSoon || !when} sx={{ mt: 1.5 }}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minWhen, max: maxWhen } }}
                    helperText={whenTooSoon ? 'Choose a time at least 30 minutes from now.' : !when ? 'Choose a date and time.' : 'Surge pricing does not apply to scheduled bookings.'} />
                )}
              </Paper>
              <Stack direction="row" spacing={1}>
                <TextField fullWidth size="small" label="Promo code (optional)" value={promo} onChange={(e) => { setPromo(e.target.value.toUpperCase()); setPromoNote('') }}
                  helperText={promoNote} />
                <Button variant="outlined" disabled={!promo.trim()} onClick={() => {
                  api.raw<{ percentOff: number; maxDiscount: number }>('GET', `/go/promo/${encodeURIComponent(promo.trim())}`, undefined, token)
                    .then((p) => setPromoNote(`${p.percentOff}% off, up to ₹${p.maxDiscount}`)).catch((e) => setPromoNote(e instanceof Error ? e.message : 'Invalid code'))
                }}>Apply</Button>
              </Stack>
            </Stack>

            <Stack direction="row" spacing={1.5} sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', alignItems: 'center' }}>
              <PaymentsRoundedIcon color="success" />
              <Box><Typography sx={{ fontWeight: 600 }}>Cash</Typography><Typography variant="caption" color="text.secondary">Pay the driver on delivery. Final fare may vary slightly.</Typography></Box>
            </Stack>

            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            <Button fullWidth variant="contained" size="large" disabled={busy || !chosen} onClick={() => void book()} sx={{ mt: 2, py: 1.6, borderRadius: 3, fontSize: 17, fontWeight: 800 }}>
              {busy ? (when ? 'Scheduling…' : 'Booking…') : chosen ? `${when ? `Schedule for ${whenLabel}` : 'Book now'} · ${vehicleInfo[chosen.vehicleType]?.label ?? chosen.vehicleType} · ${money(chosen.fare)}` : 'Choose a vehicle'}
            </Button>
          </Box>
        )}
        {!(pickup && drop) && error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </Paper>
    </Box>
  )
}
