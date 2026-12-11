export interface LanguageCandidate {
  id: string;
  name: string;
  verdict: 'Recommended Core' | 'Viable Alternative' | 'Client / Research Tier' | 'Not Recommended for Core';
  p999TailLatency: string;
  zeroCopyMmap: string;
  determinismAndMemory: string;
  ffiStory: string;
  ecosystemFit: string;
  pros: string[];
  cons: string[];
  idealRole: string;
}

export const LANGUAGE_CANDIDATES: LanguageCandidate[] = [
  {
    id: 'rust',
    name: 'Rust (2024 Edition)',
    verdict: 'Recommended Core',
    p999TailLatency: '85 – 140 ns / frame',
    zeroCopyMmap: 'Native #[repr(C, align(64))] + memmap2 / libc::mmap + MAP_HUGETLB',
    determinismAndMemory: 'Zero GC pauses; borrow checker eliminates data races & UAF in replay buffers',
    ffiStory: 'First-class C ABI (#[no_mangle] extern "C") + cbindgen generates C/C++/Python/Go/Java headers',
    ecosystemFit: 'Cargo workspace, Miri UB verifier, Criterion benchmarks, proptest, native SIMD CRC32C',
    pros: [
      'Deterministic memory lifecycle without garbage-collection tail spikes or hidden allocations.',
      'Compile-time lifetime bounds guarantee zero-copy slices (&[u8] / &[SbeFrame]) cannot outlive an unmapped segment.',
      'Single static/shared library (libchronos_ledger.so) exposes a stable C ABI to C++, Python, Go, and Java clients.',
      'Miri + AddressSanitizer + Fuzzing (cargo-fuzz) catch misaligned reads and UB in CI before deployment.',
    ],
    cons: [
      'Explicit unsafe blocks are required around raw mmap pointer casting and Linux io_uring/mlock syscalls (isolated in mmap_log.rs).',
      'Slightly longer incremental compile times than Go when building large SBE codegen crates.',
    ],
    idealRole: 'Core append-only mmap engine, SBE framing library, deterministic bisector, and C ABI shared library.',
  },
  {
    id: 'cpp23',
    name: 'C++23 (GCC 14 / Clang 19)',
    verdict: 'Viable Alternative',
    p999TailLatency: '80 – 135 ns / frame',
    zeroCopyMmap: 'Native POSIX mmap + std::span<const std::byte> + std::start_lifetime_as',
    determinismAndMemory: 'Zero GC; deterministic RAII, but requires strict discipline to avoid UB on pointer aliasing',
    ffiStory: 'Native C/C++ ABI; direct header-only integration into existing C++ matching engines',
    ecosystemFit: 'Real Logic SBE official C++ reference generator, DPDK / Solarflare ef_vi kernel-bypass NICs',
    pros: [
      'Zero-friction integration if your existing HFT order gateway and alpha strategies are already C++20/23.',
      'std::start_lifetime_as (C++23) formalizes zero-copy placement over mapped memory without strict-aliasing UB.',
      'Direct integration with Solarflare Onload, Mellanox VMA, and hardware timestamping (SO_TIMESTAMPNS).',
    ],
    cons: [
      'Higher risk of silent memory corruption or use-after-unmap bugs during segment rotation if lifetimes are misused.',
      'Cross-platform packaging and multi-language FFI builds (CMake + Conan/vcpkg) require heavier CI maintenance than Cargo.',
    ],
    idealRole: 'Ultra-low-latency strategy host client library (header-only chronos_ledger.hpp) or core engine for all-C++ shops.',
  },
  {
    id: 'java21',
    name: 'Java 21+ (Off-Heap FFM / Agrona)',
    verdict: 'Client / Research Tier',
    p999TailLatency: '180 – 450 ns / frame (warmed JIT)',
    zeroCopyMmap: 'Foreign Function & Memory API (MemorySegment + Arena) + Chronicle/Agrona pattern',
    determinismAndMemory: 'Zero-GC on hot path via off-heap MemorySegment, though JIT safepoints add P99.99 variance',
    ffiStory: 'Java 22+ Linker / SymbolLookup calls C ABI cleanly without JNI overhead',
    ecosystemFit: 'Battle-tested in Aeron / Chronicle Queue / LMAX Disruptor financial infrastructure',
    pros: [
      'MemorySegment bounds-checks off-heap mmap regions with near-C throughput once C2 JIT compiles the loop.',
      'Natural fit for risk systems, post-trade engines, and institutional Java OMS platforms.',
    ],
    cons: [
      'JVM warmup, safepoint pauses, and tiered compilation violate strict sub-microsecond determinism on cold replays.',
      'Heavy runtime footprint (~150 MB RSS) compared to a 2 MB Rust/C++ binary.',
    ],
    idealRole: 'Enterprise risk & OMS replay consumer via MemorySegment / FFM API.',
  },
  {
    id: 'zig',
    name: 'Zig 0.13+',
    verdict: 'Viable Alternative',
    p999TailLatency: '85 – 140 ns / frame',
    zeroCopyMmap: 'std.posix.mmap + packed/extern struct + comptime SBE layout validation',
    determinismAndMemory: 'Zero hidden allocations; explicit Allocator passing makes determinism easy to audit',
    ffiStory: 'Drop-in C ABI compiler & cross-compilation toolchain',
    ecosystemFit: 'Minimalist systems tooling, TigerBeetle-style deterministic simulation testing',
    pros: [
      'Comptime struct layout assertions verify 64-byte cache-line offsets at compile time.',
      'Built-in cross-compilation makes producing Linux x86_64/ARM64 static binaries trivial.',
    ],
    cons: [
      'Pre-1.0 language stability and smaller enterprise hiring pool make long-term institutional governance harder.',
      'Fewer mature SBE schema generators and security/SBOM auditing tools than Rust or C++.',
    ],
    idealRole: 'Greenfield boutique teams willing to adopt pre-1.0 tooling for TigerBeetle-style simulation.',
  },
  {
    id: 'go',
    name: 'Go 1.23+',
    verdict: 'Not Recommended for Core',
    p999TailLatency: '450 – 2,500 ns / frame (GC/scheduler jitter)',
    zeroCopyMmap: 'syscall.Mmap + unsafe.Slice (bypasses type safety)',
    determinismAndMemory: 'Stop-the-world GC mark termination & goroutine preemption break nanosecond determinism',
    ffiStory: 'cgo incurs ~40–90 ns boundary penalty per call; best used with batch reads',
    ecosystemFit: 'Control planes, replay orchestrators, Prometheus/gRPC observability, CLI tooling',
    pros: [
      'Fast compilation, dead-simple deployment, and great concurrency for control-plane orchestration.',
      'Effective for reading archived ledger segments in post-mortem CI pipelines and web APIs.',
    ],
    cons: [
      'Garbage collector write barriers and scheduler preemption make nanosecond-level deterministic replay impossible in the hot path.',
      'cgo overhead penalizes per-message FFI calls unless frames are batched across shared memory.',
    ],
    idealRole: 'Post-mortem replay orchestrator, distributed log shipper, and enterprise control-plane CLI.',
  },
];

export const ARCHITECTURE_DECISION_SUMMARY = {
  recommendedArchitecture: 'Hybrid Core + FFI Polyglot Architecture (Rust Core + Native Zero-Copy Clients)',
  rationale: [
    'Write the core append-only memory-mapped segment engine, CRC32C hardware framing, sparse nanosecond index (.idx), and deterministic delta-debugger in Rust.',
    'Compile the core to a single static/shared library (libchronos_ledger.so / .a) with a frozen C11 ABI header (chronos_ledger.h).',
    'Expose zero-copy language-native mmap readers in C++23 (std::span), Python 3.12+ (memoryview over mmap for quant research), Go 1.23+ (syscall.Mmap control plane), and Java 21+ (FFM MemorySegment).',
    'Why Rust wins over C++23 for the core: identical 85–140 ns hardware speed, zero GC pauses, compile-time lifetime safety across segment rotation, and built-in Miri/Fuzz/Cargo hygiene that cuts enterprise incident risk.',
  ],
};
