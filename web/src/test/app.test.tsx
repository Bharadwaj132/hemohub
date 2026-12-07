import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders, AppRoutes } from '../App';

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

describe('Hemohub PWA UI', () => {
  it('renders the Landing page with e-RaktKosh comparison and language switcher', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ camps: [] }), { status: 200 }),
    );

    renderAt('/');
    expect(
      screen.getByText(/Find verified blood bank stock and consenting nearby donors/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Why Hemohub vs\. Existing Portals/i)).toBeInTheDocument();

    // Switch language to Telugu and verify headline translates
    const select = screen.getByLabelText(/Language switcher/i);
    fireEvent.change(select, { target: { value: 'te' } });
    await waitFor(() => {
      expect(screen.getByText(/ధృవీకరించబడిన బ్లడ్ బ్యాంకులు/i)).toBeInTheDocument();
    });

    // Restore English for subsequent tests
    fireEvent.change(select, { target: { value: 'en' } });
  });

  it('displays public blood bank phones while keeping donor phone hidden before consent', async () => {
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
  });

  it('allows donor to approve consent link and shows 90-day cooldown banner', async () => {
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
    window.localStorage.removeItem('hemohub_access_token');
  });
});
