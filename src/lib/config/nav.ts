// src/lib/config/nav.ts
/**
 * Role-Based Mobile Navigation Configuration
 * Configures the mobile bottom tab bar with 5 tabs. Every role has My days in the bar;
 * Sales lives in the side menu (see DashboardShell).
 */

import { type LucideIcon, LayoutDashboard, CalendarDays, Stethoscope, Calendar, CalendarRange, CalendarClock } from 'lucide-react'

export interface NavItemConfig {
  key: string
  label: string
  href?: string
  isCenterAction?: boolean
  icon: LucideIcon
}

export function getRoleNavItems(role?: string | null): NavItemConfig[] {
  const isCeo = role === 'ceo' || role === 'admin'
  const calendar: NavItemConfig = { key: 'calendar', label: 'My days', href: '/dashboard/calendar', icon: CalendarRange }

  if (isCeo) {
    return [
      { key: 'home', label: 'Home', href: '/dashboard', icon: LayoutDashboard },
      { key: 'followups', label: 'Followup', href: '/dashboard/followups', icon: CalendarClock },
      { key: 'doctors', label: 'Doctors', href: '/dashboard/doctors', isCenterAction: true, icon: Stethoscope },
      { key: 'visits', label: 'Visits', href: '/dashboard/visits', icon: Calendar },
      calendar,
    ]
  }

  // Area & division managers: Calendar and Follow-up are in the bar; Visit Log and Sales are in the side menu
  if (role === 'area_manager' || role === 'division_manager') {
    return [
      { key: 'home', label: 'Home', href: '/dashboard', icon: LayoutDashboard },
      { key: 'plan', label: 'Plan', href: '/dashboard/planner', icon: CalendarDays },
      { key: 'doctors', label: 'Doctors', href: '/dashboard/doctors', isCenterAction: true, icon: Stethoscope },
      calendar,
      { key: 'followups', label: 'Followup', href: '/dashboard/followups', icon: CalendarClock },
    ]
  }

  return [
    { key: 'home', label: 'Home', href: '/dashboard', icon: LayoutDashboard },
    { key: 'plan', label: 'Plan', href: '/dashboard/planner', icon: CalendarDays },
    { key: 'doctors', label: 'Doctors', href: '/dashboard/doctors', isCenterAction: true, icon: Stethoscope },
    { key: 'visits', label: 'Visits', href: '/dashboard/visits', icon: Calendar },
    calendar,
  ]
}
