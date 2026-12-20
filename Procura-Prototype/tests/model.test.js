import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequest,addQuote,transition,totals,feeFor,seedState} from '../model.js';
const make=()=>createRequest({title:'Example',category:'Other legal goods',quantity:1,budget:1000,destination:'Mauritius',details:'Test',feeType:'One-time'});
const quote=()=>({supplier:'Demo supplier',price:1000,shipping:80,other:10,fee:70,eta:'1 week',notes:'Test terms'});
test('full procurement lifecycle, costs, and simulated payout',()=>{
 const r=make();transition(r,'source');const q=addQuote(r,quote());assert.equal(totals(r,q).total,1160);transition(r,'approve',{quoteId:q.id});transition(r,'pay');assert.equal(r.payment.state,'Held (simulated)');assert.throws(()=>transition(r,'release'));transition(r,'dispatch',{carrier:'Demo',number:'ABC'});transition(r,'delivered');transition(r,'release');assert.equal(r.status,'Completed');assert.equal(r.payment.state,'Released (simulated)');
});
test('dispute freezes funds then simulated refund',()=>{const r=make();const q=addQuote(r,quote());transition(r,'approve',{quoteId:q.id});transition(r,'pay');transition(r,'dispute',{reason:'Not received'});assert.equal(r.payment.state,'Frozen (simulated)');assert.throws(()=>transition(r,'release'));transition(r,'refund');assert.equal(r.payment.state,'Refunded (simulated)')});
test('unfunded cancellation and validation',()=>{const r=make();assert.throws(()=>transition(r,'pay'));assert.throws(()=>addQuote(r,{...quote(),price:-1}));transition(r,'cancel');assert.throws(()=>addQuote(r,quote()));assert.throws(()=>createRequest({}));});
test('fee tiers and seed',()=>{assert.equal(feeFor(500),50);assert.equal(feeFor(1000),70);assert.equal(feeFor(250000),7500);assert.equal(feeFor(300000),null);assert.equal(seedState().requests.length,4);});
