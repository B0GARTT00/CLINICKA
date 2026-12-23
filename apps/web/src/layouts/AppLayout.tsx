import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  History,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  MessagesSquare,
  Megaphone,
  Package,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Syringe,
  UserCog,
  UserRound,
  Users,
  ScrollText,
  SmilePlus,
  Ticket,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MuiMenu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import { useAuth } from '../hooks/useAuth';
import { canAccessPath } from '../auth/authorization';
import { getActiveAcademicPeriod, getConversations, getNotifications, getPatients, SERVER_FORBIDDEN_EVENT } from '../services/api';
import { Modal } from '../components/ui/Modal';
import { requestErrorMessage } from '../services/request-errors';

const drawerWidth = 268;
const systemVersion = 'v0.1.0';
const navItems = [
  { group: 'Workspace', to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { group: 'Workspace', to: '/my-profile', label: 'My profile', icon: UserRound },
  { group: 'Clinic', to: '/patients', label: 'Patients', icon: Users },
  { group: 'Clinic', to: '/appointments', label: 'Appointments', icon: CalendarDays },
  { group: 'Clinic', to: '/clinic/visits', label: 'Clinic Visits', icon: Stethoscope },
  { group: 'Clinic', to: '/clinic/clinician-tickets', label: 'Clinician access', icon: Ticket },
  { group: 'Health records', to: '/clearances', label: 'Clearances', icon: ShieldCheck },
  { group: 'Health records', to: '/requirements', label: 'Requirements', icon: ClipboardCheck },
  { group: 'Health records', to: '/requirements/submissions', label: 'Requirement submissions', icon: FileCheck2 },
  { group: 'Health records', to: '/vaccinations', label: 'External Vaccination History', icon: Syringe },
  { group: 'Health records', to: '/screenings', label: 'Health Screening', icon: ClipboardCheck },
  { group: 'Health records', to: '/dental-records', label: 'Dental Records', icon: SmilePlus },
  { group: 'Health records', to: '/certificates', label: 'Certificates', icon: Stethoscope },
  { group: 'Health records', to: '/my-certificates', label: 'My certificates', icon: FileCheck2 },
  { group: 'Inventory', to: '/inventory/medicines', label: 'Medicines', icon: Package },
  { group: 'Inventory', to: '/inventory/transactions', label: 'Transactions', icon: History },
  { group: 'Inventory', to: '/inventory/dispensing', label: 'Dispensing', icon: ClipboardList },
  { group: 'Communication', to: '/messages', label: 'Messages', icon: MessagesSquare },
  { group: 'Communication', to: '/announcements', label: 'Announcements', icon: Megaphone },
  { group: 'Administration', to: '/reports', label: 'Reports', icon: LayoutDashboard },
  { group: 'Administration', to: '/admin/users', label: 'Users', icon: UserCog },
  { group: 'Administration', to: '/admin/roles', label: 'Roles & permissions', icon: ShieldCheck },
  {
    group: 'Administration',
    to: '/admin/academic-years',
    label: 'Academic Years',
    icon: GraduationCap,
  },
  { group: 'Administration', to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
  { group: 'Administration', to: '/admin/settings', label: 'System settings', icon: Settings },
  { group: 'Administration', to: '/settings', label: 'Settings', icon: Settings },
];

function initials(name?: string) {
  return name
    ? name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase()
    : 'CL';
}

export function AppLayout() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [serverDenied, setServerDenied] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const activeAcademicPeriod = useQuery({
    queryKey: ['active-academic-period'],
    queryFn: getActiveAcademicPeriod,
    staleTime: 60_000,
    refetchInterval: 30_000,
  });
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: getNotifications, refetchInterval: 30_000 });
  const unreadCount = notifications.data?.filter((item) => item.status === 'UNREAD').length ?? 0;
  const messages = useQuery({ queryKey: ['conversations'], queryFn: getConversations, refetchInterval: 30_000, enabled: Boolean(auth.user && canAccessPath('/messages', auth.user.roles)) });
  const unreadMessageCount = messages.data?.filter((conversation) => {
    const participant = conversation.participants?.[0];
    const latest = conversation.messages[0];
    return Boolean(participant && latest && latest.sender.id !== auth.user?.id && (!participant.lastReadAt || new Date(latest.createdAt) > new Date(participant.lastReadAt)));
  }).length ?? 0;
  useEffect(() => {
    const handleForbidden = (event: Event) => setServerDenied(requestErrorMessage((event as CustomEvent).detail?.error));
    window.addEventListener(SERVER_FORBIDDEN_EVENT, handleForbidden);
    return () => window.removeEventListener(SERVER_FORBIDDEN_EVENT, handleForbidden);
  }, []);
  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);
  const visibleNavItems = useMemo(
    () => navItems.filter((item) => Boolean(auth.user && canAccessPath(item.to, auth.user.roles))),
    [auth.user],
  );
  const visibleGroups = useMemo(
    () => Array.from(new Set(visibleNavItems.map((item) => item.group))),
    [visibleNavItems],
  );
  const currentPage =
    navItems.find(
      (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
    )?.label ?? (location.pathname.startsWith('/patients/') ? 'Patient Profile' : 'Dashboard');
  const pageResults = visibleNavItems.filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase()));
  const patientSearch = useQuery({
    queryKey: ['global-patient-search', search],
    queryFn: () => getPatients(search.trim(), 1, 8),
    enabled: searchOpen && search.trim().length >= 2 && Boolean(auth.user && canAccessPath('/patients', auth.user.roles)),
  });
  const goTo = (path: string) => {
    setSearchOpen(false);
    setSearch('');
    navigate(path);
  };

  const sidebar = (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        color: '#fff',
        background: 'linear-gradient(180deg, #064E3B 0%, #033B2D 100%)',
      }}
    >
      <Box
        sx={{
          height: 102,
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          px: 3,
          borderBottom: '1px solid rgba(255,255,255,.14)',
        }}
      >
        <img src="/clinova-emblem.png" alt="CLINICKA emblem" width="58" height="58" />
        <Box sx={{ minWidth: 0 }}>
          <img
            src="/clinicka-wordmark.png"
            alt="CLINICKA"
            width="142"
            height="47"
            style={{ height: 25, width: 'auto', maxWidth: 140, objectFit: 'contain' }}
          />
          <Typography sx={{ mt: 0.5, fontSize: 12, color: 'rgba(236,253,245,.7)' }}>
            Campus Health Management System
          </Typography>
        </Box>
      </Box>
      <Box
        className="sidebar-navigation"
        component="nav"
        sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.25, py: 2 }}
      >
        {visibleGroups.map((group) => (
          <Box key={group} sx={{ mb: 2 }}>
            <Typography
              sx={{
                px: 2,
                mb: 0.5,
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: '.18em',
                textTransform: 'uppercase',
                color: 'rgba(236,253,245,.56)',
              }}
            >
              {group}
            </Typography>
            <List disablePadding>
              {visibleNavItems
                .filter((item) => item.group === group)
                .map((item) => (
                  <ListItemButton
                    component={NavLink}
                    to={item.to}
                    key={item.to}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      minHeight: 40,
                      px: 2,
                      py: 0.5,
                      mb: 0.25,
                      borderRadius: '10px',
                      color: 'rgba(255,255,255,.9)',
                      '& .MuiListItemIcon-root': { color: 'inherit' },
                      '&:hover': { bgcolor: 'rgba(255,255,255,.1)' },
                      '&.active': {
                        color: '#fff',
                        bgcolor: 'rgba(236,253,245,.16)',
                        boxShadow: 'inset 3px 0 0 #10B981',
                      },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 35 }}>
                      <item.icon size={19} strokeWidth={1.9} />
                    </ListItemIcon>
                    <ListItemText
                      primary={item.label}
                      slotProps={{ primary: { sx: { fontSize: 13.5, fontWeight: 600 } } }}
                    />
                    {item.to === '/messages' && <Badge badgeContent={unreadMessageCount} color="info" max={99} />}
                  </ListItemButton>
                ))}
            </List>
          </Box>
        ))}
      </Box>
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderTop: '1px solid rgba(236,253,245,.12)',
          color: 'rgba(236,253,245,.58)',
        }}
      >
        <Typography sx={{ fontSize: 11, letterSpacing: '.04em' }}>
          System version {systemVersion}
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Snackbar open={Boolean(serverDenied)} autoHideDuration={6000} onClose={() => setServerDenied(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}><Alert severity="warning" variant="filled" role="alert" onClose={() => setServerDenied(null)}>{serverDenied}</Alert></Snackbar>
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', lg: 'block' },
          '& .MuiDrawer-paper': { width: drawerWidth, border: 0 },
        }}
        open
      >
        {sidebar}
      </Drawer>
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', lg: 'none' },
          '& .MuiDrawer-paper': { width: drawerWidth, border: 0 },
        }}
      >
        {sidebar}
      </Drawer>
      <Box sx={{ minHeight: '100vh', ml: { lg: `${drawerWidth}px` } }}>
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{
            borderBottom: 1,
            borderColor: 'divider',
            bgcolor: 'rgba(255,255,255,.94)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <Toolbar
            sx={{
              minHeight: '64px !important',
              px: { xs: 2, md: 3, lg: 4 },
              justifyContent: 'space-between',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <IconButton
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                sx={{ display: { lg: 'none' } }}
              >
                <MenuIcon size={20} />
              </IconButton>
              <Box sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  Clinic
                </Typography>
                <Typography color="divider">/</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {currentPage}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, md: 1.5 } }}>
              <Chip
                icon={<CalendarRange size={15} />}
                label={
                  activeAcademicPeriod.isError
                    ? 'Academic period unavailable'
                    : activeAcademicPeriod.isLoading
                      ? 'Loading academic period'
                      : activeAcademicPeriod.data?.academicYear
                        ? `${activeAcademicPeriod.data.academicYear.label}${activeAcademicPeriod.data.semester ? ` · ${activeAcademicPeriod.data.semester.label}` : ''}`
                        : 'No active academic period'
                }
                color={activeAcademicPeriod.data?.academicYear ? 'success' : 'default'}
                variant="outlined"
                size="small"
                aria-label="Active academic period"
                sx={{ maxWidth: { xs: 145, sm: 230, md: 280 }, '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }}
              />
              <ButtonBase
                onClick={() => setSearchOpen(true)}
                aria-label="Search CLINICKA"
                sx={{
                  display: { xs: 'none', xl: 'flex' },
                  width: 180,
                  height: 40,
                  justifyContent: 'flex-start',
                  gap: 1,
                  px: 1.5,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 2,
                  bgcolor: '#f8fafc',
                  color: 'text.secondary',
                  fontSize: 13,
                }}
              >
                <Search size={17} />
                <span>Search...</span>
                <Box
                  component="kbd"
                  sx={{
                    ml: 'auto',
                    px: 0.75,
                    py: 0.25,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 1,
                    bgcolor: '#fff',
                    fontSize: 11,
                  }}
                >
                  Ctrl K
                </Box>
              </ButtonBase>
              <IconButton aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} onClick={() => navigate('/notifications')}>
                <Badge badgeContent={unreadCount} color="error" max={99}>
                  <Bell size={20} />
                </Badge>
              </IconButton>
              <ButtonBase
                onClick={(event: MouseEvent<HTMLElement>) => setProfileAnchor(event.currentTarget)}
                sx={{ gap: 1.25, p: 0.5, borderRadius: 2 }}
              >
                <Avatar
                  sx={{ width: 40, height: 40, bgcolor: '#075f67', fontSize: 13, fontWeight: 800 }}
                >
                  {initials(auth.user?.displayName)}
                </Avatar>
                <Box
                  sx={{ display: { xs: 'none', md: 'block' }, minWidth: 150, textAlign: 'left' }}
                >
                  <Typography noWrap sx={{ fontSize: 14, fontWeight: 700 }}>
                    {auth.user?.displayName}
                  </Typography>
                  <Typography
                    noWrap
                    sx={{
                      fontSize: 10.5,
                      letterSpacing: '.06em',
                      textTransform: 'uppercase',
                      color: 'text.secondary',
                    }}
                  >
                    {auth.user?.roles.join(', ')}
                  </Typography>
                </Box>
                <ChevronDown size={16} />
              </ButtonBase>
            </Box>
          </Toolbar>
        </AppBar>
        <MuiMenu
          anchorEl={profileAnchor}
          open={Boolean(profileAnchor)}
          onClose={() => setProfileAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <MenuItem
            onClick={() => {
              setProfileAnchor(null);
              void auth.logout();
            }}
          >
            <LogOut size={17} style={{ marginRight: 10 }} />
            Log out
          </MenuItem>
        </MuiMenu>
        <Modal open={searchOpen} onClose={() => { setSearchOpen(false); setSearch(''); }} title="Search CLINICKA" description="Find pages and patient records you are authorized to access." maxWidth="sm">
          <TextField autoFocus fullWidth size="small" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search pages, names, or patient IDs" />
          <Box sx={{ display: 'grid', gap: 1, mt: 2 }}>
            {pageResults.map((item) => <ListItemButton key={item.to} onClick={() => goTo(item.to)} sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}><ListItemIcon sx={{ minWidth: 36 }}><item.icon size={18} /></ListItemIcon><ListItemText primary={item.label} secondary={item.group} /></ListItemButton>)}
            {patientSearch.data?.map((patient) => <ListItemButton key={patient.id} onClick={() => goTo(`/patients/${patient.id}`)} sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}><ListItemIcon sx={{ minWidth: 36 }}><Users size={18} /></ListItemIcon><ListItemText primary={`${patient.firstName} ${patient.lastName}`} secondary={`${patient.patientNumber} · ${patient.type}`} /></ListItemButton>)}
            {search.trim() && !pageResults.length && !patientSearch.isLoading && !patientSearch.data?.length && <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>No accessible results found.</Typography>}
          </Box>
        </Modal>
        <Box component="main" sx={{ maxWidth: 1500, mx: 'auto', p: { xs: 2, sm: 3, lg: 4 } }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
