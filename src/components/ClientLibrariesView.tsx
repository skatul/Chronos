import React, { useState } from 'react';
import { REPO_ARTIFACTS } from '../data/repoArtifacts';
import { CodeViewer } from './CodeViewer';

interface LanguageSdkPair {
  id: string;
  label: string;
  runtime: string;
  sdkArtifactId: string;
  testArtifactId: string;
  usageNote: string;
}

const CLIENT_LANGUAGES: LanguageSdkPair[] = [
  {
    id: 'rust',
    label: 'Rust 2024',
    runtime: 'Zero-Copy Borrowed Slices + ReplayCursor',
    sdkArtifactId: 'client-rust',
    testArtifactId: 'test-rust',
    usageNote: 'Native #[repr(C, align(64))] direct page-cache slice access with O(1) checkpoint seek.',
  },
  {
    id: 'cpp',
    label: 'C++23',
    runtime: 'Header-Only std::span + MAP_POPULATE',
    sdkArtifactId: 'client-cpp',
    testArtifactId: 'test-cpp',
    usageNote: 'Drop-in chronos_ledger.hpp header for ultra-low-latency C++ alpha strategies.',
  },
  {
    id: 'python',
    label: 'Python 3.12+',
    runtime: 'mmap + memoryview + struct.Struct',
    sdkArtifactId: 'client-python',
    testArtifactId: 'test-python',
    usageNote: 'Zero-copy research replay over production segments without intermediate CSV/PCAP exports.',
  },
  {
    id: 'go',
    label: 'Go 1.23+',
    runtime: 'syscall.Mmap + encoding/binary',
    sdkArtifactId: 'client-go',
    testArtifactId: 'test-go',
    usageNote: 'Zero-allocation segment shipper and post-mortem control-plane orchestrator.',
  },
  {
    id: 'java',
    label: 'Java 21+',
    runtime: 'Project Panama MemorySegment + Arena',
    sdkArtifactId: 'client-java',
    testArtifactId: 'test-java',
    usageNote: 'Off-heap zero-GC reader for institutional Java OMS and risk replay pipelines.',
  },
];

export const ClientLibrariesView: React.FC = () => {
  const [selectedLang, setSelectedLang] = useState<string>('rust');
  const [viewMode, setViewMode] = useState<'sdk' | 'test'>('sdk');

  const pair = CLIENT_LANGUAGES.find((l) => l.id === selectedLang) ?? CLIENT_LANGUAGES[0];
  const sdkArtifact = REPO_ARTIFACTS.find((a) => a.id === pair.sdkArtifactId);
  const testArtifact = REPO_ARTIFACTS.find((a) => a.id === pair.testArtifactId);
  const activeArtifact = viewMode === 'sdk' ? sdkArtifact : testArtifact;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-800/80 pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Polyglot Client Libraries</span>
            <span aria-hidden="true">·</span>
            <span>5 Languages</span>
            <span aria-hidden="true">·</span>
            <span>Paired Unit & Integration Suites</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
            Zero-Copy Client SDKs & Verification Suites
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {pair.usageNote}
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg shrink-0"
          role="group"
          aria-label="Client SDK languages"
        >
          {CLIENT_LANGUAGES.map((lang) => {
            const active = lang.id === pair.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => setSelectedLang(lang.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-300">
          <span className="font-semibold text-slate-100">{pair.label}</span>
          <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono text-slate-400">{pair.runtime}</span>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg"
          role="group"
          aria-label="SDK or Test view"
        >
          <button
            type="button"
            onClick={() => setViewMode('sdk')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'sdk'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Client Implementation
          </button>
          <button
            type="button"
            onClick={() => setViewMode('test')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'test'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Automated Test Suite
          </button>
        </div>
      </div>

      {activeArtifact && (
        <CodeViewer
          path={activeArtifact.path}
          language={activeArtifact.language}
          summary={activeArtifact.summary}
          content={activeArtifact.content}
        />
      )}
    </div>
  );
};
