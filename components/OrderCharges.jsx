'use client';

// Practice contract note for one order, and the net profit or loss of a sale.

const money = (value) =>
  `\u{20B9}${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const signed = (value) => (value > 0 ? '+' : value < 0 ? '-' : '') + money(Math.abs(value));
const tone = (value) => (value >= 0 ? 'text-bull-teal' : 'text-bull-coral');

export function NetPnl({ row, net }) {
  if (row.side !== 'SELL') return <span className="text-slate-500">-</span>;
  if (net === undefined) {
    return <span className="text-slate-500" title="The matching buy is not in your order history.">n/a</span>;
  }
  return <span className={'font-mono font-bold ' + tone(net)}>{signed(net)}</span>;
}

function Line({ label, value, strong, color }) {
  return (
    <div className={'flex justify-between gap-3 py-1 ' + (strong ? 'font-bold text-slate-200' : 'text-slate-400')}>
      <span>{label}</span>
      <span className={'font-mono tabular-nums shrink-0 ' + (color || '')}>{value}</span>
    </div>
  );
}

export default function OrderCharges({ row, net }) {
  const lines = Array.isArray(row.fees?.lines) ? row.fees.lines : [];
  const total = Number(row.fees_total || 0);
  const gross = Number(row.gross || 0);
  const slippage = Number(row.fees?.slippage || 0);
  const isSell = row.side === 'SELL';
  const priceGain = row.realized_gross === null || row.realized_gross === undefined ? null : Number(row.realized_gross);

  return (
    <div className="max-w-md rounded-xl border border-bull-line bg-bull-raised px-3 py-2 text-xs">
      <div className="font-bold text-white pb-1">Contract note (practice charges)</div>
      <Line label="Order value" value={money(gross)} />
      {lines.length === 0 && <p className="py-1 text-slate-500">No line-by-line charges were saved for this order.</p>}
      {lines.map((line) => (
        <Line key={line.key} label={line.label} value={(line.amount < 0 ? '-' : '') + money(Math.abs(line.amount))} />
      ))}
      <div className="border-t border-bull-line mt-1">
        <Line strong label="Total charges" value={(total < 0 ? '-' : '') + money(Math.abs(total))} />
        <Line strong label={isSell ? 'Cash received' : 'Cash paid'} value={money(isSell ? gross - total : gross + total)} />
        {isSell && net !== undefined && (
          <Line strong label="Net profit / loss (buy and sell charges)" value={signed(net)} color={tone(net)} />
        )}
      </div>
      {slippage > 0 && <p className="pt-1 text-slate-500">Slippage of about {money(slippage)} is already included in the price.</p>}
      {isSell && net < 0 && priceGain !== null && priceGain >= 0 && (
        <p className="pt-1 text-amber-300">
          {priceGain > 0 ? 'The price gain was too small to cover the charges.' : 'The price did not move, so the charges became your loss.'}
        </p>
      )}
    </div>
  );
}
