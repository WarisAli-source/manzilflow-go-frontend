import { useGoEvents } from '../useGoEvents'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Avatar, BottomNavigation, BottomNavigationAction, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Accordion, AccordionDetails, AccordionSummary, Divider, LinearProgress, MenuItem, Skeleton, Paper, Stack, Switch, TextField, Typography } from '@mui/material'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import { api, ApiError } from '../api'
import SoundToggle from '../components/SoundToggle'
import { audioReady, isSoundMuted, playSound, unlockAudio, type SoundKind } from '../sound'
import type { AuthUser } from '../types'
import { goVehicleLabels, money, type AvailableJob, type DriverProfile, type GoEarnings, type GoOrder } from '../go'
import ActiveJob from './driver/ActiveJob'
import EarningsTab from './driver/EarningsTab'
import TripsTab from './driver/TripsTab'

type Props = { user: AuthUser; dark: boolean; onToggleMode: () => void; onSignOut: () => void }
type Coords = { latitude: number; longitude: number }

function RequestCard({ job, busy, onAccept }: { job: AvailableJob; busy: boolean; onAccept: () => void }) {
  return (
    <Card variant="outlined" sx={{ mb: 1.5, borderRadius: 3 }}>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{money(job.youEarn)}</Typography>
          <Chip size="small" label={goVehicleLabels[job.vehicleType] ?? job.vehicleType} />
        </Stack>
        <Typography variant="caption" color="text.secondary">you earn · fare {money(job.fare)} cash · {job.distanceKm} km trip{job.pickupDistanceKm != null ? ` · ${Number(job.pickupDistanceKm).toFixed(1)} km to pickup` : ''}</Typography>
        <Typography sx={{ mt: 1 }} noWrap>● {job.pickupAddress}</Typography>
        <Typography sx={{ mb: 1 }} noWrap>▪ {job.dropAddress}</Typography>
        {job.itemDescription && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{job.itemDescription}</Typography>}
        <Button fullWidth variant="contained" size="large" disabled={busy} onClick={onAccept}>Accept request</Button>
      </CardContent>
    </Card>
  )
}

function alertNewRequest() {
  try { navigator.vibrate?.([200, 100, 200]) } catch { /* ignore */ }
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    osc.frequency.value = 880
    osc.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.25)
  } catch { /* sound blocked */ }
}

function Stat({ label, value }: { label: string; value: string }) {
  return <Box sx={{ flex: 1, p: 1.5, borderRadius: 3, bgcolor: 'action.hover', textAlign: 'center' }}><Typography sx={{ fontWeight: 800 }}>{value}</Typography><Typography variant="caption" color="text.secondary">{label}</Typography></Box>
}

export default function GoDriverPage({ user, dark, onToggleMode, onSignOut }: Props) {
  const token = user.accessToken
  const [tab, setTab] = useState(0)
  const [profile, setProfile] = useState<DriverProfile | null>(null)
  const [jobs, setJobs] = useState<GoOrder[]>([])
  const [available, setAvailable] = useState<AvailableJob[]>([])
  const [today, setToday] = useState<GoEarnings | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [sharing, setSharing] = useState(() => (typeof navigator !== 'undefined' && navigator.geolocation ? '' : 'This device cannot share location.'))
  const jobsRef = useRef<GoOrder[]>([])
  const coordsRef = useRef<Coords | null>(null)
  const onlineRef = useRef(false)
  const soundRef = useRef(true)
  const seenRef = useRef(0)
  const lastSentRef = useRef(0)
  const [loaded, setLoaded] = useState(false)
  const [goal, setGoal] = useState(() => { try { return Number(localStorage.getItem('manzilgo.goal')) || 1000 } catch { return 1000 } })
  const [sound, setSound] = useState(true)
  const [editVehicle, setEditVehicle] = useState(false)
  const [vType, setVType] = useState('BIKE')
  const [vNumber, setVNumber] = useState('')
  // Sound/popup bookkeeping: dismissed request popups stay in the bucket
  // without re-ringing; self-accepted/delivered jobs don't trigger the
  // "assigned to you" / "cancelled or reassigned" alerts.
  const selfAcceptedRef = useRef<Set<number>>(new Set())
  const selfDeliveredRef = useRef<Set<number>>(new Set())
  const firstLoadRef = useRef(true)
  const [dismissed, setDismissed] = useState<ReadonlySet<number>>(new Set())
  const [alertPopup, setAlertPopup] = useState<{ title: string; message: string; sound: SoundKind } | null>(null)
  const [, setAudioTick] = useState(0)

  const online = profile?.online ?? false
  const activeJob = jobs[0]

  const loadAll = useCallback(async () => {
    try {
      const list = await api.raw<GoOrder[]>('GET', '/go/driver/jobs', undefined, token)
      if (!firstLoadRef.current) {
        const before = jobsRef.current
        const assigned = list.find((job) => !before.some((b) => b.id === job.id) && !selfAcceptedRef.current.has(job.id))
        const removed = before.find((job) => !list.some((j) => j.id === job.id) && !selfDeliveredRef.current.has(job.id))
        if (assigned) {
          setAlertPopup({ title: 'New job assigned to you', message: `Order #${assigned.id}: ${assigned.pickupAddress} → ${assigned.dropAddress}. Head to pickup.`, sound: 'assigned' })
        } else if (removed) {
          setAlertPopup({ title: 'Job cancelled or reassigned', message: `Order #${removed.id} is no longer yours. You are back in the request bucket.`, sound: 'cancelled' })
        }
      }
      firstLoadRef.current = false
      jobsRef.current = list
      setJobs(list)
      if (list.length === 0 && onlineRef.current) {
        const open = await api.raw<AvailableJob[]>('GET', '/go/driver/available', undefined, token)
        if (open.length > seenRef.current && soundRef.current) alertNewRequest()
        seenRef.current = open.length
        setAvailable(open)
      }
      else setAvailable([])
    } catch { /* keep last state */ }
  }, [token])

  const loadProfile = useCallback(async () => {
    try {
      const p = await api.raw<DriverProfile>('GET', '/go/driver/me', undefined, token)
      onlineRef.current = p.online
      setProfile(p)
    } catch { /* ignore */ }
    setLoaded(true)
  }, [token])

  const loadToday = useCallback(() => { api.raw<GoEarnings>('GET', '/go/driver/earnings', undefined, token).then(setToday).catch(() => undefined) }, [token])

  useGoEvents(token, () => { if (!document.hidden) void loadAll() })

  useEffect(() => {
    const first = window.setTimeout(() => { void loadProfile().then(() => loadAll()); loadToday() }, 0)
    const timer = window.setInterval(() => { if (!document.hidden) void loadAll() }, 10000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [loadAll, loadProfile, loadToday])

  // Watch position while the page is open; share with active jobs and keep the online heartbeat fresh.
  useEffect(() => {
    if (!navigator.geolocation) return
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        coordsRef.current = { latitude: position.coords.latitude, longitude: position.coords.longitude }
        setSharing('')
        if (Date.now() - lastSentRef.current < 8000) return
        lastSentRef.current = Date.now()
        for (const job of jobsRef.current) {
          api.raw('POST', `/go/driver/jobs/${job.id}/location`, coordsRef.current, token).catch(() => undefined)
        }
      },
      () => setSharing('Allow location access to get nearby requests and let customers see you on the map.'),
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    const beat = window.setInterval(() => {
      if (onlineRef.current && jobsRef.current.length === 0) {
        api.raw('POST', '/go/driver/online', { online: true, ...(coordsRef.current ?? {}) }, token).catch(() => undefined)
      }
    }, 30000)
    return () => { navigator.geolocation.clearWatch(watch); window.clearInterval(beat) }
  }, [token])

  async function toggleOnline(next: boolean) {
    setMessage('')
    // The tap is a user gesture: unlock audio so request rings can play.
    await unlockAudio(); setAudioTick((v) => v + 1)
    try {
      const p = await api.raw<DriverProfile>('POST', '/go/driver/online', { online: next, ...(coordsRef.current ?? {}) }, token)
      onlineRef.current = p.online
      setProfile(p)
      playSound(next ? 'success' : 'statusChange')
      await loadAll()
    } catch (e) { playSound('error'); setMessage(e instanceof Error ? e.message : 'Could not change status') }
  }

  async function saveVehicle() {
    try {
      const p = await api.raw<DriverProfile>('PUT', '/go/driver/vehicle', { vehicleType: vType, vehicleNumber: vNumber }, token)
      setProfile(p); setEditVehicle(false); setMessage('')
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update vehicle') }
  }

  async function accept(job: AvailableJob) {
    setMessage(''); setBusy(true)
    await unlockAudio()
    try {
      await api.raw('POST', `/go/driver/jobs/${job.id}/accept`, {}, token)
      selfAcceptedRef.current.add(job.id)
      playSound('success')
    } catch (e) {
      playSound('error')
      if (e instanceof ApiError && e.status === 409) {
        // First-accept-wins: another driver took it; stop ringing for it.
        setDismissed((prev) => new Set(prev).add(job.id))
        setMessage('Another driver took that request.')
      } else {
        setMessage(e instanceof Error ? e.message : 'Could not accept')
      }
    }
    await loadAll(); setBusy(false)
  }

  function dismissRequest(job: AvailableJob) {
    setDismissed((prev) => new Set(prev).add(job.id))
  }

  // Ola/Uber-style popup: the first undismissed bucket request rings on any
  // driver tab until accepted/dismissed, and auto-closes when another
  // driver takes it (it leaves the available list on the next poll).
  const requestPopup = online && !activeJob
    ? available.find((job) => !dismissed.has(job.id)) ?? null
    : null
  const ringing = alertPopup?.sound ?? (requestPopup ? 'newRequest' : null)
  useEffect(() => {
    if (!ringing) return
    playSound(ringing)
    const repeat = window.setInterval(() => playSound(ringing), 3000)
    return () => window.clearInterval(repeat)
  }, [ringing, requestPopup?.id, alertPopup?.title])
  const soundBlocked = Boolean(ringing) && !isSoundMuted() && !audioReady()

  return (
    <Box sx={{ maxWidth: 560, mx: 'auto', minHeight: '100dvh', pb: 10 }}>
      {tab === 0 && (
        <Box sx={{ p: activeJob ? 0 : 2 }}>
          {!activeJob && (
            <>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 4, mb: 2, bgcolor: online ? 'success.main' : 'background.paper', color: online ? 'success.contrastText' : 'text.primary' }}>
                <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 800 }}>{online ? "You're online" : "You're offline"}</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85 }}>{online ? 'Nearby requests appear below.' : 'Go online to start receiving requests.'}</Typography>
                  </Box>
                  <Stack direction="row" sx={{ alignItems: 'center' }}>
                    <SoundToggle />
                    <Switch checked={online} onChange={(_, v) => void toggleOnline(v)} color="default" />
                  </Stack>
                </Stack>
              </Paper>
              <Stack direction="row" spacing={1.5} sx={{ mb: 2 }}>
                <Stat label="Today" value={money(today?.today ?? 0)} />
                <Stat label="Trips" value={String(today?.trips ?? 0)} />
                <Stat label="Rating" value={profile?.rating ? `★ ${profile.rating.toFixed(1)}` : '–'} />
              </Stack>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, mb: 2 }}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>Daily goal · {money(today?.today ?? 0)} of {money(goal)}</Typography>
                  <Button size="small" onClick={() => { const v = Number(window.prompt('Daily earning goal (₹)', String(goal))); if (v > 0) { setGoal(v); try { localStorage.setItem('manzilgo.goal', String(v)) } catch { /* ignore */ } } }}>Edit</Button>
                </Stack>
                <LinearProgress variant="determinate" value={Math.min(100, ((today?.today ?? 0) / goal) * 100)} sx={{ height: 8, borderRadius: 4 }} />
              </Paper>
              {sharing && <Alert severity="info" sx={{ mb: 2 }}>{sharing}</Alert>}
              {message && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setMessage('')}>{message}</Alert>}
              {!loaded && <Skeleton variant="rounded" height={120} sx={{ mb: 2 }} />}
              {loaded && online && available.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Looking for requests near you…</Typography>}
              {online && available.map((job) => <RequestCard key={job.id} job={job} busy={busy} onAccept={() => void accept(job)} />)}
            </>
          )}
          {activeJob && <ActiveJob key={activeJob.id} job={activeJob} token={token} onDelivered={(id) => selfDeliveredRef.current.add(id)} onChange={() => { void loadAll(); loadToday() }} />}
        </Box>
      )}
      {tab === 1 && <Box sx={{ p: 2 }}><Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>My trips</Typography><TripsTab token={token} /></Box>}
      {tab === 2 && <Box sx={{ p: 2 }}><Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>Earnings</Typography><EarningsTab token={token} /></Box>}
      {tab === 3 && (
        <Box sx={{ p: 2 }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 2 }}>
            <Avatar sx={{ width: 56, height: 56, bgcolor: 'primary.main' }}>{(profile?.name ?? user.firstName).charAt(0)}</Avatar>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>{profile?.name ?? `${user.firstName} ${user.lastName}`}</Typography>
              <Typography variant="body2" color="text.secondary">{profile?.phone}{profile?.email ? ` · ${profile.email}` : ''}</Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ mb: 2 }}>
            <Stat label="Rating" value={profile?.rating ? `★ ${profile.rating.toFixed(1)} (${profile.ratingCount})` : 'No ratings'} />
            <Stat label="Trips" value={String(profile?.trips ?? 0)} />
          </Stack>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, mb: 2 }}>
            <Typography variant="caption" color="text.secondary">VEHICLE</Typography>
            <Typography sx={{ fontWeight: 700 }}>{profile?.vehicleType ? (goVehicleLabels[profile.vehicleType] ?? profile.vehicleType) : 'Any vehicle'}{profile?.vehicleNumber ? ` · ${profile.vehicleNumber}` : ''}</Typography>
            <Button size="small" sx={{ mt: 0.5 }} onClick={() => { setVType(profile?.vehicleType ?? 'BIKE'); setVNumber(profile?.vehicleNumber ?? ''); setEditVehicle(true) }}>Change vehicle</Button>
            {editVehicle && (
              <Stack spacing={1.5} sx={{ mt: 1 }}>
                <TextField select size="small" label="Vehicle type" value={vType} onChange={(e) => setVType(e.target.value)}>
                  {Object.entries(goVehicleLabels).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                </TextField>
                <TextField size="small" label="Vehicle number" value={vNumber} onChange={(e) => setVNumber(e.target.value)} />
                <Stack direction="row" spacing={1}><Button variant="contained" onClick={() => void saveVehicle()}>Save</Button><Button onClick={() => setEditVehicle(false)}>Cancel</Button></Stack>
              </Stack>
            )}
            <Divider sx={{ my: 1.5 }} />
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography>New request alert (sound + vibrate)</Typography>
              <Switch checked={sound} onChange={(_, v) => { setSound(v); soundRef.current = v }} />
            </Stack>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography>Dark mode</Typography>
              <Switch checked={dark} onChange={onToggleMode} />
            </Stack>
            <Divider sx={{ my: 1.5 }} />
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Box><Typography>Notification sounds</Typography><Typography variant="body2" color="text.secondary">Ringing popup for new requests; mute also silences vibration</Typography></Box>
              <SoundToggle />
            </Stack>
          </Paper>
          {message && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setMessage('')}>{message}</Alert>}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, mb: 2 }}>
            <Typography variant="caption" color="text.secondary">HOW IT WORKS</Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>Go online on Home to see requests. The first driver to accept gets the job. Collect the fare in cash; the platform commission is shown under Earnings.</Typography>
            {[['How do I get paid?', 'Customers pay you cash. You keep the fare and pay the commission shown under Earnings (Commission due).'], ['What if I cannot complete a job?', 'Before pickup, tap "Can\'t do this job" and it goes back to other drivers. After pickup, call the customer.'], ['Why no requests?', 'Make sure you are online, location is allowed, and your vehicle type matches. Requests within about 15 km show up.']].map(([q, a]) => (
              <Accordion key={q} disableGutters elevation={0} sx={{ bgcolor: 'transparent', '&:before': { display: 'none' } }}><AccordionSummary><Typography variant="body2" sx={{ fontWeight: 700 }}>{q}</Typography></AccordionSummary><AccordionDetails><Typography variant="body2" color="text.secondary">{a}</Typography></AccordionDetails></Accordion>
            ))}
            <Typography variant="body2" sx={{ mt: 1 }}>Need help with an order? Contact ManzilFlow support through your onboarding email.</Typography>
          </Paper>
          <Button fullWidth color="error" variant="outlined" onClick={onSignOut}>Sign out</Button>
        </Box>
      )}

      <Dialog open={!!requestPopup && !alertPopup} fullWidth maxWidth="xs" aria-label="New delivery request">
        <DialogTitle sx={{ fontWeight: 800 }}>New delivery request</DialogTitle>
        <DialogContent>
          {requestPopup && (
            <>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="h4" sx={{ fontWeight: 800 }}>{money(requestPopup.youEarn)}</Typography>
                <Chip size="small" label={goVehicleLabels[requestPopup.vehicleType] ?? requestPopup.vehicleType} />
              </Stack>
              <Typography variant="caption" color="text.secondary">you earn · fare {money(requestPopup.fare)} cash · {requestPopup.distanceKm} km trip{requestPopup.pickupDistanceKm != null ? ` · ${Number(requestPopup.pickupDistanceKm).toFixed(1)} km to pickup` : ''}</Typography>
              <Typography sx={{ mt: 1 }}>● {requestPopup.pickupAddress}</Typography>
              <Typography sx={{ mb: 1 }}>▪ {requestPopup.dropAddress}</Typography>
              {requestPopup.itemDescription && <Typography variant="body2" color="text.secondary">{requestPopup.itemDescription}</Typography>}
              {message && <Alert severity="warning" sx={{ mt: 1.5 }}>{message}</Alert>}
              {soundBlocked && (
                <Button fullWidth variant="outlined" sx={{ mt: 1.5 }} onClick={() => void unlockAudio().then(() => { setAudioTick((v) => v + 1); playSound('newRequest') })}>
                  Enable sound
                </Button>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 0 }}>
          <Button disabled={busy} onClick={() => requestPopup && dismissRequest(requestPopup)}>Dismiss</Button>
          <Button variant="contained" size="large" disabled={busy} onClick={() => requestPopup && void accept(requestPopup)}>Accept request</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!alertPopup} fullWidth maxWidth="xs" aria-label="Job update">
        <DialogTitle sx={{ fontWeight: 800 }}>{alertPopup?.title}</DialogTitle>
        <DialogContent>
          <Typography>{alertPopup?.message}</Typography>
          {soundBlocked && (
            <Button fullWidth variant="outlined" sx={{ mt: 1.5 }} onClick={() => void unlockAudio().then(() => { setAudioTick((v) => v + 1); if (alertPopup) playSound(alertPopup.sound) })}>
              Enable sound
            </Button>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2, pt: 0 }}>
          <Button variant="contained" size="large" onClick={() => setAlertPopup(null)}>OK</Button>
        </DialogActions>
      </Dialog>

      <Paper elevation={8} sx={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 560, zIndex: 1300 }}>
        <BottomNavigation showLabels value={tab} onChange={(_, v: number) => setTab(v)}>
          <BottomNavigationAction label="Home" icon={<HomeRoundedIcon />} />
          <BottomNavigationAction label="Trips" icon={<HistoryRoundedIcon />} />
          <BottomNavigationAction label="Earnings" icon={<PaymentsRoundedIcon />} />
          <BottomNavigationAction label="Account" icon={<PersonRoundedIcon />} />
        </BottomNavigation>
      </Paper>
    </Box>
  )
}
