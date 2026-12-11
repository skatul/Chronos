# Chronos — Polyglot Client SDK Guide

Chronos uses a single canonical binary layout (`CHRNSBE1`) defined in [`docs/WIRE_FORMAT.md`](./WIRE_FORMAT.md) and an exported C11 ABI (`crates/ledger-core/include/chronos_ledger.h`). All five official client libraries are tested on every Pull Request in [`ci-clients-matrix.yml`](../.github/workflows/ci-clients-matrix.yml).

---

## 1. Rust (`clients/rust` — `chronos-client`)

Provides `ReplayCursor` with O(1) checkpoint-stride hashing and `O(log N)` nanosecond timestamp seeks over `MmapLedgerReader`.

```rust
use chronos_client::ReplayCursor;

let mut cursor = ReplayCursor::open("/tmp/nvda.seg", 1000)?;
let at_500 = cursor.seek_sequence(500)?;
if let Some(at_ts) = cursor.seek_timestamp_ns(1_765_428_600_000_050_000)? {
    println!("State hash at timestamp: 0x{:016x}", at_ts.state_hash);
}
```

Run tests:
```bash
cargo test -p chronos-client
```

---

## 2. C++23 (`clients/cpp`)

Header-only library (`clients/cpp/include/chronos_ledger.hpp`) using `std::launder`, `MAP_PRIVATE | MAP_POPULATE`, `MADV_SEQUENTIAL`, and compile-time `consteval` Castagnoli CRC32C tables.

```cpp
#include "chronos_ledger.hpp"
#include <iostream>

int main() {
    chronos::MmapReplayView view("/tmp/nvda.seg");
    view.replay_range_verified(1, view.committed_seq(), [](const chronos::LedgerFrame& f) {
        std::cout << "seq=" << f.seq_num << " px=" << f.payload.price_mantissa << "\n";
    });
}
```

Compile & run tests with ASan + UBSan:
```bash
g++ -std=c++23 -O2 -Wall -Wextra -Werror -fsanitize=address,undefined \
  -Iclients/cpp/include clients/cpp/tests/test_chronos_ledger.cpp -o /tmp/test_cpp && /tmp/test_cpp
```

---

## 3. Python 3.12+ (`clients/python`)

Zero-copy `mmap` + `memoryview` reader (`MmapSegmentReader`) with full `struct.Struct("<QQIHHHHHHqiBBHQii")` unpacking and pure-Python Castagnoli `crc32c_frame_bytes`.

```python
from chronos_ledger import MmapSegmentReader

with MmapSegmentReader("/tmp/nvda.seg") as reader:
    print("Capacity:", reader.capacity_frames(), "Committed:", reader.committed_seq())
    for frame in reader.iter_frames(start_seq=1, end_seq=100, verify_crc=True):
        print(frame.seq_num, frame.ingest_ns, frame.price_mantissa, frame.qty)
```

Run tests:
```bash
PYTHONPATH=clients/python pytest -v clients/python/tests
```

---

## 4. Go 1.23+ (`clients/go/chronosledger`)

POSIX `syscall.Mmap` reader with hardware-accelerated `hash/crc32` (`crc32.Castagnoli`) verification and zero-allocation struct population (`ReadFrameVerified(seq, &frame)`).

```go
package main

import (
	"fmt"
	"log"
	"github.com/skatul/chronos/clients/go/chronosledger"
)

func main() {
	reader, err := chronosledger.OpenSegment("/tmp/nvda.seg")
	if err != nil {
		log.Fatal(err)
	}
	defer reader.Close()

	var frame chronosledger.LedgerFrame
	for seq := uint64(1); seq <= reader.CommittedSeq(); seq++ {
		if err := reader.ReadFrameVerified(seq, &frame); err != nil {
			log.Fatal(err)
		}
		fmt.Printf("seq=%d px=%d qty=%d\n", frame.SeqNum, frame.PriceMantissa, frame.Qty)
	}
}
```

Run tests with race detector:
```bash
cd clients/go && go test -v -race ./...
```

---

## 5. Java 21+ (`clients/java`)

Uses Project Panama `Arena`, `MemorySegment`, unaligned little-endian `ValueLayout`s, and `java.util.zip.CRC32C` without JNI overhead.

```java
import io.chronos.LedgerReader;
import java.nio.file.Path;

try (LedgerReader reader = new LedgerReader(Path.of("/tmp/nvda.seg"))) {
    long n = reader.committedSeq();
    for (long seq = 1; seq <= n; seq++) {
        if (!reader.verifyFrameCrc(seq)) {
            throw new IllegalStateException("Corrupt frame " + seq);
        }
        System.out.println(seq + ": px=" + reader.priceMantissaAt(seq));
    }
}
```

Compile & run the self-test:
```bash
mkdir -p /tmp/java-build
javac --enable-preview --release 21 -d /tmp/java-build \
  clients/java/src/main/java/io/chronos/LedgerReader.java \
  clients/java/src/test/java/io/chronos/LedgerReaderSelfTest.java
java --enable-preview -ea -cp /tmp/java-build io.chronos.LedgerReaderSelfTest
```

---

## 6. Frozen C11 ABI (`chronos_ledger.h`)

If you are embedding `libledger_core.so` / `.dylib` / `.a` into another language via FFI (e.g., Zig, C#, Julia, Node N-API):

- Header: [`crates/ledger-core/include/chronos_ledger.h`](../crates/ledger-core/include/chronos_ledger.h)
- Exported symbols:
  - `chronos_reader_open(const char* path_utf8)`
  - `chronos_reader_committed_seq(const chronos_reader_t* handle)`
  - `chronos_reader_frame_ptr(const chronos_reader_t* handle, uint64_t seq)`
  - `chronos_reader_close(chronos_reader_t* handle)`
