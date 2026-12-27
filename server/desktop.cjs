'use strict';
const {openClient}=require('./client.cjs');
const fs=require('node:fs'),path=require('node:path');
const {directory,uid}=require('./bridge.cjs');
const mode=process.argv[2]||'status', render=process.argv.includes('--render');
async function run(){
  if(!['status','connect','disconnect','test','demo'].includes(mode))throw Error('Use status, connect, test, demo or disconnect.');
  const report={mode,date:new Date().toISOString(),completed:false,step:'starting MCP client'};
  const folder=mode==='status'?null:directory(path.join(__dirname,'reports'));
  const log=folder&&path.join(folder,mode+'-'+uid()+'.json');
  function step(message,create=false){
    report.step=message;
    if(log)fs.writeFileSync(log,JSON.stringify(report,null,2)+'\n',{flag:create?'wx':'w'});
  }
  step(report.step,true);
  const client=openClient();
  const save=()=>{
    step(report.completed?'completed':report.step);
    console.log('诊断报告  '+log);
  };
  try{
    report.mcp=await client.initialize();
    console.log('MCP  '+report.mcp.server.name+' '+report.mcp.server.version+'   '+report.mcp.tools+' 个工具');
    const invoke=client.call;
    if(mode==='disconnect'){
      report.stopped=await invoke('ae_disconnect');
      console.log('已停止此桥接。AE 和工程保持打开。');
    }else{
      step('detecting After Effects');
      report.status=await invoke('ae_status');
      console.log('AE  '+(report.status.executable||'未定位安装路径'));
      if(!report.status.connected&&(mode==='connect'||mode==='demo')){
        step('launching the local AE script');
        console.log('正在请求 AE 加载本机 Connect-AE.jsx …');
        report.status=await invoke('ae_connect',{launch:true});
      }
      step('checking the live handshake');
      const s=report.status;
      console.log('安装版本  '+(s.installedVersion||'未知')+'   进程  '+(s.running?'已启动':'未检测到')+'   握手  '+(s.connected?'成功':'未建立'));
      if(s.connected)console.log('AE 桥接版本  '+s.hostBuild+'   '+(s.reloadNeeded?'需重新加载':'无需重新加载'));
      if(mode==='test'){
        try{
          const item=report.startup=require('./bundle.cjs').inspectStartup(__dirname,process.env.USERPROFILE,s.executable);
          const title={match:'与当前版本一致',different:'与当前版本不同',missing:'未找到当前用户的脚本',unknown:'无法核对'};
          console.log('启动脚本  '+title[item.state]+(item.disabled?'   已设置停用标记':''));
        }catch(e){console.log('无法核对启动脚本  '+e.message);}
      }
      if(s.note)console.log(s.note);
      if(mode!=='status'&&!s.connected)throw Error('尚未收到 AE 端的实时回应。');
      if(s.connected){
        step('reading project summary');
        const p=await invoke('ae_project',{limit:1});
        report.project={items:p.total,saved:p.saved,managed:p.manageable.length};
        console.log('AE 返回版本  '+s.version+'   当前工程项目数  '+p.total);
        if(mode==='test'||mode==='demo'){
          step('testing read-only calls');
          report.inventory={};
          for(const op of ['assets','effects','fonts','render_queue']){
            const result=await invoke('ae_'+op,{limit:1});
            report.inventory[op]=result.total;
          }
          console.log('只读检测通过  '+JSON.stringify(report.inventory));
          if(mode==='demo'){
            if(p.total!==0||p.saved)throw Error('演示需要一个空白、未保存的工程。已停止，没有关闭或覆盖现有工程。');
            report.demo=await require('./example.cjs').build(invoke,{render,onProgress:msg=>{step(msg);console.log(msg);}});
          }
        }
      }
    }
    report.completed=true;
  }catch(e){
    report.error=e.message;console.error(e.message);
    if(!report.status?.connected){
      console.log('请确认 AE 没有弹窗，且「编辑 → 首选项 → 脚本和表达式」允许脚本写入文件和访问网络。');
      console.log('若未自动连接，在 AE 中选择「文件 → 脚本 → 运行脚本文件」，选择');
      console.log(path.join(__dirname,'Connect-AE.jsx'));
      console.log('然后运行 Test-AE.cmd 只读检查。');
    }
    process.exitCode=1;
  }finally{
    await client.close();
    if(mode!=='status')save();
  }
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
