# Hemohub

### Unified Blood Bank Inventory & Privacy-First Individual Donor Network

> **Bridging the critical gap between hospital blood banks and willing everyday donors—safely, locally, and in the language people trust.**

---

## 1. Executive Summary

During a medical emergency, finding the right blood group in time is often a race against panic, fragmented phone calls, and outdated directories. **Hemohub** is a unified, privacy-first blood discovery, emergency broadcast, and donation platform that brings together **verified blood bank stock** and **eligible, consenting individual donors** in one simple, distance-ranked experience.

Unlike existing portals that stop at institutional listings—or directories that enable unsolicited cold calls to individual donors—Hemohub empowers seekers to contact blood banks immediately while routing donor outreach exclusively through **structured broadcast requests**, **non-emergency private in-app chat**, **emergency-only explicit opt-in contact sharing**, **sex-specific medical recovery cooldowns**, and **anti-broker guardrails**.

---

## 2. The Problem We Are Solving

India faces a recurring coordination gap in emergency blood access—not just because of supply shortages, but because **discovering available blood and willing donors is broken**:

- **Blood Bank Silos:** Existing national platforms such as **e-RaktKosh** focus primarily on institutional blood banks and hospitals. If nearby blood banks are out of a rare group (such as `O-` or `AB-`), families are left scrambling on social media and WhatsApp groups.
- **Broken Individual Donor Discovery & Alert Fatigue:** Public donor directories frequently suffer from inactive listings, unreachable numbers, or mass-broadcast spam that burns out willing donors.
- **Donor Privacy Concerns:** Everyday citizens hesitate to register as blood donors when platforms allow strangers to see or cold-request their personal phone numbers and exact home addresses indefinitely.
- **Unsafe or Uncoordinated Requests:** Without recovery and age tracking, recently donated or ineligible donors can be contacted too soon, risking donor health (including different recovery periods required for men and women).
- **Commercialization & Fraud Risks:** Unmoderated social media requests expose families to brokers demanding money, fake emergency posts, and raw phone-number harvesting.
- **Location & Language Barriers:** Searching for blood on behalf of a hospitalized relative in another neighborhood or city is difficult when tools lack accurate location resolution or limit interfaces to English and Hindi.

---

## 3. Our Proposed Solution: Hemohub

**Hemohub** bridges the gap between institutional blood banks and community blood donors through a single, unified platform built on three core pillars:

1. **Bank-First Discovery, Adaptive Waves & One-Tap SOS:**
   - Find Blood opens on nearby **blood banks with available units** first (plus **Unified Ranked**, **Eligible Donors**, and an interactive **OpenStreetMap / OpenFreeMap** map view), ranked from closest to farthest using either reverse-geocoded **GPS Nearby** or any manually entered neighborhood—with a pre-filled **Submit Blood Request** action.
   - Structured **broadcast blood requests** notify compatible donors in expanding distance waves (**3 → 5 → 10 → 20 → 40 km**): standard requests auto-step wider immediately if `0` eligible donors exist within `3 km`, `CRITICAL` emergencies start at **≥ 10 km** alongside nearby blood-centre alerts, and **one-tap SOS** alerts compatible donors and blood centres up to **40 km** right away.
2. **Privacy-By-Default, Emergency-Gated Consent:**
   - **Blood bank contact numbers** are public and immediately callable so families can act without delay.
   - **Individual donor cold-requests are disabled (`410`-retired):** donor cards in search stay anonymized (`alias` + `~1.1 km` privacy-rounded area) with contact protected; families notify nearby eligible donors together by submitting a blood request.
   - **Non-emergency (`NORMAL` / `URGENT`) coordination is strictly chat-only (`ACCEPTED_PRIVATE`):** donor phone sharing is blocked (`403`), and donor names remain masked in both the request tracker and in-app WebSocket chat.
   - **Emergency (`CRITICAL` / `SOS`) contact sharing requires explicit opt-in:** donors can still pick **Chat Only**, or check an explicit consent confirmation box (`contactShareConsent`) to reveal their name and phone exclusively to that requester while the request remains open (`+24h`), and can withdraw at any time.
3. **Built-In Medical Safety, Anti-Broker Guardrails & Multi-Center Support:**
   - Automated **90-day (male) and 120-day (female) recovery cooldowns**, **18–65 age checks**, nearest-first wave batching (`≤ 100` donors/wave), and a **3-alerts-per-7-days cap on blood-bank low-stock appeals** protect donor health and curb outreach fatigue.
   - Automated content guardrails flag money mentions (`₹`, `UPI`, etc.) or embedded phone numbers, holding flagged unverified requests to the nearest `3 km` wave until a blood centre verifies them, backed by user reporting, blocking, and Super Admin moderation.

### How Unified Discovery & Wave Matching Work

```mermaid
flowchart LR
    S["Seeker (Bank-First Search, Submit Blood Request, or SOS)"] --> M["Hemohub Smart Matching"]
    M --> BB["Verified Blood Banks"]
    M --> DF["Donor Safety Filter (Available, Age 18-65, 90/120-Day Cooldown)"]
    BB --> BBO["Distance-Ranked Stock + Public Phone, OSM Map & Directions"]
    DF --> SC["Search: PROTECTED Anonymized Donors + Pre-Filled Blood Request CTA"]
    DF --> DO["Adaptive Waves on Submit (Normal: 3+ km; Critical: >=10 km + Centres; SOS: 40 km)"]
    DO --> CR["Non-Emergency: Chat-Only (Alias) / Emergency: Explicit Consent Share or Chat-Only"]
```

---

## 4. Key Features Implemented

### For Blood Seekers & Families
- **Bank-First Blood & Component Search:** Filter by blood group (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`), blood component (Whole Blood, Red Blood Cells, Plasma, Platelets), radius (5–100 km), and optional **compatible blood group matching** across **Blood Banks** (default), **Unified Ranked**, **Eligible Donors**, and **Map View** tabs.
- **Flexible Location Search (GPS Reverse Geocoding + Interactive Map):** Click **GPS Nearby** to automatically resolve live coordinates into the real locality and city name (via OpenStreetMap Nominatim with curated built-in fallback), or **type any neighborhood manually** (for example, searching around *Kondapur* while physically in *Ameerpet*)—with an **OpenStreetMap** MapLibre view (OpenFreeMap Liberty + radar card fallbacks) that auto-fits nearby markers.
- **Structured Broadcast Requests & Public Share Links:** Jump straight from Search with pre-filled blood group and locality, verify attendee mobile via 6-digit OTP, set urgency (`NORMAL`, `URGENT`, `CRITICAL`) and required date, track real-time donor acceptance progress in **My Blood Requests**, and share a privacy-safe public request page. If an accepted donor withdraws, Hemohub automatically revokes access and alerts replacement donors.
- **One-Tap SOS Emergency Broadcast:** Immediately broadcasts across all waves up to **40 km**, notifies nearby compatible donors and blood-centre administrators within 40 km, and displays compatible nearby blood-bank stock in one view.
- **Immediate Blood Bank Access & Privacy-Protected Chat:** Call public blood bank helplines or open map directions immediately, and coordinate with accepted donors through real-time WebSocket **in-app chat** (seeing real contact details only in emergencies where a donor explicitly consented).

### For Individual Donors
- **OTP Sign-In, Role-Aware Flow & Privacy-Preserving Profile Setup:** Mobile verification via 6-digit OTP (supporting both simulator drawer and live Twilio SMS delivery) with ~1.1 km privacy-rounded home area coordinates—never exposing exact street addresses or receiving cold 1-to-1 contact requests from search.
- **One-Tap Availability & Health Safety:** Toggle visibility anytime; automated **90-day rest period for men** and **120-day rest period for women** (plus **18–65 age eligibility**) exclude resting donors from search, requests, appeals, and camps while displaying a live next-eligible countdown and capping blood-bank low-stock appeals at **3 per 7 days**.
- **Emergency-Gated Consent, Chat-Only & Instant Withdrawal:** View nearby requests in **Donor Hub** and the **Open Requests Feed**. Normal and urgent requests keep your name and mobile private via anonymized **chat-only (`ACCEPTED_PRIVATE`)** coordination; for **CRITICAL / SOS** emergencies, you choose between **Chat Only** or **Accept & Share Contact** (gated by an explicit opt-in confirmation checkbox), and can **Withdraw** anytime.
- **QR Donation Pass & Lifesaver Recognition:** Generate a scannable 30-minute **QR pass** (plus a 6-digit backup code) to check in at a blood bank, automatically track donation history, view estimated lives impacted, and earn **Lifesaver Stars** and milestone tiers.

### For Blood Banks & Platform Administrators
- **Multi-Organization Management:** A single administrator can seamlessly manage **multiple blood banks or hospital centers** from one portal with an instant center switcher.
- **Live Inventory & Capped Low-Stock Appeals:** Update available units across every blood group and component with quick adjustments and trigger **10 km low-stock donor appeals** (capped at 3 appeals per donor every 7 days).
- **SOS & Request Verification Queue:** View open patient requests and SOS emergencies within 40 km, verify genuine hospital requests so expanding waves can reach up to 40 km, and coordinate stock availability.
- **QR Donation Verification & Blood Camps:** Scan a donor's QR pass or enter their 6-digit code to record a verified donation—automatically updating history, activating the donor's recovery cooldown, and optionally adding the unit to stock—and publish blood camp announcements to nearby eligible donors.
- **Super Admin Oversight & Safety Moderation:** Onboard and verify organizations, assign administrators across centers, view network-wide metrics and audit logs, review **user reports**, inspect **flagged requests**, and suspend abusive or broker accounts.

### Accessibility, Safety & Responsive Inclusivity
- **Regional Language Support:** Built-in UI translation for **English, Telugu, Hindi, and Kannada** persisted via language cookies, with location-aware language suggestions when searching cities such as Hyderabad, Bengaluru, or New Delhi.
- **Anti-Broker & Abuse Guardrails:** Automatically flags requests (`MONEY_MENTION`, `PHONE_NUMBER`) and chat messages (`MONEY_MENTION`), restricts flagged unverified requests to the nearest 3 km wave until blood-centre verification, and lets users **report** (`ASKED_FOR_MONEY`, `FAKE_REQUEST`, `ABUSIVE`, `SPAM`, `OTHER`) or **block** other users.
- **Responsive Multi-Device & Offline-Ready PWA:** Adapts seamlessly across portrait mobile phones (compact header, 5-tab bottom bar, touch-swipe hero carousel, stacked cards), tablets (slide-out navigation drawer), and desktop monitors, while caching key views offline via Workbox.

### Ecosystem Roles & Collaboration

```mermaid
flowchart TD
    SA["Super Admin"] -->|"Onboards centers, assigns admins, moderates safety"| ORG["Blood Banks and Hospitals"]
    OA["Organization Admin (Manages Multiple Centers)"] -->|"Updates stock, sends capped appeals, camps, QR check-ins, verifies requests"| ORG
    ORG -->|"Shares live stock, public contacts, SOS support, camp alerts"| HUB["Hemohub Unified Platform"]
    DON["Individual Donors"] -->|"Sets availability, 90/120-day cooldown, private chat / emergency consent, QR pass"| HUB
    SK["Patients and Seekers"] -->|"Bank-first search, broadcast request, SOS, tracker & chat"| HUB
```

### Donation Verification & Recovery Safety Loop

```mermaid
flowchart LR
    Ready["Eligible and Available Donor (Age 18-65)"] --> Pass["Generates QR Pass or 6-Digit Code"]
    Pass --> Scan["Blood Bank Staff Verifies Donation"]
    Scan --> Impact["Updates History, Stock, and Lifesaver Stars"]
    Impact --> Cooldown["Cooldown Active: 90 Days (Male) / 120 Days (Female)"]
    Cooldown -->|"After recovery period"| Ready
```

---

## 5. How the Consent & Safety Workflow Protects Everyone

1. **Bank-First Search or Broadcast Request:** A seeker checks public blood bank stock first (calling or opening directions immediately) and submits one structured blood request / SOS when community donors are needed (widening across `3 → 5 → 10 → 20 → 40 km` waves; `CRITICAL` starts at ≥ 10 km with nearby centre alerts). Single-donor cold requests from search are retired (`410`).
2. **Guardrail & Matching:** Anti-broker checks automatically scan request notes and chat; flagged unverified requests stay capped at `3 km` until verified by a blood centre.
3. **Notify Without Exposing Contacts:** Nearby eligible donors receive real-time WebSocket in-app alerts (plus simulated SMS/WhatsApp logs, and live Twilio SMS for OTPs) while their phone numbers and identities stay protected.
4. **Respond by Urgency & Explicit Consent:**
   - **Non-Emergency (`NORMAL` / `URGENT`):** Donors accept via **Chat Only (`ACCEPTED_PRIVATE`)** or decline; real names and phone numbers remain hidden behind aliases in tracker views and chat.
   - **Emergency (`CRITICAL` / `SOS`):** Donors can choose **Chat Only**, or check an **explicit opt-in consent box** (`Accept & Share Contact`) to share their name and phone exclusively with that requester while open (`+24h`).
   - **Decline or Withdraw Anytime:** Withdrawing immediately revokes share consent, removes contact details, and auto-alerts replacement donors.

```mermaid
sequenceDiagram
    actor Seeker
    participant Hemohub
    actor Donor

    Seeker->>Hemohub: Submit Blood Request (OTP Verified) or SOS
    Hemohub->>Hemohub: Filter Eligible Donors and Run Anti-Broker Checks
    Hemohub->>Donor: Deliver Wave Alert / Open Feed Entry (Contact Stays Private)
    alt Non-Emergency Request (NORMAL / URGENT)
        Donor->>Hemohub: Accept Privately (Chat Only - ACCEPTED_PRIVATE)
        Hemohub-->>Seeker: Open Chat with Anonymized Alias (Contact Share Blocked)
    else Emergency Request (CRITICAL / SOS) with Explicit Consent
        Donor->>Hemohub: Check Opt-In Consent + Confirm Share (ACCEPTED_SHARE)
        Hemohub-->>Seeker: Unlock Donor Name & Phone (This Requester Only) + Open Chat
    else Emergency Request with Chat Only
        Donor->>Hemohub: Accept Privately (Chat Only)
        Hemohub-->>Seeker: Open Chat (Donor Name Masked & Phone Hidden)
    else Donor Declines or Withdraws
        Donor->>Hemohub: Decline / Withdraw
        Hemohub-->>Seeker: Revoke Consent Immediately and Auto-Alert Replacement Donors
    end
```

---

## 6. Key Benefits & Impact

| Stakeholder | Key Benefits |
| --- | --- |
| **Patients & Families** | Eliminates frantic multi-portal searching by surfacing verified blood bank stock first, auto-alerting compatible donors across expanding `3–40 km` waves, and offering one-tap SOS in a single distance-ranked view. |
| **Voluntary Donors** | Eliminates unsolicited single-donor cold-requests, enforces anonymized chat-only coordination on non-emergencies, requires explicit opt-in consent before sharing contact in emergencies, caps bank low-stock appeals (`3/week`), and enforces `90/120`-day rest. |
| **Blood Banks & Hospitals** | Streamlines multi-branch inventory updates, speeds up donor check-in via QR passes, verifies local emergency requests, and runs targeted `10 km` low-stock donor appeals and `15 km` camp alerts. |
| **Communities Across Regions** | Breaks language barriers across 4 Indian languages, protects against blood brokers with automated flagging and reporting, adapts to any phone/tablet/desktop display, and works offline-first on low-end devices. |

---

## 7. How Hemohub Differs from e-RaktKosh

| Capability | Existing Platforms (e-RaktKosh) | Hemohub |
| --- | --- | --- |
| **Blood Bank Inventory** | Lists participating blood bank stock | Bank-first distance-ranked stock with instant call, **OpenStreetMap** map & directions |
| **Individual Donor Discovery** | Broken or inactive individual donor search | Active, anonymized pool (`~1.1 km` grid) reached via adaptive `3–40 km` waves & 1-tap SOS |
| **Remote & GPS Location Search** | Limited or cumbersome for cross-area needs | Reverse-geocoded **GPS Nearby** (real locality/city) + **Manual Area Search** + Request handoff |
| **Donor Contact Privacy** | No structured consent or urgency gating | **Zero cold 1-to-1 requests**, non-emergency **chat-only**, emergency **explicit opt-in share** |
| **Post-Donation & Age Safety** | No automated eligibility filtering in search | Automated **90-day (M) / 120-day (F) cooldown**, 18–65 age check & `3/wk` appeal cap |
| **Anti-Broker & Abuse Safety** | No automated commercialization guardrails | Auto-flagging of money/phone leaks, `3 km` unverified hold, report & block + admin moderation |
| **Communication** | External phone calls only | Privacy-masked **WebSocket in-app chat** + optional emergency phone unlock after opt-in |
| **Language & Device UX** | Limited to English & Hindi; desktop-centric | **English, Telugu, Hindi, Kannada** with area prompts + **responsive portrait/mobile PWA** |
| **Multi-Center Operations** | Single-facility workflows | Multi-branch admin switcher, SOS verification queue, low-stock appeals & QR check-in |

---

## 8. Future Roadmap & Improvements

Having validated the end-to-end core platform, Hemohub can naturally expand with high-impact capabilities:

- **Live Registry Integration:** Direct data exchange with government networks such as **e-RaktKosh** so participating blood banks never need duplicate manual entry.
- **Production WhatsApp & Eligibility Reminders:** Live **WhatsApp Business** messaging (alongside the already-integrated Twilio SMS OTP flow) for one-tap donor alert responses, camp invitations, and notifications when a donor's cooldown ends.
- **Privacy-Masked Emergency Calling:** In-app voice calling and masked phone bridges so donors and seekers can coordinate urgently without ever revealing personal numbers.
- **Inter-Bank Stock Exchange & Expiry Alerts:** Allow blood banks to share near-expiry units across nearby centers to minimize blood wastage.
- **Verified Digital Certificates & Milestones:** Downloadable appreciation certificates and community impact milestones to further celebrate repeat voluntary donors.

---

> **Hemohub transforms emergency blood discovery from frantic guesswork into a fast, respectful, and privacy-first lifeline.**
