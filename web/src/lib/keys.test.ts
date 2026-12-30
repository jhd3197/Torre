import { fireEvent } from '@testing-library/react';
import { expect, it } from 'vitest';
import './keys';

const keys = () => 'keys' in document.documentElement.dataset;

it('knows from the first key to the next tap that somebody uses the keyboard', () => {
  expect(keys()).toBe(false);
  fireEvent.keyDown(document.body, { key: 'Shift' });
  expect(keys()).toBe(false);
  fireEvent.keyDown(document.body, { key: 'Tab' });
  expect(keys()).toBe(true);
  fireEvent.pointerDown(document.body);
  expect(keys()).toBe(false);
});
