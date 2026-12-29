'use client';
import { useEffect, useState } from 'react';
import type { AllData } from '@/lib/data';
import MarketTab from './MarketTab';
import FlowTab from './FlowTab';
import HeatTab from './HeatTab';
import BondTab from './BondTab';
import FlowsTfTab from './FlowsTfTab';
import AnalysisTab from './AnalysisTab';
import MethodsTab from './MethodsTab';
import TrendTab from './TrendTab';
import { fmtIST } from '@/lib/calc';
import FreshnessStrip from './FreshnessStrip';
import EditionSwitch from './EditionSwitch';
const TABS = [{ id: 'size', l: 'Market size' }, { id: 'flow', l: 'Where money is flowing' }, { id: 'bond', l: 'Bond market' }, { id: 'returns', l: 'Money flows by timeframe' }, { id: 'analysis', l: 'Where money is moving now' }, { id: 'heat', l: 'Country heatmap' }, { id: 'trend', l: 'Trend & Conclusion' }, { id: 'methods', l: 'Methods & sources' }];
export default function Dashboard({ data }: { data: AllData }) {
  const [tab, setTab] = useState('size');
  useEffect(() => { const h = window.location.hash.slice(1); if (TABS.some((t) => t.id === h)) setTab(h); }, []);
  const go = (id: string) => { setTab(id); history.replaceState(null, '', '#' + id); };
  return (
    <main>
      <header className="top">
        <div className="brand"><span className="logo" aria-hidden><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M2 12h20M12 2c3 3.5 3 16.5 0 20M12 2c-3 3.5-3 16.5 0 20" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg></span>
          <div><div className="title">World Market Money Map</div><div className="sub">Data refreshed {data.fetchedAtIST ?? fmtIST(data.fetchedAt)} · analysis only, not financial advice</div></div></div>
        <EditionSwitch />
        <nav className="tabs">{TABS.map((t) => <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>{t.l}</button>)}</nav>
      </header>
      <FreshnessStrip data={data} />
      {tab === 'size' && <MarketTab data={data} />}
      {tab === 'flow' && <FlowTab data={data} />}
      {tab === 'bond' && <BondTab data={data} />}
      {tab === 'returns' && <FlowsTfTab data={data} />}
      {tab === 'analysis' && <AnalysisTab />}
      {tab === 'heat' && <HeatTab data={data} />}
      {tab === 'trend' && <TrendTab />}
      {tab === 'methods' && <MethodsTab data={data} />}
      <footer className="foot muted small">Figures come from the sources named on each card. Anything hypothetical is labelled as a scenario.</footer>
    </main>
  );
}
