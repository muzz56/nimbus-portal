import { CircleUser, CreditCard, LayoutDashboard, LifeBuoy, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, ShoppingBag, SlidersHorizontal, Sun, SquareDashed } from 'lucide-react';
import type { ReactNode } from 'react';

/** One icon family (Lucide), one size and stroke, everywhere in the shell. */
const P = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

export const icons: Record<string, ReactNode> = {
  overview: <LayoutDashboard {...P} />,
  account: <CircleUser {...P} />,
  payments: <CreditCard {...P} />,
  shop: <ShoppingBag {...P} />,
  support: <LifeBuoy {...P} />,
  inspect: <SquareDashed {...P} />,
  controls: <SlidersHorizontal {...P} />,
  sun: <Sun {...P} />,
  moon: <Moon {...P} />,
  signout: <LogOut {...P} />,
  search: <Search {...P} />,
  menu: <Menu {...P} />,
  collapse: <PanelLeftClose {...P} />,
  expand: <PanelLeftOpen {...P} />,
};
