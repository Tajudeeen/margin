import test from 'node:test';
import fc from 'fast-check';
import {properties} from './property-cases.mjs';
// Required in npm test and CI. Missing dependency fails rather than silently skipping.
for(const [name,check] of Object.entries(properties))test('fast-check: '+name,()=>{
 fc.assert(fc.property(fc.array(fc.integer({min:0,max:1000000}),{minLength:12,maxLength:12}),check),{numRuns:500,seed:20261211});
});
