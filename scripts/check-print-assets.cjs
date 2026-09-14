'use strict';
try{console.log('Artwork verified:',require('./lib/print-artwork.cjs').check());}catch(e){console.error(e.message);process.exitCode=1;}
