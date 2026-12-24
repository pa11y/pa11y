'use strict';

const assert = require('proclaim');
const pa11y = require('../../..');
const puppeteer = require('puppeteer');

describe('issue selectors with HTML IDs', function() {
	let browser;
	let page;

	before(async function() {
		browser = await puppeteer.launch();
		page = await browser.newPage();
	});

	after(async function() {
		await browser.close();
	});

	[
		['htmlcs', 'WCAG2AA.Principle1.Guideline1_1.1_1_1.H37'],
		['axe', 'image-alt']
	].forEach(([runner, code]) => {
		describe(`with the ${runner} runner`, function() {
			let issues;

			before(async function() {
				const results = await pa11y(`${global.mockWebsiteAddress}/selector-ids`, {
					browser,
					page,
					runners: [runner]
				});
				issues = results.issues.filter(issue => issue.code === code);
			});

			[
				'dot', 'colon', 'digit', 'bracket', 'hash',
				'parent-dot', 'parent-digit',
				'ordinary', 'unicode', 'underscore', 'parent-ordinary', 'no-id'
			].forEach(fixtureCase => {
				it(`selects the original element for ${fixtureCase}`, async function() {
					const matchingIssues = issues.filter(issue =>
						issue.context.includes(`data-case="${fixtureCase}"`)
					);
					assert.lengthEquals(matchingIssues, 1);
					const [issue] = matchingIssues;

					const selectsOriginalElement = await page.evaluate((selector, caseName) => {
						const element = document.querySelector(`[data-case="${caseName}"]`);
						return element !== null && document.querySelector(selector) === element;
					}, issue.selector, fixtureCase);

					assert.isTrue(selectsOriginalElement);

					const unchangedSelectors = {
						ordinary: '#regular-id',
						unicode: '#café',
						underscore: '#_start',
						'parent-ordinary': '#parent > img'
					};
					if (Object.hasOwn(unchangedSelectors, fixtureCase)) {
						assert.strictEqual(issue.selector, unchangedSelectors[fixtureCase]);
					}
				});
			});
		});
	});
});
