import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {nodeCommand} from './node-runtime.mjs'
const exec=promisify(execFile)
export async function prepareUpdate(app,branch='main',signal){
  const git=async(...args)=>(await exec('git',['-C',app,...args],{timeout:30000,signal,maxBuffer:1024*1024})).stdout.trim()
  const old=await git('rev-parse','HEAD')
  await git('fetch','--quiet','--depth=1','origin',branch)
  const next=await git('rev-parse','FETCH_HEAD')
  if(old===next)return null
  const gitDir=await git('rev-parse','--absolute-git-dir')
  if((await readFile(join(gitDir,'ps99-rejected'),'utf8').catch(()=>'' )).trim()===next)return null
  const tmp=await mkdtemp(join(dirname(app),'check-'))
  const stage=join(tmp,'app')
  let attached=false
  const dispose=async()=>{
    if(attached)await exec('git',['-C',app,'worktree','remove','--force',stage],{timeout:10000}).catch(()=>{})
    await rm(tmp,{recursive:true,force:true})
  }
  try{
    await git('worktree','add','--quiet','--detach',stage,next);attached=true
    for(const name of ['replace-old.mjs','public-link.mjs','run.mjs','auto-update.mjs','node-runtime.mjs','tunnel.mjs','server.js','store.js','enrich.js','catalog.js']){
      await exec(nodeCommand(),['--check',join(stage,name)],{timeout:10000,signal})
    }
    const html=await readFile(join(stage,'site/index.html'),'utf8')
    for(const [,asset] of html.matchAll(/(?:src|href)="(\/assets\/[\w.-]+)"/g)){
      if(!(await stat(join(stage,'site',asset.slice(1)))).isFile())throw Error('Missing built asset')
    }
    return {old,next,dispose,apply:async()=>{
      const gd=await git('rev-parse','--absolute-git-dir')
      await writeFile(join(gd,'ps99-previous'),old)
      await git('reset','--hard',next)
    }}
  }catch(e){await dispose();throw e}
}
