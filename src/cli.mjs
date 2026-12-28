import { readFile, mkdir, writeFile, rename, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { classifyBatch, briefSignature, demoCopy, generateAssets, xml } from './engine.js';
import { aiCopy } from './provider.js';

async function atomicJson(path, data) {
  const tmp = path + '.' + randomUUID() + '.tmp';
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  await rename(tmp, path);
}
async function load(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (err) { if (err.code === 'ENOENT') return null; throw err; }
}
async function indexHtml(out) {
  const entries = (await readdir(out)).filter(name => /^[a-z0-9][a-z0-9_-]*$/.test(name)).sort();
  const manifests = [];
  for (const entry of entries) {
    const m = await load(join(out, entry, 'manifest.json'));
    if (m) manifests.push(m);
  }
  const cards = manifests.map(m => '<section><h2>' + xml(m.brief.product) + '</h2><p>' + xml(m.brief.campaignId + ' · ' + m.mode.toUpperCase() + ' · ' + m.assets.length + ' variants') + '</p><div class="grid">' + m.assets.map(a => '<article><div class="stage"><img src="' + xml(m.brief.campaignId + '/' + a.id + '.svg') + '" alt="' + xml(a.copy.headline) + '"></div><div class="caption"><strong>' + xml(a.locale.toUpperCase() + ' • ' + a.format) + '</strong> <span>' + a.width + ' × ' + a.height + '</span><p>' + xml(a.copy.headline) + '</p><a download href="' + xml(m.brief.campaignId + '/' + a.id + '.svg') + '">Download SVG</a></div></article>').join('') + '</div></section>').join('');
  await writeFile(join(out, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Creative Factory | Gallery</title><style>*{box-sizing:border-box}body{margin:0;background:#f4f1fb;color:#201a32;font:16px system-ui,sans-serif}header{background:#211935;color:#fff;padding:56px max(5vw,24px)}header p{max-width:640px;line-height:1.6;color:#dbcbef}.eyebrow{letter-spacing:.18em;color:#eac67e;font-size:12px}h1{font-size:clamp(34px,6vw,64px);letter-spacing:-.05em;margin:10px 0}main{max-width:1440px;margin:auto;padding:28px 5vw 64px}section{margin-bottom:40px}h2{font-size:30px;letter-spacing:-.03em;margin:0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:22px}article{background:white;border:1px solid #e8e2f2;border-radius:20px;overflow:hidden;box-shadow:0 12px 30px #34205212}.stage{height:320px;background:#e8e3f0;padding:16px;display:grid;place-items:center}.stage img{max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 6px 12px #22133738)}.caption{padding:18px}.caption span{color:#655b79;font-size:13px}.caption p{margin:12px 0}a{color:#5630ad;font-weight:650}footer{color:#6b627b;font-size:13px}</style><header><div class="eyebrow">PORTFOLIO PROTOTYPE / CAMPAIGN WORKBENCH</div><h1>AI Creative Factory</h1><p>Localized ad copy and original vector creative variants. Demo templates are not AI output; AI drafts require human review before publication.</p></header><main>' + cards + '<footer>Generated locally. No ad campaign has been launched.</footer></main></html>\n');
}
async function main() {
  const { values } = parseArgs({ options: {
    input: {type:'string'}, out:{type:'string', default:'output'}, mode:{type:'string', default:'demo'}
  }, strict: true });
  if (!values.input || !['demo','ai'].includes(values.mode)) throw new Error('Usage: node src/cli.mjs --input briefs.json [--out output] [--mode demo|ai]');
  const out = resolve(values.out);
  const events = JSON.parse(await readFile(values.input, 'utf8'));
  const classified = classifyBatch(events);
  await mkdir(out, { recursive:true });
  const result = [];
  // Local artifact generation is serialized. Do not run concurrent writers against the same output directory.
  for (const row of classified) {
    if (row.status !== 'accepted') { result.push(row); continue; }
    const name = row.campaignId, brief = row.brief;
    const directory = join(out,name), manifestPath = join(directory,'manifest.json');
    try {
      const old = await load(manifestPath);
      if (old) {
        if (old.signature !== briefSignature(brief) || old.mode !== values.mode) {
          result.push({index:row.index,campaignId:name,status:'conflict',error:'existing manifest has a different brief or mode; use another id/output directory'});
        } else {
          // Restore any missing SVG from manifest, without retrying paid provider calls.
          for (const asset of old.assets) await writeFile(join(directory, asset.id + '.svg'), asset.svg);
          result.push({index:row.index,campaignId:name,status:'already-generated',assetCount:old.assets.length});
        }
        continue;
      }
      const copy = values.mode === 'ai' ? await aiCopy(brief) : demoCopy(brief);
      const assets = generateAssets(brief,copy,values.mode);
      await mkdir(directory,{recursive:true});
      // Commit manifest before writing individual SVGs: reruns can regenerate local files without provider calls.
      await atomicJson(manifestPath,{schemaVersion:1,mode:values.mode,brief,signature:briefSignature(brief),assets});
      for (const asset of assets) await writeFile(join(directory,asset.id+'.svg'),asset.svg);
      result.push({index:row.index,campaignId:name,status:'generated',assetCount:assets.length});
    } catch (error) { result.push({index:row.index,campaignId:name,status:'error',error:error.message}); }
  }
  await atomicJson(join(out,'run-report.json'),result);
  await indexHtml(out);
  console.log(JSON.stringify(result,null,2));
  if (result.some(r=>r.status==='error')) process.exitCode = 1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
