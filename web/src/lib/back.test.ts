import { enter, forgetPlace, stepsBack } from './back';

const at = (idx: number) => window.history.replaceState({ idx }, '');
const from = (address: string) => Object.defineProperty(document, 'referrer', { value: address, configurable: true });
beforeEach(() => { forgetPlace(); at(0); });
afterEach(() => { window.history.replaceState(null, ''); from(''); });

test('a page opened on its own has nowhere to go back to', () => {
  enter('openings');
  expect(stepsBack()).toBe(0);
});

test('one puzzle after another is one place, so back leaves them all at once', () => {
  enter('home');
  at(1); enter('puzzle');
  expect(stepsBack()).toBe(1);
  at(2); enter('puzzle');
  at(3); enter('puzzle');
  expect(stepsBack()).toBe(3);
  at(4); enter('train');
  expect(stepsBack()).toBe(1);
});

test('coming from another page of the site counts; from sign-in or another site it does not', () => {
  window.history.pushState({ idx: 0 }, '');
  enter('history');
  from(window.location.origin + '/friends');
  expect(stepsBack()).toBe(1);
  from(window.location.origin + '/login?next=/history');
  expect(stepsBack()).toBe(0);
  from('https://example.com/');
  expect(stepsBack()).toBe(0);
});
