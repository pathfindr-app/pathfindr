/* Catalog previews and campaign artwork must stay on the same revision. */
require('./build-print-assets.cjs').build().catch(error=>{console.error(error);process.exitCode=1;});
