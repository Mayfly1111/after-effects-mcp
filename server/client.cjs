'use strict';
// Real stdio client, also used for release checks. No dependencies.
const {spawn}=require('node:child_process');
const path=require('node:path'), readline=require('node:readline');
function openClient(root=__dirname){
  const proc=spawn(process.execPath,[path.join(root,'aftereffects.cjs')],{cwd:root,stdio:['pipe','pipe','pipe'],windowsHide:true});
  const rl=readline.createInterface({input:proc.stdout,crlfDelay:Infinity});
  const pending=new Map();
  let next=0,err='',ended=false;
  function fail(e){
    for(const q of pending.values()){clearTimeout(q.timer);q.reject(e);}
    pending.clear();
  }
  proc.stderr.on('data',s=>{err=(err+s).slice(-1500);});
  proc.on('error',fail);proc.stdin.on('error',fail);
  const done=new Promise(resolve=>proc.once('close',code=>{
    ended=true;fail(Error('AE server closed ('+code+') '+err));resolve(code);
  }));
  rl.on('line',line=>{
    let m;
    try{m=JSON.parse(line);}catch{fail(Error('Non-JSON response on stdout.'));return;}
    const q=pending.get(m.id);
    if(!q||m.jsonrpc!=='2.0'){fail(Error('Mismatched JSON-RPC response'));return;}
    pending.delete(m.id);clearTimeout(q.timer);
    if(m.error)q.reject(Error(m.error.message));else q.resolve(m.result);
  });
  function rpc(method,params={},ms=125000){
    if(ended)return Promise.reject(Error('Server exited'));
    const id=++next;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('No response for '+method));},ms);
      pending.set(id,{resolve,reject,timer});
      proc.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
    });
  }
  async function initialize(){
    const info=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'AE-local-test',version:'1.0.0'}});
    proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
    const list=await rpc('tools/list');
    return {server:info.serverInfo,protocol:info.protocolVersion,tools:list.tools.length};
  }
  async function call(name,args={}){
    const result=await rpc('tools/call',{name,arguments:args},name==='ae_render'?570000:125000);
    if(result.isError)throw Error(name+' · '+result.content[0].text);
    return JSON.parse(result.content[0].text);
  }
  async function close(){
    proc.stdin.end();
    const guard=setTimeout(()=>proc.kill(),2000);
    try{return await done;}finally{clearTimeout(guard);}
  }
  return {initialize,call,rpc,close};
}
module.exports={openClient};
