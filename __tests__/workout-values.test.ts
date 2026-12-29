import { parseKg } from '../src/workout-values';

describe('workout values', () => {
  it.each([
    ['82,5', 82.5], ['82.5', 82.5], [' 82,5 ', 82.5], ['82', 82], ['82.', 82], ['82,', 82],
    ['.5', 0.5], [',5', 0.5], ['0', 0], ['0,0', 0], ['007', 7], ['10,25', 10.25],
  ])('reads %p as %p kg', (text, kg) => {
    expect(parseKg(text)).toBe(kg);
  });

  it.each([
    '', '   ', '-1', '-0', '- 5', '+5', 'abc', '82 kg', '8 2', '82,5,0', '82.5.1', '1,2.3', '.', ',', '1e3', '0x10',
    'Infinity', 'NaN',
  ])('rejects %p', (text) => {
    expect(parseKg(text)).toBeNaN();
  });
});
