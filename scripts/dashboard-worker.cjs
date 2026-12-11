'use strict';
// Versioned transport in the private Site checkout; Codex and its login stay local.
require('../owner-workspace/mac/dashboard-worker.cjs').main().catch(()=>{process.stderr.write('The dashboard worker could not start. Check its local health file.\n');process.exitCode=1});
