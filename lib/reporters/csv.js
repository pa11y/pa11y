'use strict';

const report = {};
module.exports = report;

// Pa11y version support
report.supports = '^10.0.0 || ^10.0.0-alpha || ^10.0.0-beta';

// Output formatted results
report.results = results => {
	return ['"type","code","message","context","selector"']
		.concat(results.issues.map(report.row))
		.join('\n');
};

// Internal method used to report an individual CSV row
report.row = issue => {
	const context = issue.context === null ? '' : issue.context;

	return [
		issue.type,
		issue.code,
		issue.message,
		context,
		issue.selector
	].map(value => {
		return typeof value === 'string' ?
			`"${value.replace(/"/g, '""')}"` :
			JSON.stringify(value);
	}).join(',');
};

// Output error messages
report.error = message => {
	return message;
};
