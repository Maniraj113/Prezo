# Doctor 360 Intelligence Experience

The Doctor 360 Intelligence View is a centralized, data-driven hub designed to make the doctor the "center of attraction" in the MeuAmor PWA. It provides a comprehensive, professional, and intelligence-led interface for field representatives to plan, engage, and log interactions.

## Core Design Principles

1.  **Centered Focal Point**: Unlike traditional side drawers, the 360 view is a centered modal on all devices (mobile and desktop), ensuring the doctor's profile is always the primary focus.
2.  **Intelligence-First**: The interface prioritizes pre-visit intelligence (pharmacy stock checks, behavioral strategies) over simple data entry.
3.  **Frictionless Interaction**: The entire doctor card in the list view is clickable, triggering the 360 view directly.
4.  **Tabbed Architecture**: Information is organized into three distinct context-driven tabs: Overview, Intelligence, and Activity.

## Feature Breakdown

### 1. Overview (Personal & Professional Profile)
*   **Tier Recognition**: High-visibility Tier badges (A, B, C) based on potential.
*   **Contact Details**: Quick access to phone and clinic location.
*   **Life Events**: Birthday and Anniversary tracking for rapport building.
*   **In-Place Editing**: Ability to update doctor details directly within the modal.

### 2. Intelligence (Pre-Visit Planning)
*   **Pharmacy Insights**: Specific stock-check instructions for medical shops before visiting the doctor.
*   **Engagement Strategy**: Behavioral notes and pitch talk-tracks based on historical data and interests.
*   **Preparation Checklist**: An automated checklist reminding reps to check stocks, prepare visual aids, and review last visit reactions.

### 3. Activity (Interaction History)
*   **Timeline View**: A chronological log of all past visits.
*   **Sentiment Tracking**: Visibility into the doctor's reaction from the previous visit (Interested, Neutral, etc.).
*   **Follow-up Intelligence**: Display of `promises` made and `next_actions` planned during the last interaction.

## UI Components

*   **Premium Modal**: Uses `backdrop-filter: blur(12px)` and custom animations (`modalFadeUp`) for a premium feel.
*   **Dynamic Tabs**: Fluid transitions between data contexts.
*   **Sticky Action Bar**: Primary actions (Log Interaction, Call) are always reachable at the bottom of the view.

## Implementation Details

*   **Location**: `src/components/doctors/DoctorListClient.tsx`
*   **Data Source**: Explicitly mapped Supabase queries in `src/app/dashboard/doctors/page.tsx` ensuring `promises` and `next_action` fields are populated.
*   **State Management**: Uses React `useState` for active tabs and doctor selection, with deep-linking support via URL search parameters.
