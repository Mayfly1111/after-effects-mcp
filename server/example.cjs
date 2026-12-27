'use strict';
// Build a six-second, silent title card using only the public MCP tools.
async function build(invoke,{render=false,onProgress=()=>{}}={}){
  const project=await invoke('ae_project',{limit:1});
  if(project.total||project.saved)throw Error('请先在 AE 中创建一个全新的空白工程。');
  const asset=await invoke('ae_assets',{query:'Star-Trails.png'});
  if(!asset.items.some(a=>a.name==='Star-Trails.png'))throw Error('缺少 assets/Star-Trails.png。');
  const installed=await invoke('ae_fonts',{query:'MicrosoftYaHei',limit:20}).catch(()=>({items:[]}));
  const font=installed.items.find(x=>x.name==='MicrosoftYaHei')?.name;
  const W=1280,H=720,center=[902,360],gold='#EDB967',pearl='#FFF0C8',aqua='#79D1C7',navy='#081B33';
  onProgress('创建 1280 × 720、25 fps、6 秒的《星轨》合成');
  const {handle}=await invoke('ae_create_comp',{name:'星轨 · Star Trails',width:W,height:H,fps:25,duration:6,background:navy});
  const op=(key,args={})=>invoke('ae_'+key,{handle,...args});
  const edit=(key,id,args)=>op(key,{layerId:id,...args});
  const create=async(type,name,args={})=>(await op('add_'+type,{name,...args})).id;
  const keys=(layerId,property,rows)=>edit('keyframes',layerId,{property,keys:rows.map(([time,value,ease='ease'])=>({time,value,ease}))});
  const appear=(layerId,from,to)=>edit('motion',layerId,{preset:'fadeIn',from,to});
  const line=(name,position,length,width,color)=>create('shape',name,{shape:'path',position,
    knots:[{point:[0,0]},{point:[length,0]}],stroke:color,strokeWidth:width,cap:'round',trimEnd:100});
  const label=(name,text,position,fontSize,tracking,fill,align='left')=>create('text',name,{
    text,position,fontSize,tracking,fill,align,centerAnchor:align==='center',...(font?{font}:{})});
  await op('comp_settings',{motionBlur:true});
  await create('solid','01 · 深海蓝背景',{color:navy});
  const ambient=await create('shape','02 · 海蓝光晕',{shape:'ellipse',size:[648,648],position:center,fill:'#0D3550',opacity:78});
  await edit('effect',ambient,{effect:'blur',radius:72,repeatEdges:false});
  await keys(ambient,'opacity',[[0,25],[2,78],[4.4,65],[6,78]]);
  for(const [d,color,alpha] of [[644,aqua,30],[608,gold,74]]){
    const ring=await create('shape','03 · 轨道 '+d,{shape:'ellipse',size:[d,d],position:center,
      stroke:color,opacity:alpha,strokeWidth:1.5,trimEnd:100,cap:'round'});
    await keys(ring,'trimEnd',[[0,0],[d===644?2.4:1.8,100]]);
    await keys(ring,'trimOffset',[[0,-30,'linear'],[6,65,'linear']]);
  }
  const disk=(await op('import',{file:'Star-Trails.png',name:'04 · 星轨表盘 · 可替换素材',position:center,fit:'native'})).id;
  const size=56200/1899;
  await keys(disk,'scale',[[0,[size*.72,size*.72]],[1.45,[size*1.02,size*1.02]],[2,[size,size]],[6,[size,size]]]);
  await keys(disk,'rotation',[[0,-34],[1.96,0],[6,0]]);
  await appear(disk,0,.9);
  await edit('layer',disk,{motionBlur:true});
  const orbit=await create('null','05 · 公转控制器',{position:center});
  await edit('transform',orbit,{anchor:[0,0]});
  for(const [idx,x,s,color] of [[1,304,9,gold],[2,-322,6,aqua]]){
    const id=await create('shape','06 · 导航星 '+idx,{shape:'star',points:4,radius:s*1.6,innerRadius:s*.44,fill:color,position:[center[0]+x,center[1]]});
    await edit('parent',id,{parentId:orbit});await appear(id,.5,1.3);
    await edit('layer',id,{motionBlur:true});
  }
  await edit('motion',orbit,{preset:'spin',from:0,to:6,degrees:360});
  onProgress('设置可编辑标题、轨道和时间标记');
  const accent=await line('07 · 金色引线',[86,209],65,3,gold);
  await keys(accent,'trimEnd',[[.2,0],[1.2,100]]);
  const caption=await label('08 · 章节','01    /    CELESTIAL SERIES',[172,215],15,145,aqua);
  await appear(caption,.35,1.2);
  const title=await label('09 · 中文标题',font?'星 轨':'STAR',[80,378],font?136:112,95,pearl);
  await appear(title,.6,1.5);await edit('motion',title,{preset:'slideUp',from:.55,to:1.6,distance:36});
  const en=await label('10 · 英文标题',font?'STAR TRAILS':'TRAILS',[88,438],34,265,gold);
  await appear(en,.9,1.8);
  const baseline=await line('11 · 时间线',[88,494],365,1.4,'#387286');
  await keys(baseline,'trimEnd',[[1,0],[2,100]]);
  const dot=await create('shape','12 · 时间游标',{shape:'ellipse',size:[8,8],fill:aqua,position:[88,494]});
  await keys(dot,'position',[[1,[88,494],'linear'],[6,[453,494],'linear']]);await appear(dot,1,1.25);
  const sub=await label('13 · 时间标尺','00:00        /        00:06        +        25 FPS',[88,534],15,95,aqua);
  await appear(sub,1.3,2);
  await op('marker',{time:0,comment:'星盘入场'});
  await op('marker',{time:2,comment:'标题定格'});
  await op('marker',{time:5.6,comment:'尾帧'});
  await op('comp_settings',{time:3.04});
  const pf=await op('preflight'),read=await edit('read_keys',orbit,{property:'rotation'});
  if(pf.missing.length||pf.unmanaged.length||pf.text<4||pf.keyframes<32||read.total!==2||Math.abs(read.items[1].value-360)>.001)
    throw Error('预检或旋转关键帧回读未通过，保留合成供检查。');
  onProgress('预检完成，生成 AE 实际预览和新工程文件');
  const frames=[];
  for(const time of [.72,3.04,5.76]){
    const p=await op('preview',{time});
    if(p.width!==W||p.height!==H)throw Error('预览尺寸不符，检查 AE 的预览分辨率。');
    frames.push(p.file);onProgress('PNG  '+p.file);
  }
  const saved=await op('save_project');
  onProgress('AEP  '+saved.file);
  const result={handle,composition:pf.composition,keys:pf.keyframes,fonts:pf.fonts,frames,project:saved.file};
  if(render){
    const queue=await invoke('ae_render_queue',{limit:100});
    if(queue.rendering||queue.items.some(i=>i.enabled)||queue.total>queue.items.length)throw Error('存在其他渲染任务，已保留工程并跳过输出。');
    const job=await op('queue',{start:0,duration:6});
    result.output=await op('render',{job:job.job});onProgress('渲染文件夹  '+result.output.folder);
  }
  return result;
}
module.exports={build};
