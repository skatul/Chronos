import React, { useMemo, useState } from 'react';
import { REPO_ARTIFACTS } from '../data/repoArtifacts';
import { CodeViewer } from './CodeViewer';

type PlaybookFilter = 'all' | 'playbooks' | 'licensing' | 'hooks';

const PLAYBOOK_CONTROLS = [
  {
    title: 'Apache License 2.0',
    detail: 'Permissive open-source license with patent protection so any team can adopt and contribute safely.',
  },
  {
    title: 'Community Governance & RFCs',
    detail: 'Open CONTRIBUTING, CODE_OF_CONDUCT, GOVERNANCE, and RFC templates managed by community maintainers.',
  },
  {
    title: 'Multi-Arch Build & Release',
    detail: 'Builds Linux x86_64/ARM64 + macOS binaries, SHA256 checksums, SBOM, SLSA L3, and crates.io releases.',
  },
  {
    title: 'Pre-Commit & CI Safety Gates',
    detail: 'Enforces rustfmt, Clippy pedantic, Miri UB checks, ASan, cargo-deny, and Apache-2.0 SPDX headers.',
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

  const [selectedId, setSelectedId] = useState<string>('readme');
  const active =
    playbookArtifacts.find((a) => a.id === selectedId) ?? playbookArtifacts[0];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-800/80 pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Community Governance · Apache-2.0 · Release Pipelines</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Contributions Welcome</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
            Community Governance, Apache-2.0 & Release Pipelines
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Community-managed open-source governance, Apache License 2.0, local Git hooks, and
            multi-architecture GitHub Actions build and versioned release pipelines stored directly
            in the Rust repository.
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
              { id: 'licensing', label: 'Community & License' },
              { id: 'hooks', label: 'Git Hooks' },
              { id: 'playbooks', label: 'CI & Releases' },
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
              Community, Hooks & Workflows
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
