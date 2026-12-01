'use client';

// Company or asset facts shown below the chart.

import { assetProfile } from '@/lib/profile';

function Fact({ label, value, help }) {
  return (
    <div className="bg-bull-raised border border-bull-line rounded-xl p-3">
      <div className="text-xs font-semibold text-slate-400">{label}</div>
      <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">{value}</div>
      <p className="text-xs text-slate-500 mt-1 leading-relaxed">{help}</p>
    </div>
  );
}

export default function AssetProfile({ sym, name, price }) {
  const p = assetProfile(sym, price);
  if (!p) return null;
  const known = (v) => (v === null || v === undefined || v === 'N/A' ? '-' : v);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold text-white">{p.equity ? 'Company profile' : 'Asset profile'}: {name}</h3>
        <span className="text-xs text-slate-500">Simulated figures for a fictional market</span>
      </div>
      {p.equity ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
            <Fact label="P/E ratio" value={known(p.pe)} help="Price divided by yearly earnings per share, at the current price." />
            <Fact label="Sector P/E" value={known(p.sectorPe)} help={'Middle value for ' + p.category + ' companies here.'} />
            <Fact label="Market cap" value={known(p.cap)} help="Value of all the shares together." />
            <Fact label="Debt-to-equity" value={known(p.debtToEquity)} help="Borrowed money compared with the owners' money. Lenders are normally high." />
            <Fact label="Dividend yield" value={known(p.div)} help="Yearly dividend as a share of the price." />
          </div>
          {p.pe !== null && p.sectorPe !== null && (
            <p className="text-xs text-slate-300 mt-3">
              This P/E is {p.pe > p.sectorPe ? 'higher' : p.pe < p.sectorPe ? 'lower' : 'the same as'}
              {p.pe === p.sectorPe ? '' : ' than'} the sector figure. A higher P/E can mean buyers expect more growth, or that the share is expensive. It does not decide the answer by itself.
            </p>
          )}
        </>
      ) : (
        <>
          {p.cls === 'etf' && (
            <div className="grid grid-cols-2 gap-2 mb-2">
              <Fact label="Fund size" value={known(p.cap)} help="Money held by the fund." />
              <Fact label="Dividend yield" value={known(p.div)} help="Yearly dividend as a share of the price." />
            </div>
          )}
          <p className="text-xs text-slate-400">
            Company ratios such as P/E and debt apply to shares of a company, so they are not shown for
            {p.cls === 'etf' ? ' funds.' : p.cls === 'index' ? ' indices.' : p.cls === 'currency' ? ' currencies.' : ' commodities.'}
          </p>
        </>
      )}
    </div>
  );
}
