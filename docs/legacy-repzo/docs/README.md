# 🗺️ Master Documentation & Project Navigation Hub

Welcome to the central navigation index for the **Repzo / Meu Amor** codebase.
This single guide organizes all documents so you know **what is critical**, **what to focus on right now**, and **where everything lives**.

---

## 🧭 The 3 Documents You Need to Focus On (Day-to-Day)

If you are confused about where to spend your attention, **only look at these 3 documents**:

| # | Priority Focus | Document Path | Purpose |
|---|---|---|---|
| **1** | 🚀 **Fundraising & Pitching** | **[Repzo_BITSoM_Vertex_Pitch_Deck_v2.pptx](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/pitch_deck/Repzo_BITSoM_Vertex_Pitch_Deck_v2.pptx)** | The active 12-slide commercial deck with unit economics, traction, and the **₹50L Sales & Marketing team expansion ask**. |
| **2** | 🛠️ **Engineering Execution** | **[DEVELOPER_SOP.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/DEVELOPER_SOP.md)** | The developer lawbook (Zero-waterfall rules, Supabase 1000-row cap, PWA cache bypass, TypeScript type conventions). |
| **3** | 📈 **Scaling & Multi-Tenant Roadmap** | **[PRODUCT_ROADMAP.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/strategy/PRODUCT_ROADMAP.md)** | The step-by-step roadmap to unblock Customer #2 (multi-tenant migration, automated CSV onboarding, sales hiring). |

---

## 📂 Master Directory Structure

All documentation is grouped logically into functional folders:

```
Repzo/
├── README.md                          # Quickstart & setup
├── DEVELOPER_SOP.md                   # Core engineering rules & architecture (Root)
├── CHANGELOG.md                       # Release notes & version history (Root)
│
├── demo/                              # Standalone HTML marketing flyers & interactive web demo
│   ├── index.html                     # Offline browser prototype demo
│   ├── flyer-front.html / back.html   # Print/PDF marketing one-pagers
│   └── BITSoM_PitchFest_2026_...md    # Application text responses
│
└── docs/
    ├── README.md                      # Detailed folder catalog (this file)
    ├── PRODUCT_AND_SYSTEM_HANDBOOK.md # Architecture & interview cheat-sheet
    ├── ACTIVE_BOARD.md                # Sprint Kanban backlog
    ├── MEUAMOR_MASTER_CONFLUENCE.html # Offline Confluence export
    │
    ├── pitch_deck/                    # 🎯 Single Source of Truth for Pitching & Incubation
    │   ├── Repzo_BITSoM_Vertex_...pptx# Active 12-slide pitch deck (₹50L ask)
    │   ├── MEU_AMOR_MASTER_PITCH_DEMO.mp4 # Full master video walkthrough
    │   └── Archive/                   # Old drafts and legacy HTML decks (safe keeping)
    │
    ├── strategy/                      # 📈 Business, Sales, & Product Scaling Strategy
    │   ├── PRODUCT_ROADMAP.md         # Roadmap to 20 pharma clients
    │   ├── CTO_REVIEW.md              # Honest audit & multi-tenant architectural gaps
    │   ├── GROWTH_INCENTIVE_STRATEGY.md# Sales rep incentive plan & doctor conversion audit
    │   └── ANALYTICS_CADENCE_BLUEPRINT.md# Revenue formulas, SPV metrics, operating rhythms
    │
    ├── technical/                     # 💻 System Architecture, Auth, Database
    │   ├── ARCHITECTURE.md            # Data flows & tech stack
    │   ├── AUTH_GUIDE.md              # Supabase session & Next.js auth patterns
    │   ├── PERFORMANCE_SOP.md         # Latency, indexing, and bundle tuning
    │   └── db_scripts/                # SQL migrations (v14 multi-tenant, v15 plans)
    │
    ├── business/                      # 🩺 Pharma Field Domain & Medical Rep Workflows
    │   ├── 02_ceo_master_requirements.md # CEO expectations and reporting invariants
    │   ├── 05_mr_workflow_status.md   # Daily planning & clinic visit steps
    │   ├── 07_doctor_360_guide.md     # Doctor profile view standards
    │   └── 09_visit_logs_audit.md     # Field data audit and Doctor commitment analysis
    │
    └── operations/                    # ⚙️ Launch Checklists, QA, & Guidelines
        ├── production_launch_checklist.md
        ├── TEST_PLAN.md
        └── reporting_and_rep_guidelines.md
```

---

## 🎯 What to Do When You Have a Specific Goal

### Goal A: "I need to pitch to an incubator or investor"
- Go to `docs/pitch_deck/`
- Open **[Repzo_BITSoM_Vertex_Pitch_Deck_v2.pptx](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/pitch_deck/Repzo_BITSoM_Vertex_Pitch_Deck_v2.pptx)**.
- Export as PDF.
- Attach link to **[MEU_AMOR_MASTER_PITCH_DEMO.mp4](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/pitch_deck/MEU_AMOR_MASTER_PITCH_DEMO.mp4)**.

### Goal B: "I am writing code or fixing a bug"
- Refer strictly to **[DEVELOPER_SOP.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/DEVELOPER_SOP.md)**.
- Follow the Zero-Waterfall rule and TS `type` aliases for database queries.

### Goal C: "I need to onboard client #2 or scale the business"
- Read **[PRODUCT_ROADMAP.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/strategy/PRODUCT_ROADMAP.md)** and **[CTO_REVIEW.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/strategy/CTO_REVIEW.md)**.
- Run `migration_v14_multi_tenant.sql` to add the `tenant_id` column.
- Use **[GROWTH_INCENTIVE_STRATEGY.md](file:///c:/Users/cmani/OneDrive/Desktop/TetraEdge/Client%20Projects/Repzo/docs/strategy/GROWTH_INCENTIVE_STRATEGY.md)** for commercial pitching to regional pharma CEOs.
