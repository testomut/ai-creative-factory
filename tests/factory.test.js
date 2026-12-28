import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { validateBrief, demoBatch, validateCopy, classifyBatch, generateAssets, xml, demoCopy, wrap } from '../src/engine.js';
import { aiCopy } from '../src/provider.js';

const fixture = JSON.parse(await readFile(new URL('../examples/briefs.json',import.meta.url),'utf8'));
const valid = validateBrief(fixture[0]);
test('brief validation, traversal, missing fields, unsupported and duplicate selections',()=>{
  assert.equal(valid.campaignId,'luma-launch');
  for(const raw of [null,{...fixture[0],campaignId:'../oops'},{...fixture[0],product:' '},{...fixture[0],locales:['en','en']},{...fixture[0],formats:['banner']},{...fixture[0],benefit:'bad\ncontrol'}]) assert.throws(()=>validateBrief(raw));
});
test('batch accepts, identifies exact duplicates and rejects malformed records',()=>{
  const results=demoBatch(fixture);
  assert.deepEqual(results.map(r=>r.status),['accepted','duplicate','invalid']);
  assert.equal(results[0].assets.length,9);
});
test('same id with different payload is a conflict',()=>{
  assert.equal(classifyBatch([fixture[0],{...fixture[0],product:'Different'}])[1].status,'conflict');
});
test('asset identifiers and dimensions are stable and locale-specific',()=>{
  const assets=generateAssets(valid,demoCopy(valid),'demo');
  assert.equal(new Set(assets.map(a=>a.id)).size,9);
  assert.deepEqual(assets,generateAssets(valid,demoCopy(valid),'demo'));
  assert.equal(assets.find(a=>a.locale==='fr'&&a.format==='landscape').width,1200);
  assert.equal(assets.find(a=>a.locale==='uk'&&a.format==='story').height,1920);
  assert.match(assets.find(a=>a.locale==='uk').svg,/Місце/);
});
test('XML escapes untrusted copy, including markup and attribute delimiters',()=>{
  const brief={...valid,product:'<script>&"test"'};
  const copy=demoCopy(brief).map(a=>({...a,headline:'<script>alert(1)</script>'}));
  const svg=generateAssets(brief,copy,'demo')[0].svg;
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('&lt;script&gt;'));
  assert.equal(xml('<>&"\''),'&lt;&gt;&amp;&quot;&apos;');
});
test('copy schema rejects duplicates, omissions, unexpected locales, length',()=>{
  const rows=demoCopy(valid);
  for(const bad of [[],[rows[0],rows[0],rows[2]],[...rows.slice(0,2),{...rows[2],locale:'xx'}],[{...rows[0],headline:'a'.repeat(49)},...rows.slice(1)]]) assert.throws(()=>validateCopy(bad,valid.locales));
});
test('wrapping cannot emit a line longer than its budget',()=>{
  for(const line of wrap('abcdefghijklmnopqrstuvwxyz abc abcdefghijklmnopqrstuvwxyz',10)) assert.ok(Array.from(line).length<=10);
});
test('AI adapter uses configured endpoint and validates structured localized output (mocked network)',async()=>{
  let body;
  const config={AI_API_KEY:'fake-test-key', AI_MODEL:'example-model', AI_ENDPOINT:'https://example.invalid/v1/chat/completions'};
  const copy=demoCopy(valid);
  const output=await aiCopy(valid,config,async(url,request)=>{
    assert.equal(url.hostname,'example.invalid');
    assert.equal(request.headers.Authorization,'Bearer fake-test-key');
    assert.equal(request.redirect,'error');
    body=JSON.parse(request.body);
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({variants:copy})}}]})};
  });
  assert.equal(body.model,'example-model');
  assert.deepEqual(output,copy);
});
test('AI adapter rejects missing config, HTTP errors, malformed replies, and insecure URL',async()=>{
  const config={AI_API_KEY:'fake-test-key',AI_MODEL:'test'};
  await assert.rejects(aiCopy(valid,{},()=>{throw Error('must not fetch')}));
  await assert.rejects(aiCopy(valid,{...config,AI_ENDPOINT:'http://example.invalid'},()=>{throw Error('must not fetch')}));
  await assert.rejects(aiCopy(valid,config,async()=>({ok:false,status:429})),/429/);
  await assert.rejects(aiCopy(valid,config,async()=>({ok:true,json:async()=>({choices:[]})})),/invalid structured/);
});
test('n8n generated Code nodes execute offline and match portable core',async()=>{
  const workflow=JSON.parse(await readFile(new URL('../workflows/creative-factory-demo.json',import.meta.url),'utf8'));
  assert.equal(workflow.active,false);
  const fixtureNode=workflow.nodes.find(n=>n.name==='Example briefs');
  const renderNode=workflow.nodes.find(n=>n.name==='Validate and render creatives');
  const rows=Function(fixtureNode.parameters.jsCode)();
  const actual=Function('$input',renderNode.parameters.jsCode)({all:()=>rows});
  assert.deepEqual(actual.map(row=>row.json),demoBatch(fixture));
});
test('CLI demo end-to-end: complete manifest, gallery, stable replay, conflict',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'creative-factory-'));
  const out=join(dir,'out');
  const cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url));
  const input=fileURLToPath(new URL('../examples/briefs.json',import.meta.url));
  try {
    const run=(source=input)=>JSON.parse(execFileSync(process.execPath,[cli,'--input',source,'--out',out],{encoding:'utf8'}));
    assert.deepEqual(run().map(r=>r.status),['generated','duplicate','invalid']);
    const manifest=JSON.parse(await readFile(join(out,'luma-launch','manifest.json'),'utf8'));
    assert.equal(manifest.assets.length,9);
    for(const asset of manifest.assets) assert.equal(await readFile(join(out,'luma-launch',asset.id+'.svg'),'utf8'),asset.svg);
    const gallery=await readFile(join(out,'index.html'),'utf8');
    assert.ok(gallery.includes('Download SVG'));
    assert.ok(gallery.includes('luma-launch--fr--landscape.svg'));
    assert.deepEqual(run().map(r=>r.status),['already-generated','duplicate','invalid']);
    const modified=join(dir,'modified.json');
    await writeFile(modified,JSON.stringify([{...fixture[0],benefit:'Changed'}]));
    assert.equal(run(modified)[0].status,'conflict');
  } finally { await rm(dir,{recursive:true,force:true}); }
});
