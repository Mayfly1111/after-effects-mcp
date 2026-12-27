// Start once via AfterFX.exe -r or File > Scripts > Run Script File.
// All modules and pending operations live in this closure. No input code is executed.
(function () {
#include "codec.jsxinc"
#include "contract.jsxinc"
#include "graphics.jsxinc"
#include "animation.jsxinc"
#include "host.jsxinc"
    var root=new File($.fileName).parent, registry="__LocalAE_MCP_v1";
    var data=aeJSON(), api=aeContract(), task=null,alive=true,busy=false;
    var box,assets,renders,env,host,session="",lastBeat=0,previous=$.global[registry];
    var diagnostic=false,stage="script loaded",build=2;
    function fail(msg){throw new Error(msg);}
    function now(){return new Date().getTime();}
    function validId(x){return typeof x==="string"&&/^[0-9a-f]{32}$/.test(x);}
    function pathOf(dir,name){return dir.fsName+"/"+name;}
    function child(dir,name){return new File(pathOf(dir,name));}
    function sub(dir,name,mustBeNew){
        var f=new Folder(pathOf(dir,name));
        if(f.alias||(f.exists&&mustBeNew))fail("Unexpected directory: "+name);
        if(!f.exists&&!f.create())fail("Cannot create directory: "+name);
        if(f.alias||f.parent.fsName!==dir.fsName)fail("Directory changed: "+name);
        return f;
    }
    function read(f,limit){
        if(!f.exists||f.alias||f.length>limit)fail("Invalid bridge file.");
        f.encoding="UTF-8";
        if(!f.open("r"))fail("Cannot open request.");
        try{return data.parse(f.read().replace(/^\uFEFF/,""));}finally{f.close();}
    }
    function send(name,value,replace){
        var f=child(box,name),tmp=child(box,name+"."+session+".writing"),raw=data.stringify(value);
        if(raw.length>1900000)fail("Response too large. Reduce limit.");
        if(tmp.alias||tmp.exists||f.alias||(!replace&&f.exists))fail("Unexpected bridge output.");
        tmp.encoding="UTF-8";
        if(!tmp.open("w"))fail("Cannot write to bridge folder.");
        try{
            try{if(!tmp.write(raw))fail("Failed writing response.");}finally{tmp.close();}
            if(replace&&f.exists&&!f.remove())fail("Cannot refresh bridge status.");
            if(!tmp.rename(name))fail("Cannot publish bridge response.");
        }catch(e){if(tmp.exists)tmp.remove();throw e;}
    }
    function heartbeat(){
        var stamp=now();
        if(stamp-lastBeat<10000)return;
        send("ready.json",{session:session,version:api.version,build:build,ae:String(app.version),updated:stamp},true);
        lastBeat=stamp;
    }
    function stop(){
        alive=false;
        if(task!==null){try{app.cancelTask(task);}catch(ignore){}task=null;}
        var f=child(box,"ready.json");
        try{if(f.exists&&read(f,4096).session===session)f.remove();}catch(ignore2){}
    }
    function execute(f,id){
        var req,out={id:id,session:session,ok:false},dest="out-"+id+".json",nowMs=now();
        try{
            req=read(f,480000);
            if(!req||req.id!==id||req.session!==session)fail("Stale or mismatched connection. Refresh ae_status.");
            if(typeof req.expires!=="number"||req.expires<nowMs||req.expires>nowMs+61000)fail("Expired AE request.");
            if(typeof req.key!=="string"||!api.has(api.byName,req.key))fail("Unknown operation.");
            if(child(box,dest).exists)fail("Request already answered.");
            // Claim the input before doing anything that changes a project.
            if(!f.remove())return;
            out.result=host.call(req.key,req.args,id);out.ok=true;
        }catch(e){
            out.error=String(e.message||e).slice(0,1200)+(e.line?" [line "+e.line+"]":"");
            try{if(f.exists&&!f.alias)f.remove();}catch(ignore){}
        }
        try{send(dest,out,false);}catch(encodingError){
            try{send(dest,{id:id,session:session,ok:false,error:String(encodingError)},false);}catch(ignoreWrite){}
        }
    }
    function poll(){
        if(!alive||busy)return;
        busy=true;
        try{
            heartbeat();
            var files=box.getFiles("in-*.json"),i,m;
            for(i=0;i<files.length&&alive;i++){
                m=/^in-([a-f0-9]{32})\.json$/.exec(files[i].name);
                if(m&&files[i] instanceof File&&!files[i].alias){execute(files[i],m[1]);break;}
            }
        }catch(e){$.writeln("AE MCP: "+String(e));}finally{busy=false;}
    }
    function start(){
        stage="version and scripting permission";
        if(parseFloat(app.version)<23)fail("After Effects 23.0 or newer is required.");
        if(!app.preferences.getPrefAsLong("Main Pref Section","Pref_SCRIPTING_FILE_NETWORK_SECURITY"))
            fail("请在 AE 的「编辑 > 首选项 > 脚本和表达式」中启用「允许脚本写入文件和访问网络」，再运行 Connect-AE.jsx。\nEnable Allow Scripts to Write Files and Access Network in Scripting & Expressions.");
        stage="existing connection";
        if(previous&&previous.active()){
            if(previous.root!==root.fsName)fail("An AE MCP bridge is running from another folder. Disconnect it first.");
            if(previous.build!==build)fail("请先在工具目录运行 Disconnect-AE.cmd，再重新运行连接脚本。现有工程会保留，旧的合成句柄将失效。");
            previous.refresh();return;
        }
        stage="local folders";
        box=sub(root,"bridge");assets=sub(root,"assets");renders=sub(root,"renders");
        for(var i=0;i<8;i++)session+=("000"+Math.floor(Math.random()*65536).toString(16)).slice(-4);
        env={session:session,stop:stop,
            output:function(id,ext){
                if(!validId(id)||(ext!=="png"&&ext!=="aep"))fail("Invalid output.");
                var f=child(renders,"AE-"+id+"."+ext);
                if(f.exists||f.alias||f.parent.fsName!==renders.fsName)fail("Output path is not new.");
                return f;
            },
            renderFolder:function(id){
                if(!validId(id))fail("Invalid render ID.");
                return sub(renders,"AE-"+id,true);
            },
            asset:function(name){
                if(!api.asset(name))fail("Invalid asset name.");
                var f=child(assets,name);
                if(!f.exists||f.alias||f.parent.fsName!==assets.fsName||!f.length)fail("Missing, empty or linked asset.");
                return f;
            }};
        stage="native tool registration";
        host=aeHost(env);
        $.global[registry]={root:root.fsName,build:build,poll:poll,active:function(){return alive;},refresh:function(){lastBeat=0;heartbeat();}};
        try{
            stage="scheduled polling";
            task=app.scheduleTask("$.global.__LocalAE_MCP_v1.poll()",160,true);
            stage="ready.json";
            heartbeat();
        }catch(e){stop();throw e;}
    }
    function report(success,msg){
        var text="After Effects MCP · "+String(app.version)+"\n"+msg+"\n"+root.fsName;
        if(diagnostic){
            try{
                var log=child(sub(root,"reports"),"desktop-"+now()+".json");
                if(!log.exists&&!log.alias){
                    log.encoding="UTF-8";
                    if(log.open("w")){
                        try{log.write(data.stringify({ok:success,stage:stage,ae:String(app.version),message:msg}));}
                        finally{log.close();}
                    }
                }
            }catch(ignore){}
        }
        if(diagnostic||!success)alert(text);
    }
    try{
        start();
        if(diagnostic){
            stage="checking bridge file";
            var status=read(child(sub(root,"bridge"),"ready.json"),4096);
            if(!validId(status.session))fail("Invalid bridge status file.");
            stage="ready";
            report(true,"已写入并回读就绪文件。关闭本提示后运行 Test-AE.cmd 验证双向连接。");
        }
    }catch(e){report(false,stage+"\n"+String(e.message||e)+(e.line?"\nLine "+e.line:""));}
}());
