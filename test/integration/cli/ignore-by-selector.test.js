'use strict';

const assert = require('proclaim');
const runPa11yCli = require('../helper/pa11y-cli');

describe('CLI ignoreBySelector', function() {

	it('ignores only a matching issue code on a matching element', async function() {
		const response = await runPa11yCli(`${global.mockWebsiteAddress}/ignore-by-selector`, {
			arguments: [
				'--runner', 'axe',
				'--config', './mock/config/ignore-by-selector.json',
				'--reporter', 'json'
			]
		});

		assert.isArray(response.json);
		const imageAltIssues = response.json.filter(issue => issue.code === 'image-alt');
		assert.deepEqual(imageAltIssues.map(issue => issue.selector), ['#other-image']);
		assert.isTrue(response.json.some(issue => {
			return issue.code === 'aria-valid-attr' && issue.selector === '#known-image';
		}));
	});

});
