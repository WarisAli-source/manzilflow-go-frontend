import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Divider, Paper, Stack, TextField, Typography } from '@mui/material'
import { api } from '../api'
import { useGoEvents } from '../useGoEvents'

type ChatMessage = { id: number; senderType: 'CUSTOMER' | 'DRIVER'; senderName: string; message: string; createdAt: string }
type Props = { orderId: number; token: string; role: 'customer' | 'driver' }

export default function GoChatPanel({ orderId, token, role }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const base = role === 'customer' ? `/go/orders/${orderId}/messages` : `/go/driver/jobs/${orderId}/messages`
  const load = useCallback(async () => {
    try { setMessages(await api.raw<ChatMessage[]>('GET', base, undefined, token)); setError('') }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load chat') }
  }, [base, token])
  useGoEvents(token, () => { if (!document.hidden) void load() })
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 20000)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [load])
  async function send() {
    const message = draft.trim()
    if (!message || sending) return
    setSending(true); setError('')
    try { await api.raw('POST', base, { message }, token); setDraft(''); await load() }
    catch (e) { setError(e instanceof Error ? e.message : 'Message could not be sent') }
    finally { setSending(false) }
  }
  return (
    <Paper variant="outlined" sx={{ mt: 2, p: 2, borderRadius: 3 }}>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>Chat with {role === 'customer' ? 'your driver' : 'customer'}</Typography>
      <Stack spacing={1} sx={{ maxHeight: 220, overflowY: 'auto', mb: 1 }}>
        {messages.length === 0 && <Typography variant="body2" color="text.secondary">No messages yet. Send a message to coordinate this delivery.</Typography>}
        {messages.map((m) => <Box key={m.id} sx={{ alignSelf: m.senderType === role.toUpperCase() ? 'flex-end' : 'flex-start', maxWidth: '88%', px: 1.5, py: 1, borderRadius: 2, bgcolor: m.senderType === role.toUpperCase() ? 'primary.main' : 'action.hover', color: m.senderType === role.toUpperCase() ? 'primary.contrastText' : 'text.primary' }}>
          <Typography variant="caption" sx={{ opacity: 0.8 }}>{m.senderName} · {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Typography>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.message}</Typography>
        </Box>)}
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      <Divider sx={{ mb: 1 }} />
      <Stack direction="row" spacing={1}>
        <TextField fullWidth size="small" placeholder="Write a message…" value={draft} onChange={(e) => setDraft(e.target.value.slice(0, 1000))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
        <Button variant="contained" disabled={!draft.trim() || sending} onClick={() => void send()}>Send</Button>
      </Stack>
    </Paper>
  )
}
