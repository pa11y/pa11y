'use strict';

const assert = require('proclaim');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');
const pa11y = require('../../../lib/pa11y');

describe('API custom runner cache', function() {
	let browser;
	let originalDirectory;
	let temporaryDirectory;
	let firstDirectory;
	let secondDirectory;
	let missingDirectory;
	let runnerFilename;
	let relativeRunner;

	beforeEach(async function() {
		originalDirectory = process.cwd();
		temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'pa11y-runner-cwd-'));
		firstDirectory = path.join(temporaryDirectory, 'first');
		secondDirectory = path.join(temporaryDirectory, 'second');
		missingDirectory = path.join(temporaryDirectory, 'missing');
		runnerFilename = `${path.basename(temporaryDirectory)}.cjs`;
		relativeRunner = `./${runnerFilename}`;
		fs.mkdirSync(missingDirectory);
		createRunner(firstDirectory, 'project-a');
		createRunner(secondDirectory, 'project-b');
		browser = await puppeteer.launch();
	});

	afterEach(async function() {
		process.chdir(originalDirectory);
		try {
			if (browser) {
				await browser.close();
			}
		} finally {
			fs.rmSync(temporaryDirectory, {
				recursive: true,
				force: true
			});
		}
	});

	function createRunner(directory, marker) {
		fs.mkdirSync(directory);
		fs.writeFileSync(path.join(directory, runnerFilename), `
'use strict';
exports.supports = '^10.0.0';
exports.scripts = [];
exports.run = async () => [{
	code: ${JSON.stringify(marker)},
	type: 'error',
	message: ${JSON.stringify(marker)},
	element: document.querySelector('[data-fixture-target]')
}];
`);
	}

	async function runFrom(directory, runner) {
		const page = await browser.newPage();
		const previousDirectory = process.cwd();
		try {
			process.chdir(directory);
			await page.setContent('<!doctype html><html lang="en"><head><title>Runner fixture</title></head><body><main><h1 data-fixture-target>Runner fixture</h1></main></body></html>');
			return await pa11y('https://example.test', {
				browser,
				page,
				ignoreUrl: true,
				runners: [runner]
			});
		} finally {
			process.chdir(previousDirectory);
			await page.close();
		}
	}

	it('uses distinct stable local files after a sequential directory change', async function() {
		assert.notStrictEqual(
			require.resolve(path.join(firstDirectory, runnerFilename)),
			require.resolve(path.join(secondDirectory, runnerFilename))
		);

		const results = [];
		for (const directory of [firstDirectory, firstDirectory, secondDirectory, firstDirectory]) {
			results.push(await runFrom(directory, relativeRunner));
		}

		assert.deepEqual(
			results.map(result => result.issues.map(issue => issue.code)),
			[['project-a'], ['project-a'], ['project-b'], ['project-a']]
		);
		assert.deepEqual(
			results.map(result => result.issues.map(issue => issue.message)),
			[['project-a'], ['project-a'], ['project-b'], ['project-a']]
		);
	});

	it('rejects when the new directory never contained the requested runner', async function() {
		await runFrom(firstDirectory, relativeRunner);
		assert.isFalse(fs.existsSync(path.join(missingDirectory, runnerFilename)));

		let rejectedError;
		try {
			await runFrom(missingDirectory, relativeRunner);
		} catch (error) {
			rejectedError = error;
		}

		assert.instanceOf(rejectedError, Error);
		assert.strictEqual(rejectedError.message, `Runner "${relativeRunner}" could not be found`);
	});

	it('preserves relative, absolute and bare registration labels for one file', async function() {
		const aliases = [
			relativeRunner,
			path.join(firstDirectory, runnerFilename),
			runnerFilename
		];

		for (const runner of aliases) {
			const result = await runFrom(firstDirectory, runner);
			assert.lengthEquals(result.issues, 1);
			assert.strictEqual(result.issues[0].code, 'project-a');
			assert.strictEqual(result.issues[0].runner, runner);
		}
	});
});
