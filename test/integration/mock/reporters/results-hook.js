'use strict';

exports.supports = '*';

exports.error = message => message;

exports.results = results => {
	const mode = process.env.PA11Y_TEST_REPORTER_MODE;

	if (mode === 'throw') {
		throw new Error('Reporter results failed');
	}
	if (mode === 'reject') {
		return Promise.reject(new Error('Reporter results failed'));
	}
	if (mode === 'clear') {
		results.issues = [];
		return 'Report completed after clearing issues';
	}
	if (mode === 'append') {
		results.issues.push({type: 'error'});
		return 'Report completed after adding an issue';
	}

	return Promise.resolve('Report completed');
};
