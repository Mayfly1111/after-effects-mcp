'use strict';
// Build a self-contained diagnostic that does not depend on ExtendScript's include paths.
const fs=require('node:fs'),path=require('node:path');
const here=f=>path.join(__dirname,f);
function bundle(){
  let count=0;
  const code=fs.readFileSync(here('Connect-AE.jsx'),'utf8').replace(/^#include "([a-z]+\.jsxinc)"\r?$/gm,(_,file)=>{
    count++;
    return fs.readFileSync(here(file),'utf8').replace(/^if\(typeof module!==.*$/gm,'');
  });
  if(count!==5||!code.includes('var diagnostic=false,'))throw Error('Unexpected JSX source.');
  return '\ufeff'+code.replace('var diagnostic=false,','var diagnostic=true,').replace(/\r\n/g,'\n');
}
// Embed the tested host so the Startup directory does not evaluate arbitrary local paths.
function startup(root,profile){
  if(!path.isAbsolute(root)||!path.isAbsolute(profile))throw Error('Use absolute locations');
  const quote=s=>JSON.stringify(s).replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const prefix=[
    '\ufeff// Codex After Effects MCP. Local, profile-scoped, no network listener.',
    '(function(){',
    '    if(app.isRenderEngine||app.isWatchFolder)return;',
    '    var home=$.getenv("USERPROFILE");',
    '    if(!home||String(home).toLowerCase()!=='+quote(profile.toLowerCase())+')return;',
    '    var installedRoot=new Folder('+quote(root)+');',
    '    if(!installedRoot.exists||installedRoot.alias||!new File(installedRoot.fsName+"/aftereffects.cjs").exists)return;',
    '    if(new File(installedRoot.fsName+"/disable-autostart.flag").exists)return;'
  ];
  const main=bundle().slice(1)
    .replace('var root=new File($.fileName).parent,','var root=installedRoot,')
    .replace('var diagnostic=true,','var diagnostic=false,')
    .replace('if(diagnostic||!success)alert(text);','if(!success)$.writeln(text);');
  if(!main.includes('var root=installedRoot,')||main.includes('alert('))throw Error('Startup must be silent and bound to the installation.');
  return prefix.join('\n')+'\n'+main+'\n}());\n';
}
function startupName(profile){
  if(!profile||!path.isAbsolute(profile)||!path.basename(profile))throw Error('无法识别 Windows 用户目录。');
  return 'Codex-AfterEffects-MCP-'+path.basename(profile)+'.jsx';
}
// Do not write to the AE installation. The user can review and copy this file.
function makeStartup(root,profile){
  const file=path.join(root,startupName(profile)),source=startup(root,profile);
  try{fs.writeFileSync(file,source,{encoding:'utf8',flag:'wx'});}
  catch(e){
    if(e.code!=='EEXIST')throw e;
    if(!fs.lstatSync(file).isFile()||fs.readFileSync(file,'utf8')!==source)
      throw Error('已有不同的启动文件，请先移走旧文件再生成。 '+file);
  }
  return file;
}
function inspectStartup(root,profile,exe){
  if(!exe||!path.isAbsolute(exe))return {state:'unknown'};
  const file=path.join(path.dirname(exe),'Scripts','Startup',startupName(profile));
  const disabled=fs.existsSync(path.join(root,'disable-autostart.flag'));
  try{
    const stat=fs.lstatSync(file),source=Buffer.from(startup(root,profile));
    const same=stat.isFile()&&stat.size===source.length&&fs.readFileSync(file).equals(source);
    return {file,disabled,state:same?'match':'different'};
  }catch(e){return {file,disabled,state:e.code==='ENOENT'?'missing':'unknown'};}
}
if(require.main===module){
  try{
    if(process.argv.length===2)fs.writeFileSync(here('Diagnose-AE.jsx'),bundle());
    else if(process.argv.length===3&&process.argv[2]==='--startup')
      console.log('当前用户的启动脚本已就绪，请在需要安装时复制到 AE 的 Scripts\\Startup 目录。\n'+makeStartup(__dirname,process.env.USERPROFILE));
    else throw Error('Usage: node bundle.cjs [--startup]');
  }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={bundle,startup,makeStartup,inspectStartup};
