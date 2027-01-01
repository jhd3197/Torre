import { render, screen } from '@testing-library/react';
import { Tally, XpMark } from './XpMark';

test('a number with a picture says its word only on hover and to screen readers', () => {
  const { container } = render(<Tally icon={<XpMark />} label="260 XP">260</Tally>);
  const tally = container.querySelector('.tally')!;
  expect(tally).toHaveAttribute('data-tip', '260 XP');
  expect(screen.getByText('260')).toHaveAttribute('aria-hidden', 'true');
  expect(screen.getByText('260 XP')).toHaveClass('sr-only');
  expect(container.querySelector('.xp-mark')).toHaveAttribute('alt', '');
});
