'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseBuyerPersonalization,
  parsePersonalizationTextOnly,
  extractPersonalizationFromOrder,
} = require('../prints/server/heavens-personalization.cjs');

test('parses 18+ messy real-world buyer personalization inputs with historical DST & solar-noon fallback', async () => {
  const opts = { referenceYear: 2026 };

  // 1. Canonical prompt case (comma-separated, Month Day Year, 12h am, City State)
  const r1 = await parseBuyerPersonalization('June 20 1991, 8:30am, Winchester VA', opts);
  assert.equal(r1.ok, true);
  assert.equal(r1.dateStr, '1991-06-20');
  assert.equal(r1.timeStr, '08:30:00');
  assert.equal(r1.timeKnown, true);
  assert.equal(r1.label, 'Winchester, Virginia');
  assert.equal(r1.tzOffsetStr, '-04:00');
  assert.equal(r1.tzLabel, 'EDT');

  // 2. Missing birth time -> graceful solar noon 12:00 fallback + pre-2007 DST accuracy (Oct 31, 1995 Chicago = CST!)
  const r2 = await parseBuyerPersonalization('10/31/1995 Chicago IL', opts);
  assert.equal(r2.ok, true);
  assert.equal(r2.dateStr, '1995-10-31');
  assert.equal(r2.timeStr, '12:00:00');
  assert.equal(r2.timeKnown, false);
  assert.equal(r2.label, 'Chicago, Illinois');
  assert.equal(r2.tzOffsetStr, '-06:00');
  assert.equal(r2.tzLabel, 'CST');

  // 3. ISO date + 24h time + international city
  const r3 = await parseBuyerPersonalization('1988-03-14 23:15 Tokyo, Japan', opts);
  assert.equal(r3.ok, true);
  assert.equal(r3.dateStr, '1988-03-14');
  assert.equal(r3.timeStr, '23:15:00');
  assert.equal(r3.timeKnown, true);
  assert.equal(r3.label, 'Tokyo, Japan');
  assert.equal(r3.tzOffsetStr, '+09:00');
  assert.equal(r3.tzLabel, 'JST');

  // 4. Pipe-delimited with 24h time & full state name
  const r4 = await parseBuyerPersonalization('May 5, 1992 | 14:45 | Austin, Texas', opts);
  assert.equal(r4.ok, true);
  assert.equal(r4.dateStr, '1992-05-05');
  assert.equal(r4.timeStr, '14:45:00');
  assert.equal(r4.timeKnown, true);
  assert.equal(r4.label, 'Austin, Texas');
  assert.equal(r4.tzOffsetStr, '-05:00');
  assert.equal(r4.tzLabel, 'CDT');

  // 5. Hyphenated numeric date + uppercase PM
  const r5 = await parseBuyerPersonalization('07-04-1999 6:05 PM Miami FL', opts);
  assert.equal(r5.ok, true);
  assert.equal(r5.dateStr, '1999-07-04');
  assert.equal(r5.timeStr, '18:05:00');
  assert.equal(r5.timeKnown, true);
  assert.equal(r5.label, 'Miami, Florida');
  assert.equal(r5.tzOffsetStr, '-04:00');

  // 6. Conversational phrasing ("Born ... at ... in ...") + Maui Hawaiʻi okina city
  const r6 = await parseBuyerPersonalization('Born Oct 12 1990 at 7:15am in Kahului, HI', opts);
  assert.equal(r6.ok, true);
  assert.equal(r6.dateStr, '1990-10-12');
  assert.equal(r6.timeStr, '07:15:00');
  assert.equal(r6.timeKnown, true);
  assert.equal(r6.label, 'Kahului, Hawai\u02BBi');
  assert.equal(r6.tzOffsetStr, '-10:00');
  assert.equal(r6.tzLabel, 'HST');

  // 7. 2-digit year + hour-only "9pm" + "NYC" shorthand
  const r7 = await parseBuyerPersonalization('3/9/89 9pm NYC', opts);
  assert.equal(r7.ok, true);
  assert.equal(r7.dateStr, '1989-03-09');
  assert.equal(r7.timeStr, '21:00:00');
  assert.equal(r7.timeKnown, true);
  assert.equal(r7.label, 'New York, New York');
  assert.equal(r7.tzOffsetStr, '-05:00');
  assert.equal(r7.tzLabel, 'EST');

  // 8. Day-first month name + "p.m." + "London UK" (August = BST +01:00!)
  const r8 = await parseBuyerPersonalization('20 Aug 1985, 11:55 p.m., London UK', opts);
  assert.equal(r8.ok, true);
  assert.equal(r8.dateStr, '1985-08-20');
  assert.equal(r8.timeStr, '23:55:00');
  assert.equal(r8.timeKnown, true);
  assert.equal(r8.label, 'London, England');
  assert.equal(r8.tzOffsetStr, '+01:00');
  assert.equal(r8.tzLabel, 'BST');

  // 9. Ordinal day + "noon" keyword + "Denver, CO" (winter MST)
  const r9 = await parseBuyerPersonalization('December 1st, 2001 · noon · Denver, CO', opts);
  assert.equal(r9.ok, true);
  assert.equal(r9.dateStr, '2001-12-01');
  assert.equal(r9.timeStr, '12:00:00');
  assert.equal(r9.timeKnown, true);
  assert.equal(r9.label, 'Denver, Colorado');
  assert.equal(r9.tzOffsetStr, '-07:00');

  // 10. "midnight" keyword + "LA, CA"
  const r10 = await parseBuyerPersonalization('1993-11-18 midnight LA, CA', opts);
  assert.equal(r10.ok, true);
  assert.equal(r10.dateStr, '1993-11-18');
  assert.equal(r10.timeStr, '00:00:00');
  assert.equal(r10.timeKnown, true);
  assert.equal(r10.label, 'Los Angeles, California');
  assert.equal(r10.tzOffsetStr, '-08:00');

  // 11. Explicit "time unknown" phrase -> timeKnown: false, solar noon fallback
  const r11 = await parseBuyerPersonalization('July 19, 1998; time unknown; Paris, France', opts);
  assert.equal(r11.ok, true);
  assert.equal(r11.dateStr, '1998-07-19');
  assert.equal(r11.timeStr, '12:00:00');
  assert.equal(r11.timeKnown, false);
  assert.equal(r11.label, 'Paris, \u00CEle-de-France');
  assert.equal(r11.tzOffsetStr, '+02:00');
  assert.equal(r11.tzLabel, 'CEST');

  // 12. Multi-line labeled form input
  const r12 = await parseBuyerPersonalization('Date: 1997/11/03\nTime: 04:20\nCity: Seattle, WA', opts);
  assert.equal(r12.ok, true);
  assert.equal(r12.dateStr, '1997-11-03');
  assert.equal(r12.timeStr, '04:20:00');
  assert.equal(r12.timeKnown, true);
  assert.equal(r12.label, 'Seattle, Washington');
  assert.equal(r12.tzOffsetStr, '-08:00');

  // 13. Auto-detected DD/MM/YYYY when first field > 12 (20/06/1991)
  const r13 = await parseBuyerPersonalization('20/06/1991 08:30am Winchester, VA USA', opts);
  assert.equal(r13.ok, true);
  assert.equal(r13.dateStr, '1991-06-20');
  assert.equal(r13.timeStr, '08:30:00');
  assert.equal(r13.assumedDateOrder, 'auto_dmy');
  assert.equal(r13.label, 'Winchester, Virginia');

  // 14. Leap year Feb 29 valid + Honolulu
  const r14 = await parseBuyerPersonalization('Feb 29 1996, 10:15am, Honolulu, HI', opts);
  assert.equal(r14.ok, true);
  assert.equal(r14.dateStr, '1996-02-29');
  assert.equal(r14.timeStr, '10:15:00');
  assert.equal(r14.label, 'Honolulu, Hawai\u02BBi');

  // 15. Explicit TZ hint in text + 12:xx AM midnight-hour edge case (12:15am -> 00:15:00!)
  const r15 = await parseBuyerPersonalization('January 4, 2003 12:15 AM EST Washington DC', opts);
  assert.equal(r15.ok, true);
  assert.equal(r15.dateStr, '2003-01-04');
  assert.equal(r15.timeStr, '00:15:00');
  assert.equal(r15.label, 'Washington, District of Columbia');
  assert.equal(r15.tzOffsetStr, '-05:00');

  // 16. 12:45 PM noon-hour edge case (stays 12:45, NOT 24:45!) + SF shorthand
  const r16 = await parseBuyerPersonalization('09/14/1987 12:45pm SF, CA', opts);
  assert.equal(r16.ok, true);
  assert.equal(r16.dateStr, '1987-09-14');
  assert.equal(r16.timeStr, '12:45:00');
  assert.equal(r16.label, 'San Francisco, California');

  // 17. Direct lat/lon coordinates input
  const r17 = await parseBuyerPersonalization('1994-08-12 16:40 20.80N 156.33W', opts);
  assert.equal(r17.ok, true);
  assert.equal(r17.dateStr, '1994-08-12');
  assert.equal(r17.timeStr, '16:40:00');
  assert.ok(Math.abs(r17.latDeg - 20.8) < 0.05);
  assert.ok(Math.abs(r17.lonDeg - -156.33) < 0.05);
  assert.equal(r17.tzLabel, 'HST');

  // 18. Location listed BEFORE date/time + "idk" unknown time + Indiana state code "IN" preserved!
  const r18 = await parseBuyerPersonalization('Indianapolis, IN · Nov 2, 2000 · idk', opts);
  assert.equal(r18.ok, true);
  assert.equal(r18.dateStr, '2000-11-02');
  assert.equal(r18.timeStr, '12:00:00');
  assert.equal(r18.timeKnown, false);
  assert.equal(r18.label, 'Indianapolis, Indiana');

  // 19. Structured profile object (commerce.cjs heavens_tee style) with missing birthTime
  const r19 = await parseBuyerPersonalization({
    birthDate: '1999-02-04',
    birthTime: '',
    birthLocation: 'New York, NY',
  }, opts);
  assert.equal(r19.ok, true);
  assert.equal(r19.dateStr, '1999-02-04');
  assert.equal(r19.timeStr, '12:00:00');
  assert.equal(r19.timeKnown, false);
  assert.equal(r19.label, 'New York, New York');
  assert.equal(r19.tzOffsetStr, '-05:00');
});

test('returns helpful needsClarification errors on invalid or incomplete inputs and supports external geocoder fallback', async () => {
  // Blank input
  const e1 = await parseBuyerPersonalization('   ');
  assert.equal(e1.ok, false);
  assert.equal(e1.needsClarification, true);
  assert.equal(e1.code, 'EMPTY_PERSONALIZATION');

  // Missing date
  const e2 = await parseBuyerPersonalization('Winchester VA 8:30am');
  assert.equal(e2.ok, false);
  assert.equal(e2.needsClarification, true);
  assert.equal(e2.code, 'MISSING_DATE');

  // Invalid non-leap Feb 29 date
  const e3 = await parseBuyerPersonalization('Feb 29, 1995 10:00am Chicago, IL');
  assert.equal(e3.ok, false);
  assert.equal(e3.needsClarification, true);
  assert.equal(e3.code, 'INVALID_DATE');

  // Invalid time 25:30
  const e4 = parsePersonalizationTextOnly('1991-06-20 25:30 Winchester VA');
  assert.equal(e4.ok, false);
  assert.equal(e4.needsClarification, true);
  assert.equal(e4.code, 'INVALID_TIME');

  // Missing location
  const e5 = await parseBuyerPersonalization('June 20, 1991 8:30am');
  assert.equal(e5.ok, false);
  assert.equal(e5.needsClarification, true);
  assert.equal(e5.code, 'MISSING_LOCATION');

  // Unresolved location (offline)
  const e6 = await parseBuyerPersonalization('June 20, 1991 8:30am Atlantis Nowhere');
  assert.equal(e6.ok, false);
  assert.equal(e6.needsClarification, true);
  assert.equal(e6.code, 'UNRESOLVED_LOCATION');

  // Resolved via geocodeFallback hook when town is not in bundled 435-city gazetteer
  const rFallback = await parseBuyerPersonalization('1992-08-14 09:15am Makaha, HI', {
    geocodeFallback: async () => ({
      name: 'Mākaha',
      admin1: 'Hawai\u02BBi',
      country: 'United States',
      latDeg: 21.471,
      lonDeg: -158.215,
      ianaTz: 'Pacific/Honolulu',
    }),
  });
  assert.equal(rFallback.ok, true);
  assert.equal(rFallback.locationSource, 'external_geocode_fallback');
  assert.equal(rFallback.tzLabel, 'HST');
});

test('extracts personalization text from TikTok Shop / Printify / Commerce order payloads', () => {
  const fromPrintify = extractPersonalizationFromOrder({
    id: 'ord_1',
    line_items: [
      {
        personalisation: {
          items: [{ field_id: 'birth_info', type: 'textbox', input: { text: '1988-03-14 23:15 Tokyo, Japan' } }],
        },
      },
    ],
  });
  assert.equal(fromPrintify.rawText, '1988-03-14 23:15 Tokyo, Japan');

  const fromMetadata = extractPersonalizationFromOrder({
    id: 'ord_2',
    line_items: [{ metadata: { personalization: '10/31/1995 Chicago IL' } }],
  });
  assert.equal(fromMetadata.rawText, '10/31/1995 Chicago IL');

  const fromCommerce = extractPersonalizationFromOrder({
    id: 'ord_3',
    design: {
      heavensProduct: 'heavens_tee',
      birthDate: '1991-06-20',
      birthTime: '08:30',
      birthLocation: 'Winchester, Virginia',
    },
  });
  assert.equal(fromCommerce.structured.birthDate, '1991-06-20');
  assert.equal(fromCommerce.structured.timeKnown, true);
});
