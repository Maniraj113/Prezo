# Prezo: test guide

For a teammate or a browser agent. Follow the steps in order. Each test says what to do and what must be true. Report each as PASS or FAIL, and for a FAIL paste the screen text and any error.

What Prezo is: before a rep meets a doctor, AI builds a private "talk card" for that doctor (real headline, facts, link, an opening line). It never sends anything to the doctor.

## 0. Set up

1. `git pull` on branch `main`.
2. Load the test profiles (three Chennai doctors with different histories):
   `node testing/apply_sql.mjs db/alloydb/05_purge_demo_cards.sql` then `node testing/apply_sql.mjs db/alloydb/06_test_profiles.sql`
3. Deploy and test the AI service: `scripts\deploy_ai.bat`. The last step must print `SPEECH OK`.
4. Start the app: `scripts\run_local.bat`. It prints the AI service health. It must show `"mode":"live"`.
5. Open http://localhost:3000. Use the role switcher (the flask icon, bottom right) and choose **Karthik S (EMP-101)**, a Chennai rep.

## 1. Rep tests: the talk card

| # | Do this | PASS if |
|---|---|---|
| 1 | Sidebar **My Doctors**. Open **Dr. Priya Subramanian**, tab **PREP (AI)**. Wait up to one minute. | Up to five angles, each with a headline, facts and a link. No text says "Demo". |
| 2 | Click **Read it** on two angles. | The real article opens and matches the headline. |
| 3 | Tap the language buttons (Tamil and English). | All text switches, including the summary under the buttons. |
| 4 | Tap **Listen** on one angle. | The text is read aloud in the chosen language. |
| 5 | Tap **Busy** under Read the room. | Advice appears and the lower angles dim. |
| 6 | Open **Dr. Elango Ramesh**, then **Dr. Uma Menon**. Compare the Academic angle. | The papers differ (Elango: toddler diarrhoea, Uma: vitamin D, Priya: calcium). A line "More papers: Google Scholar, PubMed" appears. |

## 2. Rep tests: planning, voice, learning

| # | Do this | PASS if |
|---|---|---|
| 7 | **Daily Planner**: plan three doctors, then tap **Prepare cards**. | It says 3 card(s) ready. Opening Prep on each doctor is quick. |
| 8 | On a doctor tap **Log Visit**, then **Speak your visit**. Allow the microphone. Say one short visit in Tamil or English. Tap Stop. | Notes, vibe and products fill in. They can be edited before saving. |
| 9 | On a card tap **After the visit**. Choose angles and a reaction. Add a note. Save. | It says Saved and lists any new facts about the doctor. |
| 10 | Reopen the same doctor's **PREP (AI)** tab. | The grey box shows the last visit, the promise, and "Last time the AI suggested" with the doctor's reaction. |

## 3. Manager, CEO and failure tests

| # | Do this | PASS if |
|---|---|---|
| 11 | Switch to **Ramesh Babu (EMP-004)**, area manager. Open **Prep results (AI)** in the sidebar. | Angles used, commitment rate, facts about doctors and stalled doctors appear. |
| 12 | Switch to **Suresh Iyer (EMP-002)** and to the CEO **(EMP-001)**. | The same page opens for both. |
| 13 | As a rep open `/dashboard/prep-insights`. | A message says the page is for managers. |
| 14 | In `.env.local` set `PREZO_AI_URL` to a wrong address, restart, open a card. Then set it back. | A clear error and a Try again button. No demo text, ever. |

## Known limits

- The first card takes up to one minute. A second open of the same card is instant.
- **Prepare cards** handles three doctors per tap.
- Doctors, visits and sales in the test database are synthetic.
- Listen and voice need the internet.

## What to send back

For each FAIL: the test number, what you saw, a screenshot, and the browser console or terminal error.
