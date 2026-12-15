# Hemohub

### Unified Blood Bank Inventory & Privacy-First Individual Donor Network

> **Bridging the critical gap between hospital blood banks and willing everyday donors—safely, locally, and in the language people trust.**

---

## Executive Summary

During a medical emergency, finding compatible blood in time is a race against panic, siloed directories, and unsafe ad-hoc forwarding on messaging apps. **Hemohub** is a unified, privacy-first blood discovery, emergency broadcast, and donation coordination Progressive Web App (PWA) that brings together **blood bank component inventory** and **eligible, consenting individual donors** in a single distance-ranked experience.

Unlike institutional portals that stop at blood bank listings—or open donor directories that leak personal phone numbers and enable cold-calling harassment—Hemohub lets families call blood banks immediately while connecting with individual donors exclusively through **structured blood requests (`3 → 5 → 10 → 20 → 40 km` waves)**, **non-emergency private chat (`ACCEPTED_PRIVATE`)**, **emergency-only (`CRITICAL` / `SOS`) explicit opt-in contact sharing**, **sex-specific medical cooldowns (`90 / 120 days`)**, **QR donation verification**, and **automated anti-broker guardrails**.

---

## 1. Problem Understanding

### Who Faces This Problem & How Often
- **Patients & Hospital Attendants (Emergency & Recurring Care):** Families facing trauma, surgeries, obstetric emergencies, and oncology care—plus chronic **Thalassemia** patients who require blood transfusions roughly **every 3 weeks for life**.
- **Voluntary Individual Donors:** Citizens willing to donate who are deterred by permanent public exposure of their phone number, late-night cold calls from strangers, and requests received too soon after donating.
- **Blood Banks & Hospital Blood Centres:** Facility staff managing multi-branch component stock (`WB`, `PRBC`, `FFP`, `PLATELETS`), responding to urgent shortages (`O-`, `AB-`, platelets), and verifying donors at check-in.

### Symptoms vs. Root Causes
Most existing efforts treat symptoms rather than the underlying coordination failure:

| Observed Symptoms | Underlying Root Causes |
| --- | --- |
| Families frantically post patient details and personal mobile numbers across WhatsApp, X, and Instagram | **Institutional–Community Silo:** National portals (e.g., e-RaktKosh) track institutional banks, leaving zero structured bridge to eligible community donors when a bank is out of stock. |
| Registered donors ignore calls, block numbers, or turn inactive on public directories | **Missing Privacy & Emergency Consent Layer:** Public directories expose raw phone numbers indefinitely instead of routing needs through structured requests, private in-app chat, and emergency-only consented contact sharing. |
| Donors are contacted days after donating or overloaded by untargeted mass blasts | **Missing Automated Eligibility & Distance Pacing:** No enforcement of recovery cooldowns (90 days men / 120 days women), age bounds (18–65), distance-wave batching, or weekly appeal caps. |
| Brokers demand money/UPI for blood; fake requests circulate unchecked | **Zero Anti-Commercialization Guardrails:** Unmoderated social posts allow embedded phone harvesting, fee solicitation, and unverifiable hospital claims. |
| Out-of-station relatives cannot search near a distant hospital or use portals comfortably | **Location & Language Friction:** Lack of cross-area manual locality search + GPS reverse-geocoding and limited support for regional languages beyond English/Hindi. |

### Impact
- **Clinical & Family Impact:** Critical hours lost calling outdated bank/donor numbers during emergencies, delayed transfusions/surgeries, and emotional distress for hospital attendants.
- **Supply Impact:** Willing repeat donors churn out of registries due to cold calls, privacy breaches, and alert fatigue—shrinking the active voluntary donor pool.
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
- **Privacy Must Escalate Only with Medical Urgency:** Cold-calling or messaging individual donors directly creates harassment risk, and even in normal scheduled requests a phone number is rarely needed. Hemohub therefore **retired direct 1-to-1 single-donor contact requests**, limits **non-emergency (`NORMAL` / `URGENT`) requests strictly to anonymized private in-app chat (`ACCEPTED_PRIVATE`)**, and requires an **explicit opt-in consent checkbox (`contactShareConsent`)** before unlocking a donor's name and mobile number—and **only in `CRITICAL` or `SOS` emergencies**, paired with `~1.1 km` coordinate rounding and `24-hour` post-close contact expiry.
- **The Searcher Is Often Not at the Hospital:** Relatives frequently search from home, office, or another city on behalf of an admitted patient. Hemohub therefore defaults Find Blood search to **Blood Banks first** (with instant call/directions and an OpenStreetMap-backed map) while treating **Manual Area Search** (searching *Kondapur* while sitting in *Ameerpet*) as equally important as reverse-geocoded **GPS Nearby**, backed by a one-click **Submit Blood Request** handoff (`/request/new`).
- **Right-Sized Radius Without Stranding Sparse Areas:** Broadcasting to an entire city burns out donors, yet stopping at `3 km` leaves sparse neighborhoods with zero hits. Hemohub starts standard requests at `3 km` and **immediately steps wider (`5 → 10 → 20 → 40 km`) if `0` eligible donors live inside `3 km`**, starts **`CRITICAL` emergencies immediately at `>= 10 km`** (and **`SOS` straight at `40 km`**) alongside nearby blood-centre alerts, enforces a **`3 appeals / 7 days` cap on blood-bank low-stock donor appeals**, and lets volunteers browse the **Open Requests Feed** (`self_initiated`) anytime.
- **Abuse Signals Appear Before Contact:** Brokers typically leak phone numbers or payment terms (`₹`, `UPI`, `GPay`, `PhonePe`, `Paytm`) inside request notes or chat messages, enabling real-time pre-submit warnings and automated wave containment.

> [!NOTE]
> **Field Validation Note (For Hackathon Demo / Pitch):** The context insights above are synthesized from the domain workflows and constraints encoded into Hemohub. Before final presentation, attach notes or quotes from 3–5 quick conversations (e.g., 1 regular donor, 1 patient attendant, and 1 blood-bank coordinator) confirming their current workaround and their reaction to `Chat-Only` non-emergency coordination and emergency-only explicit consent.

---

## 3. Competition & Existing Alternatives

Teams and families today do not face "no competition"—they rely on a patchwork of formal portals, informal tools, and manual fallbacks, each with clear limitations:

| Alternative | How It Works Today | Key Limitations | Hemohub's Advantage |
| --- | --- | --- | --- |
| **e-RaktKosh & Govt Portals** | Institutional blood bank stock & camp listings | Weak/inactive individual donor discovery; no broadcast wave alerting, private chat, or QR progress tracking; English/Hindi focus | **Stock-first discovery + structured donor waves (`3–40 km`)**, emergency-gated explicit consent, private chat, QR check-in, and **4 Indian languages** (`en`, `te`, `hi`, `kn`) |
| **Public Donor Directories / Apps** *(e.g., Friends2Support)* | Static searchable lists of donor phone numbers | Exposes personal numbers publicly; enables unsolicited cold calls; no automated `90/120`-day cooldown or chat-only option | **Zero cold contact requests from Search (`410`-retired)** + `~1.1 km` privacy grid + non-emergency chat-only + emergency explicit consent + `90/120`-day rest |
| **WhatsApp Groups, Social Media & Excel Lists** | Viral forwards and manually maintained volunteer spreadsheets | Zero privacy (numbers leaked permanently); no distance targeting; spam/alert fatigue; prime target for money-demanding brokers | **Structured requests**, distance-paced waves, **anti-broker keyword/phone flagging**, one-tap **Report & Block**, and live fulfillment tracking |
| **Manual Hospital Phone Trees / Doing Nothing (Replacement Only)** | Relying solely on patient relatives or hospital staff cold-calling known contacts | Slow under trauma/surgery pressure; incompatible relatives delay procedures; manual stock & donor check-in errors | **One-tap SOS (`40 km` + blood centre alerts)**, component-specific matching, **low-stock donor appeals (capped `3/week`)**, and **QR check-in** |

---

## 4. Options Considered & Why We Chose Hemohub's Approach

Before finalizing Hemohub's architecture, we evaluated three approaches:

| Option | Description | Pros | Cons / Why Rejected or Selected |
| --- | --- | --- | --- |
| **Option A: Blood-Bank-Only Aggregator** | Show only hospital and blood bank stock with phone numbers and map directions | Fast to build; zero donor privacy risk; relies only on licensed institutions | **Rejected:** Leaves families stranded whenever nearby banks are out of rare groups (`O-`, `AB-`) or platelets |
| **Option B: Open Donor Directory / Cold 1-to-1 Contact Requests** | Publish donor numbers or allow seekers to cold-request individual donors from search results | Simplest matching logic; direct seeker control over who to ping | **Rejected:** Enables unsolicited spam, broker phone-harvesting, and cold-calling bias; unsafe requests to resting donors |
| **Option C (Selected): Bank-First Search + Broadcast-Only Waves & Emergency-Gated Consent** | Default Search to public blood bank stock alongside anonymized `PROTECTED` donor counts; route all donor outreach through structured broadcast/SOS requests (`3 → 40 km`); enforce chat-only for normal/urgent needs and explicit opt-in consent for emergency phone sharing; close the loop via QR passes | Solves rare-group gaps safely; eliminates individual donor cold-requests; keeps non-emergencies chat-only; protects donor health and helps blood centres operationally | **Selected** despite stricter request/consent workflow (trade-offs below) |

### Key Trade-Offs Accepted in Option C
- **Broadcast-Only Outreach vs. 1-to-1 Donor Picking:** We intentionally retired single-donor contact requests (`POST /requests` and `/consent/:token` return `410 Gone`) and removed `Request Contact` from Search cards so families cannot cold-message individual citizens directly; instead, one structured **Submit Blood Request** alerts all eligible nearby matches fairly.
- **Non-Emergency Chat-Only vs. Always-Unlockable Numbers:** `NORMAL` and `URGENT` requests block contact sharing (`403`) and mask donor identities (`maskDonorAlias`) in both tracker and WebSocket chat, keeping phone numbers strictly for `CRITICAL` / `SOS` emergencies where the donor checks an explicit consent box.
- **Adaptive Wave Pacing vs. Fixed 3 km Hold or Citywide Blast:** Standard requests start at `3 km` (auto-widening immediately only when `0` eligible donors live in `3 km`), `CRITICAL` starts at `>= 10 km` + blood-centre alerts, and **One-Tap SOS** reaches `40 km` immediately—while flagged unverified posts stay held at `3 km`.
- **Privacy Grid (`~1.1 km`) vs. Exact GPS Pin:** Rounding donor coordinates to 2 decimal places (`~1.1 km`) prevents pinpointing someone's home while keeping neighborhood distance ranking and map clustering accurate.
- **Centre Participation Dependency:** Live inventory, low-stock appeals, and QR verification require blood bank staff adoption—mitigated by a **multi-organization switcher** so one admin can manage multiple branches cleanly.

---

## 5. Logic of the Solution (Problem → Feature Traceability)

Every capability in Hemohub directly addresses an identified root cause:

| Identified Problem / Need | Hemohub Feature | Why It Is Necessary |
| --- | --- | --- |
| Institutional silos when banks lack rare groups/components | **Bank-First Distance-Ranked Search + Component Compatibility (`WB`, `PRBC`, `FFP`, `PLATELETS`)** | Defaults Search to public blood banks using medically accurate rules (e.g., inverted ABO compatibility for `FFP` plasma vs. red cells), while showing eligible donor availability alongside a pre-filled `Submit Blood Request` CTA. |
| Relatives searching for a distant hospital | **Reverse-Geocoded GPS Nearby + Manual Area Search + OpenStreetMap MapLibre View** | Lets users auto-resolve GPS coordinates (OpenStreetMap Nominatim + built-in directory) or type any locality remotely, rendered on OpenStreetMap raster tiles (with OpenFreeMap Liberty + radar card fallbacks) and auto-fitted nearby bounds. |
| Unsolicited cold calls, donor targeting & phone leaks | **Retired 1-to-1 Contact Requests (`410`), Anonymized Aliases & `~1.1 km` Privacy Grid** | Hides phones and removes direct contact buttons in Search (`PROTECTED`); never reveals donor phones or real names on feed cards or non-emergency chats. |
| Balancing urgent access with everyday donor privacy | **Non-Emergency Chat-Only (`ACCEPTED_PRIVATE`) vs. Emergency-Only Explicit Opt-In (`contactShareConsent`)** | Enforces chat-only coordination (`403` on `SHARE`) for `NORMAL`/`URGENT` requests, requires an unchecked explicit consent box for `CRITICAL`/`SOS` phone sharing (`24h` post-close expiry), and supports instant withdrawal/revocation. |
| Sparse areas vs. citywide broadcast spam | **Smart Expanding Waves (`3 → 5 → 10 → 20 → 40 km`), Nearest-First Batching (`≤ 100/wave`) & Open Feed** | Non-emergencies start at `3 km` and auto-expand if `0` donors exist; `CRITICAL` starts at `>= 10 km` (+ blood centres); background ticks widen unfulfilled requests; volunteers can self-initiate on the Home Feed anytime. |
| Critical emergencies needing immediate wide reach | **One-Tap SOS (`40 km` + Blood Centre Alerts) & Shareable Public Request Page (`/r/:id`)** | Immediately broadcasts across all waves up to `40 km`, notifies nearby blood-centre admins within `40 km`, and provides a privacy-safe public link for external sharing. |
| Unsafe repeat donations & ineligible donors | **Automated `90-Day (M) / 120-Day (F)` Cooldowns & `18–65` Age Checks** | Enforces recovery intervals in search, waves, appeals, camps, and QR passes; prevents age-ineligible registration and excludes resting or underage/overage donors from alerts/appeals/camps. |
| Blood brokers, money solicitation & fake posts | **Pre-Submit Warnings, Caution Ticker, `detectFlags`, `3 km` Hold, Report/Block & Super Admin Safety Panel** | Warns users live, scans requests (money + phone numbers) and chats (money mentions), holds flagged unverified requests at `3 km` until blood-centre verification, revokes/blocks on abuse, and enables suspension. |
| Manual hospital verification & donor drop-off tracking | **QR Donation Pass (30-min / 6-digit code) + Auto-Fulfillment + Lifesaver Stars** | One scan at the blood bank logs verified history, activates recovery cooldown, optionally increments stock `+1`, awards stars/tiers, and increments `units_fulfilled` (auto-closing fulfilled requests). |
| Blood bank shortages & multi-branch management | **Multi-Org Switcher, Low-Stock Appeals (`10 km`, `3/week` cap), Blood Camps (`15 km`) & Verification Queue** | Enables one admin to run multiple centres, verify nearby emergency requests, host camps, and run capped low-stock appeals when stock drops. |
| Language, role navigation & poor mobile/screen UX | **4 Languages (`en`, `te`, `hi`, `kn`), Cookie/Area Prompts, Role-Aware Portals & Responsive Portrait/PWA UI** | Auto-suggests regional languages by searched city, tailors login/navigation to role (`DONOR`, `SEEKER`, `ORG_ADMIN`, `SUPER_ADMIN`), adapts cleanly to narrow portrait screens & tablets (mobile drawer + bottom nav), and caches offline via Workbox. |

---

## 6. Implemented Platform Capabilities & Core Workflows

### Ecosystem Roles & Collaboration

```mermaid
flowchart TD
    SA["Super Admin"] -->|"Onboards centres, assigns multi-org admins, moderates reports & flags"| ORG["Blood Banks & Hospitals"]
    OA["Organization Admin (Multi-Branch Switcher)"] -->|"Updates component stock, verifies requests, sends appeals (<=3/wk), scans QR passes, hosts camps"| ORG
    ORG -->|"Public helplines, live component stock, SOS response, verified donations"| HUB["Hemohub Unified Platform"]
    DON["Individual Donors"] -->|"Availability toggle, 90/120d cooldown, private chat / emergency consent, QR pass"| HUB
    SK["Patients & Seekers"] -->|"Bank-first search, broadcast request, 1-tap SOS, real-time tracker & chat"| HUB
```

### How Unified Discovery, Smart Wave Matching & Auto-Replacement Work

```mermaid
flowchart LR
    S["Seeker (Bank-First Search, Submit Blood Request, or SOS)"] --> M["Hemohub Smart Matching"]
    M --> BB["Verified Blood Banks (Component-Matched)"]
    M --> DF["Donor Eligibility Filter (Available, Unblocked, 90/120d Cooldown, 18-65 Age)"]
    BB --> BBO["Distance-Ranked Stock + Public Phone & OSM/OpenFreeMap"]
    DF --> SP["Search: Anonymized PROTECTED Cards + Pre-Filled Request CTA"]
    DF --> WV["Waves on Submit (Normal/Urgent: 3 km or auto-widen if 0; Critical: >=10 km + Centres; SOS: 40 km)"]
    WV -->|"Flagged & Unverified"| HOLD["Held at 3 km Until Blood Centre Verifies"]
    WV -->|"Accepted"| CR["Non-Emergency: Chat-Only (Alias) / Emergency: Explicit Consent Share or Chat-Only"]
```

### Consent, Anti-Broker & Privacy Lifecycle

```mermaid
sequenceDiagram
    actor Seeker
    participant Hemohub
    actor Donor

    Seeker->>Hemohub: Submit Blood Request (OTP-Verified Mobile) or SOS
    Hemohub->>Hemohub: Run Anti-Broker Checks (Money / Phone Flags) & Match Eligible Donors
    Hemohub->>Donor: Deliver Alert / Open Feed Entry (In-App + Simulated SMS/WhatsApp)
    alt Non-Emergency Request (NORMAL / URGENT)
        Donor->>Hemohub: Accept (Chat Only - ACCEPTED_PRIVATE) or Decline
        Hemohub-->>Seeker: Open WebSocket Chat with Alias Only (Share Phone Blocked - 403)
    else Emergency Request (CRITICAL / SOS) & Explicit Consent Checked
        Donor->>Hemohub: Check Explicit Opt-In Box + Confirm Share (ACCEPTED_SHARE)
        Hemohub-->>Seeker: Unlock Name & Phone (This Requester Only) + Open Chat
    else Emergency Request with Chat Only
        Donor->>Hemohub: Accept Privately (ACCEPTED_PRIVATE)
        Hemohub-->>Seeker: Open Chat with Alias (Donor Phone Stays Hidden)
    else Donor Declines or Withdraws
        Donor->>Hemohub: Decline / Withdraw
        Hemohub-->>Seeker: Revoke Consent & Contact Immediately + Auto-Alert Replacements
    end
    Note over Seeker,Donor: Broadcast requests expire in 72h; approved access trims to 24h after close.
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
- **Structured Intake with Pre-Filled Search Context & OTP-Verified Attendee Mobile:** Pre-fills blood group and locality from Search; collects patient & attendee names, attendee phone verified inline via 6-digit OTP, component type, units (`1–10`), required date, urgency (`NORMAL`, `URGENT`, `CRITICAL`), and hospital area (`NewRequestPage`).
- **Role-Based Portals & Audit Trail:** Dedicated sign-in personas (`DONOR`, `SEEKER`, `ORG_ADMIN`, `SUPER_ADMIN`), Super Admin overview metrics, organization/admin assignment, and immutable `audit_logs` across auth, requests, inventory, donation verifications, reports, and suspensions.
- **Alerts & Simulator Drawer:** Built-in UI drawer displaying live in-app notifications alongside simulated outgoing SMS & WhatsApp messages (`SMS_SIM` / `WHATSAPP_SIM`) for zero-cost demo inspection (plus live Twilio SMS support for OTPs).

---

## 7. Assumptions, Risks & Rapid Validation Plan

### Key Assumptions
1. **Broadcast-Only Privacy & Graded Urgency Drive Donor Retention:** Everyday citizens will stay active (`isAvailable = true`) when cold 1-to-1 contact requests are disabled, normal/urgent requests keep them completely anonymous behind chat-only aliases, and personal phone numbers can only be shared during `CRITICAL`/`SOS` emergencies after checking an explicit opt-in box.
2. **Seekers Accept Chat-Only Coordination for Standard Needs:** Hospital attendants will coordinate donation logistics via real-time WebSocket chat on `NORMAL`/`URGENT` requests (and privacy-respecting `CRITICAL` responses) rather than requiring raw phone numbers upfront.
3. **Blood Centre Adoption:** Blood bank staff will adopt a single multi-branch portal to keep stock updated, verify nearby requests, trigger low-stock appeals, and scan QR/6-digit passes.
4. **Safety Guardrails Deter Abuse:** OTP verification + `detectFlags` keyword/phone detection + centre verification + user report/block sufficiently reduce fake requests and broker interference.

### Key Risks & Built-In Mitigations

| Risk | Impact | Mitigation Built / Planned |
| --- | --- | --- |
| **Two-sided cold-start** (few registered donors in a new area) | Seekers get zero local donor matches | **Blood bank stock defaults first**; compatible component matching widens matches; non-emergencies auto-widen beyond `3 km` if empty; `/r/:id` public links enable external WhatsApp sharing. |
| **Stale blood bank inventory** | Families call banks whose listed units are outdated | Displays `lastUpdated` timestamps on nearby stock; low-stock thresholds alert staff; **e-RaktKosh API sync** planned in roadmap. |
| **Alert fatigue in high-demand areas** | Frequent requests repeatedly ping the same donors | Waves start at `3 km` for non-emergencies, cap at `100` nearest donors per wave, enforce `90/120`-day rest & `3/week` low-stock appeal caps (`orgAdmin.ts`); configurable per-request wave cooldowns planned next. |
| **Emergency delay on flagged posts** | Genuine critical patients using words like `amount` or phone digits get capped at `3 km` | Flagged requests are **held at `3 km`, not deleted** (so blood-centre verification immediately unlocks `40 km`), while unflagged emergencies alert `>= 10 km` + blood centres right away. |
| **Search vs. Alert Edge Gaps in Current POC** | Unfiltered edge cases in direct search or chat | Alert matching (`matching.ts`) and appeals/camps (`orgAdmin.ts`) enforce `18–65` age and `user_blocks` SQL checks, while `blood_requests` checks both money & phone patterns (`detectFlags`); next quick patch aligns `GET /search` age/block filters and chat phone-pattern detection identically. |

### Fast, Low-Cost Validation Plan for Our Biggest Assumption
- **Biggest Assumption:** *Eliminating direct cold-requests and confining phone sharing to explicit-consent emergencies increases voluntary donor opt-in and response rates without slowing critical fulfillment.*
- **2-Week Local Pilot (~₹0 Infrastructure Beyond SMS OTP):**
  1. Partner with **1 local blood bank** and recruit **100–150 volunteers** across 1–2 dense neighborhoods/campuses (e.g., Kondapur/Madhapur) using the installable PWA.
  2. Measure **registration completion**, **donor availability retention** at Day 14, and **non-emergency `ACCEPTED_PRIVATE` chat completion rate**.
  3. Run live/simulated `CRITICAL`/SOS requests and `NORMAL`/`URGENT` requests through `3 → 40 km` waves and QR check-in to benchmark **time-to-first-acceptance**, **explicit-consent share rate in emergencies**, and **QR redemption completion rate** against traditional WhatsApp group posts.

---

## 8. Impact, Value & Measurable Success Indicators

### Stakeholder Value

| Stakeholder | Value Delivered |
| --- | --- |
| **Patients & Families** | Eliminates frantic multi-portal searching by surfacing distance-ranked blood bank stock first, auto-alerting nearby compatible donors across `3–40 km` waves, and offering 1-tap SOS with live unit progress. |
| **Voluntary Donors** | Eliminates unsolicited cold-requests from Search (`410`-retired), enforces chat-only privacy for non-emergencies, requires explicit opt-in before sharing contact even in emergencies, safeguards health (`90/120`-day rest), and recognizes impact (Lifesaver Stars). |
| **Blood Banks & Hospitals** | Streamlines multi-branch inventory updates, accelerates check-in with QR passes, enables targeted `10 km` low-stock appeals (`≤ 3/week`), and surfaces local SOS/verification queues. |
| **Communities** | Breaks regional language barriers (`en`, `te`, `hi`, `kn`), curbs blood brokers, works seamlessly on portrait phones and desktops, and caches offline for low-connectivity wards. |

### Measurable Success Indicators (KPIs)

| Metric | What It Measures | Target / Guarantee |
| --- | --- | --- |
| **Time-to-First-Response** | Minutes from posting a request/SOS to first blood-bank contact or donor acceptance | **< 10 minutes** (vs. hours of unstructured WhatsApp forwarding) |
| **Cooldown & Eligibility Compliance** | % of wave/appeal alerts sent only to donors past `90/120`-day rest and aged `18–65` | **100%** (enforced in matching queries & response APIs) |
| **Zero-Leak Privacy Rate** | % of searches & non-emergency (`NORMAL`/`URGENT`) requests keeping donor names/phones masked, plus explicit-consent gating in emergencies | **100%** (`PROTECTED` in Search, `403` on non-emergency share, `contactShareConsent` required in `CRITICAL`/`SOS`, `24h` post-close expiry) |
| **Low-Stock Appeal Cap Compliance** | Maximum blood-bank low-stock appeal alerts delivered per donor per 7 days | **≤ 3 appeals / 7 days** (plus nearest-first `3 → 40 km` wave batching capped at `100` donors/wave) |
| **Private Chat Completion Rate** | % of accepted `NORMAL`/`URGENT` and private emergency matches successfully scheduled via in-app chat without phone exchange | Validates donors unlocked *specifically* because numbers stay hidden |
| **QR Fulfillment Conversion** | % of accepted responses verified at a blood bank via QR/6-digit pass | Target **> 70%** verified completion (`units_fulfilled` auto-closed) |

---

## 9. Current POC Scope & Tech Stack

### What Is Live vs. Simulated in This POC
- **Implemented End-to-End:** Full PostgreSQL schema & migrations (`001–004`, including `contact_share_consent` emergency enforcement), role-based OTP auth (`DONOR`, `SEEKER`, `ORG_ADMIN`, `SUPER_ADMIN`), bank-first unified search + MapLibre OpenStreetMap/OpenFreeMap/radar view, retired single-donor cold requests (`410`), smart submit-time wave alerting (`3 → 40 km`) + SOS, explicit-consent emergency sharing & non-emergency chat-only coordination, WebSocket real-time alerts & chat, anti-broker flagging + report/block + Super Admin moderation, QR generation & webcam verification, multi-org portal, capped low-stock donor appeals, blood camps, 4-language `i18n` with cookie persistence, responsive portrait/desktop layout, and offline PWA caching.
- **Simulated / Seeded for Hackathon Evaluation:** Blood bank inventory starts with seeded mock e-RaktKosh data (`eraktkosh_mock` across Hyderabad & Bengaluru, editable live in the Org Portal), and non-OTP SMS/WhatsApp request notifications write to the in-app **SMS / WhatsApp Simulator Drawer** (`SMS_SIM`, `WHATSAPP_SIM`), while **Twilio SMS** is already wired for live OTP delivery (`OTP_MODE=twilio`).

### Technical Stack
- **Frontend PWA:** React, TypeScript, Vite (`vite-plugin-pwa` / Workbox), TanStack Query, `i18next` (`en`, `te`, `hi`, `kn`), MapLibre GL (with explicit ES worker serving in Nginx) + OpenStreetMap raster tiles (OpenFreeMap Liberty + distance radar fallbacks), `qrcode` + `qr-scanner`.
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
