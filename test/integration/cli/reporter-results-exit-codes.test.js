'use strict';

const assert = require('proclaim');
const runPa11yCli = require('../helper/pa11y-cli');

describe('CLI reporter results exit codes', function() {
	const scenarios = [
		{
			name: 'exits with 1 when reporting throws after finding errors',
			mode: 'throw',
			exitCode: 1
		},
		{
			name: 'exits with 1 when reporting rejects after finding errors',
			mode: 'reject',
			exitCode: 1
		},
		{
			name: 'exits with 1 when reporting throws below the threshold',
			mode: 'throw',
			arguments: ['--threshold', '100'],
			exitCode: 1
		},
		{
			name: 'exits with 1 when reporting rejects with level none',
			mode: 'reject',
			arguments: ['--level', 'none'],
			exitCode: 1
		},
		{
			name: 'exits with 2 after successful asynchronous reporting above the threshold',
			mode: 'success',
			exitCode: 2
		},
		{
			name: 'exits with 0 after successful asynchronous reporting below the threshold',
			mode: 'success',
			arguments: ['--threshold', '100'],
			exitCode: 0
		},
		{
			name: 'retains the scan failure when a reporter removes issues',
			mode: 'clear',
			exitCode: 2,
			output: 'Report completed after clearing issues'
		},
		{
			name: 'retains the scan success when a reporter adds an error',
			mode: 'append',
			page: 'notices',
			exitCode: 0,
			output: 'Report completed after adding an issue'
		}
	];

	for (const scenario of scenarios) {
		it(scenario.name, async function() {
			const response = await runPa11yCli(
				`${global.mockWebsiteAddress}/${scenario.page || 'errors'}`,
				{
					arguments: [
						'--reporter', './mock/reporters/results-hook.js',
						...(scenario.arguments || [])
					],
					environment: {
						PA11Y_TEST_REPORTER_MODE: scenario.mode
					}
				}
			);

			assert.strictEqual(response.exitCode, scenario.exitCode);

			if (scenario.mode === 'throw' || scenario.mode === 'reject') {
				assert.include(response.stderr, 'Error: Reporter results failed');
				assert.notInclude(response.stdout, 'Report completed');
			} else {
				assert.include(response.stdout, scenario.output || 'Report completed');
			}
		});
	}
});
