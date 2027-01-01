import { useEffect } from 'react';
import { render } from '@testing-library/react';

function Leaver() {
  useEffect(() => () => localStorage.setItem('left-behind', '1'), []);
  return null;
}

test('a page that is taken down after a test', () => { render(<Leaver />); });

test('leaves nothing in storage for the next one', () => { expect(localStorage.getItem('left-behind')).toBeNull(); });
