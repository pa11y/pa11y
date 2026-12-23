'use strict';

const assert = require('proclaim');
const runPa11yCli = require('../helper/pa11y-cli');

describe('CLI reporter CSV', function() {
	let pa11yResponse;

	describe('when the `--reporter` flag is set to "csv"', function() {

		before(async function() {
			pa11yResponse = await runPa11yCli(`${global.mockWebsiteAddress}/errors`, {
				arguments: [
					'--include-notices',
					'--include-warnings',
					'--reporter', 'csv'
				]
			});
		});

		it('outputs issues in CSV format', function() {
			const output = pa11yResponse.stdout.trim();
			const rows = output.match(/"(?:[^"]|"")*"(?:,"(?:[^"]|"")*"){4}/g) || [];
			assert.strictEqual(rows.join('\n'), output);
			assert.lengthEquals(rows, 29);
			assert.strictEqual(rows[0], '"type","code","message","context","selector"');
			rows.slice(1).forEach(row => {
				assert.match(row, /^"(error|warning|notice)",/i);
			});
		});

	});

	describe('when the `--reporter` config is set to "csv"', function() {

		before(async function() {
			pa11yResponse = await runPa11yCli(`${global.mockWebsiteAddress}/errors`, {
				arguments: [
					'--include-notices',
					'--include-warnings',
					'--config', './mock/config/reporter-csv.json'
				]
			});
		});

		it('outputs issues in CSV format', function() {
			const output = pa11yResponse.stdout.trim();
			const rows = output.match(/"(?:[^"]|"")*"(?:,"(?:[^"]|"")*"){4}/g) || [];
			assert.strictEqual(rows.join('\n'), output);
			assert.lengthEquals(rows, 29);
			assert.strictEqual(rows[0], '"type","code","message","context","selector"');
			rows.slice(1).forEach(row => {
				assert.match(row, /^"(error|warning|notice)",/i);
			});
		});

	});

});
