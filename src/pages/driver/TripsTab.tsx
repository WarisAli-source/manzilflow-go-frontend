import { Box, Card, CardContent, Chip, Rating, Stack, Typography } from '@mui/material'
import { api } from '../../api'
import { goVehicleLabels, money, type GoEarnings } from '../../go'
import { formatDateTime } from '../../utils'
import { EmptyState, ErrorState, LoadingBlock, useAsync } from '../../ui'

export default function TripsTab({ token }: { token: string }) {
  const { data, error, reload } = useAsync(() => api.raw<GoEarnings>('GET', '/go/driver/earnings', undefined, token), [token])
  if (error && !data) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <LoadingBlock label="Loading trips…" />
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{data.trips} deliveries completed. Showing your latest {data.recent.length}.</Typography>
      {data.recent.length === 0 && <EmptyState title="No deliveries yet" hint="Go online on Home to get your first request." />}
      {data.recent.map((o) => (
        <Card key={o.id} variant="outlined" sx={{ mb: 1.5, borderRadius: 3 }}><CardContent>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 800 }}>{money(o.fare)} <Typography component="span" variant="body2" color="text.secondary">· #{o.id}</Typography></Typography>
            <Chip size="small" label={goVehicleLabels[o.vehicleType] ?? o.vehicleType} />
          </Stack>
          <Typography variant="caption" color="text.secondary">{formatDateTime(o.deliveredAt ?? o.createdAt)} · {o.distanceKm} km</Typography>
          <Typography variant="body2" noWrap sx={{ mt: 0.5 }}>● {o.pickupAddress}</Typography>
          <Typography variant="body2" noWrap>▪ {o.dropAddress}</Typography>
          <Stack direction="row" spacing={2} sx={{ mt: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2">Customer rated you: {o.rating ? `${o.rating}★` : '–'}</Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="body2">Rate customer</Typography>
              <Rating size="small" value={o.customerRating ?? null} readOnly={!!o.customerRating} onChange={(_, v) => { if (v) void api.raw('POST', `/go/driver/jobs/${o.id}/rate-customer`, { rating: v }, token).then(reload).catch(() => undefined) }} />
            </Stack>
          </Stack>
        </CardContent></Card>
      ))}
    </Box>
  )
}
