'use strict';
// Minimal test double for exercising the actual JSX dispatcher and the filesystem
// transport. This code runs only in a disposable temporary test directory.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {deflateSync}=require('node:zlib');
const {Buffer}=require('node:buffer');
function mockPNG(w,h){
  function u(x){const b=Buffer.alloc(4);b.writeUInt32BE(x>>>0);return b;}
  function block(type,payload){
    const b=Buffer.concat([Buffer.from(type),payload]);
    let crc=-1;
    for(const byte of b){
      crc^=byte;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xEDB88320:0);
    }
    return Buffer.concat([u(payload.length),b,u(~crc)]);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    block('IHDR',Buffer.concat([u(w),u(h),Buffer.from([8,0,0,0,0])])),
    block('IDAT',deflateSync(Buffer.alloc((w+1)*h))),block('IEND',Buffer.alloc(0))]);
}
function source(root){
  const code=fs.readFileSync(path.join(root,'Connect-AE.jsx'),'utf8');
  return code.replace(/^#target aftereffects\s*$/m,'').replace(/#include "([a-z]+\.jsxinc)"/g,(_,name)=>fs.readFileSync(path.join(root,name),'utf8'));
}
function fixture(root,{allowed=true,jsx=null,userProfile='C:/TestProfiles/LocalDemo',renderEngine=false,watchFolder=false}={}){
  const full=p=>p.startsWith('file:')?fileURLToPath(p):path.resolve(p);
  class Entry{
    constructor(p){this.fsName=full(p);}
    get absoluteURI(){return pathToFileURL(this.fsName).href;}
    get name(){return path.basename(this.fsName);}
    get parent(){return new Folder(path.dirname(this.fsName));}
    get alias(){return this.exists&&fs.lstatSync(this.fsName).isSymbolicLink();}
    get exists(){return fs.existsSync(this.fsName);}
  }
  class Folder extends Entry{
    create(){fs.mkdirSync(this.fsName);return true;}
    getFiles(pattern){
      return fs.readdirSync(this.fsName).filter(s=>!pattern||/^in-.*\.json$/.test(s)).map(s=>new File(path.join(this.fsName,s)));
    }
  }
  class File extends Entry{
    static encode(s){return encodeURIComponent(s);}
    get length(){return this.exists?fs.statSync(this.fsName).size:0;}
    open(mode){this.mode=mode;return true;}
    close(){this.mode=null;}
    write(text){fs.writeFileSync(this.fsName,text);return true;}
    read(){return fs.readFileSync(this.fsName,'utf8');}
    remove(){fs.unlinkSync(this.fsName);return true;}
    rename(s){const p=path.join(path.dirname(this.fsName),s);fs.renameSync(this.fsName,p);this.fsName=p;return true;}
  }
  const types={OneD:1,TwoD:2,ThreeD:3,TwoD_SPATIAL:4,ThreeD_SPATIAL:5};
  class P{
    constructor(matchName,value,spatial=false){
      this.propertyType=1;this.matchName=matchName;this.value=value;this.keys=[];this.canVaryOverTime=true;
      this.propertyValueType=Array.isArray(value)?value.length+(spatial?2:0):1;
    }
    get numKeys(){return this.keys.length;}
    setValue(v){if(this.numKeys)throw Error('Animated');this.value=v;}
    setValuesAtTimes(tt,vv){tt.forEach((t,i)=>this.setValueAtTime(t,vv[i]));}
    setValueAtTime(t,v){this.keys=this.keys.filter(k=>k.t!==t);this.keys.push({t,v,i:'L',o:'L'});this.keys.sort((a,b)=>a.t-b.t);}
    nearestKeyIndex(t){let i=0;this.keys.forEach((k,j)=>{if(Math.abs(k.t-t)<Math.abs(this.keys[i].t-t))i=j;});return i+1;}
    valueAtTime(t){return this.keys.length?this.keys[this.nearestKeyIndex(t)-1].v:this.value;}
    removeKey(i){this.keys.splice(i-1,1);}
    keyTime(i){return this.keys[i-1].t;}
    keyValue(i){return this.keys[i-1].v;}
    setTemporalEaseAtKey(i,a,b){
      const n=[2,3].includes(this.propertyValueType)?this.propertyValueType:1;
      if(a.length!==n||b.length!==n)throw Error('Incorrect ease dimensions');
      Object.assign(this.keys[i-1],{a,b});
    }
    setInterpolationTypeAtKey(i,inn,out){Object.assign(this.keys[i-1],{i:inn,o:out});}
    keyInInterpolationType(i){return this.keys[i-1].i;}
    keyOutInterpolationType(i){return this.keys[i-1].o;}
    keyInTemporalEase(i){return this.keys[i-1].a;}
    keyOutTemporalEase(i){return this.keys[i-1].b;}
  }
  const props={
    'ADBE Transform Group':{'ADBE Position':[0,0],'ADBE Anchor Point':[0,0],'ADBE Scale':[100,100],'ADBE Rotate Z':0,'ADBE Opacity':100,'ADBE Rotate X':0,'ADBE Rotate Y':0,'ADBE Orientation':[0,0,0]},
    'ADBE Camera Options Group':{'ADBE Camera Zoom':1200},'ADBE Light Options Group':{'ADBE Light Color':[1,1,1],'ADBE Light Intensity':100},
    'ADBE Vector Shape - Rect':{'ADBE Vector Rect Size':[0,0],'ADBE Vector Rect Roundness':0},
    'ADBE Vector Shape - Ellipse':{'ADBE Vector Ellipse Size':[0,0]},
    'ADBE Vector Shape - Group':{'ADBE Vector Shape':{}},
    'ADBE Vector Shape - Star':{'ADBE Vector Star Type':1,'ADBE Vector Star Points':5,'ADBE Vector Star Inner Radius':10,'ADBE Vector Star Outer Radius':20},
    'ADBE Vector Graphic - Fill':{'ADBE Vector Fill Color':[1,0,0,1]},
    'ADBE Vector Graphic - Stroke':{'ADBE Vector Stroke Color':[0,0,0,1],'ADBE Vector Stroke Width':2,'ADBE Vector Stroke Line Cap':1},
    'ADBE Vector Filter - Trim':{'ADBE Vector Trim Start':0,'ADBE Vector Trim End':100,'ADBE Vector Trim Offset':0},
    'ADBE Mask Atom':{'ADBE Mask Shape':{},'ADBE Mask Feather':[0,0],'ADBE Mask Offset':0,'ADBE Mask Opacity':100},
    'ADBE Fill':{point:[0,0],color:[1,0,0,1]},'ADBE Tint':{black:[0,0,0],white:[1,1,1],amount:100},
    'ADBE Slider Control':{slider:0},'ADBE Gaussian Blur 2':{radius:0,dimension:1,repeat:0},
    'ADBE Glo2':{basedOn:1,threshold:60,radius:10,intensity:1}
  };
  class Group{
    constructor(matchName){
      this.matchName=this.name=matchName;this.list=[];this.enabled=true;
      for(const [name,val] of Object.entries(props[matchName]||{}))
        this.push(new P(name,structuredClone(val),['ADBE Position','ADBE Anchor Point'].includes(name)));
      if(matchName==='ADBE Vector Group')this.addProperty('ADBE Vectors Group');
    }
    get numProperties(){return this.list.length;}
    property(key){return (typeof key==='number'?this.list[key-1]:this.list.find(p=>p.matchName===key))||null;}
    canAddProperty(){return true;}
    push(p){this.list.push(p);p.propertyIndex=this.list.length;p.remove=()=>this.list.splice(this.list.indexOf(p),1);return p;}
    addProperty(key){return this.push(new Group(key));}
  }
  let id=20;
  class FolderItem{constructor(){this.id=++id;}}
  class SolidSource{}
  class ImportOptions{constructor(file){this.file=file;}canImportAs(){return true;}}
  class Footage{
    constructor(name,w,h,solid=false){
      this.name=name;this.width=w;this.height=h;this.id=++id;this.pixelAspect=1;this.hasVideo=true;
      this.mainSource=solid?new SolidSource():{};this.usedIn=[];this.parentFolder=project.rootFolder;
      project.entries.push(this);
    }
    remove(){project.entries.splice(project.entries.indexOf(this),1);}
  }
  class Layer extends Group{
    constructor(c,name){
      super('Layer');this.comp=c;this.id=++id;this.name=name;this.locked=false;
      this.enabled=true;this.inPoint=0;this.outPoint=c.duration;this._startTime=0;this.parent=null;
      this.addProperty('ADBE Transform Group');this.push(new P('ADBE Marker',null));
      c.stack.unshift(this);
    }
    get startTime(){return this._startTime;}
    set startTime(v){this.inPoint+=v-this._startTime;this.outPoint+=v-this._startTime;this._startTime=v;}
    get threeDLayer(){return !!this.is3d;}
    set threeDLayer(v){
      this.is3d=v;
      for(const key of ['ADBE Position','ADBE Anchor Point','ADBE Scale']){
        const p=this.property('ADBE Transform Group').property(key);
        p.value=p.value.slice(0,2);
        if(v)p.value.push(key==='ADBE Scale'?100:0);
        p.propertyValueType=(v?3:2)+(key==='ADBE Scale'?0:2);
      }
    }
    get index(){return this.comp.stack.indexOf(this)+1;}
    remove(){this.comp.stack.splice(this.index-1,1);}
    moveToEnd(){this.remove();this.comp.stack.push(this);}
    moveToBeginning(){this.remove();this.comp.stack.unshift(this);}
    duplicate(){const l=new this.constructor(this.comp,this.name+' 2');l.source=this.source;l.nullLayer=this.nullLayer;return l;}
  }
  class AVLayer extends Layer{
    constructor(c,name,src){
      super(c,name);this.source=src;this.addProperty('ADBE Mask Parade');this.addProperty('ADBE Effect Parade');
    }
    get hasTrackMatte(){return !!this.trackMatteLayer;}
    setTrackMatte(src,type){this.trackMatteLayer=src;this.trackMatteType=type;}
    removeTrackMatte(){this.trackMatteLayer=null;}
  }
  class TextLayer extends AVLayer{
    constructor(c,text){
      super(c,text);this.addProperty('ADBE Text Properties').push(new P('ADBE Text Document',{text,font:'TestSans',fontSize:60}));
    }
    sourceRectAtTime(){return {left:-60,top:-32,width:120,height:40};}
  }
  class ShapeLayer extends AVLayer{constructor(c,name){super(c,name);this.addProperty('ADBE Root Vectors Group');}}
  class LightLayer extends Layer{constructor(c,name){super(c,name);this.addProperty('ADBE Light Options Group');this.threeDLayer=true;}}
  class CameraLayer extends Layer{constructor(c,name){super(c,name);this.addProperty('ADBE Camera Options Group');this.threeDLayer=true;}}
  class CompItem{
    constructor(name,width,height,pa,duration,frameRate){
      Object.assign(this,{id:++id,name,width,height,duration,frameRate,time:0,frameDuration:1/frameRate,bgColor:[0,0,0],
        workAreaStart:0,workAreaDuration:duration,stack:[],markerProperty:new P('marker',null)});
      project.entries.push(this);
      this.layers={
        add:src=>new AVLayer(this,src.name,src),addText:text=>new TextLayer(this,text),addShape:()=>new ShapeLayer(this,'Shape'),
        addNull:()=>{const l=new AVLayer(this,'Null',new Footage('Null',100,100,true));l.nullLayer=true;return l;},
        addCamera:name=>new CameraLayer(this,name),addLight:name=>new LightLayer(this,name),
        addSolid:(rgb,name,w,h)=>new AVLayer(this,name,new Footage(name,w,h,true))
      };
    }
    get numLayers(){return this.stack.length;}
    layer(i){return this.stack[i-1];}
    openInViewer(){project.activeItem=this;}
    remove(){project.entries.splice(project.entries.indexOf(this),1);}
    saveFrameToPng(t,out){fs.writeFileSync(out.fsName,mockPNG(this.width,this.height));}
  }
  const q={rendering:false,list:[],get numItems(){return this.list.length;},item(i){return this.list[i-1];},
    items:{add(comp){
      const om={templates:['Test AVI','Test MP4'],file:new File(path.join(root,'default.avi')),
        applyTemplate(name){
          if(!this.templates.includes(name))throw Error('Unknown output template');
          this.file=new File(path.join(root,name==='Test MP4'?'default.mp4':'default.avi'));
        }};
      const item={comp,render:true,status:'QUEUED',numOutputModules:1,outputModule:()=>om,remove(){q.list.splice(q.list.indexOf(this),1);}};
      q.list.push(item);return item;
    }},
    render(){for(const item of this.list)if(item.render&&item.status==='QUEUED'){
      fs.writeFileSync(item.outputModule().file.fsName,Buffer.from('TEST-CONTAINER-NOT-REAL-VIDEO'.repeat(30)));
      item.status='DONE';item.render=true;
    }}};
  const project={entries:[],file:null,activeItem:null,bitsPerChannel:8,revision:1,renderQueue:q,rootFolder:new FolderItem(),
    get numItems(){return this.entries.length;},item(n){return this.entries[n-1];},itemByID(n){return this.entries.find(i=>i.id===n);},
    items:{addComp:(...args)=>new CompItem(...args)},importFile:io=>new Footage(io.file.name,1899,1899),
    save(out){this.file=out;fs.writeFileSync(out.fsName,Buffer.from('RIFX\x00\x00\x00\x40Egg!TEST-ONLY-NOT-AN-AEP'+'.'.repeat(40)));}};
  const log=[],scope={},fonts=[{postScriptName:'TestSans',familyName:'Test',styleName:'Regular'},{postScriptName:'MicrosoftYaHei',familyName:'微软雅黑',styleName:'Regular'}];
  let task,undo=0;
  const app={version:'26.0-test',isoLanguage:'zh_CN',isRenderEngine:renderEngine,isWatchFolder:watchFolder,project,fonts:{allFonts:[fonts],getFontsByPostScriptName:name=>fonts.filter(x=>x.postScriptName===name)},
    effects:[{displayName:'高斯模糊',matchName:'ADBE Gaussian Blur 2',category:'Blur'}],
    beginUndoGroup(){undo++;},endUndoGroup(){undo--;project.revision++;},
    preferences:{getPrefAsLong:()=>allowed?1:0},scheduleTask(str){task=str;return 7;},cancelTask(){task=null;}};
  const constants=s=>Object.fromEntries(s.split(' ').map(n=>[n,n]));
  const globals={app,File,Folder,AVLayer,ShapeLayer,CameraLayer,LightLayer,TextLayer,CompItem,FolderItem,SolidSource,ImportOptions,
    Shape:class{},MarkerValue:class{constructor(comment){this.comment=comment;}},
    KeyframeEase:class{constructor(speed,influence){this.speed=speed;this.influence=influence;}},
    ParagraphJustification:constants('LEFT_JUSTIFY CENTER_JUSTIFY RIGHT_JUSTIFY'),
    LightType:constants('AMBIENT POINT PARALLEL SPOT'),MaskMode:constants('NONE ADD INTERSECT SUBTRACT'),
    BlendingMode:constants('NORMAL ADD SCREEN MULTIPLY OVERLAY SOFT_LIGHT DIFFERENCE'),TrackMatteType:constants('ALPHA LUMA ALPHA_INVERTED LUMA_INVERTED'),
    PropertyType:{PROPERTY:1},PropertyValueType:types,KeyframeInterpolationType:{LINEAR:'L',BEZIER:'B',HOLD:'H'},
    ImportAsType:{FOOTAGE:1},RQItemStatus:{DONE:'DONE',QUEUED:'QUEUED'},
    alert:m=>log.push(m),$:{getenv:k=>k==='USERPROFILE'?userProfile:'',fileName:path.join(root,'Connect-AE.jsx'),global:scope,writeln:m=>log.push(m)}};
  const ctx=vm.createContext(globals,{codeGeneration:{strings:false,wasm:false}});
  const script=new vm.Script(jsx||source(root),{filename:'Connect-AE.jsx'});
  const start=()=>script.runInContext(ctx,{timeout:1200});
  const tick=()=>{if(task==='$.global.__LocalAE_MCP_v1.poll()')scope.__LocalAE_MCP_v1.poll();};
  start();
  return {app,project,q,log,tick,start,scope,get depth(){return undo;},get active(){return !!task;}};
}
module.exports={fixture,source,mockPNG};
