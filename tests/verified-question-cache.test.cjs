const {test}=require('node:test'),assert=require('node:assert/strict');
const {createVerifiedCache}=require('../lib/verified-question-cache.cjs');
test('cache TTL cannot outlive snapshot, header mismatch invalidates, bytes/entries bounded LRU',()=>{
 let now=1000;const c=createVerifiedCache({clock:()=>now,maxEntries:2,maxBytes:300,maxEntryBytes:150,ttlMs:100});
 c.set('a','signature',[{id:'a'}],5000);c.set('b','signature',[{id:'b'}],5000);assert.ok(c.get('a','signature'));
 c.set('c','signature',[{id:'c'}],5000);assert.equal(c.get('b','signature'),null);assert.ok(c.stats().bytes<=300);
 assert.equal(c.get('a','changed'),null);c.set('huge','signature',[{id:'x'.repeat(500)}],5000);assert.ok(c.stats().bytes<=300);
 c.set('expires','s',[{id:'e'}],1050);now=1050;assert.equal(c.get('expires','s'),null);now=1101;assert.equal(c.get('c','signature'),null);
});
