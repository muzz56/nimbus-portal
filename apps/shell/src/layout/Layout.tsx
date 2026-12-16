import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Kbd, NimbusLockup, NimbusMark } from '@nimbus/ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { registry } from '../federation/registry';
import { DataSourceBadge } from '../data/DataSourceBadge';
import { DemoControls } from '../devtools/DemoControls';
import { useInspector } from '../inspector/Inspector';
import { useShell } from '../ShellContext';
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

export function Layout() {
  const { auth, theme, setTheme } = useShell();
  const inspector = useInspector();
  useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const [controlsOpen, setControlsOpen] = useState(false);
  const { cart, balanceDue, justPaid } = useNavBadges();
  const location = useLocation();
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

  const inspectButton = (compact: boolean) => (
    <button
      type="button"
      className={compact ? 'icon-action' : 'side-action'}
      aria-pressed={inspector.enabled}
      onClick={inspector.toggle}
      aria-label={compact ? 'Inspect micro-frontends' : undefined}
      title={compact ? 'Micro-frontend inspector' : undefined}
      aria-keyshortcuts="Alt+Shift+I"
    >
      {icons.inspect}
      {!compact && (
        <>
          <span>Inspector</span>
          <span className="side-action__kbd" aria-hidden="true">
            {shortcut.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </span>
        </>
      )}
    </button>
  );

  const controlsButton = (compact: boolean) => (
    <button type="button" className={compact ? 'icon-action' : 'side-action'} onClick={() => setControlsOpen(true)} aria-label="Demo controls" title="Demo controls">
      {icons.controls}
      {!compact && <span>Demo controls</span>}
    </button>
  );

  const themeButton = (
    <button type="button" className="icon-action" onClick={() => setTheme(nextTheme)} aria-label={`Switch to ${nextTheme} theme`} title={`Switch to ${nextTheme} theme`}>
      {theme === 'dark' ? icons.sun : icons.moon}
    </button>
  );

  const signOutButton = (
    <button type="button" className="icon-action" onClick={() => auth?.signOut()} aria-label={`Sign out ${name}`} title="Sign out">
      {icons.signout}
    </button>
  );

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="sidebar">
        <NavLink to="/" className="brand" aria-label="Nimbus My Account, overview">
          <NimbusLockup height={18} title="Nimbus" />
          <span className="brand__sub">My Account</span>
        </NavLink>
        <nav className="sidenav" aria-label="Main">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="sidenav__link">
              {icons[item.icon]}
              <span className="sidenav__label">{item.label}</span>
              {badgeFor(item.icon)}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__tools">
          <div className="sidebar__heading-row">
            <p className="sidebar__heading">Demo</p>
            <DataSourceBadge />
          </div>
          {inspectButton(false)}
          {controlsButton(false)}
        </div>
        <div className="sidebar__me">
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="sidebar__who">
            <strong>{name}</strong>
            <span>{auth?.user.email}</span>
          </span>
          {themeButton}
          {signOutButton}
        </div>
      </div>

      <header className="topbar">
        <NavLink to="/" className="brand brand--compact" aria-label="Nimbus My Account, overview">
          <NimbusMark size={24} />
          <span>My Account</span>
        </NavLink>
        <DataSourceBadge compact className="topbar__source" />
        <div className="topbar__actions">
          {inspectButton(true)}
          {controlsButton(true)}
          {themeButton}
          {signOutButton}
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

      <Toasts />
      <DemoControls open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
