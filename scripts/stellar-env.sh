# Source from WSL: keeps stellar-cli identities inside the repo's git-ignored .keys/
# and the cargo target dir on the Linux filesystem (fast builds).
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export STELLAR_CONFIG_HOME="$ROOT/.keys/stellar"
export STELLAR_NETWORK=testnet
export CARGO_TARGET_DIR="$HOME/.cache/whitedon-stellar-target"
export PATH="$HOME/.cargo/bin:$PATH"
