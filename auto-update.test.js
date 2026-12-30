import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,cp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {prepareUpdate} from './auto-update.mjs'
const exec=promisify(execFile)
test('actual local Git update: unchanged, validate, apply and reject broken candidate',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ps99-update-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const source=join(dir,'source'),app=join(dir,'app')
  await mkdir(source)
  const git=async(cwd,...args)=>(await exec('git',['-C',cwd,...args])).stdout.trim()
  await git(source,'init','-b','main')
  for(const f of ['replace-old.mjs','public-link.mjs','run.mjs','auto-update.mjs','node-runtime.mjs','tunnel.mjs','server.js','store.js','enrich.js','catalog.js'])await cp(new URL('./'+f,import.meta.url),join(source,f))
  await mkdir(join(source,'site'))
  await writeFile(join(source,'site/index.html'),'<html>v1</html>')
  const commit=async msg=>{await git(source,'add','.');await git(source,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m',msg)}
  await commit('initial')
  await exec('git',['clone',source,app])
  assert.equal(await prepareUpdate(app),null)
  await writeFile(join(source,'site/index.html'),'<html>v2</html>');await commit('v2')
  const update=await prepareUpdate(app)
  assert.notEqual(update.old,update.next)
  assert.equal(await readFile(join(app,'site/index.html'),'utf8'),'<html>v1</html>')
  await update.apply();await update.dispose()
  assert.equal(await readFile(join(app,'site/index.html'),'utf8'),'<html>v2</html>')
  assert.equal((await readFile(join(app,'.git/ps99-previous'),'utf8')),update.old)
  await writeFile(join(source,'server.js'),'import !!! broken');await commit('broken')
  await assert.rejects(prepareUpdate(app))
  assert.equal(await git(app,'rev-parse','HEAD'),update.next)
  assert.equal(await readFile(join(app,'site/index.html'),'utf8'),'<html>v2</html>')
})
