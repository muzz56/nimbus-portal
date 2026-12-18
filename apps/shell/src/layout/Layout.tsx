import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Dialog, Kbd, NimbusLockup, NimbusMark } from '@nimbus/ui';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { registry } from '../federation/registry';
import { DataSourceBadge } from '../data/DataSourceBadge';
import { DemoControls } from '../devtools/DemoControls';
import { useInspector } from '../inspector/Inspector';
import { useShell } from '../ShellContext';
import { CommandPalette, type PaletteCommand } from './CommandPalette';
import { icons } from './icons';
import { Toasts } from './Toasts';

const SHELL_BADGES = gql`
  query ShellBadges {
    me {
      id
      account {
        id
        balance {
          cents
        }
      }
    }
  }
`;

interface BadgesData {
  me: { id: string; account: { id: string; balance: { cents: number } } | null } | null;
}

function useNavBadges() {
  const { bus, client, refreshSession } = useShell();
  const { data } = useQuery<BadgesData>(SHELL_BADGES);
  // Signed in here but the API doesn't know us (a revoked token or an ended demo sandbox): refresh, which either
  // renews the session or signs out with the reason.
  const viewerGone = data !== undefined && data.me === null;
  useEffect(() => {
    if (!viewerGone) return;
    void refreshSession().then((token) => {
      if (token) void client.refetchQueries({ include: 'active' });
    });
  }, [viewerGone, refreshSession, client]);
  const [cart, setCart] = useState(0);
  const [paidBalance, setPaidBalance] = useState<number | null>(null);
  useEffect(() => {
    const offCart = bus.on('cart:updated', ({ count }) => setCart(count), { replay: true });
    // payment:completed comes from the Payments remote; the shell never queries payments itself.
    const offPaid = bus.on('payment:completed', ({ balanceCents }) => setPaidBalance(balanceCents), { replay: true });
    return () => {
      offCart();
      offPaid();
    };
  }, [bus]);
  const balance = paidBalance ?? data?.me?.account?.balance.cents ?? 0;
  return { cart, balanceDue: balance > 0, justPaid: paidBalance !== null && paidBalance <= 0 };
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const RAIL_KEY = 'nimbus.sidebar';
const readRail = () => {
  try {
    return localStorage.getItem(RAIL_KEY) === 'rail';
  } catch {
    return false;
  }
};

/** Words that should find a section in the command palette, beyond its name. */
const KEYWORDS: Record<string, string> = {
  overview: 'home dashboard summary',
  account: 'usage data minutes texts hotspot plan line sim phone profile',
  payments: 'bill balance pay funds card autopay auto-pay history promo code credit',
  shop: 'add-ons data top-up plans switch upgrade phone trade-in cart',
  support: 'help topics contact callback chat faq',
};

export function Layout() {
  const { auth, theme, setTheme } = useShell();
  const inspector = useInspector();
  useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [rail, setRail] = useState(readRail);
  const { cart, balanceDue, justPaid } = useNavBadges();
  const location = useLocation();
  const navigate = useNavigate();
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  // Move focus to the page on client-side navigation, so screen readers announce the new view.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    main.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Cmd+K (Ctrl+K elsewhere) opens the palette from anywhere, even while typing: it's a modifier combo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleRail = () =>
    setRail((r) => {
      try {
        localStorage.setItem(RAIL_KEY, r ? 'full' : 'rail');
      } catch {
        /* private mode: the choice lasts for this page */
      }
      return !r;
    });

  const nav = [{ to: '/', label: 'Overview', icon: 'overview', end: true }, ...registry.remotes.map((r) => ({ to: r.route, label: r.title, icon: r.name, end: false }))];

  const badgeFor = (icon: string) => {
    if (icon === 'payments' && justPaid) return <span className="nav-badge nav-badge--ok">Paid</span>;
    if (icon === 'payments' && balanceDue) return <span className="nav-badge nav-badge--warn">Due</span>;
    if (icon === 'shop' && cart > 0)
      return (
        <span className="nav-badge nav-badge--count" aria-label={`${cart} in cart`}>
          {cart}
        </span>
      );
    return null;
  };

  const name = auth?.user.name ?? '';
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const shortcut = isMac ? ['⌥', '⇧', 'I'] : ['Alt', 'Shift', 'I'];
  const paletteKeys = isMac ? ['⌘', 'K'] : ['Ctrl', 'K'];

  const commands = useMemo<PaletteCommand[]>(
    () => [
      ...nav.map((item) => ({
        id: `go-${item.icon}`,
        label: item.label,
        group: 'Go to' as const,
        icon: icons[item.icon],
        keywords: KEYWORDS[item.icon],
        hint: location.pathname === item.to ? 'You’re here' : undefined,
        run: () => navigate(item.to),
      })),
      { id: 'theme', label: `Switch to ${nextTheme} theme`, group: 'Actions', icon: theme === 'dark' ? icons.sun : icons.moon, keywords: 'dark light appearance mode', run: () => setTheme(nextTheme) },
      { id: 'inspect', label: inspector.enabled ? 'Hide the micro-frontend inspector' : 'Show the micro-frontend inspector', group: 'Actions', icon: icons.inspect, keywords: 'module federation remotes debug', hint: shortcut.join(''), run: inspector.toggle },
      { id: 'controls', label: 'Open demo controls', group: 'Actions', icon: icons.controls, keywords: 'outage block reset sandbox', run: () => setControlsOpen(true) },
      { id: 'rail', label: rail ? 'Expand the sidebar' : 'Collapse the sidebar', group: 'Actions', icon: rail ? icons.expand : icons.collapse, keywords: 'navigation menu', run: toggleRail },
      { id: 'signout', label: 'Sign out', group: 'Actions', icon: icons.signout, keywords: 'log out leave', run: () => auth?.signOut() },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nav.length, location.pathname, theme, inspector.enabled, rail, auth],
  );

  const inspectButton = (variant: 'side' | 'icon' | 'menu') => (
    <button
      type="button"
      className={variant === 'icon' ? 'icon-action' : 'side-action'}
      aria-pressed={inspector.enabled}
      onClick={() => {
        if (variant === 'menu') setMenuOpen(false);
        inspector.toggle();
      }}
      aria-label={variant === 'icon' || (variant === 'side' && rail) ? 'Inspect micro-frontends' : undefined}
      title={variant !== 'menu' ? 'Micro-frontend inspector' : undefined}
      aria-keyshortcuts="Alt+Shift+I"
    >
      {icons.inspect}
      {variant !== 'icon' && (
        <>
          <span className="side-action__label">Inspector</span>
          <span className="side-action__kbd" aria-hidden="true">
            {shortcut.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </span>
        </>
      )}
    </button>
  );

  const controlsButton = (variant: 'side' | 'menu') => (
    <button
      type="button"
      className="side-action"
      onClick={() => {
        setMenuOpen(false);
        setControlsOpen(true);
      }}
      aria-label={variant === 'side' && rail ? 'Demo controls' : undefined}
      title={variant === 'side' ? 'Demo controls' : undefined}
    >
      {icons.controls}
      <span className="side-action__label">Demo controls</span>
    </button>
  );

  const themeButton = (variant: 'icon' | 'menu') =>
    variant === 'icon' ? (
      <button type="button" className="icon-action" onClick={() => setTheme(nextTheme)} aria-label={`Switch to ${nextTheme} theme`} title={`Switch to ${nextTheme} theme`}>
        {theme === 'dark' ? icons.sun : icons.moon}
      </button>
    ) : (
      <button type="button" className="side-action" onClick={() => setTheme(nextTheme)}>
        {theme === 'dark' ? icons.sun : icons.moon}
        <span className="side-action__label">{`Switch to ${nextTheme} theme`}</span>
      </button>
    );

  const signOutButton = (variant: 'icon' | 'menu') =>
    variant === 'icon' ? (
      <button type="button" className="icon-action" onClick={() => auth?.signOut()} aria-label={`Sign out ${name}`} title="Sign out">
        {icons.signout}
      </button>
    ) : (
      <button type="button" className="side-action" onClick={() => auth?.signOut()}>
        {icons.signout}
        <span className="side-action__label">Sign out</span>
      </button>
    );

  return (
    <div className={rail ? 'app app--rail' : 'app'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="sidebar">
        <div className="sidebar__top">
          <NavLink to="/" className="brand" aria-label="Nimbus My Account, overview" title={rail ? 'Overview' : undefined}>
            {rail ? <NimbusMark size={22} /> : <NimbusLockup height={16} title="Nimbus" />}
            {!rail && <span className="brand__sub">My Account</span>}
          </NavLink>
        </div>
        <button type="button" className="search-trigger" onClick={() => setPaletteOpen(true)} aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} aria-label={rail ? 'Search and jump' : undefined} title={rail ? `Search and jump (${paletteKeys.join('')})` : undefined}>
          {icons.search}
          <span className="search-trigger__label">Jump to…</span>
          <span className="search-trigger__kbd" aria-hidden="true">
            {paletteKeys.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </span>
        </button>
        <nav className="sidenav" aria-label="Main">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="sidenav__link" title={rail ? item.label : undefined}>
              {icons[item.icon]}
              <span className="sidenav__label">{item.label}</span>
              {badgeFor(item.icon)}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__tools">
          <div className="sidebar__heading-row">
            <p className="sidebar__heading">Demo</p>
            <DataSourceBadge compact={rail} />
          </div>
          {inspectButton('side')}
          {controlsButton('side')}
          <button type="button" className="side-action" onClick={toggleRail} aria-expanded={!rail} aria-label={rail ? 'Expand sidebar' : undefined} title={rail ? 'Expand sidebar' : undefined}>
            {rail ? icons.expand : icons.collapse}
            <span className="side-action__label">Collapse sidebar</span>
          </button>
        </div>
        <div className="sidebar__me">
          <span className="avatar" aria-hidden="true" title={rail ? name : undefined}>
            {initials}
          </span>
          <span className="sidebar__who">
            <strong>{name}</strong>
            <span>{auth?.user.email}</span>
          </span>
          {themeButton('icon')}
          {signOutButton('icon')}
        </div>
      </div>

      <header className="topbar">
        <NavLink to="/" className="brand brand--compact" aria-label="Nimbus My Account, overview">
          <NimbusMark size={22} />
          <span>My Account</span>
        </NavLink>
        <DataSourceBadge compact className="topbar__source" />
        <div className="topbar__actions">
          <button type="button" className="icon-action" onClick={() => setPaletteOpen(true)} aria-label="Search and jump" title="Search and jump">
            {icons.search}
          </button>
          <button type="button" className="icon-action" onClick={() => setMenuOpen(true)} aria-label="Menu" aria-haspopup="dialog" title="Menu">
            {icons.menu}
          </button>
        </div>
      </header>

      <div className="content">
        <main id="main" ref={main} tabIndex={-1} className="main">
          <Outlet />
        </main>
        <footer className="footer">
          <p>
            Nimbus Mobile is a fictional carrier and every number here is made up. Five apps, deployed separately, composed at runtime with Module Federation 2.0.{' '}
            <a href="https://github.com/muzz56/nimbus-portal">Source on GitHub</a>
          </p>
        </footer>
      </div>

      <nav className="tabbar" aria-label="Main">
        {nav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="tabbar__link">
            {icons[item.icon]}
            <span>{item.label}</span>
            {badgeFor(item.icon)}
          </NavLink>
        ))}
      </nav>

      <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <div className="menu">
          <div className="menu__me">
            <span className="avatar" aria-hidden="true">
              {initials}
            </span>
            <span className="sidebar__who">
              <strong>{name}</strong>
              <span>{auth?.user.email}</span>
            </span>
          </div>
          <div className="menu__actions">
            {themeButton('menu')}
            {inspectButton('menu')}
            {controlsButton('menu')}
            {signOutButton('menu')}
          </div>
        </div>
      </Dialog>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      <Toasts />
      <DemoControls open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
