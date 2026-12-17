import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { AppBar, Box, Button, CssBaseline, IconButton, Toolbar, Tooltip, Typography } from '@mui/material'
import { ThemeProvider, createTheme, type PaletteMode } from '@mui/material/styles'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import { api, setUnauthorizedHandler } from './api'
import type { AuthUser, CustomerAuthUser } from './types'
import CustomerAuthScreen from './components/CustomerAuthScreen'
import DriverLogin from './components/DriverLogin'
import ForcePasswordDialog from './components/ForcePasswordDialog'
import DriverApply from './components/DriverApply'
import RoleSwitch from './components/RoleSwitch'
import './App.css'

const GoCustomerPage = lazy(() => import('./pages/GoCustomerPage'))
const GoDriverPage = lazy(() => import('./pages/GoDriverPage'))

const CUSTOMER_KEY = 'manzilgo.customer'
const DRIVER_KEY = 'manzilgo.driver'

function read<T>(key: string): T | null {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null } catch { return null }
}
function write(key: string, value: unknown) {
  try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key) } catch { /* ignore */ }
}

function createAppTheme(mode: PaletteMode) {
  const dark = mode === 'dark'
  return createTheme({
    palette: {
      mode,
      primary: { main: '#5878ec', dark: '#4566d8', light: '#dce5ff' },
      secondary: { main: '#9b8cff' },
      success: { main: '#42b994' },
      warning: { main: '#e4aa54' },
      error: { main: '#ed737b' },
      background: { default: dark ? '#101522' : '#f5f7fb', paper: dark ? '#171f2e' : '#ffffff' },
      text: { primary: dark ? '#edf2fb' : '#1d2939', secondary: dark ? '#a4b0c3' : '#687586' },
      divider: dark ? '#2b3548' : '#e9edf3',
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif',
      h1: { fontWeight: 750, letterSpacing: '-0.045em' },
      h2: { fontWeight: 750, letterSpacing: '-0.045em' },
      h3: { fontWeight: 740, letterSpacing: '-0.04em' },
      h4: { fontWeight: 740, letterSpacing: '-0.035em' },
      h5: { fontWeight: 700, letterSpacing: '-0.025em' },
      h6: { fontWeight: 700, letterSpacing: '-0.015em' },
      button: { textTransform: 'none', fontWeight: 650 },
    },
    components: {
      MuiButton: { styleOverrides: { root: { borderRadius: 9, paddingInline: 16, minHeight: 40 } } },
      MuiTextField: { defaultProps: { size: 'medium' } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 9, backgroundColor: dark ? '#171f2e' : '#fff' } } },
      MuiCard: { styleOverrides: { root: { border: `1px solid ${dark ? '#2b3548' : '#e9edf3'}`, boxShadow: dark ? '0 2px 10px rgba(0, 0, 0, .12)' : '0 2px 8px rgba(27, 44, 75, 0.035)' } } },
      MuiTableCell: { styleOverrides: { head: { color: dark ? '#a2aec1' : '#7a8698', fontWeight: 650, fontSize: '0.72rem', letterSpacing: '0.045em', textTransform: 'uppercase', whiteSpace: 'nowrap' }, root: { borderColor: dark ? '#2b3548' : '#edf0f5' } } },
    },
  })
}

export default function App() {
  const [mode, setMode] = useState<PaletteMode>(() => { try { return localStorage.getItem('manzilgo.colorMode') === 'dark' ? 'dark' : 'light' } catch { return 'light' } })
  const [customer, setCustomer] = useState<CustomerAuthUser | null>(() => read<CustomerAuthUser>(CUSTOMER_KEY))
  const [driver, setDriver] = useState<AuthUser | null>(() => read<AuthUser>(DRIVER_KEY))
  const [asDriver, setAsDriver] = useState(() => window.location.pathname.startsWith('/driver'))
  const [applying, setApplying] = useState(false)
  const [notice, setNotice] = useState('')
  const theme = useMemo(() => createAppTheme(mode), [mode])

  useEffect(() => { document.documentElement.dataset.theme = mode }, [mode])
  useEffect(() => {
    setUnauthorizedHandler(() => {
      write(CUSTOMER_KEY, null); write(DRIVER_KEY, null); setCustomer(null); setDriver(null)
      setNotice('Your session expired. Please sign in again.')
    })
  }, [])

  function toggleMode() {
    const next = mode === 'light' ? 'dark' : 'light'
    setMode(next)
    try { localStorage.setItem('manzilgo.colorMode', next) } catch { /* ignore */ }
  }
  function openDriver(value: boolean) {
    setAsDriver(value)
    window.history.replaceState({}, '', value ? '/driver' : '/')
  }
  async function driverSignOut() {
    if (driver) await api.logout(driver.accessToken).catch(() => undefined)
    write(DRIVER_KEY, null); setDriver(null)
  }

  let content
  if (customer) {
    content = (
      <Suspense fallback={<Box sx={{ p: 4 }}>Opening ManzilFlow Go…</Box>}>
        <GoCustomerPage token={customer.accessToken} phone={customer.phoneNumber} dark={mode === 'dark'} onToggleMode={toggleMode} onSignOut={() => { write(CUSTOMER_KEY, null); setCustomer(null) }} />
      </Suspense>
    )
  } else if (driver) {
    content = (
      <>
        <AppBar position="static" color="default" elevation={0}>
          <Toolbar sx={{ gap: 1 }}>
            <LocalShippingRoundedIcon />
            <Typography sx={{ fontWeight: 800, flex: 1 }}>ManzilFlow Go · Driver</Typography>
            <Typography variant="body2" color="text.secondary">{driver.firstName} {driver.lastName}</Typography>
            <Button size="small" onClick={() => void driverSignOut()}>Sign out</Button>
          </Toolbar>
        </AppBar>
        {driver.mustChangePassword && (
          <ForcePasswordDialog token={driver.accessToken} onDone={() => { const updated = { ...driver, mustChangePassword: false }; write(DRIVER_KEY, updated); setDriver(updated) }} />
        )}
        <Box sx={{ maxWidth: 760, mx: 'auto', p: 2 }}>
          <Suspense fallback={<Box sx={{ p: 4 }}>Loading your jobs…</Box>}><GoDriverPage user={driver} /></Suspense>
        </Box>
      </>
    )
  } else if (asDriver) {
    content = applying
      ? <DriverApply onBack={() => setApplying(false)} onApprovedSignIn={() => setApplying(false)} />
      : <DriverLogin onApply={() => setApplying(true)} onCustomer={() => openDriver(false)} onAuthenticated={(user) => { write(DRIVER_KEY, user); setDriver(user); setNotice('') }} />
  } else {
    content = (
      <CustomerAuthScreen
        onAuthenticated={(user) => { write(CUSTOMER_KEY, user); setCustomer(user); setNotice('') }}
        onCompanySignIn={() => openDriver(true)}
        notice={notice}
        colorMode={mode}
        onToggleMode={toggleMode}
      />
    )
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {!customer && !driver && <RoleSwitch driver={asDriver} onChange={(value) => { setApplying(false); openDriver(value) }} />}
      {content}
      {!customer && (driver || asDriver) && (
        <Tooltip title={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}>
          <IconButton onClick={toggleMode} aria-label="Toggle colour mode" sx={{ position: 'fixed', right: 12, bottom: 12, bgcolor: 'background.paper', boxShadow: 3 }}>
            {mode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
          </IconButton>
        </Tooltip>
      )}
    </ThemeProvider>
  )
}
