import { calculate, type CalculatorState, pressKey } from '../src/calculator';

function press(keys: string): CalculatorState {
  return keys.split(' ').reduce(pressKey, { text: '', done: false });
}

describe('calculator', () => {
  it.each([
    ['82.5+10', 92.5], ['81.1+0.2', 81.3], ['2+3×4', 14], ['20−6÷3', 18], ['100÷8×2', 25], ['−5+3', -2],
    ['82.5+', 82.5], ['.5+.5', 1], ['12', 12],
  ])('works out %p as %p', (text, result) => {
    expect(calculate(text)).toBe(result);
  });

  it.each(['', '−', '5÷0', '.', '999999999×999999999'])('has no result for %p', (text) => {
    expect(calculate(text)).toBeNaN();
  });

  it.each([
    ['8 2 . 5 + 1 0 =', '92.5'], ['1 + × 2', '1×2'], ['+ 5', '5'], ['− 5', '−5'], ['1 . 5 . 2', '1.52'],
    ['1 2 ⌫', '1'], ['1 2 C', ''], ['5 + 5 = 7', '7'], ['5 + 5 = + 7 =', '17'], ['3 − 5 = + 1 =', '−1'], ['5 ÷ 0 =', '5÷0'],
  ])('turns the keys %p into %p', (keys, text) => {
    expect(press(keys).text).toBe(text);
  });
});
