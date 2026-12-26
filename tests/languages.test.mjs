import assert from 'node:assert/strict';
import test from 'node:test';
import { deviceLocale, indicText, isLanguage, languages } from '../src/languages.ts';
import { translate } from '../src/translations.ts';

test('the locale boundary rejects unsupported and malformed preferences', () => {
  for (const bad of [null, false, ['kn-IN'], 'fr-FR', 'constructor', 'kn-IN,mr-IN']) {
    assert.equal(isLanguage(bad), false);
  }
});

test('Odia uses the Sarvam REST code for requests and the ICU locale for device formatting', () => {
  assert.equal(deviceLocale('od-IN'), 'or-IN');
  assert.equal(deviceLocale('bn-IN'), 'bn-IN');
  assert.equal(new Intl.DateTimeFormat(deviceLocale('od-IN')).resolvedOptions().locale, 'or-IN');
});

test('language selection localizes navigation without rewriting unrecognized names', () => {
  const headings = new Set();
  for (const locale of Object.keys(languages)) {
    headings.add(translate(locale, 'Profile'));
    assert.equal(translate(locale, 'Custom routine 42'), 'Custom routine 42');
  }
  assert.equal(headings.size, 11);
  assert.equal(translate('en-IN', 'Profile'), 'Profile');
});

test('new locales localize workout controls and recognize typed workout scripts', () => {
  for (const [locale, text] of [
    ['ta-IN', 'பெஞ்ச் பிரஸ் 10'],
    ['ml-IN', 'ബെഞ്ച് പ്രസ്സ് 10'],
    ['pa-IN', 'ਬੈਂਚ ਪ੍ਰੈੱਸ 10'],
    ['bn-IN', 'বেঞ্চ প্রেস ১০'],
    ['gu-IN', 'બેન્ચ પ્રેસ ૧૦'],
    ['od-IN', 'ବେଞ୍ଚ ପ୍ରେସ୍ ୧୦'],
  ]) {
    assert.equal(isLanguage(locale), true);
    assert.notEqual(translate(locale, 'Start workout'), 'Start workout');
    assert.ok(indicText.test(text));
  }
  assert.equal(isLanguage('as-IN'), false);
  assert.equal(isLanguage('or-IN'), false);
  assert.equal(indicText.test('Bench press 10'), false);
});

test('Around availability and the rolling seven-day preset are translated in every non-English locale', () => {
  for (const locale of Object.keys(languages).filter((locale) => locale !== 'en-IN')) {
    for (const label of ['Happy to take turns', 'Can give you a spot', 'Looking for a partner', 'Last 7 days']) {
      assert.notEqual(translate(locale, label), label, locale);
    }
    const count = translate(locale, '{count} here');
    assert.notEqual(count, '{count} here', locale);
    assert.equal(count.split('{count}').length, 2, locale);
  }
});
