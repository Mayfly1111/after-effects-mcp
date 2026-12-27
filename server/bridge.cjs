'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync,spawn}=require('node:child_process');
const {setTimeout:wait}=require('node:timers/promises');
const contract=require('./contract.jsxinc')();
const uid=()=>crypto.randomUUID().replace(/-/g,'');
const safeId=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
function detect(){
  if(process.platform!=='win32')return {running:false,exe:null,version:null,aerender:false};
  const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const code=fs.readFileSync(path.join(__dirname,'detect.ps1'),'utf8');
  const r=spawnSync(ps,['-NoLogo','-NoProfile','-NonInteractive','-Command',code],{windowsHide:true,encoding:'utf8',timeout:15000});
  if(r.error||!r.stdout?.trim())throw Error('Failed to inspect Windows After Effects installation.');
  return JSON.parse(r.stdout.replace(/^\uFEFF/,'').trim());
}
function regular(file,limit=2097152){
  const st=fs.lstatSync(file);
  if(!st.isFile()||st.size>limit||st.isSymbolicLink())throw Error('Unexpected file or file size.');
  return st;
}
function directory(p){
  if(!fs.existsSync(p))fs.mkdirSync(p);
  const stat=fs.lstatSync(p);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Expected a local directory: '+p);
  return p;
}
function readSmall(p){regular(p);return JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));}
function uniqueWrite(p,data){
  const tmp=p+'.tmp';
  fs.writeFileSync(tmp,data,{flag:'wx',encoding:'utf8'});
  try{fs.renameSync(tmp,p);}catch(e){fs.unlinkSync(tmp);throw e;}
}
function nativeBridge({root=__dirname,detectHost=detect,poll=85,timeout=65000}={}){
  const box=directory(path.join(root,'bridge'));
  const assets=directory(path.join(root,'assets'));
  const output=directory(path.join(root,'renders'));
  const ready=path.join(box,'ready.json');
  function endpoint(){
    try{
      const st=regular(ready,4096);
      if(Date.now()-st.mtimeMs>180000)return null;
      const x=readSmall(ready);
      if(!safeId(x.session)||x.version!==contract.version)return null;
      return x;
    }catch{return null;}
  }
  async function request(key,args,ms=timeout){
    const dest=endpoint();
    if(!dest)throw Error('No active AE bridge. Start Connect-AE.cmd in the Windows desktop or run Connect-AE.jsx in After Effects.');
    const id=uid(),src=path.join(box,'in-'+id+'.json'),res=path.join(box,'out-'+id+'.json');
    const started=Date.now();
    const raw=JSON.stringify({session:dest.session,id,key,args,expires:started+Math.min(ms,60000)});
    if(Buffer.byteLength(raw)>480000)throw Error('AE request too large.');
    uniqueWrite(src,raw);
    try{
      while(Date.now()-started<ms){
        if(fs.existsSync(res)){
          const r=readSmall(res);
          if(r.session!==dest.session||r.id!==id)throw Error('Mismatched AE response.');
          fs.unlinkSync(res);
          if(!r.ok)throw Error(String(r.error||'AE request failed').slice(0,1400));
          return r.result;
        }
        await wait(poll);
      }
      throw Error('AE response timeout. Check open dialogs and the project before retrying. Request '+id);
    }finally{try{fs.unlinkSync(src);}catch{}}
  }
  async function status(info=detectHost()){
    const state={service:contract.version,installed:!!info.exe,executable:info.exe,installedVersion:info.version,running:info.running,
      aerender:info.aerender,connected:false};
    if(endpoint()){
      try{
        const data=await request('status',{},3000);
        const build=endpoint()?.build||1;
        return {...state,...data,running:true,connected:true,hostBuild:build,reloadNeeded:build!==2};
      }catch(e){state.note=e.message;}
    }
    return state;
  }
  async function connect(a){
    const info=detectHost(),current=await status(info);
    if(current.connected)return current;
    if(!info.exe)throw Error('AfterFX.exe not found. Run Connect-AE.jsx from the File > Scripts menu.');
    if(!info.running&&!a.launch)throw Error('Start After Effects, then run Connect-AE.cmd. Explicit launch:true also starts the application.');
    const jsx=path.join(root,'Start-AE.jsx');regular(jsx);
    regular(path.join(root,'Connect-AE.jsx'));
    const child=spawn(info.exe,['-r',jsx],{windowsHide:true,stdio:'ignore',detached:true});
    let error,exitCode=null;
    child.on('error',e=>{error=e;});child.once('exit',code=>{exitCode=code;});child.unref();
    const start=Date.now();
    while(Date.now()-start<(info.running?25000:100000)){
      if(error)throw error;
      if(endpoint()){
        const st=await status(info);if(st.connected)return st;
      }
      await wait(400);
    }
    throw Error('No AE handshake. '+(exitCode===null?'':'Launcher exit code '+exitCode+'. ')+'Check the scripting preference, then run Diagnose-AE.jsx via File > Scripts > Run Script File.');
  }
  function list(a){
    const match=(a.query||'').toLowerCase();
    const all=fs.readdirSync(assets,{withFileTypes:true}).filter(d=>d.isFile()&&contract.asset(d.name)&&d.name.toLowerCase().includes(match))
      .map(d=>({name:d.name,bytes:fs.statSync(path.join(assets,d.name)).size})).sort((a,b)=>a.name.localeCompare(b.name));
    const i=a.offset||0,n=a.limit||50;
    return {folder:assets,items:all.slice(i,i+n),total:all.length,nextOffset:i+n<all.length?i+n:null};
  }
  function asset(name){
    if(!contract.asset(name))throw Error('Unsupported asset name.');
    const p=path.join(assets,name);
    regular(p,Number.MAX_SAFE_INTEGER);
    if(path.dirname(fs.realpathSync(p)).toLowerCase()!==fs.realpathSync(assets).toLowerCase())throw Error('Asset is not inside assets.');
  }
  async function call(key,a){
    contract.check(key,a);
    if(key==='status')return status();
    if(key==='connect')return connect(a);
    if(key==='assets')return list(a);
    if(key==='import')asset(a.file);
    return request(key,a,key==='render'?540000:timeout);
  }
  return {call,output,endpoint};
}
module.exports={detect,nativeBridge,regular,directory,uid,safeId};
