import { useEffect, useRef, useState } from 'react'
import { Alert, CircularProgress, InputAdornment, List, ListItemButton, ListItemText, Paper, Stack, TextField } from '@mui/material'

import { searchPlaces, type PlaceResult } from '../places'

type Props = { label: string; value: string; onChange: (value: string) => void; onPick: (place: PlaceResult) => void; dotColor?: string; onFocus?: () => void }

const DEBOUNCE_MS = 500

/** Address box that suggests places while the user types (debounced, so the free OpenStreetMap service is not flooded). */
export default function AddressSearch({ label, value, onChange, onPick, dotColor, onFocus }: Props) {
  const [results, setResults] = useState<PlaceResult[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const latest = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function run(query: string) {
    const ticket = ++latest.current
    setBusy(true); setError('')
    searchPlaces(query)
      .then((found) => {
        if (ticket !== latest.current) return
        setResults(found)
        if (found.length === 0) setError('No match. Try a landmark or area, or tap the map.')
      })
      .catch((e) => { if (ticket === latest.current) setError(e instanceof Error ? e.message : 'Search failed') })
      .finally(() => { if (ticket === latest.current) setBusy(false) })
  }

  function typed(text: string) {
    onChange(text)
    window.clearTimeout(timer.current)
    latest.current += 1
    const query = text.trim()
    if (query.length < 3) { setResults([]); setError(''); setBusy(false); return }
    timer.current = window.setTimeout(() => run(query), DEBOUNCE_MS)
  }

  function pick(place: PlaceResult) {
    window.clearTimeout(timer.current)
    latest.current += 1
    setResults([]); setError(''); setBusy(false)
    onPick(place)
  }

  return (
    <Stack spacing={1}>
      <TextField
        fullWidth label={label} value={value} autoComplete="off"
        onChange={(e) => typed(e.target.value)} onFocus={onFocus}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); window.clearTimeout(timer.current); if (value.trim().length >= 3) run(value.trim()) } }}
        slotProps={{ input: {
          startAdornment: dotColor ? <InputAdornment position="start"><span style={{ width: 10, height: 10, borderRadius: '50%', background: dotColor, display: 'inline-block' }} /></InputAdornment> : undefined,
          endAdornment: busy ? <InputAdornment position="end"><CircularProgress size={18} /></InputAdornment> : undefined,
        } }}
      />
      {error && <Alert severity="info">{error}</Alert>}
      {results.length > 0 && (
        <Paper variant="outlined">
          <List dense disablePadding>
            {results.map((place) => (
              <ListItemButton key={`${place.lat},${place.lng}`} onClick={() => pick(place)}>
                <ListItemText primary={place.address} />
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}
    </Stack>
  )
}
