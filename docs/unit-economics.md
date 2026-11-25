# Pricing and unit economics (India, per rep)

Prezo is a whole product: field-force app plus AI voice. Price is per rep per month, in rupees, excluding GST (18%, passed on to the customer). **Everything marked (assumption) is a guess to replace with your real bill and pilot data. Nothing here is a measurement.** Exchange rate used: Rs 90 per US dollar (assumption).

## 1. Recommendation
| Plan | Price per rep per month (annual billing, excl. GST) | Includes |
|---|---|---|
| **Core** | **Rs 799** | Field-force app (doctors, planner, visits, sales logs, manager view) + voice visit log in Tamil, Malayalam, Hindi, English + talk cards + Listen |
| **Pro** | **Rs 1,499** | Core + Live voice conversation (5 minutes per rep per working day included; extra minutes billed at cost plus margin) |
| Minimum | 10 reps | Paid 30-day pilot at the Core price, credited against the first invoice |

Why these numbers: they sit above the cheapest Indian field-force tools, near the general CRMs, and a small fraction of global pharma CRM (section 2), and they clear a healthy margin once the fixed cloud cost is spread over enough reps (section 4). The premium over cheap tools must be earned by the pilot: same-day logging rate and minutes saved per visit.

## 2. What others charge (list prices, mostly third-party listings, unverified)
| Product | Price | Source |
|---|---|---|
| Indian pharma field-force tool (PharmaMonitor) | Rs 299 Starter, Rs 449 Growth per MR per month; 10 MR minimum or Rs 20,000 a month floor | [listing](https://freedom251.com/apps/pharmamonitor/) |
| RepPharma | $20 Basic, $40 Premium per user per month | [Capterra India](https://www.capterra.in/software/1313027/RepPharma) |
| SalesBabu medSFA | from $3 per user per month | [TechJockey](https://www.techjockey.com/detail/salesbabu-medsfa) |
| Zoho CRM (general CRM) | Rs 800 to Rs 2,600 per user per month, annual billing, plus GST | [Zoho](https://www.zoho.com/crm/comparison.html) |
| LeadSquared (general CRM) | Rs 1,250 to Rs 6,500 per user per month; sources disagree; field-force pricing not public | [LeadSquared](https://leadsquared.com/sales-crm-pricing) |
| Veeva CRM (global pharma) | estimated $120 to $200 per user per month (about Rs 10,800 to Rs 18,000); one large deal estimated near $78 | [IntuitionLabs](https://intuitionlabs.ai/articles/veeva-systems-pricing-overview-complete-guide-to-costs-and-licensing) |

Reading: the cheap Indian tools do visit logging and reports, no voice AI in regional languages. Prezo Core is about 1.8x to 2.7x PharmaMonitor's list and Pro about 3.3x to 5x, so the pilot has to show the gap is worth it. Prezo is roughly one seventh to one twelfth of Veeva.

## 3. Cost per rep per month (assumptions)
**Variable (per rep)**
| Item | Rs | Basis |
|---|---|---|
| Voice log AI | 33 | 176 visits (8 a day, 22 days) x about $0.0021 per visit (45 s of audio) |
| Talk cards AI | 20 | Repo estimate for lite mode, unverified |
| Listen (speech) buffer | 10 | Assumption |
| Cloud usage (Cloud Run, logging, traffic) | 10 | Assumption. Cloud Run is billed per request and per second of use ([pricing](https://cloud.google.com/run/pricing)) |
| Support and onboarding | 100 | Assumption: one support person (about Rs 40,000 loaded) per 400 reps |
| Payment fees | 2% of price | Assumption |
| Live voice (Pro only) | 5 min x 22 days x Rs 1 to 4 per minute = Rs 110 to 440 | Rs 1 to 4 per minute from the Gemini audio rate ranges quoted earlier ([Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [Vertex pricing](https://cloud.google.com/vertex-ai/generative-ai/pricing)); sources disagree |

**Fixed platform (per month, independent of rep count)**: Rs 27,500 to Rs 55,000 (mid Rs 41,250).
- Database: $250 to $500 a month (assumption). AlloyDB is a provisioned database, billed whatever the usage ([pricing](https://cloud.google.com/alloydb/pricing)); a third party estimates about $227 a month for the smallest size in the US ([Bytebase](https://www.bytebase.com/dbcost/alloydb-pricing.md)). I could not find the Mumbai rate.
- Other cloud (Cloud Run minimum instances, monitoring, build, secrets): Rs 5,000 to Rs 10,000 (assumption).
- **Not included: your own team and salaries.** Add them in section 5.

## 4. Unit economics by scale
Cost per rep = variable + fixed platform ÷ reps. Gross margin = 1 − cost ÷ price.

**Core, Rs 799**
| Reps | Cost per rep | Gross margin |
|---|---|---|
| 50 (pilot size) | Rs 1,014 | -27% (loss) |
| 200 | Rs 395 | 50% |
| 1,000 | Rs 230 | 71% |
| 5,000 | Rs 197 | 75% |

**Pro, Rs 1,499** (cost range = live voice at Rs 1 to 4 per minute)
| Reps | Cost per rep | Gross margin |
|---|---|---|
| 50 | Rs 1,138 to 1,468 | 2% to 24% |
| 200 | Rs 519 to 849 | 43% to 65% |
| 1,000 | Rs 354 to 684 | 54% to 76% |
| 5,000 | Rs 321 to 651 | 57% to 79% |

Contribution per rep (price minus variable cost): Core about Rs 610; Pro about Rs 856 to 1,186.

## 5. Break-even, payback, customer return
- **Break-even reps** = monthly fixed cost ÷ contribution per rep. Platform cloud only: Core about 68 reps, Pro about 35 to 48. **With a team cost of Rs 3 lakh a month (placeholder, use your real figure): Core about 560 reps, Pro about 290 to 400.**
- **Sales payback** (assumption: Rs 1.5 lakh to win a customer of 60 reps = Rs 2,500 per rep): Core about 4.1 months of contribution; Pro about 2.1 to 2.9 months.
- **Customer return** (assumption: voice saves 3 minutes per visit = 8.8 hours per rep per month): Core pays for itself if a rep's hour is worth more than about Rs 91; Pro, about Rs 170. The pilot must measure the real minutes saved.

## 6. What moves the result
- **Live voice minutes** are the biggest variable cost. At 20 live minutes a day, Pro cost per rep would be well above its price at the high rate. Keep the cap and bill extra minutes.
- **Fixed database cost** is why 50 reps loses money. Check whether AlloyDB is the right size for the first customers before scaling.
- **Price**: Core at Rs 599 instead would give about 62% margin at 1,000 reps and a platform break-even near 100 reps, but sits closer to cheap tools and has less room for support cost.
- **Support cost per rep** is a guess and can swing margin by 10 points.

## 7. India only
All pricing is rupees for Indian pharma field teams (Tamil Nadu and Kerala first). Overseas would need dollar pricing (RepPharma lists $20 to $40) and other languages; it is not modelled.

## 8. How to firm this up
1. Put your real monthly Google Cloud bill into section 3 and your team cost into section 5.
2. Log token use per voice log and per live session (Gemini returns it) to replace the cost guesses with measured cost per visit and per live minute.
3. Get quotes or live pages for the competitors in section 2 before quoting them to a customer.
