import test from 'node:test';
import {properties} from './property-cases.mjs';
// Always available without registry access. This is not fast-check and does not shrink failures.
const seed=20261211;
for(const [name,check] of Object.entries(properties))test('seeded: '+name,()=>{
 let state=seed;const next=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state%1000001};
 for(let i=0;i<500;i++){const v=i===0?Array(12).fill(0):i===1?Array(12).fill(1000000):Array.from({length:12},next);try{check(v)}catch(e){throw new Error(`seed=${seed}, case=${i}, vector=${JSON.stringify(v)}`,{cause:e})}}
});
