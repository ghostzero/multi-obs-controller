/* eslint-env node */
/* eslint-disable @typescript-eslint/no-var-requires */
'use strict';

/**
 * Linux entry point (CodePathLin, via launch.sh).
 *
 * On Windows and macOS the Stream Deck app loads plugin/app.html in an
 * embedded browser. Linux hosts such as Demilune start the plugin as a
 * plain process instead, so this file recreates the little of that browser
 * environment the plugin uses, loads the same Elgato SDK scripts, then runs
 * the Node build of the plugin (plugin/linux/app.cjs).
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginDir = path.resolve(__dirname, '..', '..');
const sdkDir = path.join(pluginDir, 'libs', 'js');

if (typeof WebSocket !== 'function') {
	console.error(`Multi OBS Controller needs Node.js 22 or newer (found ${process.version}).`);
	process.exit(1);
}

/** Value following `-name` on the command line, as the Stream Deck protocol passes it. */
function arg(name) {
	const idx = process.argv.indexOf(`-${name}`);
	return idx === -1 ? undefined : process.argv[idx + 1];
}

const port = arg('port');
const pluginUUID = arg('pluginUUID');
const registerEvent = arg('registerEvent');
const info = arg('info');
if (!port || !pluginUUID || !registerEvent || !info) {
	console.error('usage: launch.sh -port <port> -pluginUUID <uuid> -registerEvent <event> -info <json>');
	process.exit(1);
}

// A browser keeps running after an error in an event handler; do the same
// rather than letting one failed OBS request take the whole plugin down.
process.on('uncaughtException', (err) => console.error('[ERROR] Uncaught exception:', err));
process.on('unhandledRejection', (err) => console.error('[ERROR] Unhandled rejection:', err));

// -- Browser globals the SDK scripts expect
globalThis.window = globalThis;
// The SDK derives the plugin folder from the page location.
globalThis.location = { pathname: path.join(pluginDir, 'plugin', 'app.html').split(path.sep).join('/') };

// -- Elgato SDK, in the order plugin/app.html loads it. timers.js is left
// out: it moves timers into a Web Worker to dodge browser tab throttling,
// which Node does not do.
for (const file of ['constants.js', 'prototypes.js', 'utils.js', 'events.js', 'api.js', 'stream-deck.js', 'action.js']) {
	const filename = path.join(sdkDir, file);
	vm.runInThisContext(fs.readFileSync(filename, 'utf8'), { filename });
}

vm.runInThisContext(`
	// The plugin process shows no text of its own, so it needs no
	// localization (which the SDK would fetch with XMLHttpRequest and apply
	// to the DOM).
	$SD.loadLocalization = async () => null;
	// The Stream Deck app ends the plugin process when it quits; a Linux host
	// may not get the chance, so leave once its connection is gone.
	$SD.onConnected(({ connection }) => connection.addEventListener('close', () => process.exit(0)));
`, { filename: 'linux-setup' });

require('./app.cjs');

globalThis.connectElgatoStreamDeckSocket(port, pluginUUID, registerEvent, info);
