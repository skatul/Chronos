# SPDX-License-Identifier: Apache-2.0
.PHONY: setup hooks build cli test bench lint license-check miri clean

setup: hooks
	rustup component add rustfmt clippy rust-src
	cargo install cargo-deny --locked

hooks:
	./scripts/install-hooks.sh

build:
	cargo build --workspace --release --locked

cli:
	cargo install --path crates/chronos-cli --locked

test:
	cargo test --workspace --locked

bench:
	cargo bench --locked -p ledger-core --bench sbe_throughput

lint:
	cargo fmt --all -- --check
	cargo clippy --locked --workspace --all-targets -- -D warnings

license-check:
	cargo deny check advisories licenses bans sources

miri:
	cargo +nightly miri test -p ledger-core --lib

clean:
	cargo clean
