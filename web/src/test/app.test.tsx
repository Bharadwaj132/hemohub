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
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('hemohub_')) {
      window.localStorage.removeItem(key);
    }
  }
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

    // Unified Ranked tab is active by default on Find Blood, showing both Blood Banks and Donor cards together
    expect(screen.getByRole('button', { name: /Unified Ranked \(2\)/i })).toHaveClass('selected');
    expect(screen.getByText('+914044885000')).toBeInTheDocument();
    expect(screen.getByText('Verified Donor (R. T.) #2222')).toBeInTheDocument();
    expect(screen.getByText(/Contact Protected · Notified via Blood Request/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Request Blood/i })).toBeInTheDocument();
    expect(screen.queryByText(/4 donations/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Submit Blood Request/i })).toHaveAttribute(
      'href',
      '/request/new?bloodGroup=O%2B&area=Kondapur%2C+Hyderabad',
    );

    // Switch to Blood Banks tab filters down to only banks
    fireEvent.click(screen.getByRole('button', { name: /Blood Banks \(1\)/i }));
    expect(screen.queryByText('Verified Donor (R. T.) #2222')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Unified Ranked \(2\)/i }));

    // Switch to Telugu and verify search filters, badges, and CTAs are translated consistently
    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'te' } });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /రక్త అభ్యర్థన పంపండి/i })).toBeInTheDocument();
    });
    expect(screen.getByText('బ్లడ్ బ్యాంక్')).toBeInTheDocument();
    expect(screen.getByText('బ్లడ్ బ్యాంక్ పబ్లిక్ ఫోన్')).toBeInTheDocument();
    expect(screen.getByText('అర్హులైన దాత')).toBeInTheDocument();
    expect(screen.getByText(/కాంటాక్ట్ గోప్యం · రక్త అభ్యర్థన ద్వారా అలర్ట్/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /రక్తం అభ్యర్థించండి/i })).toBeInTheDocument();
    expect(screen.getByText('దిశలు')).toBeInTheDocument();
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
    expect(screen.queryByText(/Total Donations/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lives Impacted/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lifesaver Stars/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/QR Donation Pass/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Donation History/i)).not.toBeInTheDocument();

    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'kn' } });
    await waitFor(() => {
      expect(screen.getByText(/3 ತಿಂಗಳ ಕೂಲ್‌ಡೌನ್ ಸಕ್ರಿಯವಾಗಿದೆ/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/75 ದಿನಗಳು ಬಾಕಿ/i)).toBeInTheDocument();
    expect(screen.getByText(/ದಾನಿ ಪ್ರೊಫೈಲ್ \(1 ಕಿ\.ಮೀ ಗೌಪ್ಯತೆ\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/ಒಟ್ಟು ದಾನಗಳು/i)).not.toBeInTheDocument();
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

  it('removes Super Admin from /login, restricts Super Admin auth to /superadmin, and enforces role permissions', async () => {
    const authPayloads: Array<{ url: string; body: Record<string, unknown> }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};

      if (url.includes('/api/v1/auth/superadmin/otp/request')) {
        authPayloads.push({ url, body });
        if (!String(body.phone).includes('9000000001')) {
          return new Response(
            JSON.stringify({ error: 'This mobile number is not authorized for Super Admin access.' }),
            { status: 403 },
          );
        }
        return new Response(
          JSON.stringify({ phone: '+919000000001', devOtp: '123456' }),
          { status: 202 },
        );
      }

      if (url.includes('/api/v1/auth/superadmin/otp/verify')) {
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

    // Regular /login exposes ONLY Seeker, Donor, and Multi-Org Admin — Super Admin role card and persona are gone
    const loginView = renderAt('/login');
    const roleGroup = screen.getByRole('radiogroup', { name: /Select your role/i });
    expect(roleGroup).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Seeker/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Donor/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Multi-Org Admin/i })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Super Admin/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/9000000001/)).not.toBeInTheDocument();
    loginView.unmount();

    // Dedicated /superadmin portal rejects regular users and only logs in Super Admin via /auth/superadmin/otp/*
    const superLoginView = renderAt('/superadmin');
    expect(screen.getByRole('heading', { name: /Restricted Super Admin Portal/i })).toBeInTheDocument();
    expect(screen.getByText(/Restricted Super Admin flow/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: '9000000004' } });
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));
    await waitFor(() => {
      expect(screen.getByText(/not authorized for Super Admin access/i)).toBeInTheDocument();
    });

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
    expect(authPayloads.some((p) => p.url.includes('/api/v1/auth/superadmin/otp/verify'))).toBe(true);
    superLoginView.unmount();

    // Seeker & Multi-Org Admin sessions are blocked from both /admin and /superadmin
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
    expect(screen.getByRole('link', { name: /Sign In as Super Admin/i })).toHaveAttribute('href', '/superadmin');
    restrictedAdminView.unmount();

    const restrictedSuperPortalView = renderAt('/superadmin');
    await waitFor(() => {
      expect(screen.getByText(/does not have Super Admin permissions/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Go to My Dashboard/i })).toBeInTheDocument();
    restrictedSuperPortalView.unmount();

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

    let acceptedEmergency = false;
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
        const updatedEmergencyAlert = acceptedEmergency
          ? {
              ...emergencyAlert,
              responseStatus: 'ACCEPTED_SHARE',
              contactRequestId: 'cr-1',
              requesterName: 'Arjun Sharma',
              requesterPhone: '+919000000099',
              attendeeName: 'Arjun Sharma',
              request: {
                ...emergencyAlert.request,
                patientFirstName: 'Vikram',
                patientLastName: 'Nair',
                attendeeFirstName: 'Arjun',
                attendeeLastName: 'Sharma',
                attendeePhone: '+919000000099',
              },
            }
          : emergencyAlert;
        return new Response(JSON.stringify({ alerts: [nonEmergencyAlert, updatedEmergencyAlert] }), { status: 200 });
      }
      if (url.includes('/respond') && init?.method === 'POST') {
        acceptedEmergency = true;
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

    // Before accepting, requester contact details stay hidden
    expect(screen.queryByText(/Requester Contact & Details/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\+919000000099/)).not.toBeInTheDocument();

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

    // Once donor accepts, requester contact details become visible with clickable tel: Call Requester link
    await waitFor(() => {
      expect(screen.getByText(/Requester Contact & Details/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Arjun Sharma/i)).toBeInTheDocument();
    expect(screen.getByText(/\+919000000099/)).toBeInTheDocument();
    expect(screen.getByText(/Vikram Nair/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call Requester/i })).toHaveAttribute('href', 'tel:+919000000099');
  });

  it('shows Register as donor button on unauthenticated Donor Hub and Mobile OTP Login pages', () => {
    const donorView = renderAt('/donor');
    expect(screen.getByRole('link', { name: /Sign In with OTP/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Register as donor/i })).toHaveAttribute('href', '/register-donor');
    donorView.unmount();

    const loginView = renderAt('/login');
    expect(screen.getByRole('link', { name: /Register as donor/i })).toHaveAttribute('href', '/register-donor');
    fireEvent.click(screen.getByRole('radio', { name: /Multi-Org Admin/i }));
    expect(screen.queryByRole('link', { name: /Register as donor/i })).not.toBeInTheDocument();
    loginView.unmount();

    renderAt('/superadmin');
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

  it('provides a Donate dropdown in navbar and Home and displays filterable e-RaktKosh Blood Donation Camps', async () => {
    const requestedUrls: string[] = [];
    const mockCamps = [
      {
        id: 'eraktkosh-camp-01',
        organization_id: 'org-1',
        organization_name: 'Indian Red Cross Society Blood Bank, Ameerpet',
        organization_phone: '+914023731100',
        title: 'Telangana Red Cross Voluntary Blood Donation Camp',
        locality: 'Ameerpet',
        city: 'Hyderabad',
        district: 'Hyderabad',
        state: 'Telangana',
        address: 'IRCS Regional Hall, Ameerpet',
        lat: 17.4374,
        lng: 78.4455,
        starts_at: '2026-12-20T04:00:00.000Z',
        ends_at: '2026-12-20T10:30:00.000Z',
        time_window: '09:30 AM – 04:00 PM',
        conducted_by: 'Indian Red Cross Society Blood Bank, Ameerpet',
        organized_by: 'Lions Club of Secunderabad',
        contact_phone: '+914023731100',
        camp_type: 'Mega Camp',
        source: 'eraktkosh_mock',
        is_verified_org: true,
        distance_km: null,
        google_maps_url: 'https://www.google.com/maps/search/?api=1&query=17.4374,78.4455',
        directions_url: 'https://www.google.com/maps/dir/?api=1&destination=17.4374,78.4455',
        description: 'Walk-in voluntary donors welcome.',
      },
      {
        id: 'eraktkosh-camp-06',
        organization_id: 'org-2',
        organization_name: 'Rashtrotthana Blood Centre, Jayanagar',
        organization_phone: '+918026630422',
        title: 'Rashtrotthana & Jayanagar Rotary Voluntary Blood Camp',
        locality: 'Jayanagar',
        city: 'Bengaluru Urban',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        address: '4th Block, Jayanagar',
        lat: 12.9287,
        lng: 77.5838,
        starts_at: '2026-12-21T03:30:00.000Z',
        ends_at: '2026-12-21T10:00:00.000Z',
        time_window: '09:00 AM – 03:30 PM',
        conducted_by: 'Rashtrotthana Blood Centre, Jayanagar',
        organized_by: 'Rotary Club of Bangalore South',
        contact_phone: '+918026630422',
        camp_type: 'Voluntary Camp',
        source: 'eraktkosh_mock',
        is_verified_org: true,
        distance_km: null,
        google_maps_url: 'https://www.google.com/maps/search/?api=1&query=12.9287,77.5838',
        directions_url: 'https://www.google.com/maps/dir/?api=1&destination=12.9287,77.5838',
        description: 'Component separation drive.',
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      if (url.includes('/api/v1/camps')) {
        const parsed = new URL(url, 'http://localhost');
        const st = parsed.searchParams.get('state') || '';
        const visibleCamps = st ? mockCamps.filter((c) => c.state === st) : mockCamps;
        return new Response(
          JSON.stringify({
            camps: visibleCamps,
            states: ['Karnataka', 'Telangana'],
            districts: st === 'Karnataka' ? ['Bengaluru Urban'] : ['Bengaluru Urban', 'Hyderabad'],
            syncMeta: {
              source: 'eraktkosh_mock',
              label: 'e-RaktKosh Portal Directory (Simulated Sync)',
              lastSyncedAt: '2026-12-15T10:00:00.000Z',
              mockCount: 2,
              orgCount: 0,
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    // 1. Donate dropdown in navbar and Home reveals Donor Hub, Blood Donation Camps, and Become a donor
    const homeView = renderAt('/');
    const donateButtons = screen.getAllByRole('button', { name: /Donate/i });
    expect(donateButtons.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(donateButtons[0]);
    const navDonateMenu = screen.getByRole('menu', { name: /Donate menu/i });
    expect(within(navDonateMenu).getByRole('menuitem', { name: /Donor Hub/i })).toHaveAttribute('href', '/donor');
    expect(within(navDonateMenu).getByRole('menuitem', { name: /Blood Donation Camps/i })).toHaveAttribute(
      'href',
      '/camps',
    );
    expect(within(navDonateMenu).getByRole('menuitem', { name: /Become a donor/i })).toHaveAttribute(
      'href',
      '/register-donor',
    );
    homeView.unmount();

    // 2. Camps directory renders realistic e-RaktKosh details, State filter, Schedule Table view, Directions & Call
    renderAt('/camps');
    await waitFor(() => {
      expect(screen.getByText(/Telangana Red Cross Voluntary Blood Donation Camp/i)).toBeInTheDocument();
      expect(screen.getByText(/Lions Club of Secunderabad/i)).toBeInTheDocument();
    });

    expect(screen.getAllByRole('link', { name: /Directions/i })[0]).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=17.4374,78.4455',
    );
    expect(screen.getByRole('link', { name: /Call Organizer.*\+914023731100/i })).toHaveAttribute(
      'href',
      'tel:+914023731100',
    );

    fireEvent.change(screen.getByLabelText(/State/i), { target: { value: 'Karnataka' } });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('/api/v1/camps?state=Karnataka'))).toBe(true);
      expect(screen.queryByText(/Telangana Red Cross Voluntary Blood Donation Camp/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Rashtrotthana & Jayanagar Rotary Voluntary Blood Camp/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Schedule Table/i }));
    expect(screen.getByRole('columnheader', { name: /Conducted By/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Organized By/i })).toBeInTheDocument();
  });

  it('shows deduplicated active requests within 15 km in the top ticker regardless of blood group and opens privacy-safe sharing on /r/:id', async () => {
    const clipboardMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: clipboardMock },
      configurable: true,
    });

    const abNegItem = {
      id: 'req-ab-neg',
      bloodGroup: 'AB-',
      component: 'PRBC',
      unitsNeeded: 2,
      unitsFulfilled: 0,
      unitsLeft: 2,
      urgency: 'URGENT',
      isSos: false,
      hospitalName: 'KIMS Kondapur',
      areaLabel: 'Kondapur',
      isVerified: true,
      requiredDate: '2026-12-16',
      distanceKm: 2.3,
      createdAt: new Date().toISOString(),
      isMine: false,
      myStatus: null,
      canHelp: false,
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/api/v1/blood-requests/feed')) {
        return new Response(
          JSON.stringify({
            feed: [
              abNegItem,
              { ...abNegItem }, // Duplicate ID to verify UI deduplication
              {
                id: 'req-sos',
                bloodGroup: 'O-',
                component: 'WB',
                unitsNeeded: 1,
                unitsFulfilled: 0,
                unitsLeft: 1,
                urgency: 'CRITICAL',
                isSos: true,
                hospitalName: 'Apollo Jubilee',
                areaLabel: 'Jubilee Hills',
                isVerified: true,
                requiredDate: '2026-12-15',
                distanceKm: 5.1,
                createdAt: new Date().toISOString(),
                isMine: false,
                myStatus: null,
                canHelp: true,
              },
              {
                id: 'req-far',
                bloodGroup: 'B+',
                component: 'WB',
                unitsNeeded: 3,
                unitsFulfilled: 0,
                unitsLeft: 3,
                urgency: 'URGENT',
                isSos: false,
                hospitalName: 'Far Outer Hospital',
                areaLabel: 'Shamshabad',
                isVerified: true,
                requiredDate: '2026-12-16',
                distanceKm: 19.5,
                createdAt: new Date().toISOString(),
                isMine: false,
                myStatus: null,
                canHelp: true,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/blood-requests/req-ab-neg/public')) {
        return new Response(
          JSON.stringify({
            request: {
              id: 'req-ab-neg',
              bloodGroup: 'AB-',
              component: 'PRBC',
              unitsNeeded: 2,
              unitsFulfilled: 0,
              urgency: 'URGENT',
              isSos: false,
              hospitalName: 'KIMS Kondapur',
              areaLabel: 'Kondapur',
              requiredDate: '2026-12-16',
              isVerified: true,
              status: 'OPEN',
              createdAt: new Date().toISOString(),
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ camps: [] }), { status: 200 });
    });

    renderAt('/');

    const ticker = screen.getByRole('region', { name: /Caution notice and active blood requests within 15 km/i });
    await waitFor(() => {
      expect(within(ticker).getAllByText(/KIMS Kondapur, Kondapur · 2\.3 km/i)).toHaveLength(2);
    });

    // Caution message stays present, >15km is filtered out, duplicate ID is deduplicated (exactly 2 accessible links)
    expect(within(ticker).getAllByText(/Hemohub never charges for blood/i).length).toBeGreaterThan(0);
    expect(within(ticker).queryByText(/Far Outer Hospital/i)).not.toBeInTheDocument();
    const viewShareLinks = within(ticker).getAllByRole('link', { name: /View & Share/i });
    expect(viewShareLinks).toHaveLength(2);
    expect(viewShareLinks[0]).toHaveAttribute('href', '/r/req-ab-neg');

    // Clicking View & Share navigates to privacy-safe /r/:id details page with sharing options
    fireEvent.click(viewShareLinks[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /2 units of RBC needed/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Patient and requester identities stay protected/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /WhatsApp/i })).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me'),
    );
    expect(screen.getByRole('link', { name: /SMS/i })).toHaveAttribute('href', expect.stringContaining('sms:'));

    fireEvent.click(screen.getByRole('button', { name: /Copy Link/i }));
    await waitFor(() => expect(clipboardMock).toHaveBeenCalledWith(expect.stringContaining('/r/req-ab-neg')));
    expect(screen.getByRole('button', { name: /Link Copied/i })).toBeInTheDocument();
  });

  it('requests blood from 1 eligible donor in Find Blood, auto-prefills details for the next donor, and clears saved details', async () => {
    window.localStorage.setItem('hemohub_access_token', 'seeker-jwt');

    const submittedBodies: Array<Record<string, unknown>> = [];
    const donor1 = {
      id: 'donor-1',
      alias: 'Verified Donor (R. T.) #2222',
      bloodGroup: 'O+',
      matchType: 'EXACT',
      locality: 'Kondapur',
      city: 'Hyderabad',
      state: 'Telangana',
      lat: 17.46,
      lng: 78.36,
      distanceKm: 0.4,
      donationCount: 4,
      starsCount: 4,
      tier: 'BRONZE_LIFESAVER',
      contactStatus: 'PROTECTED',
      contactRequestId: null,
      unlockedPhone: null,
      unlockedName: null,
    };
    const donor2 = {
      ...donor1,
      id: 'donor-2',
      alias: 'Verified Donor (A. S.) #3333',
      distanceKm: 0.9,
    };

    const searchPayload = {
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
      counts: { bloodBanks: 0, donors: 2, total: 2 },
      bloodBanks: [],
      donors: [donor1, donor2],
      unified: [
        { resultType: 'DONOR', distanceKm: 0.4, item: donor1 },
        { resultType: 'DONOR', distanceKm: 0.9, item: donor2 },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'seeker-99',
            phone: '+919000000004',
            fullName: 'Meera Seeker',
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
      if (url.includes('/api/v1/search')) {
        return new Response(JSON.stringify(searchPayload), { status: 200 });
      }
      if (url.endsWith('/api/v1/blood-requests') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        submittedBodies.push(body);
        return new Response(
          JSON.stringify({
            request: {
              id: `req-${submittedBodies.length}`,
              requesterId: 'seeker-99',
              patientName: `${body.patientFirstName} ${body.patientLastName}`,
              bloodGroup: body.bloodGroup,
              component: body.component,
              unitsNeeded: body.unitsNeeded,
              unitsFulfilled: 0,
              urgency: body.urgency,
              isSos: false,
              hospitalName: body.hospitalName,
              areaLabel: body.areaLabel,
              notes: body.notes ?? '',
              status: 'OPEN',
              wave: 0,
              radiusKm: 3,
              maxWave: 4,
              canExpand: false,
              lastWaveAt: new Date().toISOString(),
              isVerified: false,
              targetDonorId: body.targetDonorId,
              flagged: false,
              flagReasons: [],
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              closedAt: null,
              createdAt: new Date().toISOString(),
            },
            counts: { alerted: 1, accepted: 0, declined: 0, withdrawn: 0 },
            acceptedDonors: [],
            nearbyStock: [],
            waveRadiiKm: [3, 5, 10, 20, 40],
            alerted: 1,
            centresAlerted: 0,
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    renderAt('/search?bloodGroup=O%2B&area=Kondapur');

    await waitFor(() => {
      expect(screen.getByText('Verified Donor (R. T.) #2222')).toBeInTheDocument();
      expect(screen.getByText('Verified Donor (A. S.) #3333')).toBeInTheDocument();
    });

    const requestBtns = screen.getAllByRole('button', { name: /^Request Blood$/i });
    expect(requestBtns).toHaveLength(2);

    // 1. Open modal for Donor #1, verify requester contact sharing notice, fill details, and send
    fireEvent.click(requestBtns[0]);
    const dialog1 = screen.getByRole('dialog');
    expect(within(dialog1).getByText(/Request Blood from 1 Eligible Donor/i)).toBeInTheDocument();
    expect(within(dialog1).getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();
    expect(
      within(dialog1).getByText(/Your contact details \(attendee name and mobile number\) are shared with a donor once they accept/i),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog1).getByLabelText(/Patient First Name/i), { target: { value: 'Rohan' } });
    fireEvent.change(within(dialog1).getByLabelText(/Patient Last Name/i), { target: { value: 'Rao' } });
    fireEvent.change(within(dialog1).getByLabelText(/Request Type/i), { target: { value: 'PRBC' } });
    fireEvent.change(within(dialog1).getByLabelText(/Hospital Name/i), { target: { value: 'KIMS Kondapur' } });
    const checkboxes1 = within(dialog1).getAllByRole('checkbox');
    fireEvent.click(checkboxes1[checkboxes1.length - 1]);

    const sendBtn1 = within(dialog1).getByRole('button', { name: /^Send Blood Request$/i });
    await waitFor(() => expect(sendBtn1).toBeEnabled());
    fireEvent.click(sendBtn1);

    await waitFor(() => {
      expect(submittedBodies).toHaveLength(1);
    });
    expect(submittedBodies[0]).toMatchObject({
      targetDonorId: 'donor-1',
      patientFirstName: 'Rohan',
      patientLastName: 'Rao',
      component: 'PRBC',
      hospitalName: 'KIMS Kondapur',
    });
    expect(screen.getByText(/Direct blood request sent to Verified Donor \(R\. T\.\) #2222/i)).toBeInTheDocument();

    // 2. Open modal for Donor #2 -> verify prefill from saved draft, edit, then clear saved details
    const requestBtnsAfter = screen.getAllByRole('button', { name: /^Request Blood$/i });
    fireEvent.click(requestBtnsAfter[1]);

    const dialog2 = screen.getByRole('dialog');
    expect(within(dialog2).getByText(/Prefilled from your previous request/i)).toBeInTheDocument();
    expect(within(dialog2).getByLabelText(/Patient First Name/i)).toHaveValue('Rohan');
    expect(within(dialog2).getByLabelText(/Patient Last Name/i)).toHaveValue('Rao');
    expect(within(dialog2).getByLabelText(/Hospital Name/i)).toHaveValue('KIMS Kondapur');

    // User can modify prefilled fields or clear saved details
    fireEvent.change(within(dialog2).getByLabelText(/Patient First Name/i), { target: { value: 'Vikram' } });
    expect(within(dialog2).getByLabelText(/Patient First Name/i)).toHaveValue('Vikram');

    fireEvent.click(within(dialog2).getByRole('button', { name: /Clear Saved Details/i }));
    expect(within(dialog2).getByLabelText(/Patient First Name/i)).toHaveValue('');
    expect(within(dialog2).getByLabelText(/Hospital Name/i)).toHaveValue('');
    expect(within(dialog2).queryByText(/Prefilled from your previous request/i)).not.toBeInTheDocument();
  });

  it('mentions on requester pages (/request/new and /requests/:id) that requester contact details are shared once accepted', async () => {
    window.localStorage.setItem('hemohub_access_token', 'seeker-jwt');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'seeker-99',
            phone: '+919000000004',
            fullName: 'Meera Seeker',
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
      if (url.includes('/api/v1/blood-requests/req-check') || url.includes('/api/v1/blood-requests/req-unverified')) {
        const isVerified = url.includes('req-check');
        return new Response(
          JSON.stringify({
            request: {
              id: isVerified ? 'req-check' : 'req-unverified',
              requesterId: 'seeker-99',
              patientName: 'Rohan Rao',
              patientFirstName: 'Rohan',
              patientLastName: 'Rao',
              attendeeFirstName: 'Meera',
              attendeeLastName: 'Seeker',
              attendeePhone: '+919000000004',
              bloodGroup: 'O+',
              component: 'PRBC',
              unitsNeeded: 1,
              unitsFulfilled: 0,
              urgency: 'URGENT',
              isSos: false,
              hospitalName: 'KIMS Kondapur',
              areaLabel: 'Kondapur',
              notes: '',
              status: 'OPEN',
              wave: 0,
              radiusKm: 3,
              maxWave: 4,
              canExpand: false,
              lastWaveAt: new Date().toISOString(),
              isVerified,
              flagged: false,
              flagReasons: [],
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              closedAt: null,
              createdAt: new Date().toISOString(),
            },
            counts: { alerted: 1, accepted: 0, declined: 0, withdrawn: 0 },
            acceptedDonors: [],
            nearbyStock: [],
            waveRadiiKm: [3, 5, 10, 20, 40],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const newReqView = renderAt('/request/new');
    expect(
      screen.getByText(/Your contact details \(attendee name and mobile number\) are shared with a donor once they accept/i),
    ).toBeInTheDocument();
    newReqView.unmount();

    const verifiedTrackerView = renderAt('/requests/req-check');
    await waitFor(() => {
      expect(screen.getByText(/KIMS Kondapur/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/^Verified$/i)).toBeInTheDocument();
    expect(screen.queryByText(/Verified by blood centre/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Awaiting verification/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Your contact details \(attendee name and mobile number\) are shared with each donor once they accept/i),
    ).toBeInTheDocument();
    verifiedTrackerView.unmount();

    renderAt('/requests/req-unverified');
    await waitFor(() => {
      expect(screen.getByText(/KIMS Kondapur/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Awaiting verification/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Verified$/i)).not.toBeInTheDocument();
  });

  it('hides Become a donor for existing donors while showing it to seekers in Donate menu, footer, drawer, and Camps', async () => {
    const setupRoleSession = (role: 'SEEKER' | 'DONOR') => {
      window.localStorage.setItem('hemohub_access_token', `${role.toLowerCase()}-jwt`);
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/api/v1/me')) {
          return new Response(
            JSON.stringify({
              id: role === 'DONOR' ? 'donor-1' : 'seeker-1',
              phone: role === 'DONOR' ? '+919000000101' : '+919000000004',
              fullName: role === 'DONOR' ? 'Ravi Teja' : 'Arjun Verma',
              roles: [role],
              preferredLanguage: 'en',
              organizations: [],
              unreadNotifications: 0,
              hasDonorProfile: role === 'DONOR',
              donorBloodGroup: role === 'DONOR' ? 'O+' : null,
              donorAvailable: role === 'DONOR' ? true : null,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ feed: [], camps: [] }), { status: 200 });
      });
    };

    // 1. Seeker sees Become a donor (not Donor Hub) in Donate dropdown, footer, drawer, and Camps
    setupRoleSession('SEEKER');
    const seekerHome = renderAt('/');
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Donate/i }).length).toBeGreaterThanOrEqual(2);
    });
    fireEvent.click(screen.getAllByRole('button', { name: /Donate/i })[0]);
    const seekerMenu = screen.getByRole('menu', { name: /Donate menu/i });
    expect(within(seekerMenu).getByRole('menuitem', { name: /Become a donor/i })).toHaveAttribute(
      'href',
      '/register-donor',
    );
    expect(within(seekerMenu).getByRole('menuitem', { name: /Blood Donation Camps/i })).toBeInTheDocument();
    expect(within(seekerMenu).queryByRole('menuitem', { name: /Donor Hub/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Become a donor$/i }).length).toBeGreaterThan(0);
    seekerHome.unmount();

    const seekerCamps = renderAt('/camps');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Blood Donation Camps/i })).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link', { name: /Become a donor/i }).length).toBeGreaterThan(0);
    seekerCamps.unmount();

    // 2. Existing Donor sees Donor Hub & Camps, and NEVER sees Become a donor
    vi.restoreAllMocks();
    setupRoleSession('DONOR');
    const donorHome = renderAt('/');
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Donate/i }).length).toBeGreaterThanOrEqual(2);
    });
    fireEvent.click(screen.getAllByRole('button', { name: /Donate/i })[0]);
    const donorMenu = screen.getByRole('menu', { name: /Donate menu/i });
    expect(within(donorMenu).getByRole('menuitem', { name: /Donor Hub/i })).toHaveAttribute('href', '/donor');
    expect(within(donorMenu).getByRole('menuitem', { name: /Blood Donation Camps/i })).toBeInTheDocument();
    expect(within(donorMenu).queryByRole('menuitem', { name: /Become a donor/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Menu/i }));
    const drawer = await screen.findByRole('complementary', { name: /Main navigation/i });
    expect(within(drawer).getByRole('link', { name: /Donor Hub/i })).toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: /Become a donor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Become a donor$/i })).not.toBeInTheDocument();
    donorHome.unmount();

    renderAt('/camps');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Blood Donation Camps/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /Become a donor/i })).not.toBeInTheDocument();
  });

  it('keeps sticky top ticker/header container, enforces blood-group compatibility on /r/:id, and guides donor vs unregistered flows', async () => {
    const publicReq = {
      id: 'req-ab-pos',
      bloodGroup: 'AB+',
      component: 'PRBC',
      unitsNeeded: 2,
      unitsFulfilled: 0,
      urgency: 'URGENT',
      isSos: false,
      hospitalName: 'KIMS Kondapur',
      areaLabel: 'Kondapur',
      requiredDate: '2026-12-16',
      isVerified: true,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };

    const respondPayloads: Array<Record<string, unknown>> = [];

    // 1. Incompatible logged-in donor (A+ cannot donate to O- PRBC) sees ONLY share options
    window.localStorage.setItem('hemohub_access_token', 'donor-a-pos');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'donor-a-pos',
            phone: '+919000000105',
            fullName: 'Ananya Donor',
            roles: ['DONOR'],
            preferredLanguage: 'en',
            organizations: [],
            unreadNotifications: 0,
            hasDonorProfile: true,
            donorBloodGroup: 'A+',
            donorAvailable: true,
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/blood-requests/req-o-neg/public')) {
        return new Response(
          JSON.stringify({ request: { ...publicReq, id: 'req-o-neg', bloodGroup: 'O-' } }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/donor/profile')) {
        return new Response(
          JSON.stringify({
            profile: {
              userId: 'donor-a-pos',
              bloodGroup: 'A+',
              locality: 'Kondapur',
              city: 'Hyderabad',
              state: 'Telangana',
              lat: 17.46,
              lng: 78.36,
              isAvailable: true,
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
      if (url.includes('/api/v1/donor/alerts')) {
        return new Response(JSON.stringify({ alerts: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ feed: [] }), { status: 200 });
    });

    const incompatView = renderAt('/r/req-o-neg');
    await waitFor(() => {
      expect(screen.getByText(/KIMS Kondapur, Kondapur/i)).toBeInTheDocument();
    });
    expect(document.querySelector('.hh-sticky-top .hh-ticker')).toBeInTheDocument();
    expect(document.querySelector('.hh-sticky-top .hh-header')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /I can donate/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Directions/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Share this request/i)).toBeInTheDocument();
    expect(screen.getByText(/Your blood group \(A\+\) is not compatible with this O-/i)).toBeInTheDocument();
    incompatView.unmount();

    // 2. Compatible logged-in donor (O- universal RBC donor on AB+ request) sees I Can Donate
    vi.restoreAllMocks();
    window.localStorage.setItem('hemohub_access_token', 'donor-o-neg');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'donor-o-neg',
            phone: '+919000000106',
            fullName: 'Vikram O-Neg',
            roles: ['DONOR'],
            preferredLanguage: 'en',
            organizations: [],
            unreadNotifications: 0,
            hasDonorProfile: true,
            donorBloodGroup: 'O-',
            donorAvailable: true,
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/blood-requests/req-ab-pos/public')) {
        return new Response(JSON.stringify({ request: publicReq }), { status: 200 });
      }
      if (url.includes('/api/v1/donor/profile')) {
        return new Response(
          JSON.stringify({
            profile: {
              userId: 'donor-o-neg',
              bloodGroup: 'O-',
              locality: 'Kondapur',
              city: 'Hyderabad',
              state: 'Telangana',
              lat: 17.46,
              lng: 78.36,
              isAvailable: true,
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
      if (url.includes('/api/v1/donor/alerts')) {
        return new Response(JSON.stringify({ alerts: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ feed: [] }), { status: 200 });
    });

    const compatView = renderAt('/r/req-ab-pos');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /I can donate/i })).toBeInTheDocument();
    });
    compatView.unmount();

    // 3. Unauthenticated user clicks I Can Donate: checks status instead of forcing registration,
    // shows Sign In + Register for unregistered, redirects donor to Sign In, returns to complete donation
    vi.restoreAllMocks();
    window.localStorage.removeItem('hemohub_access_token');
    let loggedInAfterOtp = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/v1/blood-requests/req-ab-pos/public')) {
        return new Response(JSON.stringify({ request: publicReq }), { status: 200 });
      }
      if (url.includes('/api/v1/auth/account-status')) {
        const body = JSON.parse(String(init?.body)) as { phone: string };
        if (body.phone === '9000000101') {
          return new Response(
            JSON.stringify({ registered: true, hasDonorProfile: true, isDonor: true }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({ registered: false, hasDonorProfile: false, isDonor: false }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/auth/otp/request')) {
        return new Response(JSON.stringify({ phone: '+919000000101', devOtp: '654321' }), { status: 202 });
      }
      if (url.includes('/api/v1/auth/otp/verify')) {
        loggedInAfterOtp = true;
        return new Response(
          JSON.stringify({
            accessToken: 'donor-jwt',
            isNew: false,
            user: {
              id: 'donor-101',
              phone: '+919000000101',
              fullName: 'Ravi Teja',
              roles: ['DONOR'],
              preferredLanguage: 'en',
              organizations: [],
              unreadNotifications: 0,
              hasDonorProfile: true,
              donorBloodGroup: 'O+',
              donorAvailable: true,
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/me') && loggedInAfterOtp) {
        return new Response(
          JSON.stringify({
            id: 'donor-101',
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
              userId: 'donor-101',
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
      if (url.includes('/api/v1/donor/alerts')) {
        return new Response(JSON.stringify({ alerts: [] }), { status: 200 });
      }
      if (url.includes('/api/v1/blood-requests/req-ab-pos/respond') && init?.method === 'POST') {
        respondPayloads.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ status: 'ACCEPTED_PRIVATE', contactRequestId: 'cr-linked' }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ feed: [] }), { status: 200 });
    });

    const anonView = renderAt('/r/req-ab-pos');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /I can donate/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /I can donate/i }));

    // Does NOT directly redirect to /register-donor; opens status check
    expect(screen.getByText(/Continue to Donate/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Mobile Number \(10 digits\)/i), { target: { value: '9000009876' } });
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));

    // Unregistered mobile sees BOTH Sign In and Sign Up / Register as Donor options
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Sign Up \/ Register as Donor/i })).toHaveAttribute(
        'href',
        '/register-donor?returnTo=%2Fr%2Freq-ab-pos%3Fdonate%3D1&phone=9000009876',
      );
    });

    // Registered donor mobile redirects automatically to /login, then returns to /r/req-ab-pos?donate=1
    fireEvent.change(screen.getByLabelText(/Mobile Number \(10 digits\)/i), { target: { value: '9000000101' } });
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in with Mobile OTP/i })).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Mobile Number/i)).toHaveValue('9000000101');
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));
    await waitFor(() => {
      expect(screen.getByText('654321')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Fill OTP/i }));
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText(/Confirm Donation Response/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Accept \(Keep Contact Private\)/i }));
    await waitFor(() => {
      expect(respondPayloads).toHaveLength(1);
    });
    expect(respondPayloads[0]).toEqual({ action: 'PRIVATE' });
    anonView.unmount();

    // 4. Duplicate donor registration guard on /register-donor when already registered as donor
    window.localStorage.setItem('hemohub_access_token', 'donor-jwt');
    renderAt('/register-donor?returnTo=%2Fr%2Freq-ab-pos%3Fdonate%3D1');
    await waitFor(() => {
      expect(screen.getByText(/Already Registered as a Donor/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Continue to Blood Request/i })).toHaveAttribute(
      'href',
      '/r/req-ab-pos?donate=1',
    );
  });

  it('orders Blood Requests before Regular Transfusion Schedules on My Requests and renders clean empty states without duplicate CTA buttons', async () => {
    window.localStorage.setItem('hemohub_access_token', 'seeker-jwt');
    let populated = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/me')) {
        return new Response(
          JSON.stringify({
            id: 'seeker-1',
            phone: '+919000000004',
            fullName: 'Arjun Verma',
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
      if (url.includes('/api/v1/blood-requests/mine')) {
        return new Response(
          JSON.stringify({
            requests: populated
              ? [
                  {
                    id: 'req-1',
                    requesterId: 'seeker-1',
                    patientName: 'Suresh Rao',
                    bloodGroup: 'O+',
                    component: 'PRBC',
                    unitsNeeded: 2,
                    unitsFulfilled: 0,
                    urgency: 'CRITICAL',
                    isSos: false,
                    hospitalName: 'KIMS Kondapur',
                    areaLabel: 'Kondapur',
                    notes: '',
                    status: 'OPEN',
                    wave: 0,
                    radiusKm: 3,
                    maxWave: 4,
                    canExpand: false,
                    lastWaveAt: new Date().toISOString(),
                    isVerified: true,
                    flagged: false,
                    flagReasons: [],
                    expiresAt: new Date(Date.now() + 86400000).toISOString(),
                    closedAt: null,
                    createdAt: new Date().toISOString(),
                    acceptedCount: 1,
                  },
                ]
              : [],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/recurring-registrations/mine')) {
        return new Response(JSON.stringify({ registrations: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    // 1. Empty state: Blood Requests appears before Regular Transfusion Schedules, each CTA appears ONCE
    const emptyView = renderAt('/requests');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /No blood requests yet/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: /No regular transfusion schedules yet/i })).toBeInTheDocument();

    const bloodHeading = screen.getByRole('heading', { name: /^Blood requests$/i });
    const recurringHeading = screen.getByRole('heading', { name: /^Regular Transfusion Schedules$/i });
    expect(Boolean(bloodHeading.compareDocumentPosition(recurringHeading) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true,
    );

    const recurringCtas = screen.getAllByRole('link', { name: /Register Regular Transfusion/i });
    expect(recurringCtas).toHaveLength(1);
    expect(recurringCtas[0]).toHaveAttribute('href', '/recurring/new');

    const main = document.querySelector('main')!;
    const requestBloodInMain = within(main).getAllByRole('link', { name: /Request Blood/i });
    expect(requestBloodInMain).toHaveLength(1);
    expect(requestBloodInMain[0]).toHaveAttribute('href', '/request/new');
    emptyView.unmount();

    // 2. Populated state: Blood Requests header hosts single CTA and request card displays cleanly
    populated = true;
    renderAt('/requests');
    await waitFor(() => {
      expect(screen.getByText(/KIMS Kondapur/i)).toBeInTheDocument();
    });
    const mainPopulated = document.querySelector('main')!;
    expect(within(mainPopulated).getAllByRole('link', { name: /Request Blood/i })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: /No blood requests yet/i })).not.toBeInTheDocument();
  });
});
