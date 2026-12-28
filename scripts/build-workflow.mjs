import { readFile, writeFile } from 'node:fs/promises';
const events = JSON.parse(await readFile(new URL('../examples/briefs.json',import.meta.url), 'utf8'));
const source = (await readFile(new URL('../src/engine.js',import.meta.url), 'utf8')).replace(/^export \{.*?\};\s*$/m,'');
const workflow = {
  name:'AI Creative Factory - safe offline demo',
  nodes:[
    {parameters:{}, id:'8fc9d3e2-8941-4044-bf32-91f9b5557250',name:'Manual Trigger',type:'n8n-nodes-base.manualTrigger',typeVersion:1,position:[0,0]},
    {parameters:{jsCode:'return ' + JSON.stringify(events,null,2) + '.map(json => ({ json }));'},id:'7ef4cc3b-a1bb-4b9b-a5fa-8b5a41db219f',name:'Example briefs',type:'n8n-nodes-base.code',typeVersion:2,position:[240,0]},
    {parameters:{jsCode:source+'\nreturn demoBatch($input.all().map(item => item.json)).map(json => ({ json }));'},id:'08dcabb2-b2c5-4710-9ac8-a0931b5b67b0',name:'Validate and render creatives',type:'n8n-nodes-base.code',typeVersion:2,position:[500,0]}
  ],
  connections:{'Manual Trigger':{main:[[{node:'Example briefs',type:'main',index:0}]]},'Example briefs':{main:[[{node:'Validate and render creatives',type:'main',index:0}]]}},
  active:false,
  settings:{executionOrder:'v1'},
  pinData:{},
  tags:[]
};
await writeFile(new URL('../workflows/creative-factory-demo.json',import.meta.url),JSON.stringify(workflow,null,2)+'\n');
