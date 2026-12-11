# Project Status & Structural Map

This document is the **Current Source of Truth** for the MeuAmor application's architecture, implementation status, and immediate roadmap.

---

## 🏗 Directory Tree

```text
meu-amor-app/
├── app/                  # Next.js App Router (Routing & Pages)
│   ├── (auth)/           # Authentication Routes (Login, Signup, Claiming)
│   ├── (dashboard)/      # Protected Application Shell
│   │   ├── doctors/      # Doctor CRM (List & Details)
│   │   ├── visits/       # Activity History
│   │   ├── followups/    # Task Alerts
│   │   └── products/     # Focus Product Catalog
│   └── api/              # Serverless Functions
├── components/           # UI Component Library
│   ├── ui/               # Core Primitive Components (Atom Level)
│   ├── dashboard/        # Complex Dashboard Widgets
│   └── layout/           # Sidebar & Navigation
├── docs/                 # Documentation (SOP, Memory, Status)
├── lib/                  # Auth Guards & Supabase Factory
├── services/             # Direct Supabase Data Access
├── types/                # TypeScript & Database Schemas
└── scripts/              # Windows Dev Entrypoints
```

---

## ✅ Current Implementation Status (Audit Verified)

### 1. Core Platform & PWA
- [x] **PWA Branding**: MEU AMOR identity with standalone support for native mobile feel.
- [x] **iOS Optimization**: Apple-specific web app tags for immersive mobile experience.
- [x] **Responsive Layout**: Sidebar for desktop and optimized action bars for mobile.
- [x] **Auth System**: Full integration with Supabase Auth + `employees` table mapping.
- [x] **TypeScript & SSR Alignment**: Fully resolved critical OAuth callback types and streamlined client vs server instantiation across login, signup, routes, and services. Verified 100% type safety with Zero compile errors (`npx tsc --noEmit` passes successfully).

### 2. Dashboard & KPIs
- [x] **KPI Engine**: Real-time calculation of Visits Today vs. Daily Target (10).
- [x] **Clean Interaction Model**: Removed visual clutter from dashboard cards; centralized actions in profile.
- [x] **Quick Visit Action**: Premium modal component to log activity in <10 seconds.

### 3. CRM & Data
- [x] **Doctor 360 Hub**: Profile management with specialty, priority, and behavioral notes.
- [x] **Action Bar**: Integrated Call, +Log, and WhatsApp triggers in a single ergonomic row.
- [x] **Visit Logging**: Multi-product selection, reaction tracking, and promise capture.

---

## 🚧 Immediate Next Steps (The Gap Analysis)

### High Priority (Managerial Hub)
- [x] **Manager & CEO Dashboards**: Built aggregate performance views, KPIs, and multi-layered role visibility for all admin/executive tiers.
- [x] **Rep Selector & Filters**: Implemented dynamic Rep selectors on Doctor list, Visits log, and Planner pages for team analytics.
- [ ] **Rep Allocation System**: Implement tools for managers to redistribute doctor assignments dynamically.
- [ ] **CSS Refactoring**: Standardize all components to a unified design system (Tailwind + CSS Tokens).

### Medium Priority (Features)
- [ ] **Deep Search**: Implement cross-module global search (find doctors, products, or visits from one input).
- [ ] **Notification Engine**: Implement local PWA notifications for overdue follow-ups.

---

## 📜 Standard Operating Procedures (SOP Reminder)
- **Functional Changes**: Must be updated in this file and `CHANGELOG.md` upon every push.
- **Code Standards**: Follow [CODING_SOP.md](./CODING_SOP.md) strictly.
- **Critical Memory**: Business-critical decisions must be logged in [PROJECT_MEMORY.md](./PROJECT_MEMORY.md).

---
**Status Verified**: May 20, 2026
**Current Version**: 1.7.3
