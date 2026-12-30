// Android may report linker64 as process.execPath. Reuse the actual Node
// command resolved by start.sh instead of passing JavaScript to that linker.
export function nodeCommand(env=process.env,platform=process.platform,execPath=process.execPath){
  if(env.PS99_NODE_BIN)return env.PS99_NODE_BIN
  if(platform==='android'||/(?:^|[\\/])linker(?:64)?$/.test(execPath))return 'node'
  return execPath
}
