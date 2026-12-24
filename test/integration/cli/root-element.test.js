'use strict';

const assert = require('proclaim');
const runPa11yCli = require('../helper/pa11y-cli');
const {groupResponses} = require('../helper/pa11y-responses');

// Note: we use the JSON reporter in here to make it easier
// to inspect the output issues. The regular CLI output is
// tested in the reporter tests
describe('CLI root-element', function() {
	let pa11yResponse;

	describe('when the `--root-element` flag is set to an existing element selector', function() {

		before(async function() {
			pa11yResponse = await runPa11yCli(`${global.mockWebsiteAddress}/root-element`, {
				arguments: [
					'--root-element', '#example-root-element',
					'--reporter', 'json'
				]
			});
		});

		it('ignores issues outside of the root element', function() {
			assert.isArray(pa11yResponse.json);
			assert.lengthEquals(pa11yResponse.json, 0);
		});

	});

	describe('when the `--root-element` flag is set to a non-existant element selector', function() {

		before(async function() {
			pa11yResponse = await runPa11yCli(`${global.mockWebsiteAddress}/root-element`, {
				arguments: [
					'--include-notices',
					'--include-warnings',
					'--root-element', '#not-a-real-thing',
					'--reporter', 'json'
				]
			});
		});

		it('defaults back to outputting all issues', function() {
			assert.isArray(pa11yResponse.json);

			const responses = groupResponses(pa11yResponse.json);
			assert.lengthEquals(responses.error, 1);
			assert.lengthEquals(responses.warning, 1);
			assert.lengthEquals(responses.notice, 26);
		});

	});

	describe('with the axe runner', function() {
		const runAxe = rootElement => {
			const args = [
				'--runner', 'axe',
				'--reporter', 'json',
				'--include-notices',
				'--include-warnings'
			];
			if (rootElement !== undefined) {
				args.push('--root-element', rootElement);
			}
			return runPa11yCli(`${global.mockWebsiteAddress}/root-element-axe`, {
				arguments: args
			});
		};

		const imageSelectors = response => response.json
			.filter(issue => issue.code === 'image-alt')
			.map(issue => issue.selector)
			.sort();

		it('tests the full document when no root is specified', async function() {
			const response = await runAxe();

			assert.strictEqual(response.exitCode, 2);
			assert.isArray(response.json);
			assert.deepEqual(imageSelectors(response), ['#inside-image', '#outside-image']);
		});

		it('tests the full document when the root selector does not match', async function() {
			const response = await runAxe('#absent');

			assert.strictEqual(response.exitCode, 2);
			assert.isArray(response.json);
			assert.deepEqual(imageSelectors(response), ['#inside-image', '#outside-image']);
		});

		it('limits issues to an existing root', async function() {
			const response = await runAxe('#inside');

			assert.strictEqual(response.exitCode, 2);
			assert.isArray(response.json);
			assert.deepEqual(imageSelectors(response), ['#inside-image']);
		});

		it('returns a technical error for an invalid root selector', async function() {
			const response = await runAxe('[');

			assert.strictEqual(response.exitCode, 1);
			assert.isNull(response.json);
			assert.match(response.stderr, /not a valid selector/);
		});
	});

});
