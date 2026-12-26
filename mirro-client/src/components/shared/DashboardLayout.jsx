import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button, Dropdown } from '@heroui/react';
import { FolderKanban, LayoutGrid, LogOut, Moon, PanelLeft, Sun, User, X } from 'lucide-react';
import { Avatar, colorFor } from '../../ui/Avatar';
import { PageHeader } from '../../ui/PageHeader';
import { NotificationsBell } from './NotificationsBell';
import { useAuthStore } from '../../store/useAuthStore';

const NAV = [
  { to: '/workspaces', label: 'Workspaces', icon: FolderKanban },
  { to: '/boards', label: 'Boards', icon: LayoutGrid },
];

const TITLES = {
  ...Object.fromEntries(NAV.map((item) => [item.to, item.label])),
  '/profile': 'Profile',
};

function readStored(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

const fade = (collapsed) =>
  `whitespace-nowrap transition-opacity duration-300 ${
    collapsed ? 'lg:pointer-events-none lg:opacity-0' : ''
  }`;

const rowClass = 'flex h-11 items-center gap-3 overflow-hidden rounded-2xl px-3 text-[15px]';

function NavItem({ to, label, icon: Icon, collapsed, onNavigate }) {
  return (
    <NavLink
      to={to}
      title={collapsed ? label : undefined}
      onClick={onNavigate}
      className={({ isActive }) =>
        `${rowClass} ${
          isActive
            ? 'bg-surface-tertiary font-medium text-foreground'
            : 'text-foreground/80 hover:bg-surface-secondary'
        }`
      }
    >
      <Icon className="size-4.5 shrink-0 text-muted" aria-hidden="true" />
      <span className={`flex-1 ${fade(collapsed)}`}>{label}</span>
    </NavLink>
  );
}

function UserMenu() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  function handleAction(key) {
    if (key === 'profile') {
      navigate('/profile');
    } else if (key === 'theme') {
      const nextDark = document.documentElement.classList.toggle('dark');
      setIsDark(nextDark);
      try {
        localStorage.setItem('theme', nextDark ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
    }
  }

  return (
    <Dropdown>
      <Button
        variant="ghost"
        className="h-auto gap-2.5 rounded-2xl px-2 py-1.5"
        aria-label="Account menu"
      >
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium leading-tight">{user?.name || 'User'}</p>
          <p className="text-xs font-normal text-muted">{user?.email || ''}</p>
        </div>
        <Avatar
          aria-hidden="true"
          name={user?.name || ''}
          src={user?.avatarUrl || undefined}
          color={colorFor(user?.name || '')}
          variant="soft"
          size="sm"
        />
      </Button>

      <Dropdown.Popover placement="bottom end" className="w-48">
        <Dropdown.Menu aria-label="Account options" onAction={handleAction}>
          <Dropdown.Item id="profile" textValue="Profile">
            <div className="flex items-center gap-2">
              <User className="size-4 text-muted" aria-hidden="true" />
              <span>Profile</span>
            </div>
          </Dropdown.Item>
          <Dropdown.Item id="theme" textValue="Switch theme">
            <div className="flex items-center gap-2">
              {isDark ? (
                <Sun className="size-4 text-muted" aria-hidden="true" />
              ) : (
                <Moon className="size-4 text-muted" aria-hidden="true" />
              )}
              <span>{isDark ? 'Light theme' : 'Dark theme'}</span>
            </div>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

function Sidebar({ collapsed, mobileOpen, closeMobile }) {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);

  async function handleLogout() {
    closeMobile();
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={closeMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-separator bg-background p-4
          transition-[width,translate] duration-300 ease-in-out
          lg:sticky lg:top-0 lg:h-screen lg:translate-x-0
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
          ${collapsed ? 'w-60 lg:w-18.5' : 'w-60'}`}
      >
        <div className="mb-6 flex h-10 items-center gap-3 overflow-hidden px-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-foreground text-sm font-bold text-background">
            M
          </div>
          <span className={`flex-1 text-lg font-semibold tracking-tight ${fade(collapsed)}`}>
            Mirro
          </span>
          <Button
            isIconOnly
            variant="ghost"
            size="sm"
            className="lg:hidden"
            aria-label="Close menu"
            onPress={closeMobile}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Main navigation">
          {NAV.map((item) => (
            <NavItem key={item.to} {...item} collapsed={collapsed} onNavigate={closeMobile} />
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-1">
          <button
            type="button"
            title={collapsed ? 'Log out' : undefined}
            onClick={handleLogout}
            className={`${rowClass} w-full cursor-pointer text-foreground/80 hover:bg-surface-secondary`}
          >
            <LogOut className="size-4.5 shrink-0 text-muted" aria-hidden="true" />
            <span className={fade(collapsed)}>Log out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export function DashboardLayout() {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => readStored('sidebar', 'open') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleSidebar = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setCollapsed((prev) => {
        try {
          localStorage.setItem('sidebar', prev ? 'open' : 'collapsed');
        } catch {
          // Ignore storage errors
        }
        return !prev;
      });
    } else {
      setMobileOpen(true);
    }
  };

  const section = `/${pathname.split('/')[1]}`;
  const title = TITLES[section] || 'Mirro';

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        closeMobile={() => setMobileOpen(false)}
      />

      <div className="min-w-0 flex-1 pb-10">
        <PageHeader
          title={title}
          leading={
            <Button
              isIconOnly
              variant="ghost"
              aria-label="Toggle sidebar"
              onPress={toggleSidebar}
            >
              <PanelLeft className="size-5" aria-hidden="true" />
            </Button>
          }
          actions={
            <div className="flex items-center gap-2">
              <NotificationsBell />
              <UserMenu />
            </div>
          }
        />

        <main className="mt-2 px-3 sm:mt-0 sm:px-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
