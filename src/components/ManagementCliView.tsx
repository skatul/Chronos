import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  buildScenarioLedger,
  FRAME_BYTES,
  MdAction,
  MmapSegmentLedger,
  SbeTemplateId,
  Side,
} from '../engine/sbeLedger';
import { REPO_ARTIFACTS } from '../data/repoArtifacts';
import { triggerFileDownload } from '../utils/tarBuilder';
import { CodeViewer } from './CodeViewer';

interface ManagedSegment {
  id: string;
  name: string;
  scenarioLabel: string;
  ledger: MmapSegmentLedger;
}

interface CliLogEntry {
  id: number;
  command: string;
  exitCode: number;
  output: string;
}

type SetupTarget = 'linux-prod' | 'dev-setup' | 'source-files';

const BUILD_SOURCE_IDS = [
  'rust-cli-main',
  'rust-cli-cargo',
  'root-makefile',
  'doc-setup-build',
];

const QUICK_CLI_COMMANDS = [
  'chronos-cli inspect',
  'chronos-cli verify',
  'chronos-cli replay --to 12',
  'chronos-cli bisect',
  'chronos-cli doctor',
  'chronos-cli seal',
  'chronos-cli help',
];

export const ManagementCliView: React.FC = () => {
  const [segments, setSegments] = useState<ManagedSegment[]>(() => [
    {
      id: 'seg-nvda',
      name: 'nvda-2026-1210.seg',
      scenarioLabel: 'NASDAQ Crossed-Book Incident',
      ledger: buildScenarioLedger('crossed-book-race'),
    },
    {
      id: 'seg-esz6',
      name: 'esz6-2026-1210.seg',
      scenarioLabel: 'CME Partial-Fill Sweep',
      ledger: buildScenarioLedger('inventory-burst'),
    },
    {
      id: 'seg-spy',
      name: 'spy-2026-1210.seg',
      scenarioLabel: 'ARCA DMA CRC Fault',
      ledger: buildScenarioLedger('crc-corruption'),
    },
  ]);

  const [selectedSegId, setSelectedSegId] = useState<string>('seg-nvda');
  const [segVersion, setSegVersion] = useState<number>(0);
  const [actionBanner, setActionBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Create new segment form
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newSegName, setNewSegName] = useState<string>('aapl-live-0004.seg');
  const [newSegCapacity, setNewSegCapacity] = useState<string>('4096');
  const [newSegMaxInv, setNewSegMaxInv] = useState<string>('1000');

  // CLI simulator state
  const [cliInput, setCliInput] = useState<string>('chronos-cli inspect');
  const [cliLogs, setCliLogs] = useState<CliLogEntry[]>(() => [
    {
      id: 1,
      command: 'chronos-cli doctor',
      exitCode: 0,
      output: [
        'Chronos Host Diagnostics:',
        '  Engine: ledger-core v1.0.0 (Rust 2024 · Apache-2.0 OR MIT)',
        '  ABI Frame Size: 64 bytes (1x L1 cache line) · Superblock: CHRNSBE1',
        '  Recommended Linux Prod: sysctl -w vm.nr_hugepages=2048 && ulimit -l unlimited',
      ].join('\n'),
    },
  ]);

  // Setup & Build Guide state
  const [setupTarget, setSetupTarget] = useState<SetupTarget>('linux-prod');
  const buildArtifacts = useMemo(
    () => REPO_ARTIFACTS.filter((a) => BUILD_SOURCE_IDS.includes(a.id)),
    [],
  );
  const [selectedDocId, setSelectedDocId] = useState<string>('doc-setup-build');
  const activeBuildArtifact =
    buildArtifacts.find((a) => a.id === selectedDocId) ?? buildArtifacts[0];

  const activeSeg = useMemo(() => {
    void segVersion;
    return segments.find((s) => s.id === selectedSegId) ?? segments[0];
  }, [segments, selectedSegId, segVersion]);

  const segMetrics = useMemo(() => {
    void segVersion;
    const crcAudit = activeSeg.ledger.verifyAllCrc();
    const state = activeSeg.ledger.replayTo(activeSeg.ledger.count);
    return {
      committed: activeSeg.ledger.count,
      capacity: activeSeg.ledger.capacity,
      sealed: activeSeg.ledger.isSealed,
      usedBytes: FRAME_BYTES + activeSeg.ledger.byteSize,
      crcAudit,
      state,
    };
  }, [activeSeg, segVersion]);

  const handleCreateSegment = (e: React.FormEvent) => {
    e.preventDefault();
    const cap = Math.max(64, Math.min(65536, parseInt(newSegCapacity, 10) || 4096));
    const maxInv = Math.max(1, parseInt(newSegMaxInv, 10) || 1000);
    const cleanName = newSegName.trim() || `segment-${segments.length + 1}.seg`;
    const ledger = new MmapSegmentLedger(cap, maxInv, cleanName);
    ledger.appendFrame({
      ingestNs: 1765428600_000_000_000n,
      templateId: SbeTemplateId.MarketDataIncrementalRefresh,
      priceMantissa: 2425000,
      qty: 500,
      side: Side.Bid,
      actionOrType: MdAction.New,
      venueId: 1,
      refId: 1n,
      auxA: 1001,
      auxB: 0,
    });
    const id = `seg-${Date.now()}`;
    setSegments((prev) => [
      ...prev,
      { id, name: cleanName, scenarioLabel: 'Custom Managed Segment', ledger },
    ]);
    setSelectedSegId(id);
    setShowCreateForm(false);
    setActionBanner({
      ok: true,
      message: `Allocated ${cleanName} (${cap.toLocaleString()} frames capacity, seeded Seq #1).`,
    });
  };

  const handleVerifyCrc = () => {
    const audit = activeSeg.ledger.verifyAllCrc();
    if (audit.corruptSeqs.length === 0) {
      setActionBanner({
        ok: true,
        message: `CRC32C Audit Passed: ${audit.validCount} frames verified in ${activeSeg.name}.`,
      });
    } else {
      setActionBanner({
        ok: false,
        message: `CRC32C Fault in ${activeSeg.name}: corrupted frame(s) at Seq #${audit.corruptSeqs.join(', #')}.`,
      });
    }
  };

  const handleSealSegment = () => {
    activeSeg.ledger.sealSegment();
    setSegVersion((v) => v + 1);
    setActionBanner({
      ok: true,
      message: `Sealed ${activeSeg.name} read-only. Future appends blocked.`,
    });
  };

  const handleInjectBitFlip = () => {
    if (activeSeg.ledger.count === 0) return;
    const target = Math.min(5, activeSeg.ledger.count);
    activeSeg.ledger.injectBitFlip(target);
    setSegVersion((v) => v + 1);
    setActionBanner({
      ok: false,
      message: `Injected 1-bit DMA fault at Seq #${target} in ${activeSeg.name} for CRC testing.`,
    });
  };

  const handleExportBinarySeg = () => {
    const raw = activeSeg.ledger.exportBinarySegment();
    triggerFileDownload(activeSeg.name, raw, 'application/octet-stream');
    setActionBanner({
      ok: true,
      message: `Exported CHRNSBE1 binary segment ${activeSeg.name} (${raw.byteLength} bytes).`,
    });
  };

  const executeCliCommand = (rawCmd: string) => {
    const trimmed = rawCmd.trim();
    if (!trimmed) return;
    const parts = trimmed.split(/\s+/);
    const bin = parts[0];
    const sub = parts[1] ?? 'help';

    let exitCode = 0;
    let output = '';

    if (bin !== 'chronos-cli') {
      exitCode = 127;
      output = `Unknown binary '${bin}'. Use 'chronos-cli <subcommand>' (e.g., chronos-cli inspect).`;
    } else if (sub === 'help' || sub === '--help') {
      output = [
        'chronos-cli 1.0.0 — Chronos Ledger Management & Replay CLI (Apache-2.0 OR MIT)',
        'Usage: chronos-cli <COMMAND> [--segment <PATH>]',
        '',
        'Commands:',
        '  init       Pre-allocate a 64B cache-aligned memory-mapped segment',
        '  inspect    Inspect superblock magic, committed sequence, and ns window',
        '  verify     Verify Castagnoli CRC32C checksums across all frames',
        '  replay     Deterministically replay to --to <SEQ> and print FNV-1a digest',
        '  bisect     Run delta-debugging ddmin to isolate panic trigger packets',
        '  seal       Lock segment read-only (chmod 0444)',
        '  doctor     Verify host OS hugepages, memlock, and Git hooks',
      ].join('\n');
    } else if (sub === 'inspect') {
      const frames = activeSeg.ledger.getAllFrames();
      const firstNs = frames[0]?.ingestNs ?? 0n;
      const lastNs = frames[frames.length - 1]?.ingestNs ?? 0n;
      output = [
        `Segment: /var/lib/chronos/live/${activeSeg.name}`,
        `Magic: CHRNSBE1 · Mode: ${activeSeg.ledger.isSealed ? 'READ_ONLY (sealed)' : 'APPEND_RW'}`,
        `Capacity: ${activeSeg.ledger.capacity} frames · Committed: ${activeSeg.ledger.count} frames (${FRAME_BYTES + activeSeg.ledger.byteSize} bytes)`,
        `Window: ${firstNs.toString()} ns .. ${lastNs.toString()} ns (delta ${(lastNs - firstNs).toString()} ns)`,
      ].join('\n');
    } else if (sub === 'verify') {
      const audit = activeSeg.ledger.verifyAllCrc();
      if (audit.corruptSeqs.length === 0) {
        output = `CRC32C OK: verified ${audit.validCount} frames cleanly in ${activeSeg.name}.`;
      } else {
        exitCode = 1;
        output = `error: CRC32C checksum mismatch at sequence(s) #${audit.corruptSeqs.join(', #')} in ${activeSeg.name}`;
      }
    } else if (sub === 'replay') {
      const toFlagIdx = parts.indexOf('--to');
      const targetSeq =
        toFlagIdx >= 0 && parts[toFlagIdx + 1]
          ? Math.max(0, Math.min(activeSeg.ledger.count, parseInt(parts[toFlagIdx + 1], 10) || 0))
          : activeSeg.ledger.count;
      const st = activeSeg.ledger.replayTo(targetSeq);
      output = [
        `Replayed ${st.seqNum} frames deterministically from ${activeSeg.name}`,
        `State Digest: ${st.stateHashHex} · Net Position: ${st.netPosition} · Panicked: ${st.panicked}`,
        st.panicked ? `Panic Reason: ${st.panicReason}` : 'Status: Nominal',
      ].join('\n');
    } else if (sub === 'bisect') {
      const res = activeSeg.ledger.bisectPanicCause();
      if (res.minimalFrames.length === 0) {
        output = `No panic invariant triggered in ${activeSeg.name}; bisection not required.`;
      } else {
        output = [
          `Delta-debugging ddmin finished in ${res.durationMs} ms (${res.iterations} replay passes)`,
          `Reduced ${res.totalFrames} frames -> ${res.minimalFrames.length} minimal causal frame(s):`,
          ...res.minimalFrames.map(
            (f) => `  Seq #${f.seqNum} [0x${f.byteOffset.toString(16).padStart(4, '0')}] ${f.summary}`,
          ),
          `Reproduced FNV-1a digest: ${res.reproducedHashHex}`,
        ].join('\n');
      }
    } else if (sub === 'seal') {
      activeSeg.ledger.sealSegment();
      setSegVersion((v) => v + 1);
      output = `Sealed segment /var/lib/chronos/live/${activeSeg.name} read-only (0444).`;
    } else if (sub === 'doctor') {
      output = [
        'Chronos Host Diagnostics:',
        '  Core Engine: Rust 2024 (ledger-core v1.0.0) · License: Apache-2.0 OR MIT',
        '  Active Segment Health: ' +
          (segMetrics.crcAudit.corruptSeqs.length === 0 ? 'OK' : 'CRC_FAULT_DETECTED'),
        '  Git Hooks: .githooks/pre-commit + .githooks/pre-push configured',
        '  Tuning Check: Ensure vm.nr_hugepages >= 2048 and ulimit -l unlimited on Linux prod',
      ].join('\n');
    } else if (sub === 'init') {
      const capIdx = parts.indexOf('--capacity');
      const cap = capIdx >= 0 ? parseInt(parts[capIdx + 1], 10) || 4096 : 4096;
      const newName = `cli-init-${segments.length + 1}.seg`;
      const newLedger = new MmapSegmentLedger(cap, 1000, newName);
      const id = `seg-${Date.now()}`;
      setSegments((prev) => [
        ...prev,
        { id, name: newName, scenarioLabel: 'Initialized via chronos-cli', ledger: newLedger },
      ]);
      setSelectedSegId(id);
      output = `Initialized segment /var/lib/chronos/live/${newName} (${cap} frames, ${64 + cap * 64} bytes)`;
    } else {
      exitCode = 2;
      output = `error: unrecognized subcommand '${sub}'. Run 'chronos-cli help'.`;
    }

    setCliLogs((prev) => [
      ...prev.slice(-14),
      { id: Date.now(), command: trimmed, exitCode, output },
    ]);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-800/80 pb-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Segment Management UI</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">chronos-cli</span>
            <span aria-hidden="true">·</span>
            <span>Build & Production Setup Guides</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
            Segment Management, CLI & Setup Workbench
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Allocate, inspect, verify, seal, and export binary <code className="text-slate-100">CHRNSBE1</code>{' '}
            segments through UI controls or interactive <code className="text-slate-100">chronos-cli</code>{' '}
            commands, and follow the build guides for Rust production hosts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Segment</span>
        </button>
      </section>

      {/* New Segment Allocation Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSegment}
          className="bg-[#111827] border border-slate-800 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-slate-400 mb-1">Segment Filename</label>
            <input
              type="text"
              value={newSegName}
              onChange={(e) => setNewSegName(e.target.value)}
              className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Capacity (Frames)</label>
            <input
              type="number"
              min={64}
              max={65536}
              value={newSegCapacity}
              onChange={(e) => setNewSegCapacity(e.target.value)}
              className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Max Inventory Limit</label>
            <input
              type="number"
              min={1}
              value={newSegMaxInv}
              onChange={(e) => setNewSegMaxInv(e.target.value)}
              className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap"
          >
            Allocate Mmap Segment
          </button>
        </form>
      )}

      {/* Action Status Banner */}
      {actionBanner && (
        <div
          className={`p-3.5 rounded-md border flex items-center gap-2.5 text-xs ${
            actionBanner.ok
              ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
              : 'bg-red-950/40 border-red-800/70 text-red-200'
          }`}
        >
          {actionBanner.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          )}
          <span className="font-mono tabular-nums">{actionBanner.message}</span>
        </div>
      )}

      {/* Row 1: UI Segment Manager + Interactive CLI Terminal */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 6 cols: UI Segment Manager */}
        <section className="xl:col-span-6 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#0F1624]">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              UI Segment Manager
            </h2>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {segments.length} mapped segments
            </span>
          </div>

          <div className="divide-y divide-slate-800/60">
            {segments.map((seg) => {
              const isSelected = seg.id === activeSeg.id;
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSelectedSegId(seg.id)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-slate-100 truncate">
                      {seg.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 truncate">
                      {seg.scenarioLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs font-mono tabular-nums">
                    <div className="text-slate-200">{seg.ledger.count} frames</div>
                    <div className={seg.ledger.isSealed ? 'text-amber-400' : 'text-emerald-400'}>
                      {seg.ledger.isSealed ? 'Sealed RO' : 'Append RW'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Segment Details & UI Actions */}
          <div className="p-4 border-t border-slate-800 bg-[#0F1624] space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-slate-400">Superblock Magic</div>
                <div className="font-mono text-slate-100 mt-0.5">CHRNSBE1</div>
              </div>
              <div>
                <div className="text-slate-400">Mapped Bytes</div>
                <div className="font-mono text-slate-100 mt-0.5 tabular-nums">
                  {segMetrics.usedBytes.toLocaleString()} B
                </div>
              </div>
              <div>
                <div className="text-slate-400">CRC32C Health</div>
                <div
                  className={`font-mono mt-0.5 ${
                    segMetrics.crcAudit.corruptSeqs.length === 0
                      ? 'text-emerald-400'
                      : 'text-red-400'
                  }`}
                >
                  {segMetrics.crcAudit.corruptSeqs.length === 0
                    ? `${segMetrics.crcAudit.validCount} Valid`
                    : `${segMetrics.crcAudit.corruptSeqs.length} Corrupt`}
                </div>
              </div>
              <div>
                <div className="text-slate-400">State Digest</div>
                <div className="font-mono text-blue-300 mt-0.5 truncate tabular-nums">
                  {segMetrics.state.stateHashHex}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleVerifyCrc}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 rounded cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Verify CRCs</span>
              </button>
              <button
                type="button"
                onClick={handleSealSegment}
                disabled={segMetrics.sealed}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{segMetrics.sealed ? 'Sealed' : 'Seal Read-Only'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportBinarySeg}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export .seg Binary</span>
              </button>
              <button
                type="button"
                onClick={handleInjectBitFlip}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-800/60 rounded cursor-pointer whitespace-nowrap"
              >
                <span>Inject Bit-Flip</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right 6 cols: Interactive chronos-cli Console */}
        <section className="xl:col-span-6 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#0F1624]">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-blue-400" aria-hidden="true" />
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Interactive chronos-cli Console
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-400 truncate">
              Target: {activeSeg.name}
            </span>
          </div>

          <div className="p-3 border-b border-slate-800 flex flex-wrap gap-1.5 bg-[#0F1624]/60">
            {QUICK_CLI_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => {
                  setCliInput(cmd);
                  executeCliCommand(cmd);
                }}
                className="px-2.5 py-1 text-xs font-mono text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white rounded cursor-pointer whitespace-nowrap"
              >
                {cmd}
              </button>
            ))}
          </div>

          <div className="p-4 bg-[#0B101B] font-mono text-xs space-y-3 max-h-[300px] overflow-y-auto tabular-nums">
            {cliLogs.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-blue-300">
                  <span>$ {entry.command}</span>
                  <span
                    className={
                      entry.exitCode === 0 ? 'text-emerald-400' : 'text-red-400'
                    }
                  >
                    exit {entry.exitCode}
                  </span>
                </div>
                <pre className="text-slate-300 whitespace-pre-wrap leading-relaxed pl-2 border-l border-slate-800">
                  {entry.output}
                </pre>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeCliCommand(cliInput);
            }}
            className="p-3 border-t border-slate-800 bg-[#0F1624] flex items-center gap-2"
          >
            <span className="font-mono text-xs text-slate-400">$</span>
            <input
              type="text"
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              aria-label="chronos-cli command input"
              className="flex-1 bg-[#0B101B] border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap shrink-0"
            >
              Run Command
            </button>
          </form>
        </section>
      </div>

      {/* Row 2: Build, Setup & Production Guide */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              Build, Setup & Kernel Tuning Guides
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Step-by-step instructions to compile the Rust workspace, install Git hooks, and tune Linux hosts.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg"
            role="group"
            aria-label="Setup guide target"
          >
            {(
              [
                { id: 'linux-prod', label: 'Linux Production' },
                { id: 'dev-setup', label: 'Developer Build' },
                { id: 'source-files', label: 'CLI & Makefile Source' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSetupTarget(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  setupTarget === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {setupTarget === 'linux-prod' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-100">
                01. HugePages & Memlock Kernel Tuning
              </div>
              <pre className="p-3 rounded bg-[#0B101B] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`sudo sysctl -w vm.nr_hugepages=2048
ulimit -l unlimited
chronos-cli doctor`}
              </pre>
            </div>
            <div className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-100">
                02. Build Release Core + CLI Binary
              </div>
              <pre className="p-3 rounded bg-[#0B101B] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`make build
make cli
ls -lh target/release/libledger_core.so`}
              </pre>
            </div>
            <div className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-100">
                03. Pre-Allocate & Audit Live Segment
              </div>
              <pre className="p-3 rounded bg-[#0B101B] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`chronos-cli init --segment /var/lib/chronos/nvda.seg --capacity 1000000
chronos-cli verify --segment /var/lib/chronos/nvda.seg`}
              </pre>
            </div>
          </div>
        )}

        {setupTarget === 'dev-setup' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-100">
                01. Install Toolchain & Git Hooks
              </div>
              <pre className="p-3 rounded bg-[#0B101B] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`./scripts/install-hooks.sh
make setup`}
              </pre>
            </div>
            <div className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-100">
                02. Run Tests, Miri & License Check
              </div>
              <pre className="p-3 rounded bg-[#0B101B] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`make test
make lint
make license-check`}
              </pre>
            </div>
            <div className="p-4 rounded-lg bg-[#111827] border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-100">
                03. Run Criterion Throughput Benches
              </div>
              <pre className="p-3 rounded bg-[#0B101B] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto">
{`make bench
cargo +nightly miri test -p ledger-core --lib`}
              </pre>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0F1624]">
              <h3 className="text-sm font-display font-semibold text-slate-100">
                CLI, Makefile & Setup Files
              </h3>
            </div>
            <div className="divide-y divide-slate-800/70">
              {buildArtifacts.map((art) => {
                const isSelected = activeBuildArtifact && art.id === activeBuildArtifact.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedDocId(art.id)}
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
            {activeBuildArtifact && (
              <CodeViewer
                path={activeBuildArtifact.path}
                language={activeBuildArtifact.language}
                summary={activeBuildArtifact.summary}
                content={activeBuildArtifact.content}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
