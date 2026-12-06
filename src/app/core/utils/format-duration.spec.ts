import { formatDuration } from './format-duration';

describe('formatDuration', () => {
  it('shows minutes and seconds under an hour', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(125)).toBe('02:05');
    expect(formatDuration(3599)).toBe('59:59');
  });

  it('shows the hours from one hour on', () => {
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});
