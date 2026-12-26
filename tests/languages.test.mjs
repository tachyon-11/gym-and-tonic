import assert from 'node:assert/strict';
import test from 'node:test';
import { isLanguage, languages } from '../src/languages.ts';
import { translate } from '../src/translations.ts';

test('the locale boundary rejects unsupported and malformed preferences', () => {
  for (const bad of [null, false, ['kn-IN'], 'fr-FR', 'constructor', 'kn-IN,mr-IN']) {
    assert.equal(isLanguage(bad), false);
  }
});

test('language selection localizes navigation without rewriting unrecognized names', () => {
  const headings = new Set();
  for (const locale of Object.keys(languages)) {
    headings.add(translate(locale, 'Profile'));
    assert.equal(translate(locale, 'Custom routine 42'), 'Custom routine 42');
  }
  assert.equal(headings.size, 5);
  assert.equal(translate('en-IN', 'Profile'), 'Profile');
});
