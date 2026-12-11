# SPDX-License-Identifier: Apache-2.0
.PHONY: setup hooks lock build cli test bench bench-quick lint license-check miri clean

LOCK_FLAG := $(if $(wildcard Cargo.lock),--locked,)

setup: hooks
	rustup component add rustfmt clippy rust-src
	cargo install cargo-deny --locked

hooks:
	./scripts/install-hooks.sh

lock:
	cargo generate-lockfile

build:
	cargo build --workspace --release $(LOCK_FLAG)

cli:
	cargo install --path crates/chronos-cli $(LOCK_FLAG)

test:
	cargo test --workspace $(LOCK_FLAG)

bench:
	cargo bench $(LOCK_FLAG) -p ledger-core --bench sbe_throughput

bench-quick:
	cargo bench $(LOCK_FLAG) -p ledger-core --bench sbe_throughput -- --quick

lint:
	cargo fmt --all -- --check
	cargo clippy $(LOCK_FLAG) --workspace --all-targets -- -D warnings

license-check:
	cargo deny check advisories licenses bans sources

miri:
	cargo +nightly miri test $(LOCK_FLAG) -p ledger-core --lib

clean:
	cargo clean
