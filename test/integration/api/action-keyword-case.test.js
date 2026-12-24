'use strict';

const assert = require('proclaim');
const {mkdtemp, writeFile, rm} = require('fs/promises');
const os = require('os');
const path = require('path');
const {pathToFileURL} = require('url');
const pa11y = require('../../..');

describe('action keyword case', function() {
	let directory;

	before(async function() {
		directory = await mkdtemp(path.join(os.tmpdir(), 'pa11y-action-case-'));
	});

	after(async function() {
		await rm(directory, {
			recursive: true,
			force: true
		});
	});

	[
		['check', true],
		['CHECK', true],
		['ChEcK', true],
		['uncheck', false],
		['UNCHECK', false],
		['UnChEcK', false]
	].forEach(([keyword, checked]) => {
		it(`executes ${keyword} on the intended checkbox`, async function() {
			const file = path.join(directory, 'action.html');
			await writeFile(file, [
				'<!doctype html><html lang="en"><head><meta charset="utf-8">',
				'<title>Initial state</title></head><body><main><h1>Checkbox action</h1>',
				'<label for="MarketingChoice">Marketing choice</label>',
				`<input type="checkbox" id="MarketingChoice" ${checked ? '' : 'checked'}>`,
				'<script>',
				'document.querySelector("#MarketingChoice").addEventListener("change", event => {',
				'  document.title = event.target.checked ? "Checked" : "Unchecked";',
				'});',
				'</script></main></body></html>'
			].join(''));

			const results = await pa11y(pathToFileURL(file).href, {
				actions: [`${keyword} FIELD #MarketingChoice`]
			});

			assert.strictEqual(results.documentTitle, checked ? 'Checked' : 'Unchecked');
		});
	});
});
