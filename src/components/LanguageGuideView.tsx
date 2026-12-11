import React, { useState } from 'react';
import { Check } from 'lucide-react';
import {
  ARCHITECTURE_DECISION_SUMMARY,
  LANGUAGE_CANDIDATES,
} from '../data/languageComparison';

export const LanguageGuideView: React.FC = () => {
  const [selectedLangId, setSelectedLangId] = useState<string>(LANGUAGE_CANDIDATES[0].id);
  const selected =
    LANGUAGE_CANDIDATES.find((l) => l.id === selectedLangId) ?? LANGUAGE_CANDIDATES[0];

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <section className="border-b border-slate-800/80 pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Engineering Language Decision</span>
          <span aria-hidden="true">·</span>
          <span>Core Engine vs Polyglot FFI Clients</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
          Choosing the Right Language for Nanosecond Replay
        </h1>
        <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
          {ARCHITECTURE_DECISION_SUMMARY.recommendedArchitecture}
        </p>
      </section>

      {/* Core Decision Summary */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-display font-semibold text-slate-100">
          Recommended Architecture Verdict: Rust Core Engine + Frozen C11 ABI
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ARCHITECTURE_DECISION_SUMMARY.rationale.map((point, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-md bg-[#0B101B] border border-slate-800 flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed"
            >
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{point}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Comparison Matrix Table */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 bg-[#0F1624]">
          <h2 className="text-sm font-display font-semibold text-slate-100">
            Language Evaluation Matrix
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-800 text-xs text-slate-400 bg-[#0F1624]">
              <tr>
                <th className="py-3 px-4 font-medium">Language</th>
                <th className="py-3 px-4 font-medium">Recommendation</th>
                <th className="py-3 px-4 font-medium">P99.99 Frame Latency</th>
                <th className="py-3 px-4 font-medium">Zero-Copy mmap Support</th>
                <th className="py-3 px-4 font-medium">Determinism & GC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {LANGUAGE_CANDIDATES.map((cand) => {
                const isSelected = cand.id === selected.id;
                return (
                  <tr
                    key={cand.id}
                    onClick={() => setSelectedLangId(cand.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold text-slate-100 whitespace-nowrap">
                      {cand.name}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          cand.verdict === 'Recommended Core'
                            ? 'text-emerald-400'
                            : cand.verdict === 'Viable Alternative'
                              ? 'text-blue-400'
                              : cand.verdict === 'Client / Research Tier'
                                ? 'text-amber-400'
                                : 'text-red-400'
                        }`}
                      >
                        {cand.verdict}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-200 tabular-nums whitespace-nowrap">
                      {cand.p999TailLatency}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{cand.zeroCopyMmap}</td>
                    <td className="py-3 px-4 text-slate-300">{cand.determinismAndMemory}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Language Trade-off Deep Dive */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              {selected.name} — Engineering Trade-Offs
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Ideal Role: {selected.idealRole} · FFI: {selected.ffiStory}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300 tabular-nums">
            {selected.ecosystemFit}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-emerald-400">Strengths for Time-Travel Replay</h3>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              {selected.pros.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-amber-400">Limitations & Operational Risks</h3>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              {selected.cons.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
