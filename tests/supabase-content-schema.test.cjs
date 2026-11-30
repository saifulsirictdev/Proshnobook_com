const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { Prisma } = require('@prisma/client');
const sql = fs.readFileSync('scripts/supabase-content-schema.sql', 'utf8');
const names = ['Category', 'Notice', 'Page', 'Post', 'Testimonial'];
async function database(fn) {
  const db = new PGlite();
  try {
    await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; GRANT USAGE ON SCHEMA public TO anon, authenticated; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;');
    await fn(db);
  } finally { await db.close(); }
}
async function apply(db) { await db.exec('BEGIN;\n' + sql + '\nCOMMIT;'); }
test('content DDL executes in PostgreSQL and matches source model columns/types/nullability', async () => database(async db => {
  await apply(db);
  const result = await db.query("SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position");
  assert.deepEqual([...new Set(result.rows.map(r=>r.table_name))].sort(), names);
  const types = {String:'text',Int:'integer',Boolean:'boolean',DateTime:'timestamp without time zone'};
  for (const name of names) {
    const fields = Prisma.dmmf.datamodel.models.find(m=>m.name===name).fields.filter(f=>f.kind!=='object');
    const columns = result.rows.filter(r=>r.table_name===name);
    assert.equal(columns.length,fields.length,name);
    for(const field of fields) {
      const column=columns.find(c=>c.column_name===field.name);assert.ok(column,`${name}.${field.name}`);
      assert.equal(column.data_type,field.isList?'ARRAY':types[field.type]);
      assert.equal(column.is_nullable,field.isRequired?'NO':'YES');
    }
  }
}));
test('row security enabled, browser roles have no effective table privileges despite provider-like defaults',async()=>database(async db=>{
  await apply(db);
  const {rows}=await db.query("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public'");
  assert.equal(rows.length,5);assert.ok(rows.every(r=>r.rowsecurity));
  for(const role of ['anon','authenticated']) {
    for(const name of names) for(const privilege of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) {
      const {rows}=await db.query(`SELECT has_table_privilege($1,$2,$3) AS allowed`,[role,`public."${name}"`,privilege]);
      assert.equal(rows[0].allowed,false,`${role} ${name} ${privilege}`);
    }
    await db.exec(`SET ROLE ${role}`);
    await assert.rejects(db.query('SELECT * FROM public."Post"'), /permission denied/);
    await assert.rejects(db.query('INSERT INTO public."Notice" (id,text) VALUES (\'forbidden\',\'forbidden\')'), /permission denied/);
    await db.exec('RESET ROLE');
  }
}));
test('stable IDs, category tree, FK/unique constraints, Unicode and defaults work without finance/auth tables',async()=>database(async db=>{
  await apply(db);
  await db.query('INSERT INTO public."Category" (id,name,slug) VALUES ($1,$2,$3)',['original-id','বাংলা','bangla']);
  await db.query('INSERT INTO public."Category" (id,name,slug,"parentId") VALUES ($1,$2,$3,$4)',['child','ব্যাকরণ','grammar','original-id']);
  await db.query('INSERT INTO public."Post" (id,title,body,"categoryId") VALUES ($1,$2,$3,$4)',['post-original','শিরোনাম','মূল লেখা','child']);
  const {rows}=await db.query('SELECT id,title,body,tags,keywords,views,published FROM public."Post"');
  assert.deepEqual(rows[0],{id:'post-original',title:'শিরোনাম',body:'মূল লেখা',tags:[],keywords:[],views:0,published:true});
  await assert.rejects(db.query('INSERT INTO public."Category" (id,name,slug) VALUES (\'duplicate\',\'x\',\'bangla\')'), /unique/);
  await assert.rejects(db.query('INSERT INTO public."Post" (id,title,body,"categoryId") VALUES (\'bad\',\'x\',\'x\',\'missing\')'), /foreign key/);
  await db.exec('DELETE FROM public."Category" WHERE id=\'child\'');
  assert.equal((await db.query('SELECT "categoryId" FROM public."Post"')).rows[0].categoryId,null);
}));
test('nonempty target is rejected without overwriting existing tables',async()=>database(async db=>{
  await db.exec('CREATE TABLE public.keep_me (id int); INSERT INTO public.keep_me VALUES (1)');
  await assert.rejects(apply(db),/EMPTY_CONTENT_TARGET_REQUIRED/);
  await db.exec('ROLLBACK');
  assert.equal((await db.query('SELECT id FROM public.keep_me')).rows[0].id,1);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows[0].n,1);
}));
test('isolated content Prisma schema mirrors only allowlisted models; website datasource unchanged',()=>{
  const source=fs.readFileSync('prisma/schema.prisma','utf8'),target=fs.readFileSync('prisma/content-store.prisma','utf8');
  const model=(s,n)=>s.match(new RegExp('^model '+n+' \\{.*?^\\}','ms'))?.[0];
  assert.deepEqual([...target.matchAll(/^model (\w+)/gm)].map(m=>m[1]).sort(),names);
  for(const name of names)assert.equal(model(target,name),model(source,name));
  assert.match(target,/env\("CONTENT_DATABASE_URL"\)/);
  assert.doesNotMatch(fs.readFileSync('lib/db.ts','utf8'),/CONTENT_DATABASE_URL|QUESTION_DATABASE_URL/);
  assert.doesNotMatch(sql,/\b(DROP|TRUNCATE|INSERT|UPDATE|DELETE)\s+(TABLE|INTO|FROM)\b/i);
});
