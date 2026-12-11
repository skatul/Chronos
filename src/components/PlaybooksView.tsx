import React, { useMemo, useState } from 'react';
import { REPO_ARTIFACTS } from '../data/repoArtifacts';
import { CodeViewer } from './CodeViewer';

type PlaybookFilter = 'all' | 'playbooks' | 'licensing' | 'hooks';

const PLAYBOOK_CONTROLS = [
  {
    title: 'Dual Apache-2.0 OR MIT License',
    detail: 'Permissive Rust standard with Apache-2.0 patent grant so any team can deploy in real-time production.',
  },
  {
    title: 'cargo-deny & SPDX Gate',
    detail: 'Blocks GPL/copyleft transitive crates and verifies SPDX headers on every pull request.',
  },
  {
    title: 'Pre-Commit & Pre-Push Hooks',
    detail: 'Enforces rustfmt, Clippy pedantic, SPDX headers, tests, and Criterion bench builds locally.',
  },
  {
    title: 'Miri, ASan & SLSA L3 Release',
    detail: 'Runs UB checks on every PR and publishes signed crates.io + CycloneDX SBOM releases.',
  },
];

export const PlaybooksView: React.FC = () => {
  const [filter, setFilter] = useState<PlaybookFilter>('all');

  const playbookArtifacts = useMemo(() => {
    const base = REPO_ARTIFACTS.filter(
      (a) =>
        a.category === 'playbooks' ||
        a.category === 'licensing' ||
        a.category === 'hooks' ||
        a.id === 'doc-runbook',
    );
    if (filter === 'all') return base;
    return base.filter((a) => a.category === filter);
  }, [filter]);

  const [selectedId, setSelectedId] = useState<string>('license-apache');
  const active =
    playbookArtifacts.find((a) => a.id === selectedId) ?? playbookArtifacts[0];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-800/80 pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Open-Source Licensing · Git Hooks · GitHub Actions</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Apache-2.0 OR MIT</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
            Open-Source Licensing, Hooks & GitHub CI Playbooks
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Production-ready dual permissive licensing, automated local Git hooks, cargo-deny
            supply-chain policies, and Rust CI/CD workflows included in the exportable repository.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg shrink-0"
          role="group"
          aria-label="Playbook category filter"
        >
          {(
            [
              { id: 'all', label: 'All Files' },
              { id: 'licensing', label: 'Licensing' },
              { id: 'hooks', label: 'Git Hooks' },
              { id: 'playbooks', label: 'GitHub Actions' },
            ] as const
          ).map((tab) => {
            const isTabActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isTabActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PLAYBOOK_CONTROLS.map((ctrl) => (
          <div
            key={ctrl.title}
            className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-1.5"
          >
            <h2 className="text-xs font-display font-semibold text-slate-100">{ctrl.title}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">{ctrl.detail}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 bg-[#0F1624] flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Licenses, Hooks & Workflows
            </h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {playbookArtifacts.length} files
            </span>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-[540px] overflow-y-auto">
            {playbookArtifacts.map((art) => {
              const isSelected = active && art.id === active.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedId(art.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600/15 text-slate-50'
                      : 'hover:bg-slate-800/50 text-slate-300'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-100">{art.title}</div>
                  <div className="text-xs font-mono text-slate-400 mt-0.5 truncate">
                    {art.path}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-8">
          {active && (
            <CodeViewer
              path={active.path}
              language={active.language}
              summary={active.summary}
              content={active.content}
            />
          )}
        </div>
      </div>
    </div>
  );
};
