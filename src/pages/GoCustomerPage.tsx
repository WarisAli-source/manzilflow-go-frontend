import { useGoEvents } from '../useGoEvents'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Box, BottomNavigation, BottomNavigationAction, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Rating, Snackbar, Stack, Typography } from '@mui/material'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import { api } from '../api'
import type { GoOrder, GoProfile } from '../go'
import ProfileForm from './go/ProfileForm'
import HomeTab, { type Prefill } from './go/HomeTab'
import TrackingView from './go/TrackingView'
import ActivityTab from './go/ActivityTab'
import AccountTab from './go/AccountTab'
import { distanceKm, NEAR_DROP_KM } from '../geo'
import { audioReady, isSoundMuted, playSound, unlockAudio, type SoundKind } from '../sound'

type Props = { token: string; phone: string; dark: boolean; onToggleMode: () => void; onSignOut: () => void }
const live = (o: GoOrder) => o.status === 'REQUESTED' || o.status === 'ASSIGNED' || o.status === 'PICKED_UP'

export default function GoCustomerPage({ token, phone, dark, onToggleMode, onSignOut }: Props) {
  const [orders, setOrders] = useState<GoOrder[]>([])
  const [tab, setTab] = useState(0)
  const [booking, setBooking] = useState(false)
  const [prefill, setPrefill] = useState<Prefill>(null)
  const [homeKey, setHomeKey] = useState(0)
  const [profile, setProfile] = useState<GoProfile | null>(null)
  const [ratePrompt, setRatePrompt] = useState<number | null>(null)
  const [tipped, setTipped] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [soundLocked, setSoundLocked] = useState(false)
  const nearAlerted = useRef<Set<number>>(new Set())
  const previous = useRef<GoOrder[]>([])

  const load = useCallback(async () => {
    try {
      const list = (await api.raw<GoOrder[]>('GET', '/go/orders', undefined, token)).slice().sort((a, b) => b.id - a.id)
      // Status-change sounds + toast, diffed against the previous poll
      // (skipped on first load so opening the app stays silent).
      if (previous.current.length > 0) {
        for (const order of list) {
          const before = previous.current.find((o) => o.id === order.id)
          if (!before || before.status === order.status) continue
          const alerts: Partial<Record<GoOrder['status'], { sound: SoundKind; text: string }>> = {
            ASSIGNED: { sound: 'assigned', text: `${order.driverName ?? 'A driver'} accepted your order #${order.id} and is heading to pickup.` },
            PICKED_UP: { sound: 'pickup', text: `Order #${order.id} picked up — your parcel is on the way.` },
            DELIVERED: { sound: 'delivered', text: `Order #${order.id} delivered.` },
            CANCELLED: { sound: 'cancelled', text: `Order #${order.id} was cancelled.` },
          }
          const alert = alerts[order.status]
          if (alert) { playSound(alert.sound); setNotice(alert.text) }
        }
      }
      // Heads-up once per order when the driver is within 2 km of the drop.
      for (const order of list) {
        if (order.status !== 'PICKED_UP' || order.driverLat == null || order.driverLng == null || nearAlerted.current.has(order.id)) continue
        if (distanceKm(order.driverLat, order.driverLng, order.dropLat, order.dropLng) <= NEAR_DROP_KM) {
          nearAlerted.current.add(order.id)
          playSound('nearby')
          setNotice(`Your parcel for order #${order.id} is almost there. Keep the delivery code ready.`)
        }
      }
      const justDelivered = list.find((o) => o.status === 'DELIVERED' && !o.rating && previous.current.some((p) => p.id === o.id && live(p)))
      if (justDelivered) setRatePrompt(justDelivered.id)
      previous.current = list
      setOrders(list)
    } catch { /* keep the last list */ }
  }, [token])

  const loadProfile = useCallback(async () => {
    try { setProfile(await api.raw<GoProfile>('GET', '/go/me', undefined, token)) } catch { /* retried on next open */ }
  }, [token])
  useEffect(() => { const t = window.setTimeout(() => void loadProfile(), 0); return () => window.clearTimeout(t) }, [loadProfile])

  const liveOrders = useMemo(() => orders.filter(live), [orders])
  const hasLive = liveOrders.length > 0
  useEffect(() => {
    if (!hasLive) return
    // Browsers keep sound blocked until the page has had a tap; tell the customer so they do not miss alerts.
    const check = () => setSoundLocked(!isSoundMuted() && !audioReady())
    const first = window.setTimeout(check, 0)
    const timer = window.setInterval(check, 3000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [hasLive])

  useGoEvents(token, () => { if (!document.hidden) void load() })

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, hasLive ? 4000 : 30000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [load, hasLive])

  async function savePlace(place: { label: string; address: string; lat: number; lng: number }) {
    setProfile(await api.raw<GoProfile>('PUT', '/go/me/places', place, token))
  }
  async function removePlace(id: number) {
    setProfile(await api.raw<GoProfile>('DELETE', `/go/me/places/${id}`, undefined, token))
  }
  function rebook(order: GoOrder) {
    setPrefill({ pickup: { address: order.pickupAddress, lat: order.pickupLat, lng: order.pickupLng }, drop: { address: order.dropAddress, lat: order.dropLat, lng: order.dropLng } })
    setHomeKey((k) => k + 1); setBooking(true); setTab(0)
  }
  async function rate(id: number, value: number) {
    try { await api.raw('POST', `/go/orders/${id}/rating`, { rating: value }, token) } catch { /* ignore */ }
    void load()
  }

  const tracking = hasLive && !booking
  if (profile && !profile.complete) return <Box sx={{ maxWidth: 560, mx: 'auto' }}><ProfileForm token={token} profile={profile} onSaved={setProfile} /></Box>
  const ratingOrder = orders.find((o) => o.id === ratePrompt)

  return (
    <Box sx={{ maxWidth: 560, mx: 'auto', minHeight: '100dvh', pb: 10, position: 'relative' }}>
      {tab === 0 && (tracking
        ? <TrackingView orders={liveOrders} token={token} onChange={() => void load()} onBookAnother={() => { setPrefill(null); setHomeKey((k) => k + 1); setBooking(true) }} />
        : <HomeTab key={homeKey} token={token} orders={orders} saved={profile?.places ?? []} prefill={prefill} hasLive={hasLive} onBackToLive={() => setBooking(false)} onPlaced={() => { playSound('success'); setBooking(false); setPrefill(null); void load() }} />)}
      {tab === 1 && <ActivityTab orders={orders} token={token} onChange={() => void load()} onTrack={() => { setBooking(false); setTab(0) }} onRebook={rebook} />}
      {tab === 2 && <AccountTab phone={phone} orders={orders} profile={profile} token={token} onProfile={setProfile} onSavePlace={savePlace} onRemovePlace={removePlace} dark={dark} onToggleMode={onToggleMode} onSignOut={onSignOut} />}

      <Paper elevation={8} sx={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 560, zIndex: 1300 }}>
        {hasLive && tab !== 0 && (
          <Stack direction="row" sx={{ px: 2, py: 1, bgcolor: 'primary.main', color: 'primary.contrastText', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{liveOrders[0]!.status === 'REQUESTED' ? 'Finding a driver…' : liveOrders[0]!.status === 'ASSIGNED' ? 'Driver is on the way' : 'Parcel is on the way'}</Typography>
            <Button size="small" color="inherit" onClick={() => { setBooking(false); setTab(0) }}>Track</Button>
          </Stack>
        )}
        <BottomNavigation showLabels value={tab} onChange={(_, value: number) => setTab(value)}>
          <BottomNavigationAction label="Home" icon={<HomeRoundedIcon />} />
          <BottomNavigationAction label="Activity" icon={<ReceiptLongRoundedIcon />} />
          <BottomNavigationAction label="Account" icon={<PersonRoundedIcon />} />
        </BottomNavigation>
      </Paper>

      {hasLive && soundLocked && (
        <Alert severity="warning" sx={{ position: 'fixed', top: 8, left: 8, right: 8, zIndex: 1400, maxWidth: 560, mx: 'auto' }}
          action={<Button color="inherit" size="small" onClick={() => { void unlockAudio().then((ok) => { if (ok) { playSound('success'); setSoundLocked(false) } }) }}>Turn on</Button>}>
          Sound is off in this browser, so you will not hear alerts. Tap Turn on.
        </Alert>
      )}
      <Snackbar open={!!notice} autoHideDuration={6000} onClose={() => setNotice('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ mb: 9 }}>
        <Alert severity="info" variant="filled" onClose={() => setNotice('')} sx={{ width: '100%' }}>{notice}</Alert>
      </Snackbar>

      <Dialog open={!!ratingOrder} onClose={() => setRatePrompt(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delivered! How was it?</DialogTitle>
        <DialogContent sx={{ textAlign: 'center' }}>
          <Typography color="text.secondary" sx={{ mb: 1 }}>Rate {ratingOrder?.driverName ?? 'your driver'} for order #{ratingOrder?.id}</Typography>
          <Rating size="large" value={ratingOrder?.rating ?? null} readOnly={!!ratingOrder?.rating} onChange={(_, value) => ratingOrder && value && void rate(ratingOrder.id, value)} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2, mb: 1 }}>Add a tip for your driver</Typography>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'center' }}>
            {[10, 20, 50].map((amount) => (
              <Button key={amount} size="small" variant={tipped === amount ? 'contained' : 'outlined'} disabled={tipped !== null}
                onClick={() => { if (ratingOrder) void api.raw('POST', `/go/orders/${ratingOrder.id}/tip`, { amount }, token).then(() => setTipped(amount)).catch(() => undefined) }}>₹{amount}</Button>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => { setRatePrompt(null); setTipped(null) }}>{ratingOrder?.rating ? 'Done' : 'Maybe later'}</Button></DialogActions>
      </Dialog>
    </Box>
  )
}
