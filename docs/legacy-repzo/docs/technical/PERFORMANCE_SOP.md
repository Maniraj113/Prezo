# ⚡ Performance SOP — Next.js + Supabase Data Fetching

> [!IMPORTANT]
> This is a mandatory standard for ALL server components in this project.
> Violating this causes the latency issues we fixed on 18 May 2026.
> Every AI agent and developer must read this before writing any page.

---

## The One Rule That Governs Everything

> **Never `await` Supabase inside a conditional block before your main data fetch.**

Every `await` before `Promise.all` is a sequential round trip to Singapore (~300ms each).
Two sequential awaits = 600ms wasted before your real query even starts.

---

## ❌ The Anti-Pattern: Sequential Waterfall

This is the pattern that caused all the latency. Do NOT do this:

```typescript
// ❌ WRONG — 3 sequential round trips before the real data even loads
export default async function Page() {
  const { profile } = await requireSession()
  const supabase = await createClient()

  // Sequential call #1 (~300ms)
  const { data: directReports } = await supabase
    .from('employees').select('id').eq('manager_id', profile.id)
  const repIds = directReports.map(r => r.id)

  // Sequential call #2 — only starts after #1 finishes (~300ms)
  const { data: doctors } = await supabase
    .from('doctors').select('*').in('assigned_rep_id', repIds)

  // Sequential call #3 — only starts after #2 finishes (~300ms)
  const { data: visits } = await supabase.from('visits').select('*')

  // Total: ~900ms just for data before React even renders
}
```

**Why this happens:** Each `await` blocks JavaScript until Supabase responds.
The next query can't even start until the previous one completes.
With 3 queries: 300ms + 300ms + 300ms = 900ms minimum. For 1 user.
For 100 users, each page load ties up a server slot for ~900ms.

---

## ✅ The Correct Pattern: Parallel + In-Memory Filter

```typescript
// ✅ CORRECT — all queries fire simultaneously, hierarchy computed in-memory
export default async function Page() {
  const { profile } = await requireSession()
  const supabase = await createClient()

  // All queries fire at the SAME TIME
  const [
    { data: allEmployees },  // small table, ~20 rows
    { data: allDoctors },    // filtered in-memory after fetch
    { data: visits },
    products,
  ] = await Promise.all([
    supabase.from('employees').select('id, name, role, manager_id'),
    supabase.from('doctors').select('*').eq('status', 'active'),
    supabase.from('visits').select('*').eq('rep_id', profile.id).limit(200),
    getActiveProducts(),
  ])

  // ── In-memory hierarchy — 0ms, no DB call ──
  const everyone = allEmployees || []
  let teamRepIds: string[] = []

  if (profile.role === 'area_manager') {
    teamRepIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)
  } else if (profile.role === 'division_manager') {
    const managerIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)
    teamRepIds = everyone.filter(e => managerIds.includes(e.manager_id)).map(e => e.id)
  }

  // Filter doctors in-memory
  const doctors = profile.role === 'rep'
    ? allDoctors.filter(d => d.assigned_rep_id === profile.id)
    : teamRepIds.length > 0
      ? allDoctors.filter(d => teamRepIds.includes(d.assigned_rep_id))
      : allDoctors // CEO/admin sees all
}
```

**Why this is fast:** All 4 queries start simultaneously. Total time = slowest single query (~300ms).
Not 4 × 300ms = 1200ms. Just 300ms regardless of how many parallel queries you add.

---

## The In-Memory Hierarchy Pattern

The `employees` table has ~20 rows. Fetching it all and filtering in JavaScript is
**always faster** than doing multiple sequential DB round-trips.

```typescript
// Build team hierarchy in-memory from a single employees fetch
const everyone = (allEmployees || [])

// Area Manager → their direct reports
const areaRepIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)

// Division Manager → managers → those managers' reps (2-level hierarchy, 0 extra DB calls)
const managerIds = everyone.filter(e => e.manager_id === profile.id).map(e => e.id)
const divRepIds  = everyone.filter(e => managerIds.includes(e.manager_id ?? '')).map(e => e.id)

// CEO / Admin → everyone (no filter)
```

---

## Query Scoping Rules

Always scope queries to the minimum data needed:

| Query | Rule |
|---|---|
| `visits` | Always filter by `rep_id` unless executive view. Always add `.limit()` |
| `doctors` | Fetch all, filter in-memory by `assigned_rep_id`. Never sequential |
| `employees` | Fetch ALL in one query (small table). Never fetch in conditional blocks |
| `products` | Use `getActiveProducts()` — already cached |

---

## When You MUST Have a Dependency (Unavoidable)

If query B genuinely needs the result of query A, the rule is:
**1 sequential await is acceptable. Never 2+.**

```typescript
// Acceptable: 1 await to get session, then everything else parallel
const { profile } = await requireSession()  // ← 1 mandatory sequential await

const [data1, data2, data3] = await Promise.all([...]) // ← everything else parallel
```

`requireSession()` is the ONLY acceptable sequential await in a page component.
Everything else goes inside `Promise.all`.

---

## Skeleton Loading: Required for Every Page

Every page in `src/app/dashboard/` MUST have a `loading.tsx` sibling file.
This gives instant visual feedback while data fetches.

```
src/app/dashboard/
  doctors/
    page.tsx      ← server component
    loading.tsx   ← ✅ required — skeleton UI
  followups/
    page.tsx
    loading.tsx   ← ✅ required
  planner/
    page.tsx
    loading.tsx   ← ✅ required
```

Without `loading.tsx`, users see a blank white screen for the full fetch duration.

---

## `export const dynamic = 'force-dynamic'`

Every page that reads from Supabase MUST export this:

```typescript
export const dynamic = 'force-dynamic'
```

Without it, Next.js may cache the server render and serve stale data.
Transactional apps (like this one) must always show fresh data.

---

## Checklist Before Merging Any Page Component

- [ ] Zero `await supabase` calls outside of `Promise.all`?
- [ ] `employees` fetched once, hierarchy computed in-memory?
- [ ] All `visits` queries scoped with `.eq('rep_id', ...)` + `.limit()`?
- [ ] `export const dynamic = 'force-dynamic'` present?
- [ ] `loading.tsx` exists for this route?
- [ ] No conditional `await` inside `if (role === 'manager')` blocks?

**Last Updated:** May 18, 2026 — after full latency audit of all dashboard pages.
