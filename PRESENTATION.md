# Hemohub

### Unified Blood Bank Inventory & Privacy-First Individual Donor Network

> **Bridging the critical gap between hospital blood banks and willing everyday donors—safely, locally, and in the language people trust.**

---

## 1. Executive Summary

During a medical emergency, finding the right blood group in time is often a race against panic, fragmented phone calls, and outdated directories. **Hemohub** is a unified, privacy-first blood discovery, emergency broadcast, and donation platform that brings together **verified blood bank stock** and **eligible, consenting individual donors** in one simple, distance-ranked experience.

Unlike existing portals that stop at institutional listings or compromise donor privacy, Hemohub empowers seekers to find blood wherever it is available—while protecting individual donors with strict per-request consent, chat-only response options, medical recovery cooldowns, and anti-broker guardrails.

---

## 2. The Problem We Are Solving

India faces a recurring coordination gap in emergency blood access—not just because of supply shortages, but because **discovering available blood and willing donors is broken**:

- **Blood Bank Silos:** Existing national platforms such as **e-RaktKosh** focus primarily on institutional blood banks and hospitals. If nearby blood banks are out of a rare group (such as `O-` or `AB-`), families are left scrambling on social media and WhatsApp groups.
- **Broken Individual Donor Discovery & Alert Fatigue:** Public donor directories frequently suffer from inactive listings, unreachable numbers, or mass-broadcast spam that burns out willing donors.
- **Donor Privacy Concerns:** Everyday citizens hesitate to register as blood donors when platforms expose their personal phone numbers and exact home addresses publicly to strangers, leading to spam and unwanted calls.
- **Unsafe or Uncoordinated Requests:** Without recovery and age tracking, recently donated or ineligible donors can be contacted too soon, risking donor health (including different recovery periods required for men and women).
- **Commercialization & Fraud Risks:** Unmoderated social media requests expose families to brokers demanding money, fake emergency posts, and raw phone-number harvesting.
- **Location & Language Barriers:** Searching for blood on behalf of a hospitalized relative in another neighborhood or city is difficult when tools lack accurate location resolution or limit interfaces to English and Hindi.

---

## 3. Our Proposed Solution: Hemohub

**Hemohub** bridges the gap between institutional blood banks and community blood donors through a single, unified platform built on three core pillars:

1. **Unified Discovery, Expanding Waves & One-Tap SOS:**
   - A single search returns both nearby **blood banks with available units** and **eligible individual donors**, ranked from closest to farthest—using either reverse-geocoded **GPS Nearby** or any manually entered neighborhood.
   - Structured **broadcast blood requests** notify compatible donors gradually in expanding distance waves (**3 → 5 → 10 → 20 → 40 km**), while **one-tap SOS** alerts compatible donors and nearby blood centres up to **40 km** immediately.
2. **Privacy-First, Consent-Driven Connection:**
   - **Blood bank contact numbers** are public and immediately callable so families can act without delay.
   - **Individual donor identities and phone numbers stay strictly hidden** behind anonymized aliases and ~1.1 km privacy-rounded coordinates until a signed-in seeker submits a request and the donor **explicitly approves** it.
   - When answering broadcast requests, donors can choose either to **share their phone number** (`ACCEPTED_SHARE`) or keep their number completely hidden and coordinate via **in-app chat only** (`ACCEPTED_PRIVATE`), and can withdraw or revoke access at any time.
3. **Built-In Medical Safety, Anti-Broker Guardrails & Multi-Center Support:**
   - Automated **90-day (male) and 120-day (female) recovery cooldowns**, **18–65 age checks**, and a **3-alerts-per-7-days cap** protect donor health and prevent spam.
   - Automated content guardrails flag money mentions or embedded phone numbers, holding flagged unverified requests to the nearest 3 km wave until a blood centre verifies them, backed by user reporting, blocking, and Super Admin moderation.

### How Unified Discovery & Wave Matching Work

```mermaid
flowchart LR
    S["Seeker (Search, Request Form, or SOS)"] --> M["Hemohub Smart Matching"]
    M --> BB["Verified Blood Banks"]
    M --> DF["Donor Safety Filter (Available, Age 18-65, 90/120-Day Cooldown, Weekly Cap)"]
    BB --> BBO["Distance-Ranked Stock + Public Phone and Directions"]
    DF --> DO["Anonymized Donor Card or Expanding Waves (3 to 40 km)"]
    DO --> CR["Consent-Locked Contact Request or Chat-Only Response"]
```

---

## 4. Key Features Implemented

### For Blood Seekers & Families
- **Smart Blood & Component Search:** Filter by blood group (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`), blood component (Whole Blood, Red Blood Cells, Plasma, Platelets), radius (5–100 km), and optional **compatible blood group matching**.
- **Flexible Location Search (GPS Reverse Geocoding + Manual Area):** Click **GPS Nearby** to automatically resolve live coordinates into the real locality and city name (via OpenStreetMap Nominatim with curated built-in fallback), or **type any neighborhood manually** (for example, searching around *Kondapur* while physically in *Ameerpet*)—with both a ranked feed and an interactive MapLibre map view.
- **Structured Broadcast Requests & Public Share Links:** Create requests with patient and attendee details, OTP-verified attendee mobile, required date, urgency (`NORMAL`, `URGENT`, `CRITICAL`), live fulfillment progress tracking, and a shareable public request page. If an accepted donor withdraws, Hemohub automatically revokes access and alerts replacement donors.
- **One-Tap SOS Emergency Broadcast:** Immediately broadcasts across all waves up to **40 km**, notifies nearby compatible donors and blood-centre administrators within 40 km, and displays compatible nearby blood-bank stock in one view.
- **Immediate Blood Bank Access & Consent-Backed Chat:** Call public blood bank helplines or open map directions immediately, and coordinate with approved donors through real-time WebSocket **in-app chat**.

### For Individual Donors
- **OTP Sign-In & Privacy-Preserving Profile Setup:** Mobile verification via 6-digit OTP (supporting both on-screen/drawer demo mode and live Twilio SMS delivery) with ~1.1 km privacy-rounded home area coordinates—never exposing exact street addresses.
- **One-Tap Availability & Alert Fatigue Protection:** Toggle visibility anytime, backed by a **maximum of 3 broadcast alerts per 7 days** per donor.
- **Sex-Specific Medical Cooldown & Age Safety:** Enforces a **90-day rest period for men** and **120-day rest period for women** (plus **18–65 age eligibility**), automatically excluding resting donors from search and alerts while displaying a next-eligible countdown.
- **Full Consent, Chat-Only & Revocation Control:** Approve or decline 1-to-1 requests via the **Donor Hub** or secure approval link; respond to broadcast alerts by either **sharing your phone** or choosing **chat-only (phone stays private)**; and withdraw or revoke access anytime.
- **QR Donation Pass & Lifesaver Recognition:** Generate a scannable **QR pass** (plus a 6-digit backup code) to check in at a blood bank, automatically track donation history, view estimated lives impacted, and earn **Lifesaver Stars** and milestone tiers.

### For Blood Banks & Platform Administrators
- **Multi-Organization Management:** A single administrator can seamlessly manage **multiple blood banks or hospital centers** from one portal with an instant center switcher.
- **Live Inventory & Low-Stock Tracking:** Update available units across every blood group and component with quick adjustments and automatic low-stock alerts.
- **SOS & Request Verification Queue:** View open patient requests and SOS emergencies within 40 km, verify genuine hospital requests so expanding waves can reach up to 40 km, and coordinate stock availability.
- **QR Donation Verification & Blood Camps:** Scan a donor's QR pass or enter their 6-digit code to record a verified donation—automatically updating history, activating the donor's recovery cooldown, and optionally adding the unit to stock—and publish blood camp announcements to nearby eligible donors.
- **Super Admin Oversight & Safety Moderation:** Onboard and verify organizations, assign administrators across centers, view network-wide metrics and audit logs, review **user reports**, inspect **flagged requests**, and suspend abusive or broker accounts.

### Accessibility, Safety & Regional Inclusivity
- **Regional Language Support:** Built-in UI translation for **English, Telugu, Hindi, and Kannada**, with location-aware language suggestions when searching cities such as Hyderabad, Bengaluru, or New Delhi, plus instant manual switching.
- **Anti-Broker & Abuse Guardrails:** Automatically flags requests and chat messages mentioning money/UPI/fees or embedded phone numbers (`detectFlags`), restricts flagged unverified requests to the nearest 3 km wave until blood-centre verification, and lets users **report** (`ASKED_FOR_MONEY`, `FAKE_REQUEST`, `ABUSIVE`, `SPAM`, `OTHER`) or **block** other users.
- **Installable, Offline-Ready PWA:** Works across mobile and desktop browsers, installs to a phone home screen like a native app, and caches recently viewed search, camp, location, and request responses for intermittent connectivity.

### Ecosystem Roles & Collaboration

```mermaid
flowchart TD
    SA["Super Admin"] -->|"Onboards centers, assigns admins, moderates safety"| ORG["Blood Banks and Hospitals"]
    OA["Organization Admin (Manages Multiple Centers)"] -->|"Updates stock, camps, QR check-ins, verifies requests"| ORG
    ORG -->|"Shares live stock, public contacts, SOS support, camp alerts"| HUB["Hemohub Unified Platform"]
    DON["Individual Donors"] -->|"Sets availability, 90/120-day cooldown, consent, QR pass"| HUB
    SK["Patients and Seekers"] -->|"Searches by GPS or area, sends SOS or broadcast, chats"| HUB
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

1. **Search or Broadcast:** A seeker either searches a target locality (seeing public blood bank helplines alongside anonymized eligible donors) or submits a structured broadcast / SOS request (widening in `3 → 5 → 10 → 20 → 40 km` waves).
2. **Guardrail & Request:** Anti-broker checks automatically scan request notes and chat for money mentions or phone leaks; flagged unverified requests remain capped at 3 km until a blood centre verifies them.
3. **Notify:** Eligible donors receive real-time WebSocket in-app alerts (plus simulated SMS/WhatsApp logs, and real SMS OTPs when Twilio is configured) while their phone numbers stay hidden.
4. **Respond with Granular Privacy:**
   - **Share Phone:** Unlocks the donor's phone exclusively for that seeker and opens private in-app chat.
   - **Chat Only (`ACCEPTED_PRIVATE`):** Opens private in-app chat while keeping the donor's phone number hidden.
   - **Decline, Withdraw, or Revoke:** Keeps contact strictly private; if an accepted donor withdraws, Hemohub automatically notifies replacement donors.

```mermaid
sequenceDiagram
    actor Seeker
    participant Hemohub
    actor Donor

    Seeker->>Hemohub: Search Area or Submit Blood Request / SOS
    Hemohub->>Hemohub: Filter Eligible Donors and Run Anti-Broker Checks
    Hemohub-->>Seeker: Show Public Bank Stock + Anonymized Donors (Phone Hidden)
    Hemohub->>Donor: Deliver Alert / Consent Link (Max 3 Alerts per 7 Days)
    alt Donor Shares Number
        Donor->>Hemohub: Approve and Share Phone
        Hemohub-->>Seeker: Unlock Donor Phone (This Seeker Only) + Open Chat
    else Donor Chooses Chat Only
        Donor->>Hemohub: Accept Privately (Chat Only)
        Hemohub-->>Seeker: Open Chat (Donor Phone Remains Hidden)
    else Donor Declines, Withdraws, or Revokes
        Donor->>Hemohub: Decline / Withdraw / Revoke
        Hemohub-->>Seeker: Hide Contact and Auto-Alert Replacement Donors
    end
```

---

## 6. Key Benefits & Impact

| Stakeholder | Key Benefits |
| --- | --- |
| **Patients & Families** | Eliminates frantic multi-portal searching by combining verified blood bank stock, expanding-wave donor alerts, and one-tap SOS in one distance-ranked view. |
| **Voluntary Donors** | Encourages higher donor sign-ups through strict phone privacy (including chat-only acceptance), weekly alert caps, and medically sound 90/120-day recovery cooldowns. |
| **Blood Banks & Hospitals** | Streamlines multi-branch inventory updates, speeds up donor check-in via QR passes, verifies local emergency requests, and alerts nearby donors for blood camps and SOS needs. |
| **Communities Across Regions** | Breaks language barriers across 4 Indian languages, protects against blood brokers with automated flagging and reporting, and works offline-first on low-end devices. |

---

## 7. How Hemohub Differs from e-RaktKosh

| Capability | Existing Platforms (e-RaktKosh) | Hemohub |
| --- | --- | --- |
| **Blood Bank Inventory** | Lists participating blood bank stock | Distance-ranked blood bank stock with instant call & map directions |
| **Individual Donor Discovery** | Broken or inactive individual donor search | Active, distance-ranked pool + expanding waves (`3–40 km`) & 1-tap SOS |
| **Remote & GPS Location Search** | Limited or cumbersome for cross-area needs | Reverse-geocoded **GPS Nearby** (shows real locality/city) + **Manual Area Search** |
| **Donor Contact Privacy** | No per-request consent model | Strict consent workflow: phone hidden until approved, with **chat-only** option |
| **Post-Donation & Age Safety** | No automated eligibility filtering in search | Automated **90-day (M) / 120-day (F) cooldown**, 18–65 age check & weekly alert cap |
| **Anti-Broker & Abuse Safety** | No automated commercialization guardrails | Auto-flagging of money/phone leaks, centre verification, report & block + admin moderation |
| **Communication** | External phone calls only | Unlockable contact + real-time **WebSocket in-app chat** after consent |
| **Language Inclusivity** | Limited to English & Hindi | **English, Telugu, Hindi, and Kannada** with smart area-based suggestions |
| **Multi-Center Operations** | Single-facility workflows | Multi-branch admin switcher, SOS verification queue & QR pass check-in |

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
