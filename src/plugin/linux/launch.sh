#!/bin/sh
# Linux entry point (CodePathLin): run the plugin with Node.js 22 or newer.
# Set MULTIOBS_NODE to the node binary to use a specific one.

dir=$(dirname "$0")

find_node() {
	if [ -n "$MULTIOBS_NODE" ]; then
		echo "$MULTIOBS_NODE"
		return
	fi
	if command -v node >/dev/null 2>&1; then
		command -v node
		return
	fi
	# Apps started from a desktop launcher often lack the shell's PATH.
	for candidate in \
		"$HOME/.volta/bin/node" \
		"$HOME/.local/bin/node" \
		"$HOME/.local/node/bin/node" \
		"$(ls -d "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -V | tail -n 1)" \
		/usr/local/bin/node \
		/usr/bin/node; do
		if [ -n "$candidate" ] && [ -x "$candidate" ]; then
			echo "$candidate"
			return
		fi
	done
}

node=$(find_node)
if [ -z "$node" ]; then
	echo "Multi OBS Controller: Node.js 22 or newer is required but was not found." >&2
	echo "Install it, or set MULTIOBS_NODE to the node binary." >&2
	exit 1
fi

exec "$node" "$dir/main.cjs" "$@"
