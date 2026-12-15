import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';

const {
  mapInstances,
  markerInstances,
  popupInstances,
  setWorkerUrlSpy,
} = vi.hoisted(() => ({
  mapInstances: [] as Array<{
    options: Record<string, unknown>;
    handlers: Record<string, Array<(ev: unknown) => void>>;
    addControl: ReturnType<typeof vi.fn>;
    fitBounds: ReturnType<typeof vi.fn>;
    setStyle: ReturnType<typeof vi.fn>;
    resize: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  }>,
  markerInstances: [] as Array<{
    color?: string;
    lngLat?: [number, number];
    popup?: { domContent?: HTMLElement };
  }>,
  popupInstances: [] as Array<{ domContent?: HTMLElement }>,
  setWorkerUrlSpy: vi.fn(),
}));

vi.mock('maplibre-gl', () => {
  class MockLngLatBounds {
    points: Array<[number, number]> = [];
    constructor(sw?: [number, number], ne?: [number, number]) {
      if (sw) this.points.push(sw);
      if (ne) this.points.push(ne);
    }
    extend(pt: [number, number]) {
      this.points.push(pt);
      return this;
    }
  }

  class MockPopup {
    domContent?: HTMLElement;
    setDOMContent(node: HTMLElement) {
      this.domContent = node;
      popupInstances.push(this);
      return this;
    }
    setText(text: string) {
      const div = document.createElement('div');
      div.textContent = text;
      this.domContent = div;
      popupInstances.push(this);
      return this;
    }
  }

  class MockMarker {
    color?: string;
    lngLat?: [number, number];
    popup?: MockPopup;
    constructor(opts?: { color?: string }) {
      this.color = opts?.color;
      markerInstances.push(this);
    }
    setLngLat(coords: [number, number]) {
      this.lngLat = coords;
      return this;
    }
    setPopup(popup: MockPopup) {
      this.popup = popup;
      return this;
    }
    addTo() {
      return this;
    }
  }

  class MockNavigationControl {}

  class MockMap {
    options: Record<string, unknown>;
    handlers: Record<string, Array<(ev: unknown) => void>> = {};
    addControl = vi.fn();
    fitBounds = vi.fn();
    setStyle = vi.fn();
    resize = vi.fn();
    remove = vi.fn();

    constructor(options: Record<string, unknown>) {
      this.options = options;
      const container = options.container as HTMLElement | undefined;
      if (container) {
        container.classList.add('maplibregl-map');
        const canvas = document.createElement('canvas');
        canvas.className = 'maplibregl-canvas';
        container.appendChild(canvas);
      }
      mapInstances.push(this);
    }

    on(event: string, cb: (ev: unknown) => void) {
      this.handlers[event] ??= [];
      this.handlers[event].push(cb);
    }
  }

  return {
    LngLatBounds: MockLngLatBounds,
    Map: MockMap,
    Marker: MockMarker,
    NavigationControl: MockNavigationControl,
    Popup: MockPopup,
    setWorkerUrl: setWorkerUrlSpy,
  };
});

import type { BloodBankResult, DonorSearchResult, ResolvedLocation } from '../api/types';
import { SearchMap } from '../components/SearchMap';

const sampleOrigin: ResolvedLocation = {
  label: 'Kondapur, Hyderabad',
  city: 'Hyderabad',
  state: 'Telangana',
  lat: 17.4622,
  lng: 78.3568,
  suggestedLang: 'te',
  source: 'built_in',
};

const sampleBanks: BloodBankResult[] = [
  {
    id: 'bank-1',
    name: 'NIMS Blood Bank <script>alert(1)</script>',
    kind: 'GOVERNMENT',
    licenseNo: 'TS-BB-101',
    address: 'Kondapur Main Road',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500084',
    lat: 17.469,
    lng: 78.361,
    distanceKm: 1.2,
    publicPhone: '+91 40 2348 9000',
    publicEmail: 'bank@nims.example',
    source: 'e-RaktKosh',
    isVerified: true,
    matchingUnits: 8,
    exactUnits: 8,
    inventory: [
      {
        bloodGroup: 'O+',
        component: 'WB',
        unitsAvailable: 8,
        updatedAt: '2026-12-15T00:00:00Z',
      },
    ],
    googleMapsUrl: 'https://maps.google.com/?q=17.469,78.361',
    directionsUrl: 'https://maps.google.com/?daddr=17.469,78.361',
  },
];

const sampleDonors: DonorSearchResult[] = [
  {
    id: 'donor-1',
    alias: 'Verified Donor (R. K.) #4102',
    bloodGroup: 'O+',
    matchType: 'EXACT',
    locality: 'Kondapur',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.458,
    lng: 78.352,
    distanceKm: 0.9,
    donationCount: 3,
    starsCount: 3,
    tier: 'BRONZE_LIFESAVER',
    contactStatus: 'PROTECTED',
    contactRequestId: null,
    unlockedPhone: null,
    unlockedName: null,
  },
];

describe('SearchMap OpenStreetMap rendering and containment', () => {
  beforeEach(() => {
    mapInstances.length = 0;
    markerInstances.length = 0;
    popupInstances.length = 0;
  });

  it('configures OpenStreetMap raster tiles, worker URL, escaped popups, and fits nearby bounds', () => {
    render(<SearchMap origin={sampleOrigin} bloodBanks={sampleBanks} donors={sampleDonors} />);

    expect(setWorkerUrlSpy).toHaveBeenCalledTimes(1);
    expect(mapInstances).toHaveLength(1);

    const map = mapInstances[0];
    const style = map.options.style as {
      sources: { osm: { type: string; tiles: string[]; attribution: string } };
      layers: Array<{ id: string; type: string; source: string }>;
    };
    expect(style.sources.osm.type).toBe('raster');
    expect(style.sources.osm.tiles).toContain('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(style.sources.osm.attribution).toContain('OpenStreetMap');
    expect(style.layers[0]).toEqual({ id: 'osm-tiles', type: 'raster', source: 'osm', minzoom: 0, maxzoom: 20 });

    expect(map.fitBounds).toHaveBeenCalledTimes(1);
    expect(markerInstances).toHaveLength(3);

    // Popups render safely as text (no injected <script> nodes)
    const bankPopupDom = popupInstances[1]?.domContent;
    expect(bankPopupDom?.querySelector('script')).toBeNull();
    expect(bankPopupDom?.textContent).toContain('+91 40 2348 9000');
  });

  it('falls back to OpenFreeMap style on repeated OSM tile failures and removes the canvas on WebGL failure', () => {
    const { container } = render(
      <SearchMap origin={sampleOrigin} bloodBanks={sampleBanks} donors={sampleDonors} />,
    );

    const map = mapInstances[0];
    expect(screen.getByTestId('search-map-canvas')).toBeInTheDocument();

    act(() => {
      for (let i = 0; i < 3; i += 1) {
        for (const cb of map.handlers.error ?? []) {
          cb({ sourceId: 'osm', error: new Error('tile load error') });
        }
      }
    });
    expect(map.setStyle).toHaveBeenCalledWith('https://tiles.openfreemap.org/styles/liberty');

    act(() => {
      for (const cb of map.handlers.error ?? []) {
        cb({ error: new Error('Failed to initialize WebGL') });
      }
    });

    // Fallback card mounts with a distinct React key and previous MapLibre canvas is torn down cleanly
    expect(map.remove).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.hh-map-canvas')).toBeNull();
    expect(container.querySelector('canvas.maplibregl-canvas')).toBeNull();
    expect(container.querySelector('.hh-card-tinted')).not.toBeNull();
  });
});
