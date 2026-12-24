'use strict';

const assert = require('proclaim');
const {mkdtemp, writeFile, rm} = require('fs/promises');
const os = require('os');
const path = require('path');
const {fileURLToPath, pathToFileURL} = require('url');
const pa11y = require('../../..');

describe('local file paths', function() {
	let directory;

	before(async function() {
		directory = await mkdtemp(path.join(os.tmpdir(), 'pa11y-local-file-'));
	});

	after(async function() {
		await rm(directory, {
			recursive: true,
			force: true
		});
	});

	const filenames = [
		'report#one.html',
		'report%23one.html',
		'report 100%.html',
		'report%20one.html'
	];

	async function createPage(filename) {
		const file = path.join(directory, filename);
		await writeFile(file, [
			'<!doctype html><html lang="en"><head><meta charset="utf-8">',
			`<title>${filename}</title></head>`,
			'<body><main><h1>Local file path</h1></main></body></html>'
		].join(''));
		return file;
	}

	for (const filename of filenames) {
		it(`tests the intended file named ${filename}`, async function() {
			const file = await createPage(filename);
			const results = await pa11y(file);
			assert.strictEqual(results.documentTitle, filename);
			assert.strictEqual(fileURLToPath(results.pageUrl), file);
		});
	}

	it('tests a relative filesystem path containing a number sign', async function() {
		const filename = 'relative#one.html';
		const file = await createPage(filename);
		const results = await pa11y(path.relative(process.cwd(), file));
		assert.strictEqual(results.documentTitle, filename);
		assert.strictEqual(fileURLToPath(results.pageUrl), file);
	});

	it('preserves an already encoded file URL', async function() {
		const filename = 'encoded#100%.html';
		const file = await createPage(filename);
		const results = await pa11y(pathToFileURL(file).href);
		assert.strictEqual(results.documentTitle, filename);
		assert.strictEqual(fileURLToPath(results.pageUrl), file);
	});
});
