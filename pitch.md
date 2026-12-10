# Hemohub

### Unified Blood Bank Inventory & Privacy-First Individual Donor Network

> **Bridging the critical gap between hospital blood banks and willing everyday donors—safely, locally, and in the language people trust.**

---

## Executive Summary

During a medical emergency, finding compatible blood in time is a race against panic, siloed directories, and unsafe ad-hoc forwarding on messaging apps. **Hemohub** is a unified, privacy-first blood discovery, emergency broadcast, and donation coordination Progressive Web App (PWA) that brings together **blood bank component inventory** and **eligible, consenting individual donors** in a single distance-ranked experience.

Unlike institutional portals that stop at blood bank listings—or open donor directories that leak personal phone numbers and burn out donors—Hemohub lets families call blood banks immediately while connecting with individual donors through **expanding distance waves (`3 → 5 → 10 → 20 → 40 km`)**, **strict per-request consent**, a **chat-only (`ACCEPTED_PRIVATE`) option**, **sex-specific medical cooldowns (`90 / 120 days`)**, **QR donation verification**, and **automated anti-broker guardrails**.

---

## 1. Problem Understanding

### Who Faces This Problem & How Often
- **Patients & Hospital Attendants (Emergency & Recurring Care):** Families facing trauma, surgeries, obstetric emergencies, and oncology care—plus chronic **Thalassemia** patients who require blood transfusions roughly **every 3 weeks for life**.
- **Voluntary Individual Donors:** Citizens willing to donate who are deterred by permanent public exposure of their phone number, late-night spam calls, and requests received too soon after donating.
- **Blood Banks & Hospital Blood Centres:** Facility staff managing multi-branch component stock (`WB`, `PRBC`, `FFP`, `PLATELETS`), responding to urgent shortages (`O-`, `AB-`, platelets), and verifying donors at check-in.

### Symptoms vs. Root Causes
Most existing efforts treat symptoms rather than the underlying coordination failure:

| Observed Symptoms | Underlying Root Causes |
| --- | --- |
| Families frantically post patient details and personal mobile numbers across WhatsApp, X, and Instagram | **Institutional–Community Silo:** National portals (e.g., e-RaktKosh) track institutional banks, leaving zero structured bridge to eligible community donors when a bank is out of stock. |
| Registered donors ignore calls, block numbers, or turn inactive on public directories | **Missing Privacy & Consent Layer:** Public directories expose raw phone numbers and locations indefinitely instead of using per-request approval and private chat. |
| Donors are contacted days after donating or burned out by citywide mass blasts | **Missing Automated Eligibility & Pacing:** No enforcement of recovery cooldowns (90 days men / 120 days women), age bounds (18–65), or weekly alert caps. |
| Brokers demand money/UPI for blood; fake requests circulate unchecked | **Zero Anti-Commercialization Guardrails:** Unmoderated social posts allow embedded phone harvesting, fee solicitation, and unverifiable hospital claims. |
| Out-of-station relatives cannot search near a distant hospital or use portals comfortably | **Location & Language Friction:** Lack of cross-area manual locality search + GPS reverse-geocoding and limited support for regional languages beyond English/Hindi. |

### Impact
- **Clinical & Family Impact:** Critical hours lost calling outdated bank/donor numbers during emergencies, delayed transfusions/surgeries, and emotional distress for hospital attendants.
- **Supply Impact:** Willing repeat donors churn out of registries due to spam, privacy breaches, and alert fatigue—shrinking the active voluntary donor pool.
- **Safety Impact:** Premature repeat donation harms donor health; unscreened broker activity exploits desperate families.

---

## 2. User & Context Insight

### How Users Currently Handle the Problem
1. **Requisition Slip Issued:** Hospital staff hand a patient's attendant a blood requisition specifying group, component (e.g., PRBC/Platelets), and units.
2. **Institutional Lookup & Manual Calling:** The attendant checks e-RaktKosh or calls nearby blood banks one by one. If a rare group or component is out of stock, the search stalls.
3. **Desperate Social Broadcasts & Personal Networks:** The attendant sends forwards across WhatsApp groups, college/work alumni chats, and social media containing personal phone numbers.
4. **Unstructured Screening:** Donors and families coordinate blindly—often contacting donors who donated recently, live too far away, or are incompatible for the specific component (e.g., plasma vs. red cells)—while exposing personal numbers to strangers or brokers.
5. **Replacement Check-In Friction:** Even when a donor arrives at a blood bank, linking that donation back to the patient's request progress and updating the donor's cooldown/history happens manually on paper.

### Key Context & Behavioral Insights Driving Hemohub's Design
- **Privacy Must Be Graded, Not All-or-Nothing:** Many donors want to help locally *if* they can coordinate without permanently sharing their phone number. This insight drove Hemohub's dual acceptance model—**Share Number (`ACCEPTED_SHARE`)** vs. **Chat Only (`ACCEPTED_PRIVATE`)**—paired with `~1.1 km` coordinate rounding and `24-hour` post-close contact expiry.
- **The Searcher Is Often Not at the Hospital:** Relatives frequently search from home, office, or another city on behalf of an admitted patient. Hemohub therefore treats **Manual Area Search** (searching *Kondapur* while sitting in *Ameerpet*) as equally important as reverse-geocoded **GPS Nearby**.
- **Passive Alerts vs. Active Volunteering Need Different Rules:** Over-alerting donors causes burnout, so passive alerts are capped at **3 per 7 days** and paced in **3 → 5 → 10 → 20 → 40 km** waves—while donors browsing the live **Open Requests Feed** on their own can still step forward (`self_initiated`) without hitting their passive alert cap.
- **Abuse Signals Appear Before Contact:** Brokers typically leak phone numbers or payment terms (`₹`, `UPI`, `GPay`, `PhonePe`, `Paytm`) inside request notes or chat messages, enabling real-time pre-submit warnings and automated wave containment.

> [!NOTE]
> **Field Validation Note (For Hackathon Demo / Pitch):** The context insights above are synthesized from the domain workflows and constraints encoded into Hemohub. Before final presentation, attach notes or quotes from 3–5 quick conversations (e.g., 1 regular donor, 1 patient attendant, and 1 blood-bank coordinator) confirming their current workaround and their reaction to `Chat-Only` consent and `~1 km` privacy rounding.

---

## 3. Competition & Existing Alternatives

Teams and families today do not face "no competition"—they rely on a patchwork of formal portals, informal tools, and manual fallbacks, each with clear limitations:

| Alternative | How It Works Today | Key Limitations | Hemohub's Advantage |
| --- | --- | --- | --- |
| **e-RaktKosh & Govt Portals** | Institutional blood bank stock & camp listings | Weak/inactive individual donor discovery; no per-request consent, chat-only coordination, or wave alerting; English/Hindi focus | **Unified stock + active donor waves (`3–40 km`)**, consent-gated chat, QR pass tracking, and **4 Indian languages** (`en`, `te`, `hi`, `kn`) |
| **Public Donor Directories / Apps** *(e.g., Friends2Support)* | Static searchable lists of donor phone numbers | Exposes personal numbers publicly; high rate of unreachable/stale listings; no automated `90/120`-day cooldown or weekly alert cap | **Phone hidden until approved** + `~1.1 km` privacy grid + automated cooldown/age exclusion + `3/week` cap |
| **WhatsApp Groups, Social Media & Excel Lists** | Viral forwards and manually maintained volunteer spreadsheets | Zero privacy (numbers leaked permanently); no distance targeting; spam/alert fatigue; prime target for money-demanding brokers | **Structured requests**, expanding local waves, **anti-broker keyword/phone flagging**, one-tap **Report & Block**, and live fulfillment tracking |
| **Manual Hospital Phone Trees / Doing Nothing (Replacement Only)** | Relying solely on patient relatives or hospital staff cold-calling known contacts | Slow under trauma/surgery pressure; incompatible relatives delay procedures; manual stock & donor check-in errors | **One-tap SOS (`40 km` + blood centre alerts)**, component-specific matching, **low-stock donor appeals**, and **QR check-in** |

---

## 4. Options Considered & Why We Chose Hemohub's Approach

Before building Hemohub, we evaluated three architectural approaches:

| Option | Description | Pros | Cons / Why Rejected or Selected |
| --- | --- | --- | --- |
| **Option A: Blood-Bank-Only Aggregator** | Show only hospital and blood bank stock with phone numbers and map directions | Fast to build; zero donor privacy risk; relies only on licensed institutions | **Rejected:** Leaves families stranded whenever nearby banks are out of rare groups (`O-`, `AB-`) or platelets |
| **Option B: Open Donor Directory + Citywide Blast** | Publish registered donor phone numbers or alert all city donors immediately on every request | Simplest matching logic; high initial notification volume | **Rejected:** Causes severe donor privacy leaks, broker phone-harvesting, spam fatigue, and unsafe requests to resting donors |
| **Option C (Selected): Unified Stock-First + Consent-Gated Wave Network** | Rank public blood bank stock alongside anonymized eligible donors; pace alerts in `3 → 40 km` waves; gate donor phones behind explicit consent or `chat-only`; close the loop via blood-bank QR verification | Solves rare-group gaps safely; protects donor privacy; prevents alert fatigue and premature donations; supports blood centres operationally | **Selected** despite added workflow complexity (explained below) |

### Key Trade-Offs Accepted in Option C
- **Gradual Wave Pacing vs. Instant Mass Blast:** Standard requests start at `3 km` and widen (`5 → 10 → 20 → 40 km`) so distant donors aren't spammed unnecessarily; **One-Tap SOS** and manual **Widen Search** bypass the wait when every minute is critical.
- **Privacy Grid (`~1.1 km`) vs. Exact GPS Pin:** Rounding donor coordinates to 2 decimal places (`~1.1 km`) prevents pinpointing someone's home while keeping distance ranking accurate enough for city neighborhoods.
- **Two-Step Consent vs. Instant Dialing:** Waiting for donor approval adds a short handshake before calling, balanced by immediate public calling for blood banks, loginless `/consent/:token` links, and real-time WebSocket updates.
- **Centre Participation Dependency:** Live inventory, low-stock appeals, and QR verification require blood bank staff adoption—mitigated by a **multi-organization switcher** so one admin can manage multiple branches cleanly.

---

## 5. Logic of the Solution (Problem → Feature Traceability)

Every capability in Hemohub directly addresses an identified root cause:

| Identified Problem / Need | Hemohub Feature | Why It Is Necessary |
| --- | --- | --- |
| Institutional silos when banks lack rare groups/components | **Unified Distance-Ranked Search + Component Compatibility (`WB`, `PRBC`, `FFP`, `PLATELETS`)** | Combines public bank helplines and eligible donors in one feed using medically accurate rules (e.g., inverted ABO compatibility for `FFP` plasma vs. red cells). |
| Relatives searching for a distant hospital | **Reverse-Geocoded GPS Nearby + Manual Area Search + MapLibre View** | Lets users either auto-resolve live GPS coordinates (via OpenStreetMap Nominatim + curated local directory) or type any locality remotely. |
| Donor fear of phone leaks & spam | **Anonymized Aliases, `~1.1 km` Privacy Grid, 1-to-1 Consent Links & `Chat-Only` (`ACCEPTED_PRIVATE`)** | Never exposes donor phones in search or feed; gives donors full choice to share their number, chat privately in-app, decline, revoke, or withdraw—with `24h` post-close contact expiry. |
| Alert fatigue & citywide broadcast spam | **Expanding Waves (`3 → 5 → 10 → 20 → 40 km`), `3 Alerts / 7 Days` Cap & Separate Home Feed** | Contacts nearest eligible donors first, limits passive alerts to `3/week`, and lets donors volunteer via the Home Feed (`self_initiated`) without burning alert quota. |
| Critical emergencies needing immediate wide reach | **One-Tap SOS + Blood Centre Alerts (`40 km`) + Shareable Public Request Page (`/r/:id`)** | Instantly alerts compatible donors and nearby blood-bank admins up to `40 km`, while generating a privacy-safe public link for outside sharing. |
| Unsafe repeat donations & ineligible donors | **Automated `90-Day (M) / 120-Day (F)` Cooldowns & `18–65` Age Checks** | Enforces recovery intervals in search, waves, appeals, camps, and QR passes; prevents age-ineligible registration and excludes underage/overage or resting donors from alerts/camps/appeals. |
| Blood brokers, money solicitation & fake posts | **Pre-Submit Warnings, Caution Ticker, `detectFlags`, `3 km` Hold, Report/Block & Super Admin Safety Panel** | Warns users live, scans requests (money + phone numbers) and chats (money mentions), holds flagged unverified requests to `3 km` until blood-centre verification, revokes/blocks on abuse, and enables account suspension. |
| Manual hospital verification & donor drop-off tracking | **QR Donation Pass (30-min / 6-digit code) + Auto-Fulfillment + Lifesaver Stars** | One scan at the blood bank logs verified history, activates recovery cooldown, optionally increments stock `+1`, awards stars/tiers, and increments `units_fulfilled` (auto-closing fulfilled requests). |
| Blood bank shortages & multi-branch management | **Multi-Org Switcher, Low-Stock Donor Appeals (`10 km`), Blood Camps (`15 km`) & Request Verification Queue** | Enables one admin to run multiple centres, verify nearby emergency requests, publish camps, and actively alert nearby eligible donors when stock runs low. |
| Language barriers & poor hospital connectivity | **4 Languages (`English`, `Telugu`, `Hindi`, `Kannada`) + Area-Based Language Prompts + Offline PWA** | Suggests local language automatically (e.g., Telugu in Hyderabad, Kannada in Bengaluru, Hindi in Delhi) and caches key search/camp/request views for intermittent networks. |

---

## 6. Implemented Platform Capabilities & Core Workflows

### Ecosystem Roles & Collaboration

```mermaid
flowchart TD
    SA["Super Admin"] -->|"Onboards centres, assigns multi-org admins, moderates reports & flags"| ORG["Blood Banks & Hospitals"]
    OA["Organization Admin (Multi-Branch Switcher)"] -->|"Updates component stock, verifies requests, sends appeals, scans QR passes, hosts camps"| ORG
    ORG -->|"Public helplines, live component stock, SOS response, verified donations"| HUB["Hemohub Unified Platform"]
    DON["Individual Donors"] -->|"Availability toggle, 90/120d cooldown, consent (Share/Chat-Only), QR pass"| HUB
    SK["Patients & Seekers"] -->|"GPS or manual area search, 1-to-1 requests, wave broadcast, 1-tap SOS, chat"| HUB
```

### How Unified Discovery, Wave Matching & Auto-Replacement Work

```mermaid
flowchart LR
    S["Seeker (Search, Broadcast Request, or SOS)"] --> M["Hemohub Smart Matching"]
    M --> BB["Verified Blood Banks (Component-Matched)"]
    M --> DF["Donor Eligibility Filter (Available, Unblocked, 90/120d Cooldown, 18-65 Age & 3/wk Cap in Alerts)"]
    BB --> BBO["Distance-Ranked Stock + Public Phone & Directions"]
    DF --> DO["Anonymized Cards or Waves (3 -> 5 -> 10 -> 20 -> 40 km; SOS = 40 km)"]
    DO -->|"Flagged & Unverified"| HOLD["Held at 3 km Until Blood Centre Verifies"]
    DO -->|"Accepted"| CR["Share Phone or Chat-Only -> Auto-Alert Replacements on Broadcast Withdrawal"]
```

### Consent, Anti-Broker & Privacy Lifecycle

```mermaid
sequenceDiagram
    actor Seeker
    participant Hemohub
    actor Donor

    Seeker->>Hemohub: Search Area, Send Direct Request, or Submit Broadcast / SOS
    Hemohub->>Hemohub: Run Anti-Broker Checks (Money / Phone Flags) & Filter Eligible Donors
    Hemohub-->>Seeker: Show Public Bank Stock + Anonymized Donors (~1.1 km Grid)
    Hemohub->>Donor: Deliver WebSocket Alert / Consent Link (Max 3 Passive Alerts / 7 Days)
    alt Donor Shares Number
        Donor->>Hemohub: Approve / Accept (Share Phone)
        Hemohub-->>Seeker: Unlock Phone (This Seeker Only) + Open WebSocket Chat
    else Donor Chooses Chat Only
        Donor->>Hemohub: Accept Privately (ACCEPTED_PRIVATE)
        Hemohub-->>Seeker: Open Chat (Donor Phone Stays Hidden)
    else Donor Declines, Withdraws, or Revokes
        Donor->>Hemohub: Decline / Withdraw / Revoke
        Hemohub-->>Seeker: Hide Contact & Auto-Alert Replacements (Broadcast Withdrawals)
    end
    Note over Seeker,Donor: Direct requests expire in 24h; broadcasts expire in 72h; approved access trims to 24h after close.
```

### Donation Verification & Recovery Safety Loop

```mermaid
flowchart LR
    Ready["Eligible Donor (Available, 18-65, Past 90/120d Rest)"] --> Pass["Generates 30-Min QR Pass / 6-Digit Code"]
    Pass --> Scan["Blood Bank Staff Scans QR or Enters Code"]
    Scan --> Impact["Logs Verified Donation, Updates Stock (+1), Awards Lifesaver Stars & Increments Request units_fulfilled"]
    Impact --> Cooldown["90-Day (M) / 120-Day (F) Cooldown Active (Excluded from Search & Alerts)"]
    Cooldown -->|"After recovery interval"| Ready
```

### Additional Capabilities Implemented
- **Structured Intake with OTP-Verified Attendee Mobile:** Collects patient & attendee names, attendee phone verified inline via 6-digit OTP, component type, units (`1–10`), required date, urgency (`NORMAL`, `URGENT`, `CRITICAL`), and hospital area (`NewRequestPage`).
- **Role-Based Portals & Audit Trail:** Super Admin overview metrics, organization/admin assignment, and immutable `audit_logs` across auth, requests, inventory, donation verifications, reports, and suspensions.
- **Alerts & Simulator Drawer:** Built-in UI drawer displaying live in-app notifications alongside simulated outgoing SMS & WhatsApp messages (`SMS_SIM` / `WHATSAPP_SIM`) for zero-cost demo inspection (plus live Twilio SMS support for OTPs).

---

## 7. Assumptions, Risks & Rapid Validation Plan

### Key Assumptions
1. **Privacy Drives Donor Activation:** Everyday citizens will register and remain available (`isAvailable = true`) if phone numbers stay hidden behind aliases, `~1.1 km` grid rounding, `chat-only` acceptance, and a `3/week` alert limit.
2. **Seekers Accept Chat-Only Coordination:** Hospital attendants will coordinate donation logistics via in-app WebSocket chat when a donor selects `ACCEPTED_PRIVATE` rather than demanding a phone number immediately.
3. **Blood Centre Adoption:** Blood bank staff will adopt a single multi-branch portal to keep stock updated, verify nearby requests, trigger low-stock appeals, and scan QR/6-digit passes.
4. **Safety Guardrails Deter Abuse:** OTP verification + `detectFlags` keyword/phone detection + centre verification + user report/block sufficiently reduce fake requests and broker interference.

### Key Risks & Built-In Mitigations

| Risk | Impact | Mitigation Built / Planned |
| --- | --- | --- |
| **Two-sided cold-start** (few registered donors in a new area) | Seekers get zero local donor matches | **Blood bank stock appears first**; compatible component matching widens matches; waves expand to `40 km`; `/r/:id` public links enable external WhatsApp sharing. |
| **Stale blood bank inventory** | Families call banks whose listed units are outdated | Displays `lastUpdated` timestamps on nearby stock; low-stock thresholds alert staff; **e-RaktKosh API sync** planned in roadmap. |
| **Emergency delay on flagged or slow waves** | Urgent patients wait while waves widen or flagged posts await verification | Unflagged OTP-verified requests expand freely up to `40 km`; **1-tap SOS** alerts `40 km` + blood centres immediately; seekers can manually click **Widen Search**. |
| **Regex false positives / evasions in `detectFlags`** | Legitimate notes mentioning fees/numbers get capped at `3 km`, or brokers use slang | Flagged requests are **held at `3 km`, not deleted** (allowing blood-centre verification to unlock `40 km`); backed by user Report/Block and Super Admin suspension. |
| **Search vs. Alert Edge Gaps in Current POC** | Unfiltered edge cases in direct search (`GET /search`) | Alert matching (`matching.ts`) and appeals/camps (`orgAdmin.ts`) already enforce `18–65` age and `user_blocks` checks; next quick patch aligns `GET /search` and chat phone-leak detection identically. |

### Fast, Low-Cost Validation Plan for Our Biggest Assumption
- **Biggest Assumption:** *Guaranteeing phone privacy (`ACCEPTED_PRIVATE` + consent gating + weekly cap) increases voluntary donor opt-in and response rates without hurting emergency fulfillment.*
- **2-Week Local Pilot (~₹0 Infrastructure Beyond SMS OTP):**
  1. Partner with **1 local blood bank** and recruit **100–150 volunteers** across 1–2 dense neighborhoods/campuses (e.g., Kondapur/Madhapur) using the installable PWA.
  2. Measure **registration completion**, **donor availability retention** at Day 14, and the split between **Share Phone** vs. **Chat Only** responses.
  3. Run live/simulated local requests through `3 → 10 km` waves and QR check-in to benchmark **time-to-first-acceptance** and **QR redemption completion rate** against traditional WhatsApp group posts.

---

## 8. Impact, Value & Measurable Success Indicators

### Stakeholder Value

| Stakeholder | Value Delivered |
| --- | --- |
| **Patients & Families** | Eliminates frantic multi-portal searching by combining distance-ranked blood bank stock, `3–40 km` donor waves, and 1-tap SOS with live unit progress. |
| **Voluntary Donors** | Protects privacy (`~1.1 km` grid, consent lock, `chat-only` option), prevents burnout (`3/week` cap), safeguards health (`90/120`-day rest), and recognizes impact (Lifesaver Stars). |
| **Blood Banks & Hospitals** | Streamlines multi-branch inventory updates, accelerates check-in with QR passes, enables targeted `10 km` low-stock appeals, and surfaces local SOS/verification queues. |
| **Communities** | Breaks regional language barriers (`en`, `te`, `hi`, `kn`), curbs blood brokers, and runs offline-first on low-end smartphones. |

### Measurable Success Indicators (KPIs)

| Metric | What It Measures | Target / Guarantee |
| --- | --- | --- |
| **Time-to-First-Response** | Minutes from posting a request/SOS to first blood-bank contact or donor acceptance | **< 10 minutes** (vs. hours of unstructured WhatsApp forwarding) |
| **Cooldown & Eligibility Compliance** | % of wave/appeal alerts sent only to donors past `90/120`-day rest and aged `18–65` | **100%** (enforced in matching queries & response APIs) |
| **Privacy Preservation Rate** | % of searches/alerts keeping donor phone numbers hidden until explicit donor consent | **100%** (+ `24h` post-close contact expiry) |
| **Alert Fatigue Ceiling** | Maximum passive broadcast/appeal alerts delivered per donor per 7 days | **≤ 3 alerts / 7 days** |
| **Chat-Only Adoption Rate** | % of donor acceptances choosing `ACCEPTED_PRIVATE` over sharing phone numbers | Tracks donors unlocked *specifically* because privacy is protected |
| **QR Fulfillment Conversion** | % of accepted responses verified at a blood bank via QR/6-digit pass | Target **> 70%** verified completion (`units_fulfilled` auto-closed) |

---

## 9. Current POC Scope & Tech Stack

### What Is Live vs. Simulated in This POC
- **Implemented End-to-End:** Full PostgreSQL schema & migrations, OTP auth, unified search + MapLibre map, direct consent requests & loginless consent links, expanding wave engine (`3 → 40 km`) + SOS, WebSocket real-time alerts & chat, anti-broker flagging + report/block + Super Admin moderation, QR generation & webcam verification, multi-org portal, low-stock donor appeals, blood camps, 4-language `i18n`, and offline PWA caching.
- **Simulated / Seeded for Hackathon Evaluation:** Blood bank inventory starts with seeded mock e-RaktKosh data (`eraktkosh_mock` across Hyderabad & Bengaluru, editable live in the Org Portal), and non-OTP SMS/WhatsApp request notifications write to the in-app **SMS / WhatsApp Simulator Drawer** (`SMS_SIM`, `WHATSAPP_SIM`), while **Twilio SMS** is already wired for live OTP delivery (`OTP_MODE=twilio`).

### Technical Stack
- **Frontend PWA:** React, TypeScript, Vite (`vite-plugin-pwa` / Workbox), TanStack Query, `i18next` (`en`, `te`, `hi`, `kn`), MapLibre GL + OpenFreeMap tiles, `qrcode` + `qr-scanner`.
- **Backend API:** Node.js, Express, TypeScript, Zod validation, JWT auth, `ws` WebSocket hub, background wave-expansion scheduler (`runWaveTick`), OpenStreetMap Nominatim geocoding + built-in locality fallback, optional Twilio REST integration.
- **Database & Deployment:** PostgreSQL 16 (with SQL migrations & idempotent seeding) orchestrated via Docker Compose.

---

## 10. Future Roadmap

- **Live Registry Integration:** Direct bidirectional sync with government networks such as **e-RaktKosh** so participating blood banks never duplicate manual stock entry.
- **Production WhatsApp Business & Cooldown Reminders:** Live one-tap WhatsApp alert actions, camp invites, and automated reminders when a donor's `90/120`-day recovery period ends.
- **Privacy-Masked Emergency Calling:** In-app voice calling and masked phone bridges so donors and seekers can speak urgently without ever revealing personal numbers.
- **Inter-Bank Stock Exchange & Expiry Alerts:** Enable nearby blood centres to redistribute near-expiry units and reduce wastage.
- **Verified Digital Certificates & Milestones:** Downloadable appreciation certificates to recognize repeat voluntary donors.

---

> **Hemohub transforms emergency blood discovery from frantic guesswork into a fast, respectful, and privacy-first lifeline.**
