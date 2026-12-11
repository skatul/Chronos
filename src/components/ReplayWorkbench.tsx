import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Split,
} from 'lucide-react';
import {
  BisectionResult,
  buildScenarioLedger,
  DecodedFrame,
  formatNsOffset,
  formatPrice,
  FRAME_BYTES,
  MdAction,
  MmapSegmentLedger,
  PanicCode,
  SCENARIOS,
  SbeTemplateId,
  Side,
} from '../engine/sbeLedger';
import { runAllLedgerTests, TestCaseResult } from '../engine/testSuite';

const FRAME_BYTE_LEGEND = [
  { range: '0x00..0x07', field: 'seq_num (u64)', bytes: 8 },
  { range: '0x08..0x0F', field: 'ingest_ns (u64)', bytes: 8 },
  { range: '0x10..0x13', field: 'crc32c (u32)', bytes: 4 },
  { range: '0x14..0x17', field: 'flags + reserved', bytes: 4 },
  { range: '0x18..0x1F', field: 'sbe_header (8B)', bytes: 8 },
  { range: '0x20..0x3F', field: 'sbe_payload (32B)', bytes: 32 },
];

export const ReplayWorkbench: React.FC = () => {
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [ledgerVersion, setLedgerVersion] = useState<number>(0);
  const [ledger, setLedger] = useState<MmapSegmentLedger>(() =>
    buildScenarioLedger(SCENARIOS[0].id),
  );
  const [cursorSeq, setCursorSeq] = useState<number>(() => ledger.count);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [bisection, setBisection] = useState<BisectionResult | null>(null);
  const [filterMinimalOnly, setFilterMinimalOnly] = useState<boolean>(false);
  const [determinismNotice, setDeterminismNotice] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<TestCaseResult[]>(() => runAllLedgerTests());
  const [showInjectForm, setShowInjectForm] = useState<boolean>(false);

  // Inject form fields
  const [injectSide, setInjectSide] = useState<number>(Side.Bid);
  const [injectPrice, setInjectPrice] = useState<string>('138.5000');
  const [injectQty, setInjectQty] = useState<string>('250');
  const [injectAction, setInjectAction] = useState<number>(MdAction.New);

  const activeScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0],
    [scenarioId],
  );

  const frames = useMemo(() => {
    void ledgerVersion;
    return ledger.getAllFrames();
  }, [ledger, ledgerVersion]);

  const baseNs = frames.length > 0 ? frames[0].ingestNs : 0n;

  const currentState = useMemo(() => {
    void ledgerVersion;
    return ledger.replayTo(cursorSeq);
  }, [ledger, cursorSeq, ledgerVersion]);

  const selectedFrame: DecodedFrame | null = useMemo(() => {
    if (cursorSeq <= 0 || cursorSeq > frames.length) return frames[0] ?? null;
    return frames[cursorSeq - 1] ?? null;
  }, [frames, cursorSeq]);

  const hexRows = useMemo(() => {
    void ledgerVersion;
    if (!selectedFrame) return [];
    return ledger.getFrameHexSlice(selectedFrame.seqNum - 1);
  }, [ledger, selectedFrame, ledgerVersion]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setCursorSeq((prev) => {
        if (prev >= ledger.count) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 350);
    return () => clearInterval(timer);
  }, [isPlaying, ledger.count]);

  const handleSelectScenario = (nextId: string) => {
    setIsPlaying(false);
    const nextLedger = buildScenarioLedger(nextId);
    setScenarioId(nextId);
    setLedger(nextLedger);
    setLedgerVersion((v) => v + 1);
    setCursorSeq(nextLedger.count);
    setBisection(null);
    setFilterMinimalOnly(false);
    setDeterminismNotice(null);
  };

  const handleJumpToPanic = () => {
    setIsPlaying(false);
    const full = ledger.replayTo(ledger.count);
    if (full.panicked && full.seqNum > 0) {
      setCursorSeq(full.seqNum);
    } else {
      setCursorSeq(ledger.count);
    }
  };

  const handleRunBisection = () => {
    const res = ledger.bisectPanicCause();
    setBisection(res);
    setFilterMinimalOnly(res.minimalFrames.length > 0);
  };

  const handleVerifyDeterminism = () => {
    const runA = ledger.replayTo(cursorSeq);
    const runB = ledger.replayTo(cursorSeq);
    if (runA.stateHashHex === runB.stateHashHex) {
      setDeterminismNotice(
        `Verified bit-for-bit identical FNV-1a digest ${runA.stateHashHex} at Seq #${cursorSeq}`,
      );
    }
  };

  const handleInjectFrame = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Math.round(parseFloat(injectPrice) * 10000);
    const parsedQty = parseInt(injectQty, 10);
    if (!Number.isFinite(parsedPrice) || !Number.isFinite(parsedQty) || parsedQty <= 0) return;

    const lastNs = frames.length > 0 ? frames[frames.length - 1].ingestNs : 1765428600_000_000_000n;
    const nextSeq = ledger.appendFrame({
      ingestNs: lastNs + 340n,
      templateId: SbeTemplateId.MarketDataIncrementalRefresh,
      priceMantissa: parsedPrice,
      qty: parsedQty,
      side: injectSide,
      actionOrType: injectAction,
      venueId: 1,
      refId: lastNs + 200n,
      auxA: 1001,
      auxB: 0,
    });
    setLedgerVersion((v) => v + 1);
    setCursorSeq(nextSeq);
    setBisection(null);
    setFilterMinimalOnly(false);
    setShowInjectForm(false);
  };

  const handleRunTests = () => {
    setTestResults(runAllLedgerTests());
  };

  const minimalSeqSet = useMemo(() => {
    return new Set(bisection?.minimalFrames.map((f) => f.seqNum) ?? []);
  }, [bisection]);

  const visibleFrames = useMemo(() => {
    if (filterMinimalOnly && bisection && bisection.minimalFrames.length > 0) {
      return bisection.minimalFrames;
    }
    return frames;
  }, [frames, filterMinimalOnly, bisection]);

  const passedTestsCount = testResults.filter((t) => t.passed).length;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Page Lead & Scenario Switcher */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-800/80 pb-6">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Zero-Copy Memory-Mapped SBE Store</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">64-Byte Cache-Line Frames</span>
            <span aria-hidden="true">·</span>
            <span>Castagnoli CRC32C</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-slate-50 text-balance">
            Deterministic Time-Travel Replay Workbench
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            {activeScenario.description}
          </p>
        </div>

        {/* Scenario Segmented Selector */}
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg shrink-0"
          role="group"
          aria-label="Production incident scenarios"
        >
          {SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleSelectScenario(sc.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {sc.symbol} · {sc.venue}
              </button>
            );
          })}
        </div>
      </section>

      {/* Time-Travel Scrubber & Key State Strip */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCursorSeq(0);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCursorSeq((s) => Math.max(0, s - 1));
              }}
              disabled={cursorSeq <= 0}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Step Back</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (cursorSeq >= ledger.count) setCursorSeq(0);
                setIsPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Play Replay</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCursorSeq((s) => Math.min(ledger.count, s + 1));
              }}
              disabled={cursorSeq >= ledger.count}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Step Forward</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleJumpToPanic}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-800/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Jump to Panic</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunBisection}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-200 bg-amber-950/50 hover:bg-amber-900/60 border border-amber-800/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Split className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bisect Panic Cause</span>
            </button>
            <button
              type="button"
              onClick={handleVerifyDeterminism}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verify Hash</span>
            </button>
            <button
              type="button"
              onClick={() => setShowInjectForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Append SBE Frame</span>
            </button>
          </div>
        </div>

        {/* Scrubber Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
            <span>Seq #0 (Genesis)</span>
            <span className="text-slate-100 font-medium">
              Cursor: Seq #{cursorSeq} of {ledger.count}
              {selectedFrame
                ? ` · ${formatNsOffset(selectedFrame.ingestNs, baseNs)} · ${(cursorSeq * FRAME_BYTES).toLocaleString()} B mapped`
                : ''}
            </span>
            <span>Seq #{ledger.count}</span>
          </div>
          <input
            type="range"
            min={0}
            max={ledger.count}
            value={cursorSeq}
            onChange={(e) => {
              setIsPlaying(false);
              setCursorSeq(Number(e.target.value));
            }}
            aria-label="Replay sequence scrubber"
            className="w-full accent-blue-500 cursor-pointer"
          />
        </div>

        {/* Optional Append Frame Drawer */}
        {showInjectForm && (
          <form
            onSubmit={handleInjectFrame}
            className="pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs text-slate-400 mb-1">Side</label>
              <select
                value={injectSide}
                onChange={(e) => setInjectSide(Number(e.target.value))}
                className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              >
                <option value={Side.Bid}>Bid (Buy Book)</option>
                <option value={Side.Ask}>Ask (Sell Book)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Action</label>
              <select
                value={injectAction}
                onChange={(e) => setInjectAction(Number(e.target.value))}
                className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs text-slate-100"
              >
                <option value={MdAction.New}>ADD Level</option>
                <option value={MdAction.Change}>MODIFY Level</option>
                <option value={MdAction.Delete}>DELETE Level</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Price ($)</label>
              <input
                type="text"
                value={injectPrice}
                onChange={(e) => setInjectPrice(e.target.value)}
                className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                value={injectQty}
                onChange={(e) => setInjectQty(e.target.value)}
                className="w-full bg-[#0B101B] border border-slate-700 rounded px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap"
            >
              Commit to Segment
            </button>
          </form>
        )}

        {/* Deterministic State KPI Strip (Unboxed Grid with Hairline Dividers) */}
        <div className="pt-4 border-t border-slate-800 grid grid-cols-2 md:grid-cols-5 gap-4">
          <div>
            <div className="text-xs text-slate-400">Replay Status</div>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
              {currentState.panicked ? (
                <span className="text-red-400">Halted — Panic</span>
              ) : (
                <span className="text-emerald-400">Nominal</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">L1 Spread ({currentState.symbol})</div>
            <div
              className={`mt-1 text-sm font-mono font-semibold tabular-nums ${
                currentState.spreadMantissa !== null && currentState.spreadMantissa < 0
                  ? 'text-red-400'
                  : 'text-slate-100'
              }`}
            >
              {formatPrice(currentState.spreadMantissa)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Net Inventory</div>
            <div className="mt-1 text-sm font-mono font-semibold text-slate-100 tabular-nums">
              {currentState.netPosition > 0 ? `+${currentState.netPosition}` : currentState.netPosition}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Mark-to-Market PnL</div>
            <div className="mt-1 text-sm font-mono font-semibold text-slate-100 tabular-nums">
              {formatPrice(Number(currentState.markToMarketMantissa))}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">FNV-1a State Hash</div>
            <div className="mt-1 text-sm font-mono font-semibold text-blue-300 tabular-nums truncate">
              {currentState.stateHashHex}
            </div>
          </div>
        </div>

        {/* Panic Alert or Determinism Confirmation Banner */}
        {currentState.panicked && (
          <div className="p-3.5 rounded-md bg-red-950/40 border border-red-800/70 flex items-start gap-3 text-xs text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold text-red-100">Deterministic Fault Triggered: </span>
              <span>{currentState.panicReason}</span>
            </div>
          </div>
        )}

        {determinismNotice && (
          <div className="p-3 rounded-md bg-emerald-950/30 border border-emerald-800/60 flex items-center gap-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums">{determinismNotice}</span>
          </div>
        )}

        {/* Bisection Result Banner */}
        {bisection && (
          <div className="p-4 rounded-md bg-amber-950/30 border border-amber-800/60 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-amber-200">
                Delta-Debugging Bisection Complete: Reduced {bisection.totalFrames} frames to{' '}
                {bisection.minimalFrames.length} minimal causal packet
                {bisection.minimalFrames.length === 1 ? '' : 's'} ({bisection.iterations} replay
                checks in {bisection.durationMs} ms)
              </div>
              <button
                type="button"
                onClick={() => setFilterMinimalOnly((v) => !v)}
                className="px-2.5 py-1 text-xs font-medium text-amber-100 bg-amber-900/60 hover:bg-amber-800/70 rounded cursor-pointer whitespace-nowrap"
              >
                {filterMinimalOnly ? 'Show All Frames' : 'Filter Minimal Trigger Set'}
              </button>
            </div>
            <div className="text-xs font-mono text-amber-100/90 tabular-nums">
              Causal Sequence IDs:{' '}
              {bisection.minimalFrames.map((f) => `#${f.seqNum} (${f.summary})`).join('  →  ')}
            </div>
          </div>
        )}
      </section>

      {/* Main 2-Column Interactive Inspection Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: L2 Order Book + Event Log Stream */}
        <div className="xl:col-span-7 space-y-6">
          {/* L2 Order Book Panel */}
          <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#0F1624]">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Reconstructed L2 Order Book ({currentState.symbol})
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Fills: {currentState.fillCount} · Open Orders: {currentState.openOrderCount}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
              {/* Bids */}
              <div className="p-4">
                <div className="flex justify-between text-xs text-slate-400 pb-2 border-b border-slate-800/70">
                  <span>Bid Size</span>
                  <span>Bid Price</span>
                </div>
                {currentState.bids.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    No active bid levels at Seq #{cursorSeq}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/40">
                    {currentState.bids.map((lvl) => (
                      <div
                        key={lvl.priceMantissa}
                        className="py-2 flex items-center justify-between text-xs font-mono tabular-nums"
                      >
                        <span className="text-slate-300">{lvl.qty.toLocaleString()}</span>
                        <span className="text-emerald-400 font-medium">
                          {formatPrice(lvl.priceMantissa)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Asks */}
              <div className="p-4">
                <div className="flex justify-between text-xs text-slate-400 pb-2 border-b border-slate-800/70">
                  <span>Ask Price</span>
                  <span>Ask Size</span>
                </div>
                {currentState.asks.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    No active ask levels at Seq #{cursorSeq}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/40">
                    {currentState.asks.map((lvl) => (
                      <div
                        key={lvl.priceMantissa}
                        className="py-2 flex items-center justify-between text-xs font-mono tabular-nums"
                      >
                        <span className="text-red-400 font-medium">
                          {formatPrice(lvl.priceMantissa)}
                        </span>
                        <span className="text-slate-300">{lvl.qty.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Append-Only Event Stream Table */}
          <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#0F1624]">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Append-Only SBE Segment Log
              </h2>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {visibleFrames.length} frames · {(ledger.byteSize / 1024).toFixed(2)} KB mapped
              </span>
            </div>

            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#0F1624] border-b border-slate-800 text-xs text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Seq</th>
                    <th className="py-2.5 px-3 font-medium">Offset</th>
                    <th className="py-2.5 px-3 font-medium">Venue</th>
                    <th className="py-2.5 px-3 font-medium">Decoded SBE Frame</th>
                    <th className="py-2.5 px-3 font-medium text-right">CRC32C</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
                  {visibleFrames.map((f) => {
                    const isSelected = f.seqNum === cursorSeq;
                    const isCausal = minimalSeqSet.has(f.seqNum);
                    return (
                      <tr
                        key={f.seqNum}
                        onClick={() => {
                          setIsPlaying(false);
                          setCursorSeq(f.seqNum);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-600/20 text-slate-50'
                            : isCausal
                              ? 'bg-amber-950/30 hover:bg-amber-950/50 text-amber-100'
                              : 'hover:bg-slate-800/50 text-slate-300'
                        }`}
                      >
                        <td className="py-2 px-3 whitespace-nowrap">#{f.seqNum}</td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-400">
                          {formatNsOffset(f.ingestNs, baseNs)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">{f.venue}</td>
                        <td className="py-2 px-3">{f.summary}</td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {f.crcValid ? (
                            <span className="text-emerald-400">Valid</span>
                          ) : (
                            <span className="text-red-400 font-semibold">CRC Fault</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right 5 Columns: Zero-Copy 64B Frame Hex Inspector + Live Test Suite */}
        <div className="xl:col-span-5 space-y-6">
          {/* 64-Byte Cache-Line Hex Inspector */}
          <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#0F1624]">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Zero-Copy Memory Track Inspector (64B Cache Line)
              </h2>
              {selectedFrame && (
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  0x{selectedFrame.byteOffset.toString(16).padStart(4, '0')}
                </span>
              )}
            </div>

            {selectedFrame ? (
              <div className="p-4 space-y-4">
                <div className="text-xs text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                  <span>Template ID: {selectedFrame.templateId}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>Schema v{selectedFrame.version}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    CRC: 0x{selectedFrame.crc32c.toString(16).padStart(8, '0')}
                  </span>
                </div>

                <div className="bg-[#0B101B] border border-slate-800 rounded p-3 space-y-1.5 font-mono text-xs tabular-nums overflow-x-auto">
                  {hexRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-3 whitespace-nowrap">
                      <span className="text-slate-500">
                        +0x{(idx * 16).toString(16).padStart(2, '0')}
                      </span>
                      <span className="text-slate-200">{row}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {FRAME_BYTE_LEGEND.map((item) => (
                    <div
                      key={item.range}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0B101B] border border-slate-800/80"
                    >
                      <span className="font-mono text-slate-400">{item.range}</span>
                      <span className="text-slate-200">{item.field}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-6 text-xs text-slate-400 text-center">
                Scrub to Seq #1 or higher to inspect mapped frame bytes.
              </div>
            )}
          </section>

          {/* Live Automated Test Suite Runner */}
          <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-4 bg-[#0F1624]">
              <div>
                <h2 className="text-sm font-display font-semibold text-slate-100">
                  Deterministic Engine Test Suite
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  {passedTestsCount}/{testResults.length} assertions passing live against SBE binary buffer
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunTests}
                className="px-3 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Re-run Tests
              </button>
            </div>

            <div className="divide-y divide-slate-800/60 max-h-[340px] overflow-y-auto">
              {testResults.map((tc) => (
                <div key={tc.id} className="px-4 py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-100">
                      {tc.id} · {tc.name}
                    </span>
                    <span
                      className={`font-mono shrink-0 tabular-nums ${
                        tc.passed ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {tc.passed ? 'PASS' : 'FAIL'} · {tc.durationMs} ms
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-400 tabular-nums">
                    {tc.passed ? tc.assertionSummary : tc.error}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
