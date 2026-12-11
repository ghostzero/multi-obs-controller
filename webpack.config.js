const fs = require('node:fs');
const path = require('node:path');
const TerserPlugin = require('terser-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');
const LicenseWebpackPlugin = require('license-webpack-plugin').LicenseWebpackPlugin;

const pluginDir = path.join(__dirname, 'build', 'dev.theca11.multiobs.sdPlugin');

const tsRules = [
	{
		test: /\.ts$/,
		use: 'ts-loader',
		exclude: /node_modules/,
	},
	{
		test: /key\.svg$/,
		type: 'asset/source',
	},
];

const webConfig = {
	name: 'web',
	context: __dirname,
	entry: {
		app: './src/plugin/app.ts',
	},
	resolve: {
		extensions: ['.ts', '.js'],
	},
	module: {
		rules: tsRules,
	},
	target: 'web',
	output: {
		filename: 'plugin/[name].js',
		path: pluginDir,
		// Keep the Linux build's output, which a web-only rebuild in watch mode would not re-emit.
		clean: { keep: /^plugin[\\/]linux[\\/](app\.cjs|chunks)/ },
	},
	optimization: {
		concatenateModules: false,
		minimizer: [
			new TerserPlugin({
				test: /app\.js(\?.*)?$/i,
				terserOptions: {
					ecma: 2020,
					mangle: false,
					keep_classnames: true,
					keep_fnames: true,
					module: false,
				},
			}),
		],
	},
	plugins: [
		new CopyPlugin({
			patterns: [
				{
					from: 'src',
					globOptions: {
						ignore: ['**/*.ts', '**/.*'],
					},
				},
				'CHANGELOG.md',
				'LICENSE',
			],
		}),
		new LicenseWebpackPlugin({
			outputFilename: '3rdparty-licenses.txt',
			renderLicenses: (modules) =>
				modules
					.map(
						(module) =>
							`${module.packageJson.name} (v${module.packageJson.version}) - ${module.licenseId}\n${module.licenseText}`,
					)
					.join('\n\n-------------------------\n\n'),
		}),
	],
	watchOptions: {
		ignored: /node_modules/,
	},
};

/**
 * Linux build: the same plugin as a Node.js program, which Linux Stream Deck
 * hosts such as Demilune start through plugin/linux/launch.sh
 * (CodePathLin) instead of loading plugin/app.html in a browser.
 */
const linuxConfig = {
	name: 'linux',
	// After the web build, which copies launch.sh and main.cjs into place.
	dependencies: ['web'],
	context: __dirname,
	entry: {
		app: './src/plugin/app.ts',
	},
	resolve: {
		extensions: ['.ts', '.js'],
		alias: {
			// Node resolves the package to its MessagePack flavour; use the JSON
			// one the web build gets, so both talk to OBS the same way.
			'obs-websocket-js$': 'obs-websocket-js/json',
		},
	},
	module: {
		rules: tsRules,
	},
	target: 'node22',
	// Optional native speed-ups that `ws` tries to load and does without.
	externals: {
		'bufferutil': 'commonjs bufferutil',
		'utf-8-validate': 'commonjs utf-8-validate',
	},
	output: {
		filename: '[name].cjs',
		chunkFilename: 'chunks/[id].cjs',
		path: path.join(pluginDir, 'plugin', 'linux'),
		clean: false,
	},
	optimization: {
		concatenateModules: false,
		minimize: false,
	},
	plugins: [
		{
			// Packaging keeps file modes, and the host runs the launcher directly.
			apply: (compiler) => compiler.hooks.afterEmit.tap('ExecutableLauncher', () => {
				fs.chmodSync(path.join(pluginDir, 'plugin', 'linux', 'launch.sh'), 0o755);
			}),
		},
	],
	watchOptions: {
		ignored: /node_modules/,
	},
};

module.exports = [webConfig, linuxConfig];
