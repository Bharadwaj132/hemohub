# Hemohub

### Unified Blood Bank Inventory & Privacy-First Individual Donor Network

> **Bridging the critical gap between hospital blood banks and willing everyday donors—safely, locally, and in the language people trust.**

---

## 1. Executive Summary

During a medical emergency, finding the right blood group in time is often a race against panic, fragmented phone calls, and outdated directories. **Hemohub** is a unified, privacy-first blood discovery and donation platform that brings together **verified blood bank stock** and **eligible, consenting individual donors** in one simple, distance-ranked experience.

Unlike existing portals that stop at institutional listings or compromise donor privacy, Hemohub empowers seekers to find blood wherever it is available—while giving individual donors complete control over when, how, and with whom their contact details are shared.

---

## 2. The Problem We Are Solving

India faces a recurring coordination gap in emergency blood access—not just because of supply shortages, but because **discovering available blood and willing donors is broken**:

- **Blood Bank Silos:** Existing national platforms such as **e-RaktKosh** focus primarily on institutional blood banks and hospitals. If nearby blood banks are out of a rare group (such as `O-` or `AB-`), families are left scrambling on social media and WhatsApp groups.
- **Broken Individual Donor Discovery:** Public donor directories frequently suffer from inactive listings, incomplete signups, or unreachable numbers, wasting precious time during emergencies.
- **Donor Privacy Concerns:** Everyday citizens hesitate to register as blood donors when platforms expose their personal phone numbers and home addresses publicly to strangers, leading to spam and unwanted calls.
- **Unsafe or Uncoordinated Requests:** Without recovery tracking, recently recovered donors are repeatedly contacted even when they are medically ineligible to donate, causing donor fatigue and safety risks.
- **Location & Language Barriers:** Searching for blood on behalf of a hospitalized relative in a different neighborhood or city is difficult when tools rely only on current GPS location or limit interfaces to English and Hindi.

---

## 3. Our Proposed Solution: Hemohub

**Hemohub** bridges the gap between institutional blood banks and community blood donors through a single, unified platform built on three core pillars:

1. **Unified Discovery (Banks + Donors Together):** A single search returns both nearby **blood banks with real-time available units** and **eligible individual donors**, ranked from closest to farthest—using either live GPS or any manually entered neighborhood.
2. **Privacy-First, Consent-Driven Connection:**
   - **Blood bank contact numbers** are public and immediately callable so families can act without delay.
   - **Individual donor identities and phone numbers stay strictly hidden** behind anonymized profiles and approximate neighborhood areas until a logged-in seeker submits a genuine request and the donor **explicitly approves** it.
   - Contact details unlock **only for that specific seeker**, and access can be withdrawn by the donor at any time.
3. **Built-In Donor Safety & Multi-Center Support:** Automated **90-day (3-month) recovery cooldowns** protect donors from being contacted too soon after donating, while blood bank administrators can manage multiple centers, track stock by blood component, and verify donations effortlessly.

### How Unified Discovery Works

```mermaid
flowchart LR
    S["Seeker Search (Blood Group + GPS or Manual Area)"] --> M["Hemohub Smart Matching"]
    M --> BB["Verified Blood Banks"]
    M --> DF["Donor Safety Filter (Available + Past 90-Day Cooldown)"]
    BB --> BBO["Distance-Ranked Stock + Public Phone and Directions"]
    DF --> DO["Anonymized Donor Card (Contact Hidden)"]
    DO --> CR["Consent-Locked Contact Request"]
```

---

## 4. Key Features Implemented

### For Blood Seekers & Families
- **Smart Blood & Component Search:** Filter by blood group (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`), blood component (Whole Blood, Red Cells, Plasma, Platelets), search radius, and optional **compatible blood group matching**.
- **Flexible Location Search (GPS + Manual Area):** Use **GPS Nearby** for immediate emergencies or **enter any neighborhood manually** (for example, searching around *Kondapur* while physically in *Ameerpet*)—with both a ranked list and an interactive map view.
- **Immediate Blood Bank Access:** View verified stock counts, public helpline numbers (one-tap call), street addresses, and map directions right away.
- **Consent-Backed Donor Requests & Chat:** Submit a structured blood request (hospital name, units needed, urgency) to eligible nearby donors. Once a donor approves, their phone number unlocks and a private **in-app chat** opens automatically for safe coordination.

### For Individual Donors
- **Simple OTP Sign-In & Profile Setup:** Quick mobile verification with privacy-preserving neighborhood selection (no exact home address shared).
- **One-Tap Availability Control:** Pause or resume visibility in search results at any time.
- **Automatic 90-Day Safety Cooldown:** Anyone who has donated within the last 3 months is automatically excluded from search results, with a clear countdown showing their next eligible date.
- **Full Consent & Revocation Control:** Approve or decline incoming requests either inside the **Donor Hub** or directly through an approval link, and revoke access whenever needed.
- **QR Donation Pass & Lifesaver Recognition:** Generate a scannable **QR pass** (plus a 6-digit backup code) to check in at a blood bank, automatically track donation history, view estimated lives impacted, and earn **Lifesaver Stars** and milestone tiers.

### For Blood Banks & Platform Administrators
- **Multi-Organization Management:** A single administrator can seamlessly manage **multiple blood banks or hospital centers** from one portal with an instant center switcher.
- **Live Inventory & Low-Stock Tracking:** Update available units across every blood group and component with quick adjustments and automatic low-stock alerts.
- **QR Donation Verification:** Scan a donor's QR pass or enter their 6-digit code to record a verified donation—automatically updating the donor's history, activating their 90-day cooldown, and optionally adding the unit to inventory.
- **Blood Camp Announcements:** Publish upcoming voluntary blood donation camps and alert eligible donors nearby.
- **Super Admin Oversight:** Onboard and verify organizations, assign administrators across centers, view network-wide metrics, and monitor an activity audit log.

### Accessibility & Regional Inclusivity
- **Regional Language Support:** Built-in support for **English, Telugu, Hindi, and Kannada**, with location-aware language suggestions when searching regional cities such as Hyderabad or Bengaluru, plus instant manual switching.
- **Installable, Offline-Ready Experience:** Works seamlessly across mobile and desktop browsers, can be installed directly onto a phone home screen like a native app, and preserves offline access to recently viewed results.

### Ecosystem Roles & Collaboration

```mermaid
flowchart TD
    SA["Super Admin"] -->|"Onboards centers and assigns admins"| ORG["Blood Banks and Hospitals"]
    OA["Organization Admin (Manages Multiple Centers)"] -->|"Updates inventory, camps, and QR check-ins"| ORG
    ORG -->|"Shares live stock, public contacts, and camp alerts"| HUB["Hemohub Unified Platform"]
    DON["Individual Donors"] -->|"Sets availability, 90-day cooldown, and consent"| HUB
    SK["Patients and Seekers"] -->|"Searches by GPS or area, requests consent, chats"| HUB
```

### Donation Verification & 90-Day Safety Loop

```mermaid
flowchart LR
    Ready["Eligible and Available Donor"] --> Pass["Generates QR Pass or 6-Digit Code"]
    Pass --> Scan["Blood Bank Staff Verifies Donation"]
    Scan --> Impact["Updates History, Stock, and Lifesaver Stars"]
    Impact --> Cooldown["90-Day Cooldown Active (Hidden from Search)"]
    Cooldown -->|"After 90 days"| Ready
```

---

## 5. How the Consent Workflow Protects Everyone

1. **Search:** A seeker searches for a blood group in a target neighborhood and sees public blood bank numbers alongside anonymized, eligible nearby donors.
2. **Request:** The logged-in seeker clicks **Request Contact**, enters hospital details, and confirms their own consent to share contact details for that request.
3. **Notify:** The donor receives an instant in-app alert (and simulated SMS/WhatsApp notification) containing a secure approval link—while their phone number remains hidden.
4. **Approve or Decline:**
   - If the donor **Approves**, their phone number unlocks **exclusively for that seeker** and private in-app chat opens.
   - If the donor **Declines** or later **Revokes**, their contact stays completely private.

```mermaid
sequenceDiagram
    actor Seeker
    participant Hemohub
    actor Donor

    Seeker->>Hemohub: Search Blood Group and Area
    Hemohub-->>Seeker: Show anonymized eligible donors (phone hidden)
    Seeker->>Hemohub: Send Contact Request (hospital, units, urgency)
    Hemohub->>Donor: Deliver In-App Alert and Approval Link
    alt Donor Approves
        Donor->>Hemohub: Approve Consent
        Hemohub-->>Seeker: Unlock Donor Phone (for this Seeker only) and Open Chat
    else Donor Declines or Revokes
        Donor->>Hemohub: Decline or Revoke Access
        Hemohub-->>Seeker: Keep Contact Hidden
    end
```

---

## 6. Key Benefits & Impact

| Stakeholder | Key Benefits |
| --- | --- |
| **Patients & Families** | Eliminates frantic multi-portal searching by combining verified blood bank stock and consenting nearby donors in one distance-ranked view. |
| **Voluntary Donors** | Encourages higher donor sign-ups by guaranteeing phone privacy, preventing spam, and safeguarding health with automatic 90-day cooldowns. |
| **Blood Banks & Hospitals** | Streamlines multi-branch inventory updates, speeds up donor check-in via QR passes, and reaches eligible nearby donors for blood camps. |
| **Communities Across Regions** | Breaks language barriers with regional language support and works smoothly even on low-end mobile devices or intermittent connections. |

---

## 7. How Hemohub Differs from e-RaktKosh

| Capability | Existing Platforms (e-RaktKosh) | Hemohub |
| --- | --- | --- |
| **Blood Bank Inventory** | Lists participating blood bank stock | Distance-ranked blood bank stock with instant call & map directions |
| **Individual Donor Discovery** | Broken or inactive individual donor search | Active, distance-ranked pool of verified, eligible individual donors |
| **Remote Area Search** | Often limited or cumbersome for cross-area needs | Effortless switching between **GPS Nearby** and **Manual Area Search** |
| **Donor Contact Privacy** | No per-request consent model | Strict consent workflow: contact hidden until donor approves for a specific seeker |
| **Post-Donation Safety** | No automated cooldown filtering in search | Automatic **90-day (3-month) cooldown** exclusion with eligibility countdown |
| **Communication** | External phone calls only | Unlockable contact + built-in **in-app chat** after consent approval |
| **Language Inclusivity** | Limited to English & Hindi | **English, Telugu, Hindi, and Kannada** with smart area-based suggestions |
| **Multi-Center Operations** | Single-facility workflows | Single admin can manage multiple blood banks + QR pass check-in |

---

## 8. Future Roadmap & Improvements

Having validated the end-to-end core platform, Hemohub can naturally expand with high-impact capabilities:

- **Live Registry Integration:** Direct data exchange with government networks such as **e-RaktKosh** so participating blood banks never need duplicate manual entry.
- **Production Messaging & Alerts:** Live **WhatsApp Business** and **SMS** delivery for instant one-tap donor responses, camp invitations, and eligibility reminders when a donor's 90-day cooldown ends.
- **Privacy-Masked Emergency Calling:** In-app voice calling and masked phone bridges so donors and seekers can coordinate urgently without ever revealing personal numbers.
- **SOS Emergency Broadcasts:** Verified high-urgency hospital escalations that notify compatible donors in expanding distance waves when critical inventory runs out.
- **Inter-Bank Stock Exchange & Expiry Alerts:** Allow blood banks to share near-expiry units across nearby centers to minimize blood wastage.
- **Verified Digital Certificates & Milestones:** Downloadable appreciation certificates and community impact milestones to further celebrate repeat voluntary donors.

---

> **Hemohub transforms emergency blood discovery from frantic guesswork into a fast, respectful, and privacy-first lifeline.**
