import {
  buildScenarioLedger,
  FRAME_BYTES,
  MdAction,
  MmapSegmentLedger,
  PanicCode,
  SBE_BLOCK_LENGTH,
  SBE_SCHEMA_ID,
  SBE_VERSION,
  SbeTemplateId,
  Side,
} from './sbeLedger';
import { REPO_ARTIFACTS } from '../data/repoArtifacts';

export interface TestCaseResult {
  id: string;
  name: string;
  category: 'Framing' | 'Integrity' | 'Determinism' | 'Bisection' | 'Throughput';
  passed: boolean;
  durationMs: number;
  assertionSummary: string;
  error?: string;
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

export function runAllLedgerTests(): TestCaseResult[] {
  const results: TestCaseResult[] = [];

  const runCase = (
    id: string,
    name: string,
    category: TestCaseResult['category'],
    fn: () => string,
  ) => {
    const t0 = performance.now();
    try {
      const assertionSummary = fn();
      results.push({
        id,
        name,
        category,
        passed: true,
        durationMs: Number((performance.now() - t0).toFixed(3)),
        assertionSummary,
      });
    } catch (err) {
      results.push({
        id,
        name,
        category,
        passed: false,
        durationMs: Number((performance.now() - t0).toFixed(3)),
        assertionSummary: 'Assertion failed',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  runCase(
    'TC-01',
    '64-byte cache-line alignment & SBE header layout',
    'Framing',
    () => {
      const ledger = new MmapSegmentLedger(16);
      const seq = ledger.appendFrame({
        ingestNs: 1765428600_000_000_123n,
        templateId: SbeTemplateId.MarketDataIncrementalRefresh,
        priceMantissa: 1842500,
        qty: 500,
        side: Side.Bid,
        actionOrType: MdAction.New,
        venueId: 1,
        refId: 42n,
        auxA: 1001,
        auxB: 0,
      });
      assert(seq === 1, 'Expected seqNum === 1');
      assert(ledger.byteSize === FRAME_BYTES, 'Expected 64 bytes per frame');
      const f = ledger.decodeFrameAt(0);
      assert(f.byteOffset % 64 === 0, 'Frame byteOffset must align to 64B cache line');
      assert(f.blockLength === SBE_BLOCK_LENGTH, 'SBE blockLength mismatch');
      assert(f.schemaId === SBE_SCHEMA_ID, 'SBE schemaId mismatch');
      assert(f.version === SBE_VERSION, 'SBE version mismatch');
      assert(f.crcValid, 'Fresh frame must pass CRC32C');
      return 'Offset 0x0000 % 64 == 0 · SBE Header (32/46/1/3) verified';
    },
  );

  runCase(
    'TC-02',
    'Monotonic sequence & nanosecond timestamp ordering',
    'Framing',
    () => {
      const ledger = buildScenarioLedger('crossed-book-race');
      const frames = ledger.getAllFrames();
      assert(frames.length === 16, `Expected 16 frames, got ${frames.length}`);
      for (let i = 0; i < frames.length; i++) {
        assert(frames[i].seqNum === i + 1, `Sequence discontinuity at ${i}`);
        if (i > 0) {
          assert(
            frames[i].ingestNs > frames[i - 1].ingestNs,
            `Non-monotonic timestamp at seq ${frames[i].seqNum}`,
          );
        }
      }
      return `16 frames strictly monotonic (Seq #1..#${frames.length})`;
    },
  );

  runCase(
    'TC-03',
    'Castagnoli CRC32C single-bit flip detection',
    'Integrity',
    () => {
      const ledger = buildScenarioLedger('crc-corruption');
      const frames = ledger.getAllFrames();
      assert(frames[10].crcValid === false, 'Seq #11 bit-flip must invalidate CRC32C');
      const state = ledger.replayTo(frames.length);
      assert(state.panicked === true, 'Replay must halt on CRC32C failure');
      assert(
        state.panicCode === PanicCode.ChecksumMismatch,
        'Expected PanicCode.ChecksumMismatch',
      );
      assert(state.seqNum === 11, `Expected deterministic halt at Seq #11, got ${state.seqNum}`);
      return 'Detected 1-bit DMA corruption at Seq #11 · halted deterministically';
    },
  );

  runCase(
    'TC-04',
    'Bit-for-bit deterministic replay hash equivalence',
    'Determinism',
    () => {
      const ledgerA = buildScenarioLedger('crossed-book-race');
      const ledgerB = buildScenarioLedger('crossed-book-race');
      const stateA = ledgerA.replayTo(ledgerA.count);
      const stateB = ledgerB.replayTo(ledgerB.count);
      assert(
        stateA.stateHashHex === stateB.stateHashHex,
        `Hash mismatch: ${stateA.stateHashHex} vs ${stateB.stateHashHex}`,
      );
      assert(stateA.seqNum === stateB.seqNum, 'Halted sequence mismatch');
      return `FNV-1a 64-bit state hash identical across independent runs (${stateA.stateHashHex})`;
    },
  );

  runCase(
    'TC-05',
    'Backward & forward time-travel state consistency',
    'Determinism',
    () => {
      const ledger = buildScenarioLedger('inventory-burst');
      const forwardAt8 = ledger.replayTo(8);
      const fullEnd = ledger.replayTo(ledger.count);
      assert(fullEnd.panicked === true, 'Expected inventory breach panic');
      // Scrub backward from end to seq 8
      const backwardAt8 = ledger.replayTo(8);
      assert(
        forwardAt8.stateHashHex === backwardAt8.stateHashHex,
        'Backward scrub hash diverged from forward pass',
      );
      assert(
        forwardAt8.netPosition === backwardAt8.netPosition,
        'Position diverged during time-travel scrub',
      );
      return `Seq #8 forward & backward scrub match (${backwardAt8.stateHashHex})`;
    },
  );

  runCase(
    'TC-06',
    'Crossed-book negative spread panic reproduction',
    'Determinism',
    () => {
      const ledger = buildScenarioLedger('crossed-book-race');
      const state = ledger.replayTo(ledger.count);
      assert(state.panicked === true, 'Expected crossed-book panic');
      assert(
        state.panicCode === PanicCode.CrossedBookNegativeSpread,
        'Expected CrossedBookNegativeSpread',
      );
      assert(state.seqNum === 14, `Expected halt at Seq #14, got ${state.seqNum}`);
      return `Reproduced crossed L1 BBO panic at Seq #14 (${state.stateHashHex})`;
    },
  );

  runCase(
    'TC-07',
    'Inventory limit breach across partial-fill sweep',
    'Determinism',
    () => {
      const ledger = buildScenarioLedger('inventory-burst');
      const state = ledger.replayTo(ledger.count);
      assert(state.panicked === true, 'Expected inventory breach panic');
      assert(state.panicCode === PanicCode.InventoryBreach, 'Expected InventoryBreach');
      assert(state.netPosition === 1050, `Expected +1050 position, got ${state.netPosition}`);
      return 'Captured +1,050 contract breach (> ±1,000) at Seq #14';
    },
  );

  runCase(
    'TC-08',
    'Delta-debugging packet bisection minimizes causal set',
    'Bisection',
    () => {
      const ledger = buildScenarioLedger('crossed-book-race');
      const bisection = ledger.bisectPanicCause();
      assert(
        bisection.minimalFrames.length === 2,
        `Expected 2 minimal frames (Bid + Crossing Ask), got ${bisection.minimalFrames.length}`,
      );
      assert(
        bisection.targetPanicCode === PanicCode.CrossedBookNegativeSpread,
        'Bisection lost target panic code',
      );
      const seqs = bisection.minimalFrames.map((f) => `#${f.seqNum}`).join(', ');
      return `Reduced 16 packets → 2 causal packets (${seqs}) in ${bisection.iterations} checks`;
    },
  );

  runCase(
    'TC-09',
    'Empty segment & zero-sequence boundary handling',
    'Framing',
    () => {
      const empty = new MmapSegmentLedger(8);
      const st = empty.replayTo(0);
      assert(st.seqNum === 0, 'Empty replay seqNum must be 0');
      assert(st.panicked === false, 'Empty replay must not panic');
      assert(st.bids.length === 0 && st.asks.length === 0, 'Book must be empty');
      return `Empty segment replay clean (${st.stateHashHex})`;
    },
  );

  runCase(
    'TC-10',
    'Batch append & zero-copy decode throughput (20,000 frames)',
    'Throughput',
    () => {
      const count = 20000;
      const benchLedger = new MmapSegmentLedger(count + 16);
      const baseNs = 1765428600_000_000_000n;
      const tWrite0 = performance.now();
      for (let i = 0; i < count; i++) {
        benchLedger.appendFrame({
          ingestNs: baseNs + BigInt(i * 150),
          templateId: SbeTemplateId.MarketDataIncrementalRefresh,
          priceMantissa: 1384000 + (i % 20) * 100,
          qty: 100 + (i % 10) * 50,
          side: i % 2,
          actionOrType: MdAction.Change,
          venueId: 1,
          refId: BigInt(i),
          auxA: 1001,
          auxB: i % 5,
        });
      }
      const writeMs = performance.now() - tWrite0;
      const tRead0 = performance.now();
      let qtySum = 0;
      for (let i = 0; i < count; i++) {
        const f = benchLedger.decodeFrameAt(i);
        qtySum += f.payload.qty;
      }
      const readMs = performance.now() - tRead0;
      const readRate = Math.round((count / Math.max(readMs, 0.01)) * 1000);
      assert(qtySum > 0, 'Decoded checksum sum invalid');
      return `JS DataView bench: ${readRate.toLocaleString()} frames/sec read (write ${writeMs.toFixed(1)} ms · read ${readMs.toFixed(1)} ms)`;
    },
  );

  runCase(
    'TC-11',
    'Open-source dual license (Apache-2.0 OR MIT), hooks & SPDX audit',
    'Integrity',
    () => {
      const hasApache = REPO_ARTIFACTS.some((a) => a.path === 'LICENSE-APACHE');
      const hasMit = REPO_ARTIFACTS.some((a) => a.path === 'LICENSE-MIT');
      const hasDeny = REPO_ARTIFACTS.some((a) => a.path === 'deny.toml');
      const hasPreCommit = REPO_ARTIFACTS.some((a) => a.path === '.githooks/pre-commit');
      const hasPrePush = REPO_ARTIFACTS.some((a) => a.path === '.githooks/pre-push');
      assert(hasApache && hasMit, 'Missing LICENSE-APACHE or LICENSE-MIT');
      assert(hasDeny, 'Missing cargo-deny policy deny.toml');
      assert(hasPreCommit && hasPrePush, 'Missing .githooks pre-commit/pre-push');

      const codeExts = ['.rs', '.c', '.h', '.hpp', '.py', '.go', '.java', '.sh'];
      const sourceFiles = REPO_ARTIFACTS.filter(
        (a) =>
          codeExts.some((ext) => a.path.endsWith(ext)) ||
          a.path.startsWith('.githooks/'),
      );
      for (const file of sourceFiles) {
        assert(
          file.content.includes('SPDX-License-Identifier: Apache-2.0 OR MIT'),
          `Missing SPDX header in ${file.path}`,
        );
      }
      return `Verified Apache-2.0 OR MIT, deny.toml, Git hooks, and SPDX across ${sourceFiles.length} source files`;
    },
  );

  runCase(
    'TC-12',
    'Rust CLI crate, Makefile, Setup Guide & CHRNSBE1 binary export',
    'Framing',
    () => {
      const hasCli = REPO_ARTIFACTS.some((a) => a.path === 'crates/chronos-cli/src/main.rs');
      const hasMakefile = REPO_ARTIFACTS.some((a) => a.path === 'Makefile');
      const hasSetup = REPO_ARTIFACTS.some((a) => a.path === 'docs/SETUP_AND_BUILD.md');
      assert(hasCli && hasMakefile && hasSetup, 'Missing CLI, Makefile, or Setup guide');

      const ledger = buildScenarioLedger('crossed-book-race');
      const bin = ledger.exportBinarySegment();
      const magic = new TextDecoder().decode(bin.subarray(0, 8));
      assert(magic === 'CHRNSBE1', `Invalid exported magic: ${magic}`);
      assert(bin.byteLength === FRAME_BYTES * (ledger.count + 1), 'Unexpected .seg byte size');
      ledger.sealSegment();
      assert(ledger.isSealed === true, 'Segment failed to seal read-only');
      return `Verified CLI/Setup artifacts & CHRNSBE1 export (${bin.byteLength} bytes)`;
    },
  );

  return results;
}
