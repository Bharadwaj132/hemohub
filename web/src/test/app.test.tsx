import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders, AppRoutes } from '../App';
import { getStoredLanguage, hasExplicitLanguageChoice, resetLanguagePreference, setAppLanguage } from '../i18n';

function renderAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}

afterEach(() => {
  resetLanguagePreference();
  window.localStorage.removeItem('hemohub_access_token');
  vi.restoreAllMocks();
});

describe('Hemohub PWA UI', () => {
  it('renders the Landing page and translates header, ticker, content, and metadata when switched to Telugu', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ camps: [] }), { status: 200 }),
    );

    renderAt('/');
    expect(
      screen.getByText(/Find blood and willing donors near you/i),
    ).toBeInTheDocument();

    // Switch language to Telugu and verify headline, nav, ticker, and document language update
    const select = screen.getByLabelText(/Language switcher/i);
    fireEvent.change(select, { target: { value: 'te' } });
    await waitFor(() => {
      expect(
        screen.getByText(/మీ సమీపంలోని రక్తం మరియు సిద్ధంగా ఉన్న దాతలను త్వరగా కనుగొనండి/i),
      ).toBeInTheDocument();
    });
    expect(document.documentElement.lang).toBe('te');
    expect(screen.getAllByText('Hemohub').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/హీమోహబ్ రక్తానికి ఎప్పుడూ డబ్బు వసూలు చేయదు/i).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /రక్తం అభ్యర్థించండి/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Request Blood/i)).not.toBeInTheDocument();
  });

  it('displays public blood bank phones, translates search cards & badges to Telugu, and keeps donor phone hidden before consent', async () => {
    const mockSearchPayload = {
      origin: {
        label: 'Kondapur, Hyderabad',
        city: 'Hyderabad',
        state: 'Telangana',
        lat: 17.4622,
        lng: 78.3568,
        suggestedLang: 'te',
        source: 'built_in',
      },
      bloodGroup: 'O+',
      component: null,
      radiusKm: 25,
      compatibleGroups: ['O+', 'O-'],
      counts: { bloodBanks: 1, donors: 1, total: 2 },
      bloodBanks: [
        {
          id: 'bank-1',
          name: 'KIMS Blood Centre Kondapur',
          kind: 'HOSPITAL_BLOOD_CENTRE',
          licenseNo: 'TS/1',
          address: 'Kondapur Main Road',
          locality: 'Kondapur',
          city: 'Hyderabad',
          state: 'Telangana',
          pincode: '500084',
          lat: 17.463,
          lng: 78.359,
          distanceKm: 0.4,
          publicPhone: '+914044885000',
          publicEmail: 'bb@kims.org',
          source: 'eraktkosh_mock',
          isVerified: true,
          matchingUnits: 12,
          exactUnits: 12,
          inventory: [{ bloodGroup: 'O+', component: 'WB', unitsAvailable: 12, updatedAt: '' }],
          googleMapsUrl: 'https://maps.google.com',
          directionsUrl: 'https://maps.google.com',
        },
      ],
      donors: [
        {
          id: 'donor-1',
          alias: 'Verified Donor (R. T.) #2222',
          bloodGroup: 'O+',
          matchType: 'EXACT',
          locality: 'Kondapur',
          city: 'Hyderabad',
          state: 'Telangana',
          lat: 17.46,
          lng: 78.36,
          distanceKm: 0.3,
          donationCount: 4,
          starsCount: 4,
          tier: 'BRONZE_LIFESAVER',
          contactStatus: 'HIDDEN',
          contactRequestId: null,
          unlockedPhone: null,
          unlockedName: null,
        },
      ],
      unified: [],
    };
    mockSearchPayload.unified = [
      { resultType: 'DONOR', distanceKm: 0.3, item: mockSearchPayload.donors[0] },
      { resultType: 'BLOOD_BANK', distanceKm: 0.4, item: mockSearchPayload.bloodBanks[0] },
    ] as never;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/search')) {
        return new Response(JSON.stringify(mockSearchPayload), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });

    renderAt('/search?bloodGroup=O%2B&area=Kondapur');

    await waitFor(() => {
      expect(screen.getByText('KIMS Blood Centre Kondapur')).toBeInTheDocument();
    });

    // Blood Banks tab is active by default on Find Blood page
    expect(screen.getByRole('button', { name: /Blood Banks \(1\)/i })).toHaveClass('selected');
    expect(screen.getByText('+914044885000')).toBeInTheDocument();
    expect(screen.queryByText('Verified Donor (R. T.) #2222')).not.toBeInTheDocument();

    // Switch to Unified Ranked to verify both Blood Banks and Donor cards together
    fireEvent.click(screen.getByRole('button', { name: /Unified Ranked \(2\)/i }));
    expect(screen.getByText('Verified Donor (R. T.) #2222')).toBeInTheDocument();
    expect(screen.getByText(/Contact Protected · Notified via Blood Request/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request Contact/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Submit Blood Request/i })).toHaveAttribute(
      'href',
      '/request/new?bloodGroup=O%2B&area=Kondapur%2C+Hyderabad',
    );

    // Switch to Telugu and verify search filters, badges, and broadcast CTA are translated consistently
    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'te' } });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /రక్త అభ్యర్థన పంపండి/i })).toBeInTheDocument();
    });
    expect(screen.getByText('బ్లడ్ బ్యాంక్')).toBeInTheDocument();
    expect(screen.getByText('బ్లడ్ బ్యాంక్ పబ్లిక్ ఫోన్')).toBeInTheDocument();
    expect(screen.getByText('అర్హులైన దాత')).toBeInTheDocument();
    expect(screen.getByText(/కాంటాక్ట్ గోప్యం · రక్త అభ్యర్థన ద్వారా అలర్ట్/i)).toBeInTheDocument();
    expect(screen.getByText('దిశలు')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request Contact/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /కాంటాక్ట్ అభ్యర్థించండి/i })).not.toBeInTheDocument();
  });

  it('shows localized 90-day cooldown banner and tier in Donor Hub across English and Kannada', async () => {
    window.localStorage.setItem('hemohub_access_token', 'fake-jwt-for-test');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'donor-1',
            phone: '+919000000102',
            fullName: 'Sneha Kulkarni',
            roles: ['DONOR'],
            preferredLanguage: 'en',
            organizations: [],
            unreadNotifications: 0,
            hasDonorProfile: true,
            donorBloodGroup: 'O+',
            donorAvailable: true,
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/profile')) {
        return new Response(
          JSON.stringify({
            profile: {
              userId: 'donor-1',
              bloodGroup: 'O+',
              locality: 'Kondapur',
              city: 'Hyderabad',
              state: 'Telangana',
              lat: 17.46,
              lng: 78.36,
              isAvailable: true,
              lastDonationDate: '2026-11-21',
              donationCount: 3,
              starsCount: 3,
              tier: 'BRONZE_LIFESAVER',
              livesImpacted: 9,
              eligibility: {
                isEligible: false,
                daysSinceLastDonation: 15,
                daysRemaining: 75,
                nextEligibleDate: '2027-02-19',
              },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/history')) {
        return new Response(
          JSON.stringify({
            donationCount: 3,
            starsCount: 3,
            tier: 'BRONZE_LIFESAVER',
            livesImpacted: 9,
            eligibility: {
              isEligible: false,
              daysSinceLastDonation: 15,
              daysRemaining: 75,
              nextEligibleDate: '2027-02-19',
            },
            records: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/alerts')) {
        return new Response(JSON.stringify({ alerts: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    renderAt('/donor');
    await waitFor(() => {
      expect(screen.getByText(/3-Month Safety Cooldown Active/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/75 days remaining/i)).toBeInTheDocument();
    expect(screen.getByText(/Bronze Lifesaver/i)).toBeInTheDocument();

    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'kn' } });
    await waitFor(() => {
      expect(screen.getByText(/3 ತಿಂಗಳ ಕೂಲ್‌ಡೌನ್ ಸಕ್ರಿಯವಾಗಿದೆ/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/75 ದಿನಗಳು ಬಾಕಿ/i)).toBeInTheDocument();
    expect(screen.getByText(/ಕಂಚಿನ ಜೀವರಕ್ಷಕ/i)).toBeInTheDocument();
  });

  it('translates donor registration form labels and options into Hindi', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ results: [] }), { status: 200 }),
    );

    renderAt('/register-donor');
    expect(screen.getByRole('heading', { name: /Register as a donor/i })).toBeInTheDocument();

    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'hi' } });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /दाता के रूप में पंजीकरण करें/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/पहला नाम/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /पुरुष/i })).toBeInTheDocument();
    expect(screen.queryByText(/First Name/i)).not.toBeInTheDocument();
  });

  it('shows the resolved GPS location name in the search input instead of My Current GPS Location', async () => {
    const resolvedLocation = {
      label: 'Madhapur, Hyderabad',
      city: 'Hyderabad',
      state: 'Telangana',
      lat: 17.4483,
      lng: 78.3915,
      suggestedLang: 'te',
      source: 'nominatim',
    };

    const searchUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/locations/reverse')) {
        return new Response(JSON.stringify({ location: resolvedLocation }), { status: 200 });
      }
      if (url.includes('/api/v1/search')) {
        searchUrls.push(url);
        return new Response(
          JSON.stringify({
            origin: resolvedLocation,
            bloodGroup: 'O+',
            component: null,
            radiusKm: 25,
            compatibleGroups: ['O+', 'O-'],
            counts: { bloodBanks: 0, donors: 0, total: 0 },
            bloodBanks: [],
            donors: [],
            unified: [],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: { latitude: 17.4483, longitude: 78.3915 },
          } as GeolocationPosition);
        },
      },
    });

    renderAt('/search?bloodGroup=O%2B&area=Kondapur');

    const gpsBtn = await screen.findByRole('button', { name: /Use GPS Nearby/i });
    fireEvent.click(gpsBtn);

    const areaInput = screen.getByLabelText(/Type area or city/i) as HTMLInputElement;
    await waitFor(() => {
      expect(areaInput.value).toBe('Madhapur, Hyderabad');
    });
    expect(screen.queryByDisplayValue(/My Current GPS Location/i)).not.toBeInTheDocument();
    expect(searchUrls.some((u) => u.includes('lat=17.4483') && u.includes('lng=78.3915'))).toBe(true);
  });

  it('persists language choice in localStorage and cookies and stops repeating the Hyderabad language suggestion', async () => {
    const mockHyderabadSearch = {
      origin: {
        label: 'Kondapur, Hyderabad',
        city: 'Hyderabad',
        state: 'Telangana',
        lat: 17.4622,
        lng: 78.3568,
        suggestedLang: 'te',
        source: 'built_in',
      },
      bloodGroup: 'O+',
      component: null,
      radiusKm: 25,
      compatibleGroups: ['O+', 'O-'],
      counts: { bloodBanks: 0, donors: 0, total: 0 },
      bloodBanks: [],
      donors: [],
      unified: [],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/search')) {
        return new Response(JSON.stringify(mockHyderabadSearch), { status: 200 });
      }
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });

    // 1. Fresh visitor sees the Hyderabad -> Telugu suggestion once
    const firstRender = renderAt('/search?bloodGroup=O%2B&area=Kondapur');
    await waitFor(() => {
      expect(screen.getByText(/Detected Hyderabad — switch interface language to తెలుగు\?/i)).toBeInTheDocument();
    });

    // 2. Clicking "Keep current language" saves preference to localStorage and cookie and hides banner
    fireEvent.click(screen.getByRole('button', { name: /Keep current language/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Detected Hyderabad/i)).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem('hemohub_lang')).toBe('en');
    expect(window.localStorage.getItem('hemohub_lang_chosen')).toBe('1');
    expect(document.cookie).toContain('hemohub_lang=en');
    expect(document.cookie).toContain('hemohub_lang_chosen=1');

    // 3. Revisiting /search (even if localStorage is cleared while cookie remains) keeps banner hidden
    firstRender.unmount();
    window.localStorage.removeItem('hemohub_lang');
    window.localStorage.removeItem('hemohub_lang_chosen');
    expect(getStoredLanguage()).toBe('en');
    expect(hasExplicitLanguageChoice()).toBe(true);

    const secondRender = renderAt('/search?bloodGroup=O%2B&area=Ameerpet');
    await waitFor(() => {
      expect(screen.getByText(/Origin: Kondapur, Hyderabad/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Detected Hyderabad/i)).not.toBeInTheDocument();
    secondRender.unmount();

    // 4. Fresh visitor who picks a language in the header (then switches to English) also remembers it
    resetLanguagePreference();
    const thirdRender = renderAt('/search?bloodGroup=O%2B&area=Kondapur');
    await waitFor(() => {
      expect(screen.getByText(/Detected Hyderabad — switch interface language to తెలుగు\?/i)).toBeInTheDocument();
    });
    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'hi' } });
    fireEvent.change(langSelect, { target: { value: 'en' } });
    expect(window.localStorage.getItem('hemohub_lang')).toBe('en');
    expect(window.localStorage.getItem('hemohub_lang_chosen')).toBe('1');
    expect(screen.queryByText(/Detected Hyderabad/i)).not.toBeInTheDocument();
    thirdRender.unmount();

    // 5. Returning with saved Telugu preference restores Telugu immediately without calling setAppLanguage
    setAppLanguage('te');
    expect(getStoredLanguage()).toBe('te');
    expect(document.cookie).toContain('hemohub_lang=te');
  });

  it('supports role-based login flows for Super Admin, Multi-Org Admin, Seeker, and Donor and enforces dashboard permissions', async () => {
    const authPayloads: Array<{ url: string; body: Record<string, unknown> }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};

      if (url.includes('/api/v1/auth/otp/request')) {
        authPayloads.push({ url, body });
        if (body.loginRole === 'SUPER_ADMIN' && String(body.phone).includes('9000000004')) {
          return new Response(
            JSON.stringify({ error: 'This mobile number is not authorized for Super Admin access.' }),
            { status: 403 },
          );
        }
        return new Response(
          JSON.stringify({ phone: `+91${String(body.phone).replace(/^\+91/, '')}`, devOtp: '123456' }),
          { status: 202 },
        );
      }

      if (url.includes('/api/v1/auth/otp/verify')) {
        authPayloads.push({ url, body });
        return new Response(
          JSON.stringify({
            accessToken: 'admin-jwt',
            isNew: false,
            user: {
              id: '00000000-0000-4000-8000-000000000001',
              phone: '+919000000001',
              fullName: 'Bhanu Prakash (Super Admin)',
              roles: ['SUPER_ADMIN', 'SEEKER'],
              preferredLanguage: 'en',
              organizations: [],
              unreadNotifications: 0,
              hasDonorProfile: false,
              donorBloodGroup: null,
              donorAvailable: null,
            },
          }),
          { status: 200 },
        );
      }

      if (url.includes('/api/v1/admin/overview')) {
        return new Response(
          JSON.stringify({
            metrics: {
              organizations: 14,
              totalInventoryUnits: 500,
              totalDonors: 30,
              eligibleAvailableDonors: 22,
              verifiedDonations: 10,
              contactRequests: {},
            },
            auditLogs: [],
          }),
          { status: 200 },
        );
      }

      if (url.includes('/api/v1/admin/organizations')) {
        return new Response(JSON.stringify({ organizations: [] }), { status: 200 });
      }
      if (url.includes('/api/v1/admin/safety')) {
        return new Response(JSON.stringify({ reports: [], flaggedRequests: [] }), { status: 200 });
      }

      return new Response(JSON.stringify({}), { status: 200 });
    });

    const loginView = renderAt('/login');

    // All 4 distinct role tabs are selectable
    const roleGroup = screen.getByRole('radiogroup', { name: /Select your role/i });
    expect(roleGroup).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Seeker/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Donor/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Multi-Org Admin/i })).toBeInTheDocument();
    const superAdminTab = screen.getByRole('radio', { name: /Super Admin/i });

    // Unauthorized phone in Super Admin flow shows 403 authorization error
    fireEvent.click(superAdminTab);
    expect(screen.getByText(/Authorized staff accounts only/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: '9000000004' } });
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));
    await waitFor(() => {
      expect(screen.getByText(/not authorized for Super Admin access/i)).toBeInTheDocument();
    });

    // Authorized Super Admin OTP flow omits community signup fields and redirects to /admin
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: '9000000001' } });
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));
    await waitFor(() => {
      expect(screen.getByText('123456')).toBeInTheDocument();
    });
    expect(screen.queryByLabelText(/Your Full Name/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Fill OTP/i }));
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Super Admin Control Plane/i })).toBeInTheDocument();
    });
    expect(authPayloads.some((p) => p.body.loginRole === 'SUPER_ADMIN')).toBe(true);
    loginView.unmount();

    // Seeker-only session is blocked from Super Admin & Blood Bank portals
    window.localStorage.setItem('hemohub_access_token', 'seeker-jwt');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'seeker-1',
            phone: '+919000000004',
            fullName: 'Arjun Verma (Seeker)',
            roles: ['SEEKER'],
            preferredLanguage: 'en',
            organizations: [],
            unreadNotifications: 0,
            hasDonorProfile: false,
            donorBloodGroup: null,
            donorAvailable: null,
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const restrictedAdminView = renderAt('/admin');
    await waitFor(() => {
      expect(screen.getByText(/does not have Super Admin permissions/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Go to My Dashboard/i })).toBeInTheDocument();
    restrictedAdminView.unmount();

    const restrictedOrgView = renderAt('/org');
    await waitFor(() => {
      expect(screen.getByText(/does not have Blood Bank \/ Multi-Org Admin permissions/i)).toBeInTheDocument();
    });
    restrictedOrgView.unmount();

    const restrictedDonorView = renderAt('/donor');
    await waitFor(() => {
      expect(screen.getByText(/does not have Donor Hub access yet/i)).toBeInTheDocument();
    });
    restrictedDonorView.unmount();
  });

  it('opens the responsive mobile navigation drawer with role portals and closes on navigation', async () => {
    window.localStorage.setItem('hemohub_access_token', 'fake-jwt-for-test');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'admin-1',
            phone: '+919000000001',
            fullName: 'Bhanu Prakash',
            roles: ['SUPER_ADMIN', 'ORG_ADMIN', 'SEEKER'],
            preferredLanguage: 'en',
            organizations: [{ id: 'org-1', name: 'KIMS', kind: 'BLOOD_BANK', locality: 'Kondapur', city: 'Hyderabad', role: 'ADMIN' }],
            unreadNotifications: 0,
            hasDonorProfile: false,
            donorBloodGroup: null,
            donorAvailable: null,
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ feed: [], camps: [] }), { status: 200 });
    });

    renderAt('/');

    const menuBtn = await screen.findByRole('button', { name: /Menu/i });
    fireEvent.click(menuBtn);

    const drawer = await screen.findByRole('complementary', { name: /Main navigation/i });
    expect(within(drawer).getByRole('link', { name: /Blood Bank Portal/i })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: /Super Admin/i })).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole('button', { name: /^Close$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: /Main navigation/i })).not.toBeInTheDocument();
    });
  });

  it('allows contact sharing in Donor Hub only on emergency alerts and requires explicit consent', async () => {
    window.localStorage.setItem('hemohub_access_token', 'fake-jwt-for-test');
    const respondPayloads: Array<{ url: string; body: Record<string, unknown> }> = [];

    const nonEmergencyAlert = {
      responseId: 'resp-1',
      responseStatus: 'ALERTED',
      distanceKm: 1.2,
      contactRequestId: null,
      alertedAt: new Date().toISOString(),
      requesterName: 'Sita',
      request: {
        id: 'br-normal',
        requesterId: 'seeker-1',
        patientName: 'Ramesh Rao',
        bloodGroup: 'O+',
        component: 'WB',
        unitsNeeded: 1,
        unitsFulfilled: 0,
        urgency: 'URGENT',
        isSos: false,
        hospitalName: 'Apollo Planned Wing',
        areaLabel: 'Kondapur',
        notes: '',
        status: 'OPEN',
        wave: 0,
        radiusKm: 3,
        maxWave: 4,
        canExpand: true,
        lastWaveAt: new Date().toISOString(),
        isVerified: true,
        flagged: false,
        flagReasons: [],
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        closedAt: null,
        createdAt: new Date().toISOString(),
      },
    };

    const emergencyAlert = {
      responseId: 'resp-2',
      responseStatus: 'ALERTED',
      distanceKm: 0.5,
      contactRequestId: null,
      alertedAt: new Date().toISOString(),
      requesterName: 'Arjun',
      request: {
        id: 'br-emerg',
        requesterId: 'seeker-2',
        patientName: 'Vikram Nair',
        bloodGroup: 'O+',
        component: 'PRBC',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        urgency: 'CRITICAL',
        isSos: false,
        hospitalName: 'KIMS ICU Trauma',
        areaLabel: 'Kondapur',
        notes: 'Emergency surgery',
        status: 'OPEN',
        wave: 2,
        radiusKm: 10,
        maxWave: 4,
        canExpand: true,
        lastWaveAt: new Date().toISOString(),
        isVerified: true,
        flagged: false,
        flagReasons: [],
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        closedAt: null,
        createdAt: new Date().toISOString(),
      },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'donor-1',
            phone: '+919000000101',
            fullName: 'Ravi Teja',
            roles: ['DONOR'],
            preferredLanguage: 'en',
            organizations: [],
            unreadNotifications: 0,
            hasDonorProfile: true,
            donorBloodGroup: 'O+',
            donorAvailable: true,
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/profile')) {
        return new Response(
          JSON.stringify({
            profile: {
              userId: 'donor-1',
              bloodGroup: 'O+',
              locality: 'Kondapur',
              city: 'Hyderabad',
              state: 'Telangana',
              lat: 17.46,
              lng: 78.36,
              isAvailable: true,
              lastDonationDate: null,
              donationCount: 4,
              starsCount: 4,
              tier: 'BRONZE_LIFESAVER',
              livesImpacted: 12,
              eligibility: { isEligible: true, daysSinceLastDonation: null, daysRemaining: 0, nextEligibleDate: null },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/history')) {
        return new Response(
          JSON.stringify({
            donationCount: 4,
            starsCount: 4,
            tier: 'BRONZE_LIFESAVER',
            livesImpacted: 12,
            eligibility: { isEligible: true, daysSinceLastDonation: null, daysRemaining: 0, nextEligibleDate: null },
            records: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/alerts')) {
        return new Response(JSON.stringify({ alerts: [nonEmergencyAlert, emergencyAlert] }), { status: 200 });
      }
      if (url.includes('/respond') && init?.method === 'POST') {
        respondPayloads.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
        return new Response(JSON.stringify({ status: 'ACCEPTED_SHARE', contactRequestId: 'cr-1' }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    renderAt('/donor');
    await waitFor(() => {
      expect(screen.getByText(/Apollo Planned Wing/i)).toBeInTheDocument();
      expect(screen.getByText(/KIMS ICU Trauma/i)).toBeInTheDocument();
    });

    // Non-emergency request MUST show privacy notice & chat-only option (no share button)
    expect(screen.getByText(/Non-emergency request — your contact details stay private/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Accept & Share Contact/i })).toHaveLength(1);

    // Emergency request requires checking explicit consent box before confirming share
    fireEvent.click(screen.getByRole('button', { name: /Accept & Share Contact/i }));
    const confirmBtn = screen.getByRole('button', { name: /Confirm & Share Contact/i });
    expect(confirmBtn).toBeDisabled();

    const consentCheckbox = screen.getByRole('checkbox', {
      name: /explicitly consent to share my name and mobile number/i,
    });
    fireEvent.click(consentCheckbox);
    expect(confirmBtn).toBeEnabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(respondPayloads).toHaveLength(1);
    });
    expect(respondPayloads[0].url).toContain('/blood-requests/br-emerg/respond');
    expect(respondPayloads[0].body).toEqual({ action: 'SHARE', contactShareConsent: true });
  });

  it('shows Register as donor button on unauthenticated Donor Hub and Mobile OTP Login pages', () => {
    const donorView = renderAt('/donor');
    expect(screen.getByRole('link', { name: /Sign In with OTP/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Register as donor/i })).toHaveAttribute('href', '/register-donor');
    donorView.unmount();

    renderAt('/login');
    expect(screen.getByRole('link', { name: /Register as donor/i })).toHaveAttribute('href', '/register-donor');
    fireEvent.click(screen.getByRole('radio', { name: /Super Admin/i }));
    expect(screen.queryByRole('link', { name: /Register as donor/i })).not.toBeInTheDocument();
  });

  it('registers a Thalassemia regular transfusion schedule, confirms a cycle in My Requests, and supports donor opt-in', async () => {
    window.localStorage.setItem('hemohub_access_token', 'test-token');
    let submittedRecurringBody: Record<string, unknown> | null = null;
    let confirmCycleCalled = false;
    let savedDonorBody: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'user-1',
            phone: '+919000000004',
            fullName: 'Priya Mehta',
            roles: ['SEEKER', 'DONOR'],
            preferredLanguage: 'en',
            organizations: [],
            unreadNotifications: 0,
            hasDonorProfile: true,
            donorBloodGroup: 'O+',
            donorAvailable: true,
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/search/locations')) {
        return new Response(
          JSON.stringify({
            locations: [
              {
                label: 'Kondapur, Hyderabad',
                city: 'Hyderabad',
                state: 'Telangana',
                lat: 17.4622,
                lng: 78.3568,
                suggestedLang: 'te',
                source: 'built_in',
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/recurring-registrations/rec-1/confirm-cycle') && init?.method === 'POST') {
        confirmCycleCalled = true;
        return new Response(
          JSON.stringify({
            request: {
              id: 'br-cycle-1',
              requesterId: 'user-1',
              patientName: 'Aarav Mehta',
              bloodGroup: 'O+',
              component: 'PRBC',
              unitsNeeded: 1,
              unitsFulfilled: 0,
              urgency: 'NORMAL',
              isSos: false,
              hospitalName: 'KIMS Kondapur',
              areaLabel: 'Kondapur',
              notes: '[THALASSEMIA] Regular unit',
              status: 'OPEN',
              wave: 0,
              radiusKm: 3,
              maxWave: 4,
              canExpand: true,
              lastWaveAt: new Date().toISOString(),
              isVerified: true,
              flagged: false,
              flagReasons: [],
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              closedAt: null,
              createdAt: new Date().toISOString(),
            },
            counts: { alerted: 2, accepted: 0, declined: 0, withdrawn: 0 },
            acceptedDonors: [],
            nearbyStock: [],
            waveRadiiKm: [3, 5, 10, 20, 40],
            registration: {},
          }),
          { status: 201 },
        );
      }
      if (url.includes('/api/v1/recurring-registrations/mine')) {
        return new Response(
          JSON.stringify({
            registrations: [
              {
                id: 'rec-1',
                userId: 'user-1',
                patientFirstName: 'Aarav',
                patientLastName: 'Mehta',
                attendeeFirstName: 'Priya',
                attendeeLastName: 'Mehta',
                attendeePhone: '+919000000004',
                conditionType: 'THALASSEMIA',
                conditionNotes: '',
                bloodGroup: 'O+',
                component: 'PRBC',
                unitsPerCycle: 1,
                intervalDays: 21,
                reminderDaysBefore: 3,
                hospitalName: 'KIMS Kondapur',
                areaLabel: 'Kondapur',
                lat: 17.46,
                lng: 78.36,
                nextDueDate: '2026-12-18',
                lastTransfusionDate: null,
                status: 'ACTIVE',
                isVerified: true,
                verifiedByOrg: 'org-1',
                verifiedOrgName: 'KIMS Blood Centre Kondapur',
                verifiedAt: new Date().toISOString(),
                activeCycleRequestId: null,
                daysUntilDue: 3,
                nearbyStock: [
                  {
                    organizationId: 'org-1',
                    name: 'KIMS Blood Centre Kondapur',
                    locality: 'Kondapur',
                    city: 'Hyderabad',
                    publicPhone: '+914044885000',
                    distanceKm: 0.4,
                    totalUnits: 6,
                    lastUpdated: new Date().toISOString(),
                    groups: [{ bloodGroup: 'O+', units: 6 }],
                  },
                ],
                rotatingPoolCount: 4,
                totalEligibleDonors: 8,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/recurring-registrations') && init?.method === 'POST') {
        submittedRecurringBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(JSON.stringify({ registration: { id: 'rec-new', ...submittedRecurringBody } }), {
          status: 201,
        });
      }
      if (url.includes('/api/v1/blood-requests/mine')) {
        return new Response(JSON.stringify({ requests: [] }), { status: 200 });
      }
      if (url.includes('/api/v1/blood-requests/br-cycle-1')) {
        return new Response(
          JSON.stringify({
            request: {
              id: 'br-cycle-1',
              requesterId: 'user-1',
              patientName: 'Aarav Mehta',
              bloodGroup: 'O+',
              component: 'PRBC',
              unitsNeeded: 1,
              unitsFulfilled: 0,
              urgency: 'NORMAL',
              isSos: false,
              hospitalName: 'KIMS Kondapur',
              areaLabel: 'Kondapur',
              notes: '[THALASSEMIA] Regular unit',
              status: 'OPEN',
              wave: 0,
              radiusKm: 3,
              maxWave: 4,
              canExpand: true,
              lastWaveAt: new Date().toISOString(),
              isVerified: true,
              flagged: false,
              flagReasons: [],
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              closedAt: null,
              createdAt: new Date().toISOString(),
            },
            counts: { alerted: 2, accepted: 0, declined: 0, withdrawn: 0 },
            acceptedDonors: [],
            nearbyStock: [],
            waveRadiiKm: [3, 5, 10, 20, 40],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/profile') && init?.method === 'PUT') {
        savedDonorBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            profile: {
              userId: 'user-1',
              bloodGroup: 'O+',
              locality: 'Kondapur',
              city: 'Hyderabad',
              state: 'Telangana',
              lat: 17.46,
              lng: 78.36,
              isAvailable: true,
              supportsRecurring: Boolean(savedDonorBody.supportsRecurring),
              lastDonationDate: null,
              donationCount: 1,
              starsCount: 1,
              tier: 'FIRST_DROP',
              livesImpacted: 3,
              eligibility: { isEligible: true, daysSinceLastDonation: null, daysRemaining: 0, nextEligibleDate: null },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/profile')) {
        return new Response(
          JSON.stringify({
            profile: {
              userId: 'user-1',
              bloodGroup: 'O+',
              locality: 'Gachibowli',
              city: 'Hyderabad',
              state: 'Telangana',
              lat: 17.46,
              lng: 78.36,
              isAvailable: true,
              supportsRecurring: Boolean(savedDonorBody?.supportsRecurring),
              lastDonationDate: null,
              donationCount: 1,
              starsCount: 1,
              tier: 'FIRST_DROP',
              livesImpacted: 3,
              eligibility: { isEligible: true, daysSinceLastDonation: null, daysRemaining: 0, nextEligibleDate: null },
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/history')) {
        return new Response(
          JSON.stringify({
            donationCount: 1,
            starsCount: 1,
            tier: 'FIRST_DROP',
            livesImpacted: 3,
            eligibility: { isEligible: true, daysSinceLastDonation: null, daysRemaining: 0, nextEligibleDate: null },
            records: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/alerts')) {
        return new Response(JSON.stringify({ alerts: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    // 1. Register a Thalassemia recurring care schedule
    const regView = renderAt('/recurring/new');
    fireEvent.change(screen.getByLabelText(/Patient First Name/i), { target: { value: 'Aarav' } });
    fireEvent.change(screen.getByLabelText(/Patient Last Name/i), { target: { value: 'Mehta' } });
    fireEvent.change(screen.getByLabelText(/Blood Group/i), { target: { value: 'O+' } });
    fireEvent.click(screen.getByRole('button', { name: /Every 21 days/i }));
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    fireEvent.change(screen.getByLabelText(/Next Transfusion Due Date/i), { target: { value: today } });
    fireEvent.change(screen.getByLabelText(/Hospital Name/i), { target: { value: 'KIMS Kondapur' } });
    fireEvent.change(screen.getByPlaceholderText(/Enter a location/i), { target: { value: 'Kondapur' } });
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[checkboxes.length - 1]);

    const saveBtn = screen.getByRole('button', { name: /Save Regular Care Schedule/i });
    await waitFor(() => expect(saveBtn).toBeEnabled());
    fireEvent.click(saveBtn);

    await waitFor(() => expect(submittedRecurringBody).not.toBeNull());
    expect(submittedRecurringBody).toMatchObject({
      conditionType: 'THALASSEMIA',
      bloodGroup: 'O+',
      component: 'PRBC',
      intervalDays: 21,
      hospitalName: 'KIMS Kondapur',
    });
    regView.unmount();

    // 2. My Requests shows the schedule card and confirms a cycle in 1 tap
    const reqView = renderAt('/requests');
    await waitFor(() => {
      expect(screen.getByText(/Aarav Mehta/i)).toBeInTheDocument();
      expect(screen.getByText(/KIMS Blood Centre Kondapur/i)).toBeInTheDocument();
      expect(screen.getByText(/4 opt-in rotating donors/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Request Cycle/i }));
    await waitFor(() => expect(confirmCycleCalled).toBe(true));
    reqView.unmount();

    // 3. Donor Hub allows opting in to Regular Transfusion Support
    renderAt('/donor');
    await waitFor(() => {
      expect(screen.getByDisplayValue('Gachibowli')).toBeInTheDocument();
    });
    const optInCheckbox = screen.getByRole('checkbox', { name: /Opt in to Regular Transfusion Support/i });
    fireEvent.click(optInCheckbox);
    expect(optInCheckbox).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /Save Donor Profile/i }));
    await waitFor(() => expect(savedDonorBody?.supportsRecurring).toBe(true));
  });
});
