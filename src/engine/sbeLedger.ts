/**
 * Chronos Ledger — In-Browser Zero-Copy SBE Binary Frame & Deterministic Replay Engine
 *
 * Implements a 64-byte cache-line aligned, append-only memory-mapped segment buffer
 * over ArrayBuffer / DataView with Castagnoli CRC32C frame integrity, FNV-1a 64-bit
 * deterministic state hashing, L2 order-book state machine reconstruction, and
 * automated delta-debugging packet bisection.
 */

export const FRAME_BYTES = 64;
export const SBE_SCHEMA_ID = 1;
export const SBE_VERSION = 3;
export const SBE_BLOCK_LENGTH = 32;

export enum SbeTemplateId {
  MarketDataIncrementalRefresh = 46,
  NewOrderSingle = 99,
  ExecutionReport = 100,
  StrategyPanicEvent = 201,
}

export enum Side {
  Bid = 0,
  Ask = 1,
}

export enum MdAction {
  New = 0,
  Change = 1,
  Delete = 2,
}

export enum ExecType {
  New = 0,
  PartialFill = 1,
  Fill = 2,
  Canceled = 3,
  Rejected = 4,
}

export enum PanicCode {
  None = 0,
  CrossedBookNegativeSpread = 1,
  InventoryBreach = 2,
  StaleCancelRace = 3,
  ChecksumMismatch = 4,
}

export const VENUE_NAMES: Record<number, string> = {
  1: 'NASDAQ',
  2: 'CME',
  3: 'ARCA',
  4: 'BATS',
};

export const SYMBOL_NAMES: Record<number, string> = {
  1001: 'NVDA',
  1002: 'ESZ6',
  1003: 'SPY',
};

export interface DecodedFrame {
  seqNum: number;
  ingestNs: bigint;
  crc32c: number;
  crcValid: boolean;
  frameFlags: number;
  blockLength: number;
  templateId: SbeTemplateId;
  schemaId: number;
  version: number;
  byteOffset: number;
  summary: string;
  venue: string;
  symbol: string;
  payload: {
    priceMantissa: number;
    qty: number;
    side: number;
    actionOrType: number;
    venueId: number;
    refId: bigint;
    auxA: number;
    auxB: number;
  };
}

export interface BookLevel {
  priceMantissa: number;
  qty: number;
}

export interface StrategyState {
  seqNum: number;
  ingestNs: bigint;
  symbol: string;
  bids: BookLevel[];
  asks: BookLevel[];
  bestBid: number | null;
  bestAsk: number | null;
  spreadMantissa: number | null;
  netPosition: number;
  cashMantissa: bigint;
  markToMarketMantissa: bigint;
  openOrderCount: number;
  fillCount: number;
  panicked: boolean;
  panicCode: PanicCode;
  panicReason: string;
  crcFailures: number;
  stateHashHex: string;
}

export interface ScenarioMetadata {
  id: string;
  title: string;
  symbol: string;
  venue: string;
  description: string;
  rootCauseSummary: string;
  maxInventoryLimit: number;
}

export interface BisectionResult {
  totalFrames: number;
  minimalFrames: DecodedFrame[];
  eliminatedCount: number;
  iterations: number;
  reproducedHashHex: string;
  targetPanicCode: PanicCode;
  durationMs: number;
}

// Precomputed Castagnoli CRC32C lookup table (polynomial 0x82F63B78)
const CRC32C_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0x82f63b78 : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

export function computeCrc32c(bytes: Uint8Array, offset: number, length: number): number {
  let crc = 0xffffffff;
  for (let i = 0; i < length; i++) {
    // Skip bytes 16..23 (the crc32c + flags/reserved envelope slot) when hashing a 64B frame
    if (i >= 16 && i < 24) continue;
    crc = CRC32C_TABLE[(crc ^ bytes[offset + i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function fnv1a64Step(hash: bigint, val: bigint): bigint {
  const FNV_PRIME = 0x100000001b3n;
  const MASK_64 = 0xffffffffffffffffn;
  let h = hash ^ (val & 0xffffffffffffffffn);
  h = (h * FNV_PRIME) & MASK_64;
  return h;
}

export function formatPrice(mantissa: number | null): string {
  if (mantissa === null) return '—';
  const sign = mantissa < 0 ? '-' : '';
  const abs = Math.abs(mantissa);
  const whole = Math.floor(abs / 10000);
  const frac = String(abs % 10000).padStart(4, '0');
  return `${sign}$${whole}.${frac}`;
}

export function formatNsOffset(ns: bigint, baseNs: bigint): string {
  const diff = ns - baseNs;
  if (diff === 0n) return '+0 ns';
  const us = diff / 1000n;
  const remNs = diff % 1000n;
  if (us === 0n) return `+${remNs} ns`;
  return `+${us.toString()}.${remNs.toString().padStart(3, '0')} µs`;
}

/**
 * Append-Only Zero-Copy Segment Log backed by a contiguous ArrayBuffer.
 */
export class MmapSegmentLedger {
  private buffer: ArrayBuffer;
  private bytes: Uint8Array;
  private view: DataView;
  private frameCount = 0;
  private capacityFrames: number;
  private maxInventoryLimit: number;
  private sealed = false;
  public readonly segmentName: string;

  constructor(capacityFrames = 65536, maxInventoryLimit = 1000, segmentName = '2026-12-10-0001.seg') {
    this.capacityFrames = capacityFrames;
    this.maxInventoryLimit = maxInventoryLimit;
    this.segmentName = segmentName;
    this.buffer = new ArrayBuffer(capacityFrames * FRAME_BYTES);
    this.bytes = new Uint8Array(this.buffer);
    this.view = new DataView(this.buffer);
  }

  public get capacity(): number {
    return this.capacityFrames;
  }

  public get isSealed(): boolean {
    return this.sealed;
  }

  public sealSegment(): void {
    this.sealed = true;
  }

  public get count(): number {
    return this.frameCount;
  }

  public get byteSize(): number {
    return this.frameCount * FRAME_BYTES;
  }

  public get rawBytes(): Uint8Array {
    return this.bytes;
  }

  public appendFrame(params: {
    ingestNs: bigint;
    templateId: SbeTemplateId;
    priceMantissa: number;
    qty: number;
    side: number;
    actionOrType: number;
    venueId: number;
    refId: bigint;
    auxA: number;
    auxB: number;
    flags?: number;
  }): number {
    if (this.sealed) {
      throw new Error(`Segment ${this.segmentName} is sealed read-only`);
    }
    if (this.frameCount >= this.capacityFrames) {
      throw new Error(`Segment capacity exceeded (${this.capacityFrames} frames)`);
    }

    const seqNum = this.frameCount + 1;
    const offset = this.frameCount * FRAME_BYTES;
    const v = this.view;

    // Zero-fill 64-byte cache line
    this.bytes.fill(0, offset, offset + FRAME_BYTES);

    // Ledger envelope (0..23)
    v.setBigUint64(offset + 0, BigInt(seqNum), true);
    v.setBigUint64(offset + 8, params.ingestNs, true);
    v.setUint16(offset + 20, params.flags ?? 0, true);
    v.setUint16(offset + 22, 0, true);

    // SBE Header (24..31)
    v.setUint16(offset + 24, SBE_BLOCK_LENGTH, true);
    v.setUint16(offset + 26, params.templateId, true);
    v.setUint16(offset + 28, SBE_SCHEMA_ID, true);
    v.setUint16(offset + 30, SBE_VERSION, true);

    // SBE Fixed Root Block (32..63)
    v.setBigInt64(offset + 32, BigInt(params.priceMantissa), true);
    v.setInt32(offset + 40, params.qty, true);
    v.setUint8(offset + 44, params.side);
    v.setUint8(offset + 45, params.actionOrType);
    v.setUint16(offset + 46, params.venueId, true);
    v.setBigUint64(offset + 48, params.refId, true);
    v.setInt32(offset + 56, params.auxA, true);
    v.setInt32(offset + 60, params.auxB, true);

    // Compute and write CRC32C at offset 16
    const crc = computeCrc32c(this.bytes, offset, FRAME_BYTES);
    v.setUint32(offset + 16, crc, true);

    this.frameCount++;
    return seqNum;
  }

  /**
   * Deliberately flips a payload bit at a given frame index to test CRC32C integrity verification.
   */
  public injectBitFlip(seqNum: number): void {
    if (seqNum < 1 || seqNum > this.frameCount) return;
    const offset = (seqNum - 1) * FRAME_BYTES;
    this.bytes[offset + 40] ^= 0x01;
  }

  public verifyAllCrc(): { validCount: number; corruptSeqs: number[] } {
    let validCount = 0;
    const corruptSeqs: number[] = [];
    for (let i = 0; i < this.frameCount; i++) {
      const f = this.decodeFrameAt(i);
      if (f.crcValid) validCount++;
      else corruptSeqs.push(f.seqNum);
    }
    return { validCount, corruptSeqs };
  }

  /**
   * Exports a binary-compatible CHRNSBE1 segment file (64B superblock + N*64B frames)
   * readable directly by the Rust, C++23, Python, Go, and Java clients.
   */
  public exportBinarySegment(): Uint8Array {
    const out = new Uint8Array(FRAME_BYTES + this.frameCount * FRAME_BYTES);
    const view = new DataView(out.buffer);
    const magic = new TextEncoder().encode('CHRNSBE1');
    out.set(magic, 0);
    view.setBigUint64(8, BigInt(this.capacityFrames), true);
    view.setBigUint64(16, BigInt(this.frameCount), true);
    out.set(this.bytes.subarray(0, this.frameCount * FRAME_BYTES), FRAME_BYTES);
    return out;
  }

  public decodeFrameAt(indexZeroBased: number): DecodedFrame {
    const offset = indexZeroBased * FRAME_BYTES;
    const v = this.view;

    const seqNum = Number(v.getBigUint64(offset + 0, true));
    const ingestNs = v.getBigUint64(offset + 8, true);
    const storedCrc = v.getUint32(offset + 16, true);
    const computedCrc = computeCrc32c(this.bytes, offset, FRAME_BYTES);
    const frameFlags = v.getUint16(offset + 20, true);

    const blockLength = v.getUint16(offset + 24, true);
    const templateId = v.getUint16(offset + 26, true) as SbeTemplateId;
    const schemaId = v.getUint16(offset + 28, true);
    const version = v.getUint16(offset + 30, true);

    const priceMantissa = Number(v.getBigInt64(offset + 32, true));
    const qty = v.getInt32(offset + 40, true);
    const side = v.getUint8(offset + 44);
    const actionOrType = v.getUint8(offset + 45);
    const venueId = v.getUint16(offset + 46, true);
    const refId = v.getBigUint64(offset + 48, true);
    const auxA = v.getInt32(offset + 56, true);
    const auxB = v.getInt32(offset + 60, true);

    const venue = VENUE_NAMES[venueId] ?? `V${venueId}`;
    const symbol = SYMBOL_NAMES[auxA] ?? 'NVDA';

    let summary = '';
    if (templateId === SbeTemplateId.MarketDataIncrementalRefresh) {
      const actLabel = actionOrType === 0 ? 'ADD' : actionOrType === 1 ? 'MOD' : 'DEL';
      const sideLabel = side === 0 ? 'BID' : 'ASK';
      summary = `MD ${actLabel} ${sideLabel} ${qty} @ ${formatPrice(priceMantissa)}`;
    } else if (templateId === SbeTemplateId.NewOrderSingle) {
      const sideLabel = side === 0 ? 'BUY' : 'SELL';
      const tifLabel = actionOrType === 0 ? 'IOC' : actionOrType === 1 ? 'FOK' : 'DAY';
      summary = `ORDER #${refId.toString()} ${sideLabel} ${qty} @ ${formatPrice(priceMantissa)} (${tifLabel})`;
    } else if (templateId === SbeTemplateId.ExecutionReport) {
      const execLabels = ['NEW', 'PARTIAL', 'FILL', 'CANCEL', 'REJECT'];
      const sideLabel = side === 0 ? 'BUY' : 'SELL';
      summary = `EXEC ${execLabels[actionOrType] ?? 'UNK'} #${refId.toString()} ${sideLabel} ${qty} @ ${formatPrice(priceMantissa)}`;
    } else if (templateId === SbeTemplateId.StrategyPanicEvent) {
      const panicLabels: Record<number, string> = {
        1: 'CROSSED_BOOK_NEGATIVE_SPREAD',
        2: 'INVENTORY_LIMIT_BREACH',
        3: 'STALE_CANCEL_RACE',
        4: 'CRC32C_CORRUPTION',
      };
      summary = `PANIC ${panicLabels[side] ?? 'INVARIANT_FAIL'} (trigger #${refId.toString()})`;
    }

    return {
      seqNum,
      ingestNs,
      crc32c: storedCrc,
      crcValid: storedCrc === computedCrc,
      frameFlags,
      blockLength,
      templateId,
      schemaId,
      version,
      byteOffset: offset,
      summary,
      venue,
      symbol,
      payload: {
        priceMantissa,
        qty,
        side,
        actionOrType,
        venueId,
        refId,
        auxA,
        auxB,
      },
    };
  }

  public getAllFrames(): DecodedFrame[] {
    const out: DecodedFrame[] = [];
    for (let i = 0; i < this.frameCount; i++) {
      out.push(this.decodeFrameAt(i));
    }
    return out;
  }

  public getFrameHexSlice(indexZeroBased: number): string[] {
    const offset = indexZeroBased * FRAME_BYTES;
    const rows: string[] = [];
    for (let r = 0; r < FRAME_BYTES; r += 16) {
      const parts: string[] = [];
      for (let c = 0; c < 16; c++) {
        parts.push(this.bytes[offset + r + c].toString(16).padStart(2, '0'));
      }
      rows.push(parts.join(' '));
    }
    return rows;
  }

  /**
   * Deterministically replays the memory-mapped SBE stream from sequence 1 to targetSeq
   * (or over an explicit list of frame indices during delta-debugging bisection).
   */
  public replayTo(targetSeq: number, customIndices?: number[]): StrategyState {
    const bids = new Map<number, number>();
    const asks = new Map<number, number>();
    const openOrders = new Map<bigint, { side: number; price: number; leavesQty: number }>();

    let netPosition = 0;
    let cashMantissa = 0n;
    let fillCount = 0;
    let panicked = false;
    let panicCode = PanicCode.None;
    let panicReason = '';
    let crcFailures = 0;
    let lastSeq = 0;
    let lastNs = 0n;
    let symbol = 'NVDA';

    const indices: number[] =
      customIndices ??
      Array.from({ length: Math.min(targetSeq, this.frameCount) }, (_, i) => i);

    for (const idx of indices) {
      const f = this.decodeFrameAt(idx);
      lastSeq = f.seqNum;
      lastNs = f.ingestNs;
      if (f.symbol) symbol = f.symbol;

      if (!f.crcValid) {
        crcFailures++;
        panicked = true;
        panicCode = PanicCode.ChecksumMismatch;
        panicReason = `CRC32C integrity failure at Seq #${f.seqNum} (byte offset 0x${f.byteOffset.toString(16)})`;
        break;
      }

      if (f.templateId === SbeTemplateId.MarketDataIncrementalRefresh) {
        const book = f.payload.side === Side.Bid ? bids : asks;
        if (f.payload.actionOrType === MdAction.Delete || f.payload.qty <= 0) {
          book.delete(f.payload.priceMantissa);
        } else {
          book.set(f.payload.priceMantissa, f.payload.qty);
        }
      } else if (f.templateId === SbeTemplateId.NewOrderSingle) {
        openOrders.set(f.payload.refId, {
          side: f.payload.side,
          price: f.payload.priceMantissa,
          leavesQty: f.payload.qty,
        });
      } else if (f.templateId === SbeTemplateId.ExecutionReport) {
        const execType = f.payload.actionOrType;
        const fillQty = f.payload.qty;
        const price = BigInt(f.payload.priceMantissa);

        if (execType === ExecType.PartialFill || execType === ExecType.Fill) {
          fillCount++;
          if (f.payload.side === Side.Bid) {
            netPosition += fillQty;
            cashMantissa -= price * BigInt(fillQty);
          } else {
            netPosition -= fillQty;
            cashMantissa += price * BigInt(fillQty);
          }
          const ord = openOrders.get(f.payload.refId);
          if (ord) {
            ord.leavesQty = Math.max(0, ord.leavesQty - fillQty);
            if (ord.leavesQty === 0) openOrders.delete(f.payload.refId);
          }
        } else if (execType === ExecType.Canceled || execType === ExecType.Rejected) {
          openOrders.delete(f.payload.refId);
        }
      } else if (f.templateId === SbeTemplateId.StrategyPanicEvent) {
        panicked = true;
        panicCode = f.payload.side as PanicCode;
        panicReason =
          panicCode === PanicCode.CrossedBookNegativeSpread
            ? `Crossed-book guard triggered at Seq #${f.seqNum}: spread ${formatPrice(f.payload.priceMantissa)}`
            : panicCode === PanicCode.InventoryBreach
              ? `Hard inventory limit breached at Seq #${f.seqNum}: net ${netPosition} exceeds ±${this.maxInventoryLimit}`
              : `Stale cancel race detected at Seq #${f.seqNum} referencing order #${f.payload.refId.toString()}`;
        break;
      }

      // Deterministic invariant guards checked after every frame
      const sortedBids = Array.from(bids.keys()).sort((a, b) => b - a);
      const sortedAsks = Array.from(asks.keys()).sort((a, b) => a - b);
      if (sortedBids.length > 0 && sortedAsks.length > 0) {
        const spread = sortedAsks[0] - sortedBids[0];
        if (spread < 0 && !panicked) {
          panicked = true;
          panicCode = PanicCode.CrossedBookNegativeSpread;
          panicReason = `Crossed L1 BBO detected at Seq #${f.seqNum}: Bid ${formatPrice(sortedBids[0])} > Ask ${formatPrice(sortedAsks[0])} (spread ${formatPrice(spread)})`;
          break;
        }
      }

      if (Math.abs(netPosition) > this.maxInventoryLimit && !panicked) {
        panicked = true;
        panicCode = PanicCode.InventoryBreach;
        panicReason = `Inventory limit breach at Seq #${f.seqNum}: net position ${netPosition} > ±${this.maxInventoryLimit}`;
        break;
      }
    }

    const sortedBids: BookLevel[] = Array.from(bids.entries())
      .sort((a, b) => b[0] - a[0])
      .slice(0, 6)
      .map(([priceMantissa, qty]) => ({ priceMantissa, qty }));

    const sortedAsks: BookLevel[] = Array.from(asks.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(0, 6)
      .map(([priceMantissa, qty]) => ({ priceMantissa, qty }));

    const bestBid = sortedBids.length > 0 ? sortedBids[0].priceMantissa : null;
    const bestAsk = sortedAsks.length > 0 ? sortedAsks[0].priceMantissa : null;
    const spreadMantissa = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;

    const midPrice =
      bestBid !== null && bestAsk !== null
        ? BigInt(Math.round((bestBid + bestAsk) / 2))
        : bestBid !== null
          ? BigInt(bestBid)
          : bestAsk !== null
            ? BigInt(bestAsk)
            : 0n;

    const markToMarketMantissa = cashMantissa + BigInt(netPosition) * midPrice;

    // Canonical FNV-1a 64-bit state hash across deterministic state fields
    let h = 0xcbf29ce484222325n;
    h = fnv1a64Step(h, BigInt(lastSeq));
    h = fnv1a64Step(h, BigInt(netPosition));
    h = fnv1a64Step(h, cashMantissa);
    h = fnv1a64Step(h, BigInt(panicCode));
    for (const lvl of sortedBids) {
      h = fnv1a64Step(h, BigInt(lvl.priceMantissa));
      h = fnv1a64Step(h, BigInt(lvl.qty));
    }
    for (const lvl of sortedAsks) {
      h = fnv1a64Step(h, BigInt(lvl.priceMantissa));
      h = fnv1a64Step(h, BigInt(lvl.qty));
    }
    const stateHashHex = '0x' + h.toString(16).padStart(16, '0');

    return {
      seqNum: lastSeq,
      ingestNs: lastNs,
      symbol,
      bids: sortedBids,
      asks: sortedAsks,
      bestBid,
      bestAsk,
      spreadMantissa,
      netPosition,
      cashMantissa,
      markToMarketMantissa,
      openOrderCount: openOrders.size,
      fillCount,
      panicked,
      panicCode,
      panicReason,
      crcFailures,
      stateHashHex,
    };
  }

  /**
   * Automated Delta Debugging (ddmin) over SBE binary frames to isolate the minimal
   * subset of market data & execution packets that deterministically reproduces the panic.
   */
  public bisectPanicCause(): BisectionResult {
    const start = performance.now();
    const fullState = this.replayTo(this.frameCount);
    const targetPanicCode = fullState.panicCode;

    if (!fullState.panicked || this.frameCount === 0) {
      return {
        totalFrames: this.frameCount,
        minimalFrames: [],
        eliminatedCount: 0,
        iterations: 0,
        reproducedHashHex: fullState.stateHashHex,
        targetPanicCode: PanicCode.None,
        durationMs: performance.now() - start,
      };
    }

    // Truncate at first panic frame
    const panicEndIdx = Math.max(1, fullState.seqNum);
    let candidateIndices = Array.from({ length: panicEndIdx }, (_, i) => i);
    let iterations = 0;

    const triggersSamePanic = (subset: number[]): boolean => {
      iterations++;
      const res = this.replayTo(this.frameCount, subset);
      return res.panicked && res.panicCode === targetPanicCode;
    };

    // ddmin granularity loop
    let n = 2;
    while (candidateIndices.length >= 2) {
      const chunkSize = Math.ceil(candidateIndices.length / n);
      let reduced = false;

      for (let i = 0; i < n; i++) {
        const startSlice = i * chunkSize;
        const endSlice = Math.min(startSlice + chunkSize, candidateIndices.length);
        if (startSlice >= candidateIndices.length) break;

        // Try complement (removing chunk i)
        const complement = [
          ...candidateIndices.slice(0, startSlice),
          ...candidateIndices.slice(endSlice),
        ];

        if (complement.length > 0 && triggersSamePanic(complement)) {
          candidateIndices = complement;
          n = Math.max(n - 1, 2);
          reduced = true;
          break;
        }
      }

      if (!reduced) {
        if (n >= candidateIndices.length) break;
        n = Math.min(candidateIndices.length, n * 2);
      }
    }

    const minimalState = this.replayTo(this.frameCount, candidateIndices);
    const minimalFrames = candidateIndices.map((idx) => this.decodeFrameAt(idx));

    return {
      totalFrames: this.frameCount,
      minimalFrames,
      eliminatedCount: this.frameCount - minimalFrames.length,
      iterations,
      reproducedHashHex: minimalState.stateHashHex,
      targetPanicCode,
      durationMs: Number((performance.now() - start).toFixed(3)),
    };
  }
}

export const SCENARIOS: ScenarioMetadata[] = [
  {
    id: 'crossed-book-race',
    title: 'Crossed-Book Quote Stuffing & IOC Race',
    symbol: 'NVDA',
    venue: 'NASDAQ',
    description:
      'High-frequency quote burst crosses the L1 book by -$0.0400 while the market-making strategy submits an IOC order during stale level teardown.',
    rootCauseSummary:
      'Packet #14 (ADD ASK $138.4800) crossed existing Bid $138.5200 before Packet #13 delete settled across venues.',
    maxInventoryLimit: 1000,
  },
  {
    id: 'inventory-burst',
    title: 'Partial-Fill Sweep Inventory Breach',
    symbol: 'ESZ6',
    venue: 'CME',
    description:
      'Fragmented sweep fills across three CME Globex price levels push net delta from +400 to +1,250 contracts before risk heartbeat ticks.',
    rootCauseSummary:
      'Rapid consecutive partial fills (#12, #14, #15) bypassed pre-trade throttle and breached ±1,000 limit.',
    maxInventoryLimit: 1000,
  },
  {
    id: 'crc-corruption',
    title: 'NIC Ring Bit-Flip & CRC32C Fault Guard',
    symbol: 'SPY',
    venue: 'ARCA',
    description:
      'Simulates a silent DMA / NIC ring buffer bit-flip inside an SBE payload frame caught deterministically by hardware-accelerated CRC32C verification.',
    rootCauseSummary:
      '1-bit payload corruption at Seq #11 fails Castagnoli CRC32C check, halting strategy deterministically before corrupt order pricing.',
    maxInventoryLimit: 1000,
  },
];

export function buildScenarioLedger(scenarioId: string): MmapSegmentLedger {
  const baseNs = 1765428600_000_000_000n;
  const ledger = new MmapSegmentLedger(4096, 1000);

  if (scenarioId === 'inventory-burst') {
    const sym = 1002; // ESZ6
    const v = 2; // CME
    const md = (dt: bigint, side: number, act: number, px: number, qty: number, lvl: number) =>
      ledger.appendFrame({
        ingestNs: baseNs + dt,
        templateId: SbeTemplateId.MarketDataIncrementalRefresh,
        priceMantissa: px,
        qty,
        side,
        actionOrType: act,
        venueId: v,
        refId: baseNs + dt - 180n,
        auxA: sym,
        auxB: lvl,
      });

    md(0n, Side.Bid, MdAction.New, 60825000, 120, 0);
    md(420n, Side.Bid, MdAction.New, 60822500, 240, 1);
    md(890n, Side.Bid, MdAction.New, 60820000, 400, 2);
    md(1250n, Side.Ask, MdAction.New, 60827500, 180, 0);
    md(1690n, Side.Ask, MdAction.New, 60830000, 350, 1);
    md(2100n, Side.Ask, MdAction.New, 60832500, 500, 2);

    // Strategy sends resting and sweep orders
    ledger.appendFrame({
      ingestNs: baseNs + 3400n,
      templateId: SbeTemplateId.NewOrderSingle,
      priceMantissa: 60827500,
      qty: 400,
      side: Side.Bid,
      actionOrType: 2,
      venueId: v,
      refId: 9001n,
      auxA: sym,
      auxB: 7,
    });
    ledger.appendFrame({
      ingestNs: baseNs + 4100n,
      templateId: SbeTemplateId.ExecutionReport,
      priceMantissa: 60827500,
      qty: 400,
      side: Side.Bid,
      actionOrType: ExecType.Fill,
      venueId: v,
      refId: 9001n,
      auxA: sym,
      auxB: 700,
    });

    // Mid-stream MD noise
    md(4900n, Side.Ask, MdAction.Change, 60830000, 420, 1);
    md(5500n, Side.Bid, MdAction.Change, 60822500, 290, 1);

    // Aggressive child order burst
    ledger.appendFrame({
      ingestNs: baseNs + 6100n,
      templateId: SbeTemplateId.NewOrderSingle,
      priceMantissa: 60832500,
      qty: 850,
      side: Side.Bid,
      actionOrType: 0,
      venueId: v,
      refId: 9002n,
      auxA: sym,
      auxB: 7,
    });
    ledger.appendFrame({
      ingestNs: baseNs + 6480n,
      templateId: SbeTemplateId.ExecutionReport,
      priceMantissa: 60830000,
      qty: 350,
      side: Side.Bid,
      actionOrType: ExecType.PartialFill,
      venueId: v,
      refId: 9002n,
      auxA: sym,
      auxB: 380,
    });
    md(6700n, Side.Bid, MdAction.Change, 60825000, 160, 0);
    ledger.appendFrame({
      ingestNs: baseNs + 7020n,
      templateId: SbeTemplateId.ExecutionReport,
      priceMantissa: 60832500,
      qty: 300,
      side: Side.Bid,
      actionOrType: ExecType.PartialFill,
      venueId: v,
      refId: 9002n,
      auxA: sym,
      auxB: 540,
      flags: 1,
    });
    md(7400n, Side.Ask, MdAction.New, 60835000, 600, 2);
    return ledger;
  }

  if (scenarioId === 'crc-corruption') {
    const sym = 1003; // SPY
    const v = 3; // ARCA
    const md = (dt: bigint, side: number, act: number, px: number, qty: number, lvl: number) =>
      ledger.appendFrame({
        ingestNs: baseNs + dt,
        templateId: SbeTemplateId.MarketDataIncrementalRefresh,
        priceMantissa: px,
        qty,
        side,
        actionOrType: act,
        venueId: v,
        refId: baseNs + dt - 120n,
        auxA: sym,
        auxB: lvl,
      });

    md(0n, Side.Bid, MdAction.New, 5941200, 500, 0);
    md(310n, Side.Bid, MdAction.New, 5941100, 900, 1);
    md(620n, Side.Ask, MdAction.New, 5941400, 400, 0);
    md(950n, Side.Ask, MdAction.New, 5941500, 800, 1);

    ledger.appendFrame({
      ingestNs: baseNs + 1500n,
      templateId: SbeTemplateId.NewOrderSingle,
      priceMantissa: 5941200,
      qty: 200,
      side: Side.Bid,
      actionOrType: 2,
      venueId: v,
      refId: 7701n,
      auxA: sym,
      auxB: 3,
    });
    ledger.appendFrame({
      ingestNs: baseNs + 2100n,
      templateId: SbeTemplateId.ExecutionReport,
      priceMantissa: 5941200,
      qty: 200,
      side: Side.Bid,
      actionOrType: ExecType.Fill,
      venueId: v,
      refId: 7701n,
      auxA: sym,
      auxB: 600,
    });

    md(2600n, Side.Bid, MdAction.Change, 5941100, 1100, 1);
    md(3100n, Side.Ask, MdAction.Change, 5941400, 350, 0);
    md(3750n, Side.Bid, MdAction.New, 5941300, 300, 0);
    md(4200n, Side.Ask, MdAction.New, 5941600, 1200, 2);
    // Seq #11 — bit flip injected here
    md(4890n, Side.Bid, MdAction.Change, 5941300, 450, 0);
    md(5300n, Side.Ask, MdAction.Change, 5941400, 250, 0);

    ledger.injectBitFlip(11);
    return ledger;
  }

  // Default: crossed-book-race (NVDA on NASDAQ)
  const sym = 1001;
  const v = 1;
  const md = (
    dt: bigint,
    side: number,
    act: number,
    px: number,
    qty: number,
    lvl: number,
    flags = 0,
  ) =>
    ledger.appendFrame({
      ingestNs: baseNs + dt,
      templateId: SbeTemplateId.MarketDataIncrementalRefresh,
      priceMantissa: px,
      qty,
      side,
      actionOrType: act,
      venueId: v,
      refId: baseNs + dt - 140n,
      auxA: sym,
      auxB: lvl,
      flags,
    });

  md(0n, Side.Bid, MdAction.New, 1384800, 600, 0);
  md(280n, Side.Bid, MdAction.New, 1384600, 1200, 1);
  md(540n, Side.Bid, MdAction.New, 1384400, 1800, 2);
  md(820n, Side.Ask, MdAction.New, 1385100, 500, 0);
  md(1100n, Side.Ask, MdAction.New, 1385300, 900, 1);
  md(1420n, Side.Ask, MdAction.New, 1385500, 1400, 2);

  // Market-making quote + fill
  ledger.appendFrame({
    ingestNs: baseNs + 2050n,
    templateId: SbeTemplateId.NewOrderSingle,
    priceMantissa: 1384800,
    qty: 300,
    side: Side.Bid,
    actionOrType: 2,
    venueId: v,
    refId: 4011n,
    auxA: sym,
    auxB: 12,
  });
  ledger.appendFrame({
    ingestNs: baseNs + 2640n,
    templateId: SbeTemplateId.ExecutionReport,
    priceMantissa: 1384800,
    qty: 300,
    side: Side.Bid,
    actionOrType: ExecType.Fill,
    venueId: v,
    refId: 4011n,
    auxA: sym,
    auxB: 590,
  });

  // Noise updates around top of book
  md(3100n, Side.Ask, MdAction.Change, 1385300, 1100, 1);
  md(3580n, Side.Bid, MdAction.Change, 1384600, 1350, 1);

  // Bid steps up to $138.5200 (Delete old ask? Venue hasn't cleared yet!)
  md(4120n, Side.Ask, MdAction.Delete, 1385100, 0, 0);
  md(4490n, Side.Bid, MdAction.New, 1385200, 400, 0, 1);
  md(4820n, Side.Ask, MdAction.New, 1385400, 750, 0);

  // Out-of-order aggressive Ask arrives at $138.4800 while $138.5200 Bid is active -> Crossed Book (-$0.0400 spread)
  md(5190n, Side.Ask, MdAction.New, 1384800, 350, 0, 1);

  // Trailing frames captured before process exit
  ledger.appendFrame({
    ingestNs: baseNs + 5410n,
    templateId: SbeTemplateId.NewOrderSingle,
    priceMantissa: 1385200,
    qty: 200,
    side: Side.Ask,
    actionOrType: 0,
    venueId: v,
    refId: 4012n,
    auxA: sym,
    auxB: 12,
  });
  md(5880n, Side.Bid, MdAction.Change, 1384600, 900, 1);

  return ledger;
}
