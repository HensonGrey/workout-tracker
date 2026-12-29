/** `done` is true right after "=", when a digit starts a new sum and an operator continues from the result. */
export type CalculatorState = { text: string; done: boolean };

const operators = '+−×÷';

/** The result with × and ÷ before + and −, ignoring a trailing operator; NaN when there is none, as in 1 ÷ 0. */
export function calculate(text: string): number {
  const sum = text.replace(/[+−×÷]$/, '');
  const tokens = sum.match(/^−?[\d.]+|[\d.]+|[+−×÷]/g) ?? [];
  const terms: number[] = [];
  let operator = '+';
  for (const token of tokens) {
    if (token.length === 1 && operators.includes(token)) {
      operator = token;
      continue;
    }
    const value = Number(token.replace('−', '-'));
    if (operator === '×') terms.push(terms.pop()! * value);
    else if (operator === '÷') terms.push(terms.pop()! / value);
    else terms.push(operator === '−' ? -value : value);
  }
  const total = terms.length ? terms.reduce((sumSoFar, term) => sumSoFar + term, 0) : NaN;
  // Six decimals hide floating-point noise, and larger numbers would print with an exponent.
  return Math.abs(total) < 1e15 ? Number(total.toFixed(6)) : NaN;
}

export function formatResult(value: number): string {
  return String(value).replace('-', '−');
}

/** The state after a key: a digit, ".", an operator, "C", "⌫" or "=". */
export function pressKey({ text, done }: CalculatorState, key: string): CalculatorState {
  if (key === 'C') return { text: '', done: false };
  if (key === '⌫') return { text: text.slice(0, -1), done: false };
  if (key === '=') {
    const result = calculate(text);
    return Number.isNaN(result) ? { text, done } : { text: formatResult(result), done: true };
  }
  if (operators.includes(key)) {
    const base = text.replace(/[+−×÷]$/, '');
    return { text: base || key === '−' ? base + key : '', done: false };
  }
  const base = done ? '' : text;
  if (key === '.' && /\.\d*$/.test(base)) return { text: base, done: false };
  return { text: base + key, done: false };
}
