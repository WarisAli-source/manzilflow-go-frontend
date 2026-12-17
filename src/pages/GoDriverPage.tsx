import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Avatar, BottomNavigation, BottomNavigationAction, Box, Button, Card, CardContent, Chip, Divider, Paper, Stack, Switch, Typography } from '@mui/material'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import { api } from '../api'
import type { AuthUser } from '../types'
import { goVehicleLabels, money, type AvailableJob, type DriverProfile, type GoEarnings, type GoOrder } from '../go'
import ActiveJob from './driver/ActiveJob'
import EarningsTab from './driver/EarningsTab'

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

  const online = profile?.online ?? false
  const activeJob = jobs[0]

  const loadAll = useCallback(async () => {
    try {
      const list = await api.raw<GoOrder[]>('GET', '/go/driver/jobs', undefined, token)
      jobsRef.current = list
      setJobs(list)
      if (list.length === 0 && onlineRef.current) setAvailable(await api.raw<AvailableJob[]>('GET', '/go/driver/available', undefined, token))
      else setAvailable([])
    } catch { /* keep last state */ }
  }, [token])

  const loadProfile = useCallback(async () => {
    try {
      const p = await api.raw<DriverProfile>('GET', '/go/driver/me', undefined, token)
      onlineRef.current = p.online
      setProfile(p)
    } catch { /* ignore */ }
  }, [token])

  const loadToday = useCallback(() => { api.raw<GoEarnings>('GET', '/go/driver/earnings', undefined, token).then(setToday).catch(() => undefined) }, [token])

  useEffect(() => {
    const first = window.setTimeout(() => { void loadProfile().then(() => loadAll()); loadToday() }, 0)
    const timer = window.setInterval(() => void loadAll(), 5000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [loadAll, loadProfile, loadToday])

  // Watch position while the page is open; share with active jobs and keep the online heartbeat fresh.
  useEffect(() => {
    if (!navigator.geolocation) return
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        coordsRef.current = { latitude: position.coords.latitude, longitude: position.coords.longitude }
        setSharing('')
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
    try {
      const p = await api.raw<DriverProfile>('POST', '/go/driver/online', { online: next, ...(coordsRef.current ?? {}) }, token)
      onlineRef.current = p.online
      setProfile(p)
      await loadAll()
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not change status') }
  }

  async function accept(job: AvailableJob) {
    setMessage(''); setBusy(true)
    try { await api.raw('POST', `/go/driver/jobs/${job.id}/accept`, {}, token) } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not accept') }
    await loadAll(); setBusy(false)
  }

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
                  <Switch checked={online} onChange={(_, v) => void toggleOnline(v)} color="default" />
                </Stack>
              </Paper>
              <Stack direction="row" spacing={1.5} sx={{ mb: 2 }}>
                <Stat label="Today" value={money(today?.today ?? 0)} />
                <Stat label="Trips" value={String(today?.trips ?? 0)} />
                <Stat label="Rating" value={profile?.rating ? `★ ${profile.rating.toFixed(1)}` : '–'} />
              </Stack>
              {sharing && <Alert severity="info" sx={{ mb: 2 }}>{sharing}</Alert>}
              {message && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setMessage('')}>{message}</Alert>}
              {online && available.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Looking for requests near you…</Typography>}
              {online && available.map((job) => <RequestCard key={job.id} job={job} busy={busy} onAccept={() => void accept(job)} />)}
            </>
          )}
          {activeJob && <ActiveJob key={activeJob.id} job={activeJob} token={token} onChange={() => { void loadAll(); loadToday() }} />}
        </Box>
      )}
      {tab === 1 && <Box sx={{ p: 2 }}><Typography variant="h5" sx={{ fontWeight: 800, mb: 2 }}>Earnings</Typography><EarningsTab token={token} /></Box>}
      {tab === 2 && (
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
            <Divider sx={{ my: 1.5 }} />
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography>Dark mode</Typography>
              <Switch checked={dark} onChange={onToggleMode} />
            </Stack>
          </Paper>
          <Button fullWidth color="error" variant="outlined" onClick={onSignOut}>Sign out</Button>
        </Box>
      )}

      <Paper elevation={8} sx={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 560, zIndex: 1300 }}>
        <BottomNavigation showLabels value={tab} onChange={(_, v: number) => setTab(v)}>
          <BottomNavigationAction label="Home" icon={<HomeRoundedIcon />} />
          <BottomNavigationAction label="Earnings" icon={<PaymentsRoundedIcon />} />
          <BottomNavigationAction label="Account" icon={<PersonRoundedIcon />} />
        </BottomNavigation>
      </Paper>
    </Box>
  )
}
