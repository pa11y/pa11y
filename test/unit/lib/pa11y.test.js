'use strict';

const assert = require('proclaim');
const quibble = require('quibble');
const path = require('path');
const sinon = require('sinon');

describe('lib/pa11y', function() {
	let extend;
	let fs;
	let htmlCodeSnifferPath;
	let pa11y;
	let pa11yResults;
	let pa11yRunnerPath;
	let pkg;
	let puppeteer;
	let runAction;
	let semver;

	beforeEach(function() {

		pa11yResults = {
			mockResults: true
		};
		global.window = {
			__pa11y: {
				run: sinon.stub().returns(pa11yResults)
			}
		};

		runAction = require('../mocks/action.mock');
		quibble('../../../lib/action', runAction);

		const realExtend = require('node.extend');
		extend = sinon.spy(realExtend);
		quibble('node.extend', extend);

		pkg = require('../../../package.json');

		htmlCodeSnifferPath = path.join(__dirname, '..', '..', '..', 'node_modules', '@pa11y', 'html_codesniffer', 'build', 'HTMLCS.js');
		pa11yRunnerPath = path.join(__dirname, '..', '..', '..', 'lib', 'runner.js');

		fs = require('../mocks/fs.mock');
		quibble('fs', fs);

		fs.readFileSync.withArgs(htmlCodeSnifferPath).returns('mock-html-codesniffer-js');
		fs.readFileSync.withArgs(pa11yRunnerPath).returns('mock-pa11y-runner-js');

		pkg = require('../../../package.json');

		puppeteer = require('../mocks/puppeteer.mock');
		quibble('puppeteer', puppeteer);

		puppeteer.mockPage.evaluate.resolves(pa11yResults);

		semver = require('../mocks/semver.mock');
		quibble('semver', semver);
		semver.satisfies.returns(true);

		pa11y = require('../../../lib/pa11y');
	});

	afterEach(function() {
		delete global.window;
	});

	it('is a function', function() {
		assert.isFunction(pa11y);
	});

	describe('pa11y(url)', function() {
		let resolvedValue;

		beforeEach(async function() {
			resolvedValue = await pa11y('https://mock-url/');
		});

		it('defaults an empty options object with `pa11y.defaults`', function() {
			assert.calledOnce(extend);
			assert.isObject(extend.firstCall.args[0]);
			assert.strictEqual(extend.firstCall.args[1], pa11y.defaults);
			assert.deepEqual(extend.firstCall.args[2], {});
		});

		it('launches puppeteer with `options.chromeLaunchConfig`', function() {
			assert.calledOnce(puppeteer.launch);
			assert.calledWithExactly(puppeteer.launch, pa11y.defaults.chromeLaunchConfig);
		});

		it('creates a new page', function() {
			assert.calledOnce(puppeteer.mockBrowser.newPage);
			assert.calledWithExactly(puppeteer.mockBrowser.newPage);
		});

		it('set the user agent', function() {
			assert.calledOnce(puppeteer.mockPage.setUserAgent);
			assert.calledWithExactly(puppeteer.mockPage.setUserAgent, pa11y.defaults.userAgent);
		});

		it('adds a console handler to the page', function() {
			assert.called(puppeteer.mockPage.on);
			assert.calledWith(puppeteer.mockPage.on, 'console');
			assert.isFunction(puppeteer.mockPage.on.withArgs('console').firstCall.args[1]);
		});

		it('navigates to `url`', function() {
			assert.calledOnce(puppeteer.mockPage.goto);
			assert.calledWith(puppeteer.mockPage.goto, 'https://mock-url/', {
				waitUntil: 'networkidle2',
				timeout: pa11y.defaults.timeout
			});
		});

		it('sets the viewport', function() {
			assert.calledOnce(puppeteer.mockPage.setViewport);
			assert.calledWith(puppeteer.mockPage.setViewport, pa11y.defaults.viewport);
		});

		it('loads the HTML CodeSniffer JavaScript', function() {
			assert.called(fs.readFileSync);
			assert.calledWith(fs.readFileSync, htmlCodeSnifferPath, 'utf-8');
		});

		it('loads the Pa11y runner JavaScript', function() {
			assert.called(fs.readFileSync);
			assert.calledWith(fs.readFileSync, path.join(__dirname, '..', '..', '..', 'lib', 'runner.js'), 'utf-8');
		});

		it('evaluates the HTML CodeSniffer vendor and runner JavaScript', function() {
			assert.called(puppeteer.mockPage.evaluate);
			assert.match(puppeteer.mockPage.evaluate.secondCall.args[0], /^\s*;\s*mock-html-codesniffer-js\s*;/);
			assert.match(puppeteer.mockPage.evaluate.secondCall.args[0], /;\s*window\.__pa11y\.runners\["htmlcs"\] = async options\s*=>.*/);
		});

		it('evaluates the the Pa11y runner JavaScript', function() {
			assert.called(puppeteer.mockPage.evaluate);
			assert.calledWith(puppeteer.mockPage.evaluate, 'mock-pa11y-runner-js');
		});

		it('evaluates some JavaScript in the context of the page', function() {
			assert.called(puppeteer.mockPage.evaluate);
			assert.isFunction(puppeteer.mockPage.evaluate.thirdCall.args[0]);
			assert.deepEqual(puppeteer.mockPage.evaluate.thirdCall.args[1], {
				hideElements: pa11y.defaults.hideElements,
				ignore: [
					'notice',
					'warning'
				],
				levelCapWhenNeedsReview: 'error',
				pa11yVersion: pkg.version,
				rootElement: pa11y.defaults.rootElement,
				rules: pa11y.defaults.rules,
				runners: [
					'htmlcs'
				],
				standard: pa11y.defaults.standard,
				wait: pa11y.defaults.wait
			});
		});

		describe('evaluated JavaScript', function() {
			let options;
			let returnValue;

			beforeEach(function() {
				options = {
					mockOptions: true
				};
				returnValue = puppeteer.mockPage.evaluate.thirdCall.args[0](options);
			});

			it('calls `__pa11y.run` with the passed in options', function() {
				// eslint-disable-next-line no-underscore-dangle
				assert.calledOnce(global.window.__pa11y.run);
				// eslint-disable-next-line no-underscore-dangle
				assert.calledWithExactly(global.window.__pa11y.run, options);
			});

			it('returns the return value of `__pa11y.run`', function() {
				assert.strictEqual(returnValue, pa11yResults);
			});

		});

		it('closes the browser', function() {
			assert.calledOnce(puppeteer.mockBrowser.close);
			assert.calledWithExactly(puppeteer.mockBrowser.close);
		});

		it('resolves with the Pa11y results', function() {
			assert.strictEqual(resolvedValue, pa11yResults);
		});

		describe('when `url` does not have a scheme', function() {

			beforeEach(async function() {
				puppeteer.mockPage.goto.resetHistory();
				resolvedValue = await pa11y('mock-url');
			});

			it('navigates to `url` with an `http` scheme added', function() {
				assert.calledOnce(puppeteer.mockPage.goto);
				assert.calledWith(puppeteer.mockPage.goto, 'http://mock-url');
			});

		});

		describe('when `url` does not have a scheme and is an absolute path', function() {

			it('navigates to `url` with a `file` scheme added', async function() {
				const absolutePath = path.resolve(process.cwd(), './mock-path');
				puppeteer.mockPage.goto.resetHistory();
				resolvedValue = await pa11y(absolutePath);
				assert.calledOnce(puppeteer.mockPage.goto);
				assert.calledWith(puppeteer.mockPage.goto, `file://${absolutePath}`);
			});

		});

		describe('when `url` does not have a scheme and starts with a period', function() {

			beforeEach(async function() {
				puppeteer.mockPage.goto.resetHistory();
				resolvedValue = await pa11y('./mock-path');
			});

			it('navigates to `url` with an `file` scheme added and a resolved path', function() {
				const resolvedPath = path.resolve(process.cwd(), './mock-path');
				assert.calledOnce(puppeteer.mockPage.goto);
				assert.calledWith(puppeteer.mockPage.goto, `file://${resolvedPath}`);
			});

		});

		describe('when Headless Chrome errors', function() {
			let headlessChromeError;
			let rejectedError;

			beforeEach(async function() {
				headlessChromeError = new Error('headless chrome error');
				puppeteer.mockBrowser.close.resetHistory();
				puppeteer.mockPage.goto.rejects(headlessChromeError);
				try {
					await pa11y('https://mock-url/');
				} catch (error) {
					rejectedError = error;
				}
			});

			it('closes the browser', function() {
				assert.calledOnce(puppeteer.mockBrowser.close);
				assert.calledWithExactly(puppeteer.mockBrowser.close);
			});

			it('rejects with the error', function() {
				assert.strictEqual(rejectedError, headlessChromeError);
			});

		});

	});

	describe('pa11y(options)', function() {
		let options;

		beforeEach(function() {
			options = {
				mockOptions: true,
				timeout: 40000,
				url: 'https://mock-url/',
				log: {
					debug: sinon.stub(),
					error: sinon.stub(),
					info: sinon.stub()
				}
			};
		});

		describe('with basic options', function() {
			beforeEach(async function() {
				await pa11y(options);
			});

			it('defaults the options object with `pa11y.defaults`', function() {
				assert.calledOnce(extend);
				assert.isObject(extend.firstCall.args[0]);
				assert.strictEqual(extend.firstCall.args[1], pa11y.defaults);
				assert.deepEqual(extend.firstCall.args[2], options);
			});

			it('navigates to `options.url`', function() {
				assert.calledOnce(puppeteer.mockPage.goto);
				assert.calledWith(puppeteer.mockPage.goto, 'https://mock-url/', {
					waitUntil: 'networkidle2',
					timeout: options.timeout
				});
			});

			describe('console handler', function() {
				let mockMessage;

				beforeEach(function() {
					mockMessage = {
						text: sinon.stub().returns('mock-message')
					};
					puppeteer.mockPage.on.withArgs('console').firstCall.args[1](mockMessage);
				});

				it('logs the console message text with `options.log.debug`', function() {
					assert.calledWithExactly(options.log.debug, 'Browser Console: mock-message');
				});

			});
		});

		describe('when `options.standard` is invalid', function() {
			let rejectedError;

			beforeEach(async function() {
				options.standard = 'not-a-standard';
				try {
					await pa11y(options);
				} catch (error) {
					rejectedError = error;
				}
			});

			it('rejects with a descriptive error', function() {
				assert.instanceOf(rejectedError, Error);
				assert.strictEqual(rejectedError.message, 'Standard must be one of WCAG2A, WCAG2AA, WCAG2AAA');
			});

		});

		describe('when `options.ignore` has items with uppercase letters', function() {

			beforeEach(async function() {
				extend.resetHistory();
				options.ignore = [
					'MOCK-IGNORE'
				];
				await pa11y(options);
			});

			it('lowercases them', function() {
				assert.include(extend.firstCall.args[0].ignore, 'mock-ignore');
			});

		});

		describe('when `options.includeNotices` is `false`', function() {

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				options.ignore = [];
				options.includeNotices = false;
				await pa11y(options);
			});

			it('automatically ignores notices', function() {
				assert.deepEqual(puppeteer.mockPage.evaluate.thirdCall.args[1].ignore, [
					'notice',
					'warning'
				]);
			});

		});

		describe('when `options.includeNotices` is `true`', function() {

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				options.ignore = [];
				options.includeNotices = true;
				await pa11y(options);
			});

			it('does not automatically ignore notices', function() {
				assert.deepEqual(puppeteer.mockPage.evaluate.thirdCall.args[1].ignore, [
					'warning'
				]);
			});

		});

		describe('when `options.includeWarnings` is `false`', function() {

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				options.ignore = [];
				options.includeWarnings = false;
				await pa11y(options);
			});

			it('automatically ignores warnings', function() {
				assert.deepEqual(puppeteer.mockPage.evaluate.thirdCall.args[1].ignore, [
					'notice',
					'warning'
				]);
			});

		});

		describe('when `options.includeWarnings` is `true`', function() {

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				options.ignore = [];
				options.includeWarnings = true;
				await pa11y(options);
			});

			it('does not automatically ignore warnings', function() {
				assert.deepEqual(puppeteer.mockPage.evaluate.thirdCall.args[1].ignore, [
					'notice'
				]);
			});

		});

		describe('when `options.postData` is set', function() {

			beforeEach(async function() {
				puppeteer.mockPage.on.resetHistory();
				options.method = 'POST';
				options.postData = 'mock-post-data';
				await pa11y(options);
			});

			it('enables request interception', function() {
				assert.calledOnce(puppeteer.mockPage.setRequestInterception);
				assert.calledWithExactly(puppeteer.mockPage.setRequestInterception, true);
			});

			it('adds a request handler to the page', function() {
				assert.called(puppeteer.mockPage.on);
				assert.calledWith(puppeteer.mockPage.on, 'request');
				assert.isFunction(puppeteer.mockPage.on.withArgs('request').firstCall.args[1]);
			});

			describe('request handler', function() {
				let mockInterceptedRequest;

				beforeEach(function() {
					mockInterceptedRequest = {
						continue: sinon.stub()
					};
					puppeteer.mockPage.on.withArgs('request').firstCall.args[1](mockInterceptedRequest);
				});

				it('calls `interceptedRequest.continue` with the postData option', function() {
					assert.calledOnce(mockInterceptedRequest.continue);
					assert.calledWith(mockInterceptedRequest.continue, {
						method: options.method,
						postData: options.postData,
						headers: {}
					});
				});

				describe('when triggered again', function() {
					beforeEach(function() {
						puppeteer.mockPage.on.withArgs('request').firstCall.args[1](mockInterceptedRequest);
					});

					it('calls `interceptedRequest.continue` with an empty object', function() {
						assert.calledTwice(mockInterceptedRequest.continue);
						assert.calledWith(mockInterceptedRequest.continue, {
							method: options.method,
							postData: options.postData,
							headers: {}
						});
						assert.calledWith(mockInterceptedRequest.continue, {});
					});
				});
			});

		});

		describe('when `options.screenCapture` is set', function() {

			beforeEach(async function() {
				extend.resetHistory();
				options.screenCapture = 'mock.png';
				await pa11y(options);
			});

			it('generates a screenshot', function() {
				assert.called(puppeteer.mockPage.screenshot);
				assert.calledWith(puppeteer.mockPage.screenshot, {
					path: options.screenCapture,
					fullPage: true
				});
			});

			describe('when screenshot generation fails', function() {
				let rejectedError;

				beforeEach(async function() {
					puppeteer.mockPage.screenshot.rejects(new Error('screenshot failed'));
					try {
						await pa11y(options);
					} catch (error) {
						rejectedError = error;
					}
				});

				it('does not reject', function() {
					assert.isUndefined(rejectedError);
				});

			});

		});

		describe('when `options.headers` has properties', function() {

			beforeEach(async function() {
				puppeteer.mockPage.on.resetHistory();
				options.headers = {
					foo: 'bar',
					bar: 'baz',
					'Foo-Bar-Baz': 'qux'
				};
				await pa11y(options);
			});

			describe('request handler', function() {
				let mockInterceptedRequest;

				beforeEach(function() {
					mockInterceptedRequest = {
						continue: sinon.stub()
					};
					puppeteer.mockPage.on.withArgs('request').firstCall.args[1](mockInterceptedRequest);
				});

				it('calls `interceptedRequest.continue` with the headers option all lower-cased', function() {
					assert.calledOnce(mockInterceptedRequest.continue);
					assert.calledWith(mockInterceptedRequest.continue, {
						method: pa11y.defaults.method,
						headers: {
							foo: 'bar',
							bar: 'baz',
							'foo-bar-baz': 'qux'
						}
					});
				});

			});

		});

		describe('when `options.userAgent` is `false`', function() {

			beforeEach(async function() {
				puppeteer.mockPage.setUserAgent.resetHistory();
				options.userAgent = false;
				await pa11y(options);
			});

			it('automatically ignores warnings', function() {
				assert.notCalled(puppeteer.mockPage.setUserAgent);
			});

		});

		describe('when `options.actions` is set', function() {

			beforeEach(async function() {
				extend.resetHistory();
				options.actions = [
					'mock-action-1',
					'mock-action-2'
				];
				await pa11y(options);
			});

			it('calls runAction with each action', function() {
				assert.calledTwice(runAction);
				assert.calledWith(runAction, puppeteer.mockBrowser, puppeteer.mockPage, extend.firstCall.returnValue, 'mock-action-1');
				assert.calledWith(runAction, puppeteer.mockBrowser, puppeteer.mockPage, extend.firstCall.returnValue, 'mock-action-2');
			});

			describe('when an action rejects', function() {
				let actionError;
				let rejectedError;

				beforeEach(async function() {
					actionError = new Error('action error');
					runAction.rejects(actionError);
					try {
						await pa11y(options);
					} catch (error) {
						rejectedError = error;
					}
				});

				it('rejects with the action error', function() {
					assert.strictEqual(rejectedError, actionError);
				});

			});

		});

		describe('when `options.browser` is set', function() {

			beforeEach(async function() {
				extend.resetHistory();
				puppeteer.launch.resetHistory();
				puppeteer.mockBrowser.newPage.resetHistory();
				puppeteer.mockBrowser.close.resetHistory();
				puppeteer.mockPage.close.resetHistory();
				options.browser = {
					close: sinon.stub(),
					newPage: sinon.stub().resolves(puppeteer.mockPage)
				};
				await pa11y(options);
			});

			it('does not launch puppeteer', function() {
				assert.notCalled(puppeteer.launch);
			});

			it('creates a new page using the passed in browser', function() {
				assert.calledOnce(options.browser.newPage);
				assert.calledWithExactly(options.browser.newPage);
			});

			it('does not close the browser', function() {
				assert.notCalled(options.browser.close);
			});

			it('closes the page', function() {
				assert.calledOnce(puppeteer.mockPage.close);
			});

			describe('and an error occurs', function() {
				let headlessChromeError;

				beforeEach(async function() {
					headlessChromeError = new Error('headless chrome error');
					puppeteer.mockPage.goto.rejects(headlessChromeError);
					try {
						await pa11y(options);
					} catch {
					}
				});

				it('does not close the browser', function() {
					assert.notCalled(options.browser.close);
				});

			});

		});

		describe('when `options.browser` and `options.page` is set', function() {

			beforeEach(async function() {
				extend.resetHistory();
				puppeteer.launch.resetHistory();
				puppeteer.mockBrowser.newPage.resetHistory();
				puppeteer.mockBrowser.close.resetHistory();
				puppeteer.mockPage.close.resetHistory();
				options.browser = puppeteer.mockBrowser;
				options.page = puppeteer.mockPage;

				await pa11y(options);
			});

			it('does not launch puppeteer', function() {
				assert.notCalled(puppeteer.launch);
			});

			it('does not open the page', function() {
				assert.notCalled(options.browser.newPage);
			});

			it('does not close the browser', function() {
				assert.notCalled(options.browser.close);
			});

			it('does not close the page', function() {
				assert.notCalled(options.page.close);
			});

			describe('and an error occurs', function() {
				let headlessChromeError;

				beforeEach(async function() {
					headlessChromeError = new Error('headless chrome error');
					puppeteer.mockPage.goto.rejects(headlessChromeError);
					try {
						await pa11y(options);
					} catch {
					}
				});

				it('does not close the browser', function() {
					assert.notCalled(options.browser.close);
				});

				it('does not close the page', function() {
					assert.notCalled(options.page.close);
				});

			});

		});

		describe('when `options.page` and `options.ignoreUrl` are set', function() {

			beforeEach(async function() {
				extend.resetHistory();
				puppeteer.launch.resetHistory();
				puppeteer.mockBrowser.newPage.resetHistory();
				puppeteer.mockBrowser.close.resetHistory();
				puppeteer.mockPage.close.resetHistory();
				puppeteer.mockPage.goto.resetHistory();
				options.browser = puppeteer.mockBrowser;
				options.page = puppeteer.mockPage;
				options.ignoreUrl = true;

				await pa11y(options);
			});

			it('does not call page.goto', function() {
				assert.notCalled(options.page.goto);
			});
		});

		describe('when `options.page` is set without `options.browser`', function() {
			let rejectedError;

			beforeEach(async function() {
				options.page = puppeteer.mockPage;
				try {
					await pa11y(options);
				} catch (error) {
					rejectedError = error;
				}
			});

			it('rejects with a descriptive error', function() {
				assert.instanceOf(rejectedError, Error);
				assert.strictEqual(rejectedError.message, 'The page option must only be set alongside the browser option');
			});

		});

		describe('when `options.ignoreUrl` is set without `options.page`', function() {
			let rejectedError;

			beforeEach(async function() {
				options.page = undefined;
				options.ignoreUrl = true;
				try {
					await pa11y(options);
				} catch (error) {
					rejectedError = error;
				}
			});

			it('rejects with a descriptive error', function() {
				assert.instanceOf(rejectedError, Error);
				assert.strictEqual(rejectedError.message, 'The ignoreUrl option must only be set alongside the page option');
			});

		});

		describe('when `options.runners` is set with multiple runners', function() {
			let mockRunnerNodeModule1;
			let mockRunnerNodeModule2;

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				fs.readFileSync.resetHistory();

				mockRunnerNodeModule1 = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-runner-node-module-1/vendor.js'
					],
					// eslint-disable-next-line no-inline-comments
					run: /* istanbul ignore next */ () => 'mock-runner-node-module-1-run'
				};
				quibble('node-module-1', mockRunnerNodeModule1);

				mockRunnerNodeModule2 = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-runner-node-module-2/vendor.js'
					],
					// eslint-disable-next-line no-inline-comments
					run: /* istanbul ignore next */ () => 'mock-runner-node-module-2-run'
				};
				quibble('node-module-2', mockRunnerNodeModule2);

				fs.readFileSync.withArgs('/mock-runner-node-module-1/vendor.js').returns('mock-runner-node-module-1-js');
				fs.readFileSync.withArgs('/mock-runner-node-module-2/vendor.js').returns('mock-runner-node-module-2-js');

				options.runners = [
					'node-module-1',
					'node-module-2'
				];

				await pa11y(options);
			});

			it('loads all the runner scripts from the `script` paths', function() {
				assert.calledWith(fs.readFileSync, '/mock-runner-node-module-1/vendor.js');
				assert.calledWith(fs.readFileSync, '/mock-runner-node-module-2/vendor.js');
			});

			it('evaluates all vendor script and runner JavaScript', function() {
				assert.called(puppeteer.mockPage.evaluate);

				const evaluateCall1 = puppeteer.mockPage.evaluate.getCall(1).args[0];
				// Includes runner script, registers runner, and includes runner run function
				assert.include(evaluateCall1, 'mock-runner-node-module-1-js');
				assert.include(evaluateCall1, 'window.__pa11y.runners["node-module-1"]');
				assert.include(evaluateCall1, '() => \'mock-runner-node-module-1-run\'');

				const evaluateCall2 = puppeteer.mockPage.evaluate.getCall(2).args[0];
				// Includes runner script, registers runner, and includes runner run function
				assert.include(evaluateCall2, 'mock-runner-node-module-2-js');
				assert.include(evaluateCall2, 'window.__pa11y.runners["node-module-2"]');
				assert.include(evaluateCall2, '() => \'mock-runner-node-module-2-run\'');
			});

			it('verifies that the runner supports the current version of Pa11y', function() {
				assert.calledTwice(semver.satisfies);
				assert.calledWithExactly(semver.satisfies, pkg.version, 'mock-support-string');
			});
		});

		describe('when `options.runners` is set and one of the runners does not support the current version of Pa11y', function() {
			let mockRunnerNodeModule;
			let rejectedError;

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				fs.readFileSync.resetHistory();

				mockRunnerNodeModule = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-runner-node-module/vendor.js'
					],
					run: () => 'mock-runner-node-module'
				};
				quibble('node-module', mockRunnerNodeModule);

				semver.satisfies.returns(false);

				options.runners = [
					'node-module'
				];

				try {
					await pa11y(options);
				} catch (error) {
					rejectedError = error;
				}
			});

			it('rejects with a descriptive error', function() {
				assert.instanceOf(rejectedError, Error);
				assert.strictEqual(rejectedError.message, [
					`The installed "node-module" runner does not support Pa11y ${pkg.version}`,
					'Please update your version of Pa11y or the runner',
					'Runner Support: mock-support-string',
					`Pa11y Version:    ${pkg.version}`
				].join('\n'));
			});

		});

		describe('when `options.runners` is set with a runner name (pa11y-runner-<name> format)', function() {
			let mockRunnerModule;

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				fs.readFileSync.resetHistory();

				mockRunnerModule = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-pa11y-runner/vendor.js'
					],
					// eslint-disable-next-line no-inline-comments
					run: /* istanbul ignore next */ () => 'mock-pa11y-runner-run'
				};
				// Quibble the prefixed module name
				quibble('pa11y-runner-custom', mockRunnerModule);

				fs.readFileSync.withArgs('/mock-pa11y-runner/vendor.js').returns('mock-pa11y-runner-js');

				options.runners = ['custom'];

				await pa11y(options);
			});

			it('loads the runner script from the `script` path', function() {
				assert.calledWith(fs.readFileSync, '/mock-pa11y-runner/vendor.js');
			});

			it('evaluates the vendor script and runner JavaScript', function() {
				const evaluateScript = puppeteer.mockPage.evaluate.getCall(1).args[0];
				assert.called(puppeteer.mockPage.evaluate);
				// Includes runner script, registers runner, and includes runner run function
				assert.include(evaluateScript, 'mock-pa11y-runner-js');
				assert.include(evaluateScript, 'window.__pa11y.runners["custom"]');
				assert.include(evaluateScript, '() => \'mock-pa11y-runner-run\'');
			});

			it('verifies that the runner supports the current version of Pa11y', function() {
				assert.calledOnce(semver.satisfies);
				assert.calledWithExactly(semver.satisfies, pkg.version, 'mock-support-string');
			});
		});

		describe('when `options.runners` is set with a full module name', function() {
			let mockRunnerModule;

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				fs.readFileSync.resetHistory();

				mockRunnerModule = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-full-module-runner/vendor.js'
					],
					// eslint-disable-next-line no-inline-comments
					run: /* istanbul ignore next */ () => 'mock-full-module-runner-run'
				};
				quibble('runner-fullname', mockRunnerModule);

				fs.readFileSync.withArgs('/mock-full-module-runner/vendor.js').returns('mock-full-module-runner-js');

				options.runners = ['runner-fullname'];

				await pa11y(options);
			});

			it('loads the runner script from the `script` path', function() {
				assert.calledWith(fs.readFileSync, '/mock-full-module-runner/vendor.js');
			});

			it('evaluates the vendor script and runner JavaScript', function() {
				const evaluateScript = puppeteer.mockPage.evaluate.getCall(1).args[0];
				assert.called(puppeteer.mockPage.evaluate);
				// Includes runner script, registers runner, and includes runner run function
				assert.include(evaluateScript, 'mock-full-module-runner-js');
				assert.include(evaluateScript, 'window.__pa11y.runners["runner-fullname"]');
				assert.include(evaluateScript, '() => \'mock-full-module-runner-run\'');
			});

			it('verifies that the runner supports the current version of Pa11y', function() {
				assert.calledOnce(semver.satisfies);
				assert.calledWithExactly(semver.satisfies, pkg.version, 'mock-support-string');
			});
		});

		describe('when `options.runners` is set with a relative path to cwd', function() {
			let mockRunnerModule;
			let relativePath;

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				fs.readFileSync.resetHistory();

				relativePath = path.join('.', 'foo', 'custom-runner.js');

				mockRunnerModule = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-relative-file-runner/vendor.js'
					],
					// eslint-disable-next-line no-inline-comments
					run: /* istanbul ignore next */ () => 'mock-relative-file-runner-run'
				};
				quibble(path.join(process.cwd(), relativePath), mockRunnerModule);

				fs.readFileSync.withArgs('/mock-relative-file-runner/vendor.js').returns('mock-relative-file-runner-js');

				options.runners = [relativePath];

				await pa11y(options);
			});

			it('loads the runner script from the `script` path', function() {
				assert.calledWith(fs.readFileSync, '/mock-relative-file-runner/vendor.js');
			});

			it('evaluates the vendor script and runner JavaScript', function() {
				const evaluateScript = puppeteer.mockPage.evaluate.getCall(1).args[0];
				assert.called(puppeteer.mockPage.evaluate);
				// Includes runner script, registers runner, and includes runner run function
				assert.include(evaluateScript, 'mock-relative-file-runner-js');
				assert.include(evaluateScript, `window.__pa11y.runners[${JSON.stringify(relativePath)}]`);
				assert.include(evaluateScript, '() => \'mock-relative-file-runner-run\'');
			});

			it('verifies that the runner supports the current version of Pa11y', function() {
				assert.calledOnce(semver.satisfies);
				assert.calledWithExactly(semver.satisfies, pkg.version, 'mock-support-string');
			});
		});

		describe('when local runners are cached across working directories', function() {
			let workingDirectory;
			let firstDirectory;
			let secondDirectory;
			let missingDirectory;

			beforeEach(function() {
				const originalDirectory = process.cwd();
				firstDirectory = path.join(originalDirectory, 'mock-project-a');
				secondDirectory = path.join(originalDirectory, 'mock-project-b');
				missingDirectory = path.join(originalDirectory, 'mock-project-missing');
				workingDirectory = sinon.stub(process, 'cwd').returns(firstDirectory);

				quibble(path.join(firstDirectory, 'cwd-runner.js'), {
					supports: 'mock-support-string',
					scripts: ['/mock-cwd-runner-a/vendor.js'],
					run: () => 'mock-cwd-runner-a'
				});
				quibble(path.join(secondDirectory, 'cwd-runner.js'), {
					supports: 'mock-support-string',
					scripts: ['/mock-cwd-runner-b/vendor.js'],
					run: () => 'mock-cwd-runner-b'
				});
				fs.readFileSync.withArgs('/mock-cwd-runner-a/vendor.js').returns('project-a-script');
				fs.readFileSync.withArgs('/mock-cwd-runner-b/vendor.js').returns('project-b-script');
				fs.readFileSync.resetHistory();
			});

			afterEach(function() {
				workingDirectory.restore();
			});

			async function runFrom(directory, runner = './cwd-runner.js') {
				workingDirectory.returns(directory);
				puppeteer.mockPage.evaluate.resetHistory();
				await pa11y({
					...options,
					runners: [runner]
				});
				return puppeteer.mockPage.evaluate.secondCall.args[0];
			}

			it('loads the runner from each current directory and reuses it when returning', async function() {
				const first = await runFrom(firstDirectory);
				const second = await runFrom(secondDirectory);
				const returned = await runFrom(firstDirectory);

				assert.include(first, 'project-a-script');
				assert.include(second, 'project-b-script');
				assert.include(returned, 'project-a-script');
				assert.calledOnce(fs.readFileSync.withArgs('/mock-cwd-runner-a/vendor.js'));
				assert.calledOnce(fs.readFileSync.withArgs('/mock-cwd-runner-b/vendor.js'));
			});

			it('reuses built-in runner bundles when the current directory changes', async function() {
				const axeScript = `${path.dirname(require.resolve('axe-core'))}/axe.min.js`;
				const builtins = [
					['htmlcs', htmlCodeSnifferPath],
					['axe', axeScript]
				];

				for (const [runner, script] of builtins) {
					fs.readFileSync.withArgs(script).returns(`mock-${runner}-vendor`);
					const first = await runFrom(firstDirectory, runner);
					const second = await runFrom(secondDirectory, runner);
					const returned = await runFrom(firstDirectory, runner);

					assert.include(first, `mock-${runner}-vendor`);
					assert.strictEqual(second, first);
					assert.strictEqual(returned, first);
					assert.calledOnce(fs.readFileSync.withArgs(script));
				}
			});

			it('reuses a runner bundle for repeated calls from the same directory', async function() {
				const first = await runFrom(firstDirectory);
				const repeated = await runFrom(firstDirectory);

				assert.strictEqual(repeated, first);
				assert.calledOnce(fs.readFileSync.withArgs('/mock-cwd-runner-a/vendor.js'));
			});

			it('rejects a missing local runner instead of using another directory cache', async function() {
				await runFrom(firstDirectory);
				let rejectedError;
				try {
					await runFrom(missingDirectory);
				} catch (error) {
					rejectedError = error;
				}

				assert.instanceOf(rejectedError, Error);
				assert.strictEqual(rejectedError.message, 'Runner "./cwd-runner.js" could not be found');
			});

			it('preserves the registration label when the same file has different aliases', async function() {
				const absolutePath = path.join(firstDirectory, 'cwd-runner.js');
				const relative = await runFrom(firstDirectory);
				const absolute = await runFrom(firstDirectory, absolutePath);

				assert.include(relative, 'window.__pa11y.runners["./cwd-runner.js"]');
				assert.include(absolute, JSON.stringify(absolutePath));
			});
		});

		describe('when `options.runners` is set with an absolute path', function() {
			let mockRunnerFileModule;
			let runnerFilePath;

			beforeEach(async function() {
				puppeteer.mockPage.evaluate.resetHistory();
				fs.readFileSync.resetHistory();

				runnerFilePath = path.join(__dirname, '..', '..', '..', 'lib', 'runners', 'mock-runner.js');

				mockRunnerFileModule = {
					supports: 'mock-support-string',
					scripts: [
						'/mock-absolute-file-runner/vendor.js'
					],
					// eslint-disable-next-line no-inline-comments
					run: /* istanbul ignore next */ () => 'mock-absolute-file-runner-run'
				};
				quibble(runnerFilePath, mockRunnerFileModule);

				fs.readFileSync.withArgs('/mock-absolute-file-runner/vendor.js').returns('mock-absolute-file-runner-js');

				options.runners = [
					runnerFilePath
				];

				await pa11y(options);
			});

			it('loads the runner script from the `script` path', function() {
				assert.calledWith(fs.readFileSync, '/mock-absolute-file-runner/vendor.js');
			});

			it('evaluates the vendor script and runner JavaScript', function() {
				const evaluateScript = puppeteer.mockPage.evaluate.getCall(1).args[0];
				assert.called(puppeteer.mockPage.evaluate);
				// Includes runner script, registers runner, and includes runner run function
				assert.include(evaluateScript, 'mock-absolute-file-runner-js');
				assert.include(evaluateScript, `window.__pa11y.runners[${JSON.stringify(runnerFilePath)}]`);
				assert.include(evaluateScript, '() => \'mock-absolute-file-runner-run\'');
			});

			it('verifies that the runner supports the current version of Pa11y', function() {
				assert.calledOnce(semver.satisfies);
				assert.calledWithExactly(semver.satisfies, pkg.version, 'mock-support-string');
			});
		});

		describe('when `options.runners` is set with a non-existent runner', function() {
			let rejectedError;

			beforeEach(async function() {
				options.runners = [
					'non-existent-runner-that-does-not-exist'
				];

				try {
					await pa11y(options);
				} catch (error) {
					rejectedError = error;
				}
			});

			it('rejects with a descriptive error', function() {
				assert.instanceOf(rejectedError, Error);
				assert.strictEqual(rejectedError.message, 'Runner "non-existent-runner-that-does-not-exist" could not be found');
			});
		});

	});

	describe('pa11y(url, options)', function() {
		let options;

		beforeEach(async function() {
			options = {
				mockOptions: true
			};
			await pa11y('https://mock-url/', options);
		});

		it('defaults the options object with `pa11y.defaults`', function() {
			assert.calledOnce(extend);
			assert.isObject(extend.firstCall.args[0]);
			assert.strictEqual(extend.firstCall.args[1], pa11y.defaults);
			assert.deepEqual(extend.firstCall.args[2], options);
		});

		it('navigates to `url`', function() {
			assert.calledOnce(puppeteer.mockPage.goto);
			assert.calledWith(puppeteer.mockPage.goto, 'https://mock-url/', {
				waitUntil: 'networkidle2',
				timeout: pa11y.defaults.timeout
			});
		});

	});

	describe('pa11y(url, callback)', function() {
		let callbackError;
		let callbackResults;

		beforeEach(function(done) {
			pa11y('https://mock-url/', (error, results) => {
				callbackError = error;
				callbackResults = results;
				done();
			});
		});

		it('calls back with the Pa11y results', function() {
			assert.strictEqual(callbackResults, pa11yResults);
		});

		describe('when something errors', function() {
			let headlessChromeError;

			beforeEach(function(done) {
				headlessChromeError = new Error('headless chrome error');
				puppeteer.mockBrowser.close.resetHistory();
				puppeteer.mockPage.goto.rejects(headlessChromeError);
				pa11y('https://mock-url/', (error, results) => {
					callbackError = error;
					callbackResults = results;
					done();
				});
			});

			it('closes the browser', function() {
				assert.calledOnce(puppeteer.mockBrowser.close);
				assert.calledWithExactly(puppeteer.mockBrowser.close);
			});

			it('calls back with the error', function() {
				assert.strictEqual(callbackError, headlessChromeError);
			});

		});

	});

	it('has an `isValidAction` method which aliases `action.isValidAction`', function() {
		assert.isFunction(pa11y.isValidAction);
		assert.strictEqual(pa11y.isValidAction, runAction.isValidAction);
	});

	it('has a `defaults` property', function() {
		assert.isObject(pa11y.defaults);
	});

	describe('.defaults', function() {

		it('has an `actions` property', function() {
			assert.deepEqual(pa11y.defaults.actions, []);
		});

		it('has a `browser` property', function() {
			assert.isNull(pa11y.defaults.browser);
		});

		it('has a `chromeLaunchConfig` property', function() {
			assert.deepEqual(pa11y.defaults.chromeLaunchConfig, {
				ignoreHTTPSErrors: true
			});
		});

		it('has a `headers` property', function() {
			assert.deepEqual(pa11y.defaults.headers, {});
		});

		it('has a `hideElements` property', function() {
			assert.isNull(pa11y.defaults.hideElements);
		});

		it('has an `ignore` property', function() {
			assert.deepEqual(pa11y.defaults.ignore, []);
		});

		it('has an `ignoreUrl` property', function() {
			assert.isFalse(pa11y.defaults.ignoreUrl);
		});

		it('has an `includeNotices` property', function() {
			assert.isFalse(pa11y.defaults.includeNotices);
		});

		it('has an `includeWarnings` property', function() {
			assert.isFalse(pa11y.defaults.includeWarnings);
		});

		it('has a `log` property', function() {
			assert.isObject(pa11y.defaults.log);
		});

		it('has a `log.debug` method', function() {
			assert.isFunction(pa11y.defaults.log.debug);
		});

		it('has a `log.error` method', function() {
			assert.isFunction(pa11y.defaults.log.error);
		});

		it('has a `log.info` method', function() {
			assert.isFunction(pa11y.defaults.log.info);
		});

		it('has a `method` property', function() {
			assert.deepEqual(pa11y.defaults.method, 'GET');
		});

		it('has a `postData` property', function() {
			assert.isNull(pa11y.defaults.postData);
		});

		it('has a `rootElement` property', function() {
			assert.isNull(pa11y.defaults.rootElement);
		});

		it('has a `rules` property', function() {
			assert.deepEqual(pa11y.defaults.rules, []);
		});

		it('has a `screenCapture` property', function() {
			assert.isNull(pa11y.defaults.screenCapture);
		});

		it('has a `standard` property', function() {
			assert.strictEqual(pa11y.defaults.standard, 'WCAG2AA');
		});

		it('has a `timeout` property', function() {
			assert.strictEqual(pa11y.defaults.timeout, 60000);
		});

		it('has a `userAgent` property', function() {
			assert.strictEqual(pa11y.defaults.userAgent, `pa11y/${pkg.version}`);
		});

		it('has a `viewport` property', function() {
			assert.deepEqual(pa11y.defaults.viewport, {
				width: 1280,
				height: 1024
			});
		});

		it('has a `wait` property', function() {
			assert.strictEqual(pa11y.defaults.wait, 0);
		});

	});

});
