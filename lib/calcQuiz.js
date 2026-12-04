// Number questions built by code, so the answers are always calculated exactly.
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const one = (list) => list[int(0, list.length - 1)];
const rs = (n) => '\u20B9' + n.toLocaleString('en-IN');
const pc = (n) => n + '%';
const num = (n) => String(n);

// The right answer plus three different, positive wrong answers (likely mistakes first)
function build(q, answer, mistakes, step, show) {
  const values = [answer];
  const add = (v) => { if (values.length < 4 && Number.isInteger(v) && v > 0 && !values.includes(v)) values.push(v); };
  mistakes.forEach(add);
  for (let i = 1; values.length < 4; i++) { add(answer + i * step); add(answer - i * step); }
  return { q, options: values.map(show), correct: 0 };
}

const TYPES = [
  () => { const n = int(2, 20) * 5, buy = int(5, 60) * 10, up = int(1, 12) * 5;
    return build('You buy ' + n + ' shares at ' + rs(buy) + ' each and sell them all at ' + rs(buy + up) + '. Ignoring charges, what is your profit?', n * up, [n * (buy + up), up, n * buy], 50, rs); },
  () => { const n = int(2, 20) * 5, buy = int(20, 60) * 10, down = int(1, 12) * 5;
    return build('You buy ' + n + ' shares at ' + rs(buy) + ' each and sell them all at ' + rs(buy - down) + '. Ignoring charges, how much do you lose?', n * down, [n * (buy - down), down, n * buy], 50, rs); },
  () => { const base = int(2, 20) * 100, r = one([5, 10, 20, 25, 50]);
    return build('A share price rises from ' + rs(base) + ' to ' + rs(base + (base * r) / 100) + '. What is the percentage gain?', r, [(base * r) / 100, 100 + r, r * 2], 5, pc); },
  () => { const p = int(1, 20) * 1000, r = int(4, 10), t = int(2, 5), i = (p * r * t) / 100;
    return build('What is the simple interest on ' + rs(p) + ' at ' + r + '% a year for ' + t + ' years?', i, [(p * r) / 100, p + i, i * 2], 100, rs); },
  () => { const p = int(1, 20) * 1000, r = one([10, 20]), a = (p * (100 + r) * (100 + r)) / 10000;
    return build(rs(p) + ' grows at ' + r + '% a year, compounded yearly. What is it worth after 2 years?', a, [p + (2 * p * r) / 100, p + (p * r) / 100, a - p], 100, rs); },
  () => { const m = int(3, 15), save = int(2, 20) * 100;
    return build('You want to buy something costing ' + rs(m * save) + ' and save ' + rs(save) + ' every month. How many months will it take?', m, [m + 2, m - 1, m * 2], 1, num); },
  () => { const money = int(10, 50) * 100, food = int(2, 4) * 100, travel = int(1, 3) * 100, left = money - food - travel;
    return build('You get ' + rs(money) + '. You spend ' + rs(food) + ' on food and ' + rs(travel) + ' on travel. How much can you still save?', left, [money - food, money - travel, food + travel], 100, rs); },
  () => { const price = int(2, 40) * 100, r = int(4, 10), next = price + (price * r) / 100;
    return build('A school bag costs ' + rs(price) + ' today. If prices rise ' + r + '% in a year, what will it cost next year?', next, [price + r, (price * r) / 100, price - (price * r) / 100], 50, rs); },
  () => { const n = int(2, 10), a = int(10, 40) * 10, b = a + int(1, 10) * 20, avg = (a + b) / 2;
    return build('You buy ' + n + ' shares at ' + rs(a) + ' and another ' + n + ' shares at ' + rs(b) + '. What is your average price per share?', avg, [a, b, a + b], 10, rs); },
  () => { const n = int(2, 30) * 10, d = int(2, 15);
    return build('A company pays a dividend of ' + rs(d) + ' per share. You own ' + n + ' shares. How much do you receive?', n * d, [n + d, d, n * d * 10], 20, rs); },
  () => { const total = int(2, 20) * 1000, r = one([10, 20, 25, 40, 50]), part = (total * r) / 100;
    return build('Your portfolio is worth ' + rs(total) + ' and ' + rs(part) + ' of it is in one company. What share of your portfolio is that?', r, [100 - r, r + 5, r / 5], 5, pc); },
];

// Picks different question types, so one quiz never repeats a type
export function calcQuestions(count) {
  const types = TYPES.slice();
  const chosen = [];
  while (chosen.length < count && types.length) chosen.push(types.splice(int(0, types.length - 1), 1)[0]());
  return chosen;
}
