# Meu Amor FIS - Version 1.1 Requirements & System Design

This document details the system design, database schemas, user interfaces, and data entry workflows for **Version 1.1** of the Meu Amor Field Intelligence System (FIS).

---

## 1. Process Flow & System Architecture

### The Pain Points in Current Operations
The current workflow (Excel-based reporting, manually matching distributor statements to reps, and verbally gathering chemist stock) introduces massive lag and unverified numbers.

![Process Flow & Current Pain Points](file:///C:/Users/cmani/.gemini/antigravity-ide/brain/4f9caaa0-6c8a-4e47-8dea-ec54bc524e06/media__1780916331732.png)

### The Integrated Solution Flow
By linking physical agency statements (Financial Truth) with rep notes (Behavioral Intelligence) via a Chemists-to-Doctors mapping database, we establish a clean, verified revenue pipeline.

![Proposed System Architecture](file:///C:/Users/cmani/.gemini/antigravity-ide/brain/4f9caaa0-6c8a-4e47-8dea-ec54bc524e06/media__1780916370084.png)

---

## 2. Database Schema (New & Modified Tables)

To support Version 1.1, the database must introduce these new tables to capture chemist data, map relationships, and hold parsed agency billing lines:

### 1. `chemists` Table
Stores master records of all medical shops/pharmacies in the territory.
```sql
CREATE TABLE chemists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chemist_id VARCHAR(50) UNIQUE,              -- Internal chemist code
    name VARCHAR(255) NOT NULL,                 -- Name of the medical store
    area VARCHAR(100),                          -- Location / territory
    city VARCHAR(100),                          
    phone VARCHAR(20),
    contact_person VARCHAR(100),                -- Owner/pharmacist name
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);
```

### 2. `chemist_doctor_mapping` Table (The Core Bridge)
Maps chemists to the prescribing doctors whose clinics cover or feed that pharmacy. This allows the system to attribute chemist sales to specific doctors.
- **Rule:** If multiple doctors feed into one pharmacy, we store a split percentage (attribution ratio) summing to 100%.
```sql
CREATE TABLE chemist_doctor_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chemist_id UUID REFERENCES chemists(id) ON DELETE CASCADE,
    doctor_id UUID REFERENCES doctors(id) ON DELETE CASCADE,
    attribution_percentage NUMERIC(5, 2) DEFAULT 100.00,  -- Split ratio (e.g. 50.00 if 2 doctors feed this chemist equally)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    UNIQUE(chemist_id, doctor_id)
);
```

### 3. `agency_sales_invoices` Table (Financial Truth)
Holds the line-by-line billing items parsed from the agency statements (Ramu, Nanaa, Sango, etc.).
```sql
CREATE TABLE agency_sales_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number VARCHAR(100) NOT NULL,       -- Invoice/Bill number from PDF
    invoice_date DATE NOT NULL,
    agency_name VARCHAR(100) NOT NULL,          -- Name of the distributor (e.g. 'Nanaa')
    chemist_name_raw VARCHAR(255) NOT NULL,     -- Raw chemist name on PDF bill
    chemist_id UUID REFERENCES chemists(id),    -- Resolved/mapped chemist ID
    product_name_raw VARCHAR(255) NOT NULL,     -- Raw product name on PDF bill
    product_id UUID REFERENCES products(id),    -- Resolved/mapped product ID
    quantity INTEGER NOT NULL,                  -- Units purchased
    net_amount NUMERIC(12, 2) NOT NULL,         -- Invoice value
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);
```

### 4. `visit_chemist_stock` Table (Behavioral Intelligence)
Extends the visit logs to capture what stock is seen at the pharmacy, or record if the chemist refused to share details.
```sql
CREATE TABLE visit_chemist_stock (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visit_id UUID REFERENCES visits(id) ON DELETE CASCADE,
    chemist_id UUID REFERENCES chemists(id) ON DELETE CASCADE,
    refused_data BOOLEAN DEFAULT FALSE,         -- Set to TRUE if chemist declines to share details
    stock_qty_observed INTEGER DEFAULT 0,       -- Observed/shared inventory count
    stock_issued_last_week INTEGER DEFAULT 0,   -- Retail sales estimation
    notes TEXT,                                 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);
```

---

## 3. UI Screens & Mockups

Below are the mockups showing how representatives log visits, how PDF statements are processed, and how the dashboard displays scores.

![UI Screen Mockups](file:///C:/Users/cmani/.gemini/antigravity-ide/brain/4f9caaa0-6c8a-4e47-8dea-ec54bc524e06/media__1780916435682.png)

### Screen A: Representative Chemist Visit (App / WhatsApp Bot)
- **What it does:** Allows the rep to quickly log check-ins. If the chemist refuses to share stock, the rep toggles "Refused to Share".
- **Fields:**
  - *Chemist Selector:* Dropdown of chemists in territory.
  - *Refused data toggle:* Simple switch.
  - *Stock inputs:* Qty observed, Qty issued last week.

### Screen B: Agency Statement Uploader (Admin Portal)
- **What it does:** Allows upload of distributor PDF files.
- **Fields:**
  - *Agency Select:* Dropdown (Ramu / Sango / Nanaa).
  - *File Upload:* Dropzone for PDF bills.
  - *Resolution Helper:* If a chemist or product name on the PDF does not match our database, it shows a dropdown to manually map it once (e.g. *"Nanaa's 'Bawaa Med' -> Map to 'Bawaa Medicals' in database"*).

### Screen C: CEO Revenue Reconciliation Dashboard
- **What it does:** Highlights discrepancies between what reps log and what the agency statement shows.
- **Example Gap Flag:** *"Chemist 'Bawaa Medicals' bought 40 units of Rejumin from Nanaa Agency, but rep visit note on June 2 says: 'Chemist refused to share data/showed 0 stock'."*

---

## 4. Step-by-Step Data Entry Workflows

### Workflow 1: Mapped Chemist setup (Done Once)
1. Admin logs into the system and goes to **Master Settings > Chemists**.
2. Creates a new Chemist (e.g. *Bawaa Medicals*).
3. Assigns the chemist to one or more Doctors (e.g. *Dr Ramesh - 70% share*, *Dr Mohan - 30% share*).

### Workflow 2: Daily Representative Visit
1. Representative visits *Bawaa Medicals*.
2. Opens the PWA and clicks **Log Chemist Stop** (or sends a quick message to the WhatsApp bot: *"Bawaa Medicals - no stock Rejumins. Refused to share."*).
3. Toggles "Refused to Share" to True. Saves the visit.

### Workflow 3: Monthly Financial Import
1. At the end of the month, the Admin uploads the PDF invoice statement from *Nanaa Agency*.
2. The **Normalisation Engine** parses the document lines.
3. It finds a bill line: *Bawaa Med - Rejumins - 40 Units - ₹12,000*.
4. System automatically splits this ₹12,000 using the mapping:
   - *Dr Ramesh (70%)* gets credited with **₹8,400** of revenue.
   - *Dr Mohan (30%)* gets credited with **₹3,600** of revenue.
5. System flags an intelligence gap: *"Bawaa Medicals purchased 40 units of Rejumins, but Representative John reported 'Refused to share/No stock' during his weekly checks."*
