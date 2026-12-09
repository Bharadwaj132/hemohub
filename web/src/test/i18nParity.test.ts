import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import { en } from '../i18n/en';
import {
  getDateLocale,
  translateComponent,
  translateFlagReason,
  translateOrgKind,
  translateReportReason,
  translateStatus,
  translateTier,
  translateUrgency,
} from '../i18n/format';
import { hi } from '../i18n/hi';
import { kn } from '../i18n/kn';
import { te } from '../i18n/te';

type DictNode = string | string[] | { [key: string]: DictNode };

const LOCALES = {
  te,
  hi,
  kn,
} as const;

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{\{(\w+)\}\}/g) ?? [];
  return [...new Set(matches)].sort();
}

function assertDictParity(
  reference: { [key: string]: DictNode },
  candidate: { [key: string]: DictNode },
  localeName: string,
  prefix = '',
): void {
  const refKeys = Object.keys(reference).sort();
  const candKeys = Object.keys(candidate).sort();

  expect(candKeys, `Key mismatch in ${localeName} at "${prefix || 'root'}"`).toEqual(refKeys);

  for (const key of refKeys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const refVal = reference[key];
    const candVal = candidate[key];

    if (Array.isArray(refVal)) {
      expect(Array.isArray(candVal), `Expected array in ${localeName} at "${path}"`).toBe(true);
      const candArr = candVal as string[];
      expect(candArr.length, `Array length mismatch in ${localeName} at "${path}"`).toBe(refVal.length);
      candArr.forEach((item, idx) => {
        expect(typeof item, `Expected string element in ${localeName} at "${path}[${idx}]"`).toBe('string');
        expect(item.trim().length, `Empty string in ${localeName} at "${path}[${idx}]"`).toBeGreaterThan(0);
      });
    } else if (typeof refVal === 'object' && refVal !== null) {
      expect(typeof candVal === 'object' && candVal !== null && !Array.isArray(candVal)).toBe(true);
      assertDictParity(
        refVal,
        candVal as { [key: string]: DictNode },
        localeName,
        path,
      );
    } else {
      expect(typeof candVal, `Expected string in ${localeName} at "${path}"`).toBe('string');
      const candStr = candVal as string;
      expect(candStr.trim().length, `Empty translation in ${localeName} at "${path}"`).toBeGreaterThan(0);
      expect(
        extractPlaceholders(candStr),
        `Interpolation placeholders mismatch in ${localeName} at "${path}"`,
      ).toEqual(extractPlaceholders(refVal));
    }
  }
}

describe('i18n dictionary parity & formatting', () => {
  for (const [code, dict] of Object.entries(LOCALES)) {
    it(`matches all keys, non-empty strings, arrays, and placeholders between en and ${code}`, () => {
      assertDictParity(en as unknown as { [key: string]: DictNode }, dict as unknown as { [key: string]: DictNode }, code);
    });

    it(`keeps standalone Hemohub brand in English and avoids mixed English+regional combos in ${code}`, () => {
      const serialized = JSON.stringify(dict);
      expect(dict.app.name).toBe('Hemohub');
      expect(dict.landing.compareColNew).toBe('Hemohub');
      expect(serialized).not.toMatch(/\(Hemohub\)|\(Seeker\)|\(Donor\)|\(Cooldown\)/);
      expect(serialized).not.toMatch(/Hemohub\s*(తో|లో|ను|న|ಜೊತೆ|ನಲ್ಲಿ|के साथ|में|पर)/);
    });
  }

  it('translates every enum and returns valid BCP 47 locale tags for all 4 languages', () => {
    expect(getDateLocale('en')).toBe('en-IN');
    expect(getDateLocale('te')).toBe('te-IN');
    expect(getDateLocale('hi')).toBe('hi-IN');
    expect(getDateLocale('kn')).toBe('kn-IN');

    for (const lang of ['te', 'hi', 'kn'] as const) {
      const t = i18n.getFixedT(lang);
      expect(translateComponent('WB', t)).not.toBe(en.enums.components.WB);
      expect(translateComponent('PRBC', t, true)).not.toBe(en.enums.components.PRBC_FULL);
      expect(translateStatus('PENDING', t)).not.toBe(en.enums.statuses.PENDING);
      expect(translateUrgency('URGENT', false, t)).not.toBe(en.enums.urgencies.URGENT);
      expect(translateTier('BRONZE_LIFESAVER', t)).not.toBe(en.enums.tiers.BRONZE_LIFESAVER);
      expect(translateOrgKind('BLOOD_BANK', t)).not.toBe(en.enums.orgKinds.BLOOD_BANK);
      expect(translateReportReason('ASKED_FOR_MONEY', t)).not.toBe(en.enums.reportReasons.ASKED_FOR_MONEY);
      expect(translateFlagReason('MONEY', t)).not.toBe(en.enums.flagReasons.MONEY);
    }
  });
});
