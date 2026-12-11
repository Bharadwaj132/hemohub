import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders, AppRoutes } from '../App';
import { setAppLanguage } from '../i18n';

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
  setAppLanguage('en');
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

    expect(screen.getByText('+914044885000')).toBeInTheDocument();
    expect(screen.getByText('Verified Donor (R. T.) #2222')).toBeInTheDocument();
    expect(screen.getByText(/Contact Hidden Until Donor Approves/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Request Contact/i })).toBeInTheDocument();

    // Switch to Telugu and verify search filters, badges, and buttons are translated consistently
    const langSelect = document.getElementById('lang-select') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'te' } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /కాంటాక్ట్ అభ్యర్థించండి/i })).toBeInTheDocument();
    });
    expect(screen.getByText('బ్లడ్ బ్యాంక్')).toBeInTheDocument();
    expect(screen.getByText('బ్లడ్ బ్యాంక్ పబ్లిక్ ఫోన్')).toBeInTheDocument();
    expect(screen.getByText('అర్హులైన దాత')).toBeInTheDocument();
    expect(screen.getByText(/దాత అనుమతి వరకు ఫోన్ గోప్యం/i)).toBeInTheDocument();
    expect(screen.getByText('దిశలు')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request Contact/i })).not.toBeInTheDocument();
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
      if (url.includes('/api/v1/requests/received')) {
        return new Response(JSON.stringify({ requests: [] }), { status: 200 });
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
});
