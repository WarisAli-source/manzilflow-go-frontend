import { useState } from 'react'
import { Avatar, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, Stack, Switch, Typography } from '@mui/material'
import HomeRoundedIcon from '@mui/icons-material/HomeRounded'
import WorkRoundedIcon from '@mui/icons-material/WorkRounded'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import AddressSearch from '../../components/AddressSearch'
import type { PlaceResult } from '../../places'
import { money, type GoOrder, type GoProfile } from '../../go'
import ProfileForm from './ProfileForm'
import { splitAddress } from './vehicles'
import SoundToggle from '../../components/SoundToggle'

type Props = { phone: string; orders: GoOrder[]; profile: GoProfile | null; token: string; onProfile: (profile: GoProfile) => void; onSavePlace: (place: { label: string; address: string; lat: number; lng: number }) => Promise<void>; onRemovePlace: (id: number) => Promise<void>; dark: boolean; onToggleMode: () => void; onSignOut: () => void }

export default function AccountTab({ phone, orders, profile, token, onProfile, onSavePlace, onRemovePlace, dark, onToggleMode, onSignOut }: Props) {
  const [editing, setEditing] = useState<'Home' | 'Work' | null>(null)
  const [text, setText] = useState('')
  const [editProfile, setEditProfile] = useState(false)
  const saved = profile?.places ?? []
  const delivered = orders.filter((o) => o.status === 'DELIVERED')
  const rated = orders.filter((o) => o.rating)
  const average = rated.length ? (rated.reduce((sum, o) => sum + (o.rating ?? 0), 0) / rated.length).toFixed(1) : '–'
  const stats = [['Deliveries', String(delivered.length)], ['Total spent', money(delivered.reduce((sum, o) => sum + o.fare, 0))], ['Orders placed', String(orders.length)], ['Avg rating given', average]]

  function setPlace(place: PlaceResult) {
    if (!editing) return
    void onSavePlace({ label: editing, ...place }).catch(() => undefined)
    setEditing(null); setText('')
  }

  return (
    <Box sx={{ p: 2.5 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 3 }}>
        <Avatar src={profile?.photoUrl ?? undefined} sx={{ width: 64, height: 64, bgcolor: 'primary.main', fontSize: 24 }}>{(profile?.fullName ?? phone).slice(0, 1).toUpperCase()}</Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}><Typography variant="h6" sx={{ fontWeight: 800 }}>{profile?.fullName ?? `+${phone.replace(/^\+/, '')}`}</Typography><Typography variant="body2" color="text.secondary" noWrap>+{phone.replace(/^\+/, '')}{profile?.email ? ` · ${profile.email}` : ''}</Typography></Box>
        {profile && <Button size="small" onClick={() => setEditProfile(true)}>Edit</Button>}
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5, mb: 3 }}>
        {stats.map(([label, value]) => <Box key={label} sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}><Typography variant="h5" sx={{ fontWeight: 800 }}>{value}</Typography><Typography variant="caption" color="text.secondary">{label}</Typography></Box>)}
      </Box>

      <Typography sx={{ fontWeight: 700, mb: 1 }}>Saved places</Typography>
      {(['Home', 'Work'] as const).map((label) => {
        const place = saved.find((s) => s.label === label)
        return (
          <Stack key={label} direction="row" spacing={1.5} sx={{ py: 1.25, alignItems: 'center' }}>
            {label === 'Home' ? <HomeRoundedIcon color="action" /> : <WorkRoundedIcon color="action" />}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }}>{label}</Typography>
              <Typography variant="body2" color="text.secondary" noWrap>{place ? splitAddress(place.address).title : 'Not set'}</Typography>
            </Box>
            <Button size="small" onClick={() => { setEditing(label); setText(place?.address ?? '') }}>{place ? 'Change' : 'Add'}</Button>
            {place && <IconButton size="small" aria-label={`Remove ${label}`} onClick={() => place && void onRemovePlace(place.id).catch(() => undefined)}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>}
          </Stack>
        )
      })}

      <Divider sx={{ my: 2 }} />
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}><Typography sx={{ fontWeight: 600 }}>Dark mode</Typography><Switch checked={dark} onChange={onToggleMode} /></Stack>
      <Divider sx={{ my: 2 }} />
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Box><Typography sx={{ fontWeight: 600 }}>Notification sounds</Typography><Typography variant="body2" color="text.secondary">Sounds for driver assigned, pickup and delivery</Typography></Box>
        <SoundToggle />
      </Stack>
      <Divider sx={{ my: 2 }} />
      <Button fullWidth color="error" variant="outlined" onClick={onSignOut}>Sign out</Button>

      <Dialog open={editProfile} onClose={() => setEditProfile(false)} fullWidth maxWidth="xs">
        {profile && <ProfileForm token={token} profile={profile} onCancel={() => setEditProfile(false)} onSaved={(p) => { onProfile(p); setEditProfile(false) }} />}
      </Dialog>

      <Dialog open={!!editing} onClose={() => setEditing(null)} fullWidth maxWidth="xs">
        <DialogTitle>Set {editing} address</DialogTitle>
        <DialogContent sx={{ pt: '8px !important' }}><AddressSearch label="Search an address" value={text} onChange={setText} onPick={setPlace} /></DialogContent>
        <DialogActions><Button onClick={() => setEditing(null)}>Close</Button></DialogActions>
      </Dialog>
    </Box>
  )
}
