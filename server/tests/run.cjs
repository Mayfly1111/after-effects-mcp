'use strict';
// Run offline, never call an installed AE executable or write in the user's project.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {fixture}=require('./fixture.cjs'),{server,catalog}=require('../aftereffects.cjs');
const {nativeBridge,uid}=require('../bridge.cjs'),{openClient}=require('../client.cjs');
const json=require('../codec.jsxinc')(),root=path.resolve(__dirname,'..');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'AE-MCP-离线 验证-'));
const covered=new Set(),checks=[],guard='a'.repeat(32);
const check=(name,test)=>{assert.ok(test,name);checks.push(name);};
const equal=(name,a,b)=>{assert.deepEqual(a,b,name);checks.push(name);};
const no=async(name,f,pat)=>{await assert.rejects(f,pat);checks.push(name);};
function setup(dir){
  fs.mkdirSync(dir,{recursive:true});
  for(const f of fs.readdirSync(root).filter(f=>/\.(jsx|jsxinc|cjs)$/.test(f)))fs.copyFileSync(path.join(root,f),path.join(dir,f));
  // Replacing the detection script in the disposable copy prevents any desktop access.
  fs.writeFileSync(path.join(dir,'detect.ps1'),'[Console]::Out.Write(\'{"running":false,"exe":null,"version":null,"aerender":false}\')');
  for(const d of ['assets','renders','bridge'])fs.mkdirSync(path.join(dir,d));
  const asset=path.join(root,'assets','Star-Trails.png');
  for(const name of ['Star-Trails.png','轨道 01.png'])fs.copyFileSync(asset,path.join(dir,'assets',name));
  fs.writeFileSync(path.join(dir,'assets','ignored.jsx'),'ignored');
}
async function protocol(){
  const rpc=server({call:async()=>({ok:true})});
  equal('JSON parse error',(await rpc.line('{')).error.code,-32700);
  equal('frame size limit',(await rpc.line(' '.repeat(750001))).error.code,-32600);
  equal('invalid request',(await rpc.line('null')).error.code,-32600);
  equal('initialize notification ignored',await rpc.request({jsonrpc:'2.0',method:'notifications/initialized'}),undefined);
  const ask=(method,params)=>rpc.request({jsonrpc:'2.0',id:0,method,params});
  equal('ping request ID',(await ask('ping')).id,0);
  equal('unknown method',(await ask('bad')).error.code,-32601);
  equal('unknown tool',(await ask('tools/call',{name:'ae_not_real'})).error.code,-32602);
  equal('supported negotiation',(await ask('initialize',{protocolVersion:'2025-06-18'})).result.protocolVersion,'2025-06-18');
  equal('fallback negotiation',(await ask('initialize',{protocolVersion:'none'})).result.protocolVersion,'2025-11-25');
  const ts=(await ask('tools/list')).result.tools;
  equal('38 distinct tools',new Set(ts.map(t=>t.name)).size,38);
  for(const t of ts){
    check(t.name+' closed schema',t.inputSchema.type==='object'&&t.inputSchema.additionalProperties===false);
    assert.throws(()=>catalog.check(t.name.slice(3),{unexpected:true}),/Unknown field/);
  }
  const o={name:'星轨 ✴\n"动画" 💫',v:[null,1.25,-1e-7,true,false,{k:'\\ \r\n'}]};
  equal('UTF-8 codec',json.parse(json.stringify(o)),o);
  for(const s of ['{','{"__proto__":true}','{"a":1,"a":2}','[1,]','+2','[1 2]','{} trailing','"\\x"','['.repeat(30)+']'.repeat(30)]){
    assert.throws(()=>json.parse(s));checks.push('strict parser');
  }
  const lid={handle:guard,layerId:1};
  const invalid=[
    ['create_comp',{name:'X',width:8000,height:8000,duration:2,fps:30}],
    ['create_comp',{name:'X',width:20,height:20,duration:.1,fps:1}],
    ['comp_settings',{handle:guard,workDuration:1}],
    ['add_text',{handle:guard,text:'\ud800'}],
    ['add_shape',{handle:guard,shape:'star',points:6,innerRadius:5,radius:4,fill:'#123456'}],
    ['add_shape',{handle:guard,shape:'rect',size:[5,5],roundness:4,fill:'#123456'}],
    ['add_shape',{handle:guard,shape:'ellipse',size:[20,20],fill:'red'}],
    ['add_shape',{handle:guard,shape:'path',knots:[{point:[1,1]},{point:[1,1]}],stroke:'#ffffff'}],
    ['effect',{...lid,effect:'fill',amount:123}],
    ['motion',{...lid,preset:'pop',from:1,to:0}],
    ['layer',{...lid,inPoint:2,outPoint:1}],
    ['parent',{...lid,parentId:1}],
    ['matte',{...lid,mode:'alpha'}],
    ['matte',{...lid,mode:'none',matteId:3}],
    ['keyframes',{...lid,property:'opacity',keys:[{time:1,value:115}]}],
    ['keyframes',{...lid,property:'position',keys:[{time:1,value:2}]}],
    ['keyframes',{...lid,property:'scale',keys:[{time:1,value:[1,2]},{time:1,value:[3,4]}]}],
    ['keyframes',{...lid,property:'opacity',keys:[{time:1,value:NaN}]}],
    ['preview',{handle:'invalid'}],['render',{handle:guard,job:'..'}],
    ...['../x.png','C:\\x.png','file:///x.png','%2fabc.png','NUL.png','x.aep','.photo.png','x.jsx','a|b.png'].map(file=>['import',{handle:guard,file}])
  ];
  for(const [k,args] of invalid){assert.throws(()=>catalog.check(k,args));checks.push('reject '+k);}
  const q=await ask('tools/call',{name:'ae_layer',arguments:lid});
  check('operational tool errors',q.result.isError&&q.result.content.length===1);
}
async function transport(){
  const startupDir=path.join(work,'startup');
  setup(startupDir);
  const {bundle,startup,makeStartup,inspectStartup}=require('../bundle.cjs');
  equal('single file matches current source',fs.readFileSync(path.join(root,'Diagnose-AE.jsx'),'utf8'),bundle());
  const profile=path.join(work,'localuser'),jsx=startup(startupDir,profile);
  const exe=path.join(work,'mock host','AfterFX.exe');
  const inspect=()=>inspectStartup(startupDir,profile,exe);
  equal('unknown installation',inspectStartup(startupDir,profile,null).state,'unknown');
  equal('uninstalled startup script',inspect().state,'missing');
  const local=makeStartup(startupDir,profile),installed=inspect().file;
  equal('profile-specific file name',path.basename(local),'Codex-AfterEffects-MCP-localuser.jsx');
  equal('generated JSX matches host',fs.readFileSync(local,'utf8'),jsx);
  equal('regenerate identical startup',makeStartup(startupDir,profile),local);
  fs.mkdirSync(path.dirname(installed),{recursive:true});
  fs.copyFileSync(local,installed);
  equal('installed startup matches expected content',inspect().state,'match');
  fs.writeFileSync(local,'modified');
  assert.throws(()=>makeStartup(startupDir,profile),/已有不同/);
  equal('keep a local edit',fs.readFileSync(local,'utf8'),'modified');
  fs.appendFileSync(installed,'\n');
  equal('identify a different installed startup',inspect().state,'different');
  fs.writeFileSync(installed,jsx);
  for(const [tag,opts] of [['render',{renderEngine:true}],['watch',{watchFolder:true}],['other profile',{userProfile:profile+'2'}]]){
    const other=fixture(startupDir,{jsx,userProfile:profile,...opts});
    check('no startup in '+tag,!other.active&&!other.log.length);
  }
  const flag=path.join(startupDir,'disable-autostart.flag');
  fs.writeFileSync(flag,'');
  check('report startup opt out',inspect().disabled);
  check('autostart opt out',!fixture(startupDir,{jsx,userProfile:profile}).active);
  fs.unlinkSync(flag);
  const boot=fixture(startupDir,{jsx,userProfile:profile});
  check('profile scoped startup',boot.active&&boot.log.length===0);
  const timer=setInterval(boot.tick,4);
  try{
    const api=nativeBridge({root:startupDir,poll:4,timeout:1400,detectHost:()=>({running:true})});
    const st=await api.call('status',{});
    check('startup round trip',st.connected&&st.hostBuild===2&&!st.reloadNeeded);
    check('silent shutdown',(await api.call('disconnect',{})).disconnected&&!boot.active);
  }finally{clearInterval(timer);}
  const dir=path.join(work,'transport');setup(dir);
  const env=fixture(dir,{allowed:false});
  check('preferences are never changed',!env.active&&env.log[0].includes('脚本'));
  const b=nativeBridge({root:dir,detectHost:()=>({running:false}),timeout:80,poll:4});
  equal('disconnected before startup',(await b.call('status',{})).connected,false);
  await no('no implicit launch',()=>b.call('connect',{}),/AfterFX.exe not found/);
  const sim=fixture(dir),ready=path.join(dir,'bridge','ready.json'),session=b.endpoint().session;
  sim.start();equal('repeat launch retains session',b.endpoint().session,session);
  const incoming=path.join(dir,'bridge'),id=uid();
  const submit=(raw,id)=>{fs.writeFileSync(path.join(incoming,'in-'+id+'.json'),raw);sim.tick();return JSON.parse(fs.readFileSync(path.join(incoming,'out-'+id+'.json'),'utf8'));};
  const base={session,id,key:'create_comp',args:{name:'Blocked',width:320,height:320,duration:3,fps:30},expires:Date.now()-5000};
  check('expired request declined',submit(JSON.stringify(base),id).error.includes('Expired'));
  const other=uid();
  check('wrong session declined',submit(JSON.stringify({...base,id:other,session:uid()}),other).error.includes('mismatch'));
  check('malformed input declined',!submit('bad JSON',uid()).ok);
  equal('no expired write',sim.project.numItems,0);
  await no('unanswered requests time out',()=>b.call('project',{}),/timeout/);
  equal('expired requests removed',fs.readdirSync(incoming).filter(x=>x.startsWith('in-')),[]);
  fs.utimesSync(ready,10,10);
  equal('stale readiness rejected',b.endpoint(),null);
  check('no host errors at startup',!sim.log.length);
}
async function exercise(){
  setup(path.join(work,'all'));
  const dir=path.join(work,'all'),sim=fixture(dir);
  check('loaded full JSX program',sim.active&&!sim.log.length);
  const timer=setInterval(sim.tick,4),client=openClient(dir);
  const call=async(key,args={})=>{
    const result=await client.call('ae_'+key,args);covered.add('ae_'+key);
    assert.equal(sim.depth,0,'unbalanced undo group '+key);
    return result;
  };
  const create={name:'星轨 01',width:640,height:360,duration:5,fps:25,background:'#102030'};
  try{
    equal('stdio initialization',(await client.initialize()).tools,38);
    equal('live file round-trip status',(await call('status')).version,'26.0-test');
    equal('attach without launching',(await call('connect')).connected,true);
    equal('empty project',(await call('project')).total,0);
    equal('font query',(await call('fonts',{query:'微软'})).items[0].name,'MicrosoftYaHei');
    equal('effect query',(await call('effects',{query:'blur'})).total,1);
    equal('asset extension filter',(await call('assets')).total,2);
    sim.project.entries.push({name:'Existing',id:9});
    await no('existing project protection',()=>call('create_comp',create),/empty/);
    sim.project.entries.length=0;
    const comp=await call('create_comp',create),handle=comp.handle;
    const withComp=(key,args={})=>call(key,{handle,...args}),add=async(key,args)=>(await withComp('add_'+key,args)).id;
    const edit=(key,layerId,args={})=>withComp(key,{layerId,...args});
    equal('composition created',comp.composition.background,'#102030');
    const native=sim.project.activeItem;
    equal('work area settings',(await withComp('comp_settings',{time:1,workStart:.5,workDuration:4,motionBlur:true})).workDuration,4);
    await no('no unpreviewed save',()=>withComp('save_project'),/preview/);
    await no('handle not recognized',()=>call('layers',{handle:uid()}),/Unknown composition/);
    const text=await add('text',{text:'星轨\n2027',font:'MicrosoftYaHei',align:'right',leading:90,position:[320,170],tracking:3});
    await edit('edit_text',text,{text:'星轨',fill:'#ffeecc',fontSize:78,centerAnchor:true});
    const layer=await edit('layer_info',text,{includeText:true});
    equal('editable text',layer.text,'星轨');
    equal('text anchor readback',layer.transforms.anchor.value,[0,-12]);
    equal('opt-in text',(await call('layers')).items[0].text,undefined);
    equal('active layers read',(await call('layers',{includeText:true})).items[0].text,'星轨');
    const knots=[{point:[0,0],outTangent:[12,-12]},{point:[70,50],inTangent:[-13,8]},{point:[2,96]}];
    const shape=await add('shape',{shape:'path',knots,closed:true,stroke:'#FFCC77',strokeWidth:3,cap:'round',trimEnd:98});
    await edit('shape_style',shape,{fill:'#112233',strokeWidth:5,trimStart:5,trimOffset:12});
    const rect=await add('shape',{shape:'rect',size:[120,60],roundness:10,fill:'#334455'});
    const ellipse=await add('shape',{shape:'ellipse',size:[130,130],fill:'#004455'});
    const star=await add('shape',{shape:'star',radius:18,innerRadius:6,points:5,fill:'#ffffff'});
    await add('shape',{shape:'polygon',radius:13,points:6,fill:'#dd1100'});
    const solid=await add('solid',{color:'#142536',adjustment:true});
    const parent=await add('null',{name:'控制器',threeD:true,position:[20,35,0]});
    const camera=await add('camera',{name:'主相机',zoom:1000,position:[320,180,-1000]});
    const light=await add('light',{kind:'point',color:'#ffffff',intensity:85,position:[120,100,-200]});
    equal('3D camera zoom',(await edit('layer_info',camera)).zoom,1000);
    equal('light type',(await edit('layer_info',light)).kind,'light');
    const inserted=await withComp('import',{file:'轨道 01.png',fit:'contain'});check('fitted media',inserted.id>0);
    await no('unknown asset',()=>withComp('import',{file:'missing.png'}),/ENOENT|not found/);
    const child=(await call('create_comp',{...create,name:'内层',open:false})).handle;
    await add('precomp',{sourceHandle:child});
    await no('nested comp cycle',()=>call('add_precomp',{handle:child,sourceHandle:handle}),/Circular/);
    check('layer pagination',(await withComp('layers',{limit:3})).nextOffset===3);
    await edit('transform',text,{position:[310,180],opacity:70,scale:[112,112],rotation:4});
    await edit('layer',rect,{label:7,shy:true,enabled:false,order:'back',blend:'screen',startTime:.1,inPoint:.2,outPoint:4});
    const dup=(await edit('duplicate',rect,{name:'副本',offset:.1})).id;check('duplicate distinct',dup!==rect);
    equal('parent by ID',(await edit('parent',ellipse,{parentId:parent})).parentId,parent);
    await no('parent cycle',()=>edit('parent',parent,{parentId:ellipse}),/Circular/);
    equal('detach parent',(await edit('parent',ellipse,{parentId:0})).parentId,0);
    await edit('mask',solid,{name:'矢量',knots,inverted:false,mode:'intersect',opacity:90,feather:5,expansion:3});
    equal('mask count',(await edit('layer_info',solid)).masks,1);
    equal('matte assigned',(await edit('matte',text,{matteId:ellipse,mode:'luma'})).matteId,ellipse);
    await no('matte cycle',()=>edit('matte',ellipse,{matteId:text,mode:'alpha'}),/Circular/);
    equal('matte removed',(await edit('matte',text,{mode:'none'})).matteId,0);
    for(const effect of [{effect:'glow',intensity:1,radius:22},{effect:'blur',radius:8,repeatEdges:true},{effect:'tint',amount:50},{effect:'slider',amount:3},{effect:'fill',color:'#112233'}])
      await edit('effect',shape,effect);
    equal('effect update instead of duplicate',(await edit('effect',shape,{effect:'blur',radius:7})).added,false);
    equal('effect count',(await edit('layer_info',shape)).effects.length,5);
    const key=(id,property,v,w)=>edit('keyframes',id,{property,keys:[{time:0,value:v,ease:'easeOut',influence:65},{time:2,value:w,ease:'easeIn'}]});
    for(const [id,field,v,w] of [
      [shape,'trimStart',0,15],[shape,'trimEnd',0,95],[shape,'trimOffset',0,90],[shape,'glowIntensity',1,3],
      [shape,'blur',0,10],[shape,'slider',1,20],[star,'opacity',0,100],[parent,'orientation',[0,0,0],[45,90,0]],
      [parent,'rotationX',0,90],[parent,'rotationY',90,0],[camera,'pointOfInterest',[0,0,0],[4,8,0]],[camera,'zoom',1000,1100],
      [text,'anchor',[100,10],[0,10]],[star,'position',[0,0],[120,50]],[parent,'scale',[80,80,80],[100,100,100]],[text,'rotation',12,42]
    ])equal('keys '+field,(await key(id,field,v,w)).total,2);
    const read=(id,property)=>edit('read_keys',id,{property});
    const keys=await read(star,'position');
    equal('keyframe vector read',keys.items[1].value,[120,50]);
    equal('per-side easing',keys.items[0].easeOut[0].influence,65);
    equal('linear incoming',keys.items[0].incoming,'linear');
    await no('preserve keys by default',()=>key(star,'position',[1,1],[2,2]),/already exists/);
    await no('protect animated transforms',()=>edit('transform',star,{opacity:50}),/keys/);
    await no('mismatched dimension before replacement',()=>edit('keyframes',star,{property:'position',replace:true,keys:[{time:1,value:[1,2,3]}]}),/coordinates/);
    equal('previous keys preserved',(await read(star,'position')).total,2);
    await no('protect motion preset',()=>edit('motion',star,{preset:'fadeIn',from:1,to:2}),/existing/);
    for(const preset of ['fadeIn','fadeOut','pop','slideRight','slideLeft','slideDown','slideUp','spin']){
      const out=await edit('motion',ellipse,{preset,from:0,to:2,replace:true});
      equal('preset '+preset,out.total,preset==='pop'?3:2);
    }
    await edit('keyframes',star,{property:'opacity',replace:true,keys:[{time:0,value:10,ease:'hold'},{time:3,value:30}]});
    equal('hold interpolation',(await read(star,'opacity')).items[0].outgoing,'hold');
    await edit('marker',shape,{time:1,comment:'打开'});
    await withComp('marker',{time:1,comment:'星轨序章',duration:.5});
    const pf=await withComp('preflight');check('preflight totals',pf.keyframes>=32&&pf.text===1&&!pf.missing.length&&!pf.unmanaged.length);
    const target=native.stack.find(x=>x.id===star);
    target.locked=true;
    await no('locked layer',()=>edit('layer',star,{name:'failed'}),/Unlock/);target.locked=false;
    await no('cross comp ID',()=>call('layer',{handle:child,layerId:star,name:'failed'}),/not owned/);
    const n=native.numLayers;
    await no('failed layer cleanup',()=>add('text',{font:'AbsentFont',text:'XX'}),/not installed/);
    equal('new layer removed on failure',native.numLayers,n);
    sim.project.entries.push({name:'outside',id:200000});
    await no('foreign item guard',()=>edit('layer',star,{name:'failed'}),/outside/);sim.project.entries.pop();
    const png=await withComp('preview',{time:.8});
    check('PNG metadata',png.width===640&&png.height===360&&fs.statSync(png.file).size===png.bytes);
    const img=await client.rpc('tools/call',{name:'ae_preview',arguments:{handle,time:1}});
    check('MCP image response',img.content[1].type==='image'&&img.content[1].data.startsWith('iVBOR'));
    await edit('layer',star,{name:'新版本'});
    await no('after edit require preview',()=>withComp('save_project'),/preview/);
    await withComp('preview');sim.project.revision++;
    await no('native edit invalidate proof',()=>withComp('queue'),/changed/);
    await withComp('preview');
    const aep=await withComp('save_project'),aep2=await withComp('save_project');
    check('new paths only',aep2.file!==aep.file&&fs.existsSync(aep.file));
    equal('empty queue',(await call('render_queue')).total,0);
    await no('bad template clean up',()=>withComp('queue',{template:'Unknown'}),/Unknown output/);
    equal('bad template removed',sim.q.numItems,0);
    const queued=await withComp('queue',{template:'Test MP4',start:0,duration:1});
    check('queue single item',queued.file.endsWith('.mp4')&&sim.q.numItems===1);
    const other=sim.q.items.add(native);
    await no('do not run other jobs',()=>withComp('render',{job:queued.job}),/Other render/);other.remove();
    const om=sim.q.item(1).outputModule(1),orig=om.file;om.file={parent:{fsName:dir}};
    await no('do not render changed path',()=>withComp('render',{job:queued.job}),/path/);om.file=orig;
    const rendered=await withComp('render',{job:queued.job});
    check('single output created',rendered.rendered&&rendered.files===1&&fs.existsSync(queued.file));
    const finished=await call('render_queue');
    check('done jobs are not treated as active',finished.items[0].status==='done'&&!finished.items[0].enabled);
    await no('no replay render job',()=>withComp('render',{job:queued.job}),/not owned/);
    native.comment='user changed identity';
    await no('changed composition identity',()=>withComp('layers'),/changed/);
    check('disconnect',(await call('disconnect')).disconnected&&!sim.active);
    check('ready file retired',!fs.existsSync(path.join(dir,'bridge','ready.json')));
    check('no bridge leftovers',!fs.readdirSync(path.join(dir,'bridge')).length);
    equal('all operations exercised',catalog.tools.map(t=>t.name).filter(n=>!covered.has(n)),[]);
    equal('balanced undo groups',sim.depth,0);
    equal('clean bridge log',sim.log,[]);
  }finally{clearInterval(timer);await client.close();}
}
async function demo(){
  const dir=path.join(work,'demo');setup(dir);
  const sim=fixture(dir),timer=setInterval(sim.tick,3);
  const service=server(nativeBridge({root:dir,poll:4,timeout:1800,detectHost:()=>({running:true})}));
  const invoke=async(name,args)=>(JSON.parse((await service.call(name,args)).content[0].text));
  try{
    const example=require('../example.cjs');
    const result=await example.build(invoke,{render:true});
    check('demo title card',result.composition.layers===15&&result.frames.length===3&&result.keys>=32);
    check('demo output path',result.output.rendered&&result.output.files===1);
    await no('demo refuses occupied project',()=>example.build(invoke),/空白/);
    equal('demo balanced undo groups',sim.depth,0);
    console.log('PASS Star Trails simulation | '+result.composition.layers+' layers | '+result.keys+' property keys');
  }finally{clearInterval(timer);}
}
async function run(){
  try{
    await protocol();console.log('PASS protocol, schemas, codec');
    await transport();console.log('PASS script startup, file transport, stale requests');
    await exercise();console.log('PASS stdio + simulated AE ('+covered.size+' tools)');
    if(fs.existsSync(path.join(root,'example.cjs')))await demo();
    console.log('PASS '+checks.length+' offline checks | No real Adobe application used.');
  }finally{
    const parent=fs.realpathSync(os.tmpdir()),target=fs.realpathSync(work);
    if(path.dirname(target)!==parent||!path.basename(target).startsWith('AE-MCP-离线 验证-'))throw Error('Refusing to clean an unexpected path.');
    fs.rmSync(target,{recursive:true,force:true,maxRetries:3});
  }
}
run().catch(e=>{console.error('FAILED after '+checks.length+' checks');console.error(e.stack);process.exitCode=1;});
