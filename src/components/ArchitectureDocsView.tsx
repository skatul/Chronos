import React, { useState } from 'react';
import { REPO_ARTIFACTS } from '../data/repoArtifacts';
import { CodeViewer } from './CodeViewer';
import { LanguageGuideView } from './LanguageGuideView';

const DOC_ARTIFACT_IDS = [
  'doc-arch',
  'rust-cargo',
  'rust-core-cargo',
  'rust-toolchain',
  'rust-lib',
  'rust-sbe',
  'rust-mmap',
  'rust-replay',
  'rust-ffi',
  'rust-bench',
  'c-abi-header',
  'sbe-xml',
  'doc-adr-001',
  'doc-runbook',
];

const CACHE_LINE_SLOTS = [
  { offset: '0..7', bytes: '8 B', name: 'seq_num', detail: 'Monotonic u64 causal ID' },
  { offset: '8..15', bytes: '8 B', name: 'ingest_ns', detail: 'Hardware NIC / TSC nanosecond clock' },
  { offset: '16..19', bytes: '4 B', name: 'crc32c', detail: 'Castagnoli hardware checksum' },
  { offset: '20..23', bytes: '4 B', name: 'flags + pad', detail: 'Causal / checkpoint flags' },
  { offset: '24..31', bytes: '8 B', name: 'sbe_header', detail: 'blockLen / templateId / schema / ver' },
  { offset: '32..63', bytes: '32 B', name: 'sbe_payload', detail: 'Fixed zero-copy SBE root block' },
];

export const ArchitectureDocsView: React.FC = () => {
  const [subTab, setSubTab] = useState<'spec' | 'language'>('spec');
  const artifacts = REPO_ARTIFACTS.filter((a) => DOC_ARTIFACT_IDS.includes(a.id));
  const [selectedId, setSelectedId] = useState<string>(artifacts[0]?.id ?? 'doc-arch');
  const activeArtifact = artifacts.find((a) => a.id === selectedId) ?? artifacts[0];

  if (subTab === 'language') {
    return (
      <div>
        <div className="max-w-[1440px] mx-auto px-6 pt-6 flex justify-end">
          <div
            className="inline-flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg"
            role="group"
            aria-label="Architecture view switcher"
          >
            <button
              type="button"
              onClick={() => setSubTab('spec')}
              className="px-3 py-1.5 text-xs font-medium rounded-md text-slate-300 hover:text-white hover:bg-slate-800/70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Memory-Mapped Spec
            </button>
            <button
              type="button"
              onClick={() => setSubTab('language')}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Language Selection
            </button>
          </div>
        </div>
        <LanguageGuideView />
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-800/80 pb-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Architecture & Binary Specification</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">MAP_SHARED + MAP_HUGETLB</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
            Memory-Mapped SBE Segment Architecture
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Every market data packet, strategy order, execution report, and panic invariant shares a
            single monotonic 64-byte cache-line aligned memory track—eliminating raw UDP PCAP
            parsing and thread-scheduling drift.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg shrink-0"
          role="group"
          aria-label="Architecture view switcher"
        >
          <button
            type="button"
            onClick={() => setSubTab('spec')}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Memory-Mapped Spec
          </button>
          <button
            type="button"
            onClick={() => setSubTab('language')}
            className="px-3 py-1.5 text-xs font-medium rounded-md text-slate-300 hover:text-white hover:bg-slate-800/70 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Language Selection
          </button>
        </div>
      </section>

      {/* 64-Byte Cache-Line Binary Map */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-semibold text-slate-100">
            01. Physical 64-Byte Cache-Line Frame Layout (1x L1 Cache Line)
          </h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            sizeof(LedgerFrame) == 64 · alignof(LedgerFrame) == 64
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {CACHE_LINE_SLOTS.map((slot) => (
            <div
              key={slot.offset}
              className="p-3 rounded-md bg-[#0B101B] border border-slate-800 space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                <span>Bytes {slot.offset}</span>
                <span className="text-blue-400">{slot.bytes}</span>
              </div>
              <div className="text-xs font-mono font-semibold text-slate-100">{slot.name}</div>
              <div className="text-xs text-slate-400">{slot.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Documentation & Core Source Browser */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 bg-[#0F1624]">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Specification & Core Engine Modules
            </h2>
          </div>
          <div className="divide-y divide-slate-800/70">
            {artifacts.map((art) => {
              const active = art.id === activeArtifact.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedId(art.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    active ? 'bg-blue-600/15 text-slate-50' : 'hover:bg-slate-800/50 text-slate-300'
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
          {activeArtifact && (
            <CodeViewer
              path={activeArtifact.path}
              language={activeArtifact.language}
              summary={activeArtifact.summary}
              content={activeArtifact.content}
            />
          )}
        </div>
      </div>
    </div>
  );
};
