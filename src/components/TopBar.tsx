import React from 'react';
import { Download } from 'lucide-react';

export type NavSection = 'replay' | 'architecture' | 'language' | 'clients' | 'playbooks';

interface TopBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onExportRepo: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'replay', label: 'Replay' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'language', label: 'Language' },
  { id: 'clients', label: 'Clients' },
  { id: 'playbooks', label: 'Playbooks' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onExportRepo,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#0B101B]/95 backdrop-blur border-b border-slate-800/90">
      <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectSection('replay')}
          className="text-lg font-display font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          Chronos Ledger
        </button>

        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isActive
                    ? 'text-slate-50 border-blue-500'
                    : 'text-slate-400 border-transparent hover:text-slate-100 hover:border-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onExportRepo}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Repo</span>
          </button>
        </div>
      </div>
    </header>
  );
};
