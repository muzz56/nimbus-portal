import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { registry } from '../federation/registry';
import { DemoControls } from '../devtools/DemoControls';
import { INSPECTOR_SHORTCUT, useInspector } from '../inspector/Inspector';
import { useShell } from '../ShellContext';
import { icons, Logo } from './icons';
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
  const { bus } = useShell();
  const { data } = useQuery<BadgesData>(SHELL_BADGES);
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
        <span className="nav-badge nav-badge--accent" aria-label={`${cart} in cart`}>
          {cart}
        </span>
      );
    return null;
  };

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <NavLink to="/" className="brand" aria-label="Nimbus My Account, overview">
          <Logo />
          <span>
            Nimbus <span className="brand__sub">My Account</span>
          </span>
        </NavLink>
        <nav className="topnav" aria-label="Main">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="topnav__link">
              {item.label}
              {badgeFor(item.icon)}
            </NavLink>
          ))}
        </nav>
        <div className="topbar__actions">
          <button
            type="button"
            className="icon-action"
            aria-pressed={inspector.enabled}
            onClick={inspector.toggle}
            aria-label="Inspect micro-frontends"
            title={`Micro-frontend inspector (${INSPECTOR_SHORTCUT})`}
            aria-keyshortcuts="Alt+Shift+I"
          >
            {icons.inspect}
            <span className="icon-action__label">Inspect</span>
          </button>
          <button type="button" className="icon-action" onClick={() => setControlsOpen(true)} aria-label="Demo controls" title="Demo controls">
            {icons.controls}
            <span className="icon-action__label">Demo</span>
          </button>
          <button
            type="button"
            className="icon-action"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? icons.sun : icons.moon}
          </button>
          <button type="button" className="icon-action" onClick={() => auth?.signOut()} aria-label={`Sign out ${auth?.user.name ?? ''}`}>
            {icons.signout}
          </button>
        </div>
      </header>

      <main id="main" ref={main} tabIndex={-1} className="main">
        <Outlet />
      </main>

      <footer className="footer">
        <p>
          Nimbus Mobile is a fictional carrier. Data is fake. Built with Module Federation 2.0 · <a href="https://github.com/muzz56/nimbus-portal">Source</a>
        </p>
      </footer>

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
