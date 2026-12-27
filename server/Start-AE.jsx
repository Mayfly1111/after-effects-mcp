// Fixed desktop entry point. Write a minimal progress log before loading the host.
(function(){
    var dir=new File($.fileName).parent, log=null,stage="loading",allowed=false;
    function record(msg){
        stage=msg;
        if(!log)return;
        if(log.open("a")){
            try{log.writeln(String(new Date().getTime())+"  "+msg);}finally{log.close();}
        }
    }
    try{
        allowed=app.preferences.getPrefAsLong("Main Pref Section","Pref_SCRIPTING_FILE_NETWORK_SECURITY");
        if(!allowed){
            alert("AE MCP\n请在「编辑 > 首选项 > 脚本和表达式」中允许脚本写入文件和访问网络，再运行 Connect-AE.cmd。");
            return;
        }
        var reports=new Folder(dir.fsName+"/reports");
        if(reports.alias||(!reports.exists&&!reports.create()))throw new Error("Cannot access reports folder.");
        var f=new File(reports.fsName+"/host-"+new Date().getTime()+".log");
        if(f.alias||f.exists)throw new Error("Unexpected log file.");
        log=f;log.encoding="UTF-8";
        record("After Effects "+String(app.version)+" / script launched");
        var entry=new File(dir.fsName+"/Connect-AE.jsx");
        if(!entry.exists||entry.alias||entry.parent.fsName!==dir.fsName)throw new Error("Cannot locate Connect-AE.jsx");
        record("Loading Connect-AE.jsx");
        $.evalFile(entry);
        var ready=new File(dir.fsName+"/bridge/ready.json");
        record(ready.exists?"Ready file published":"Ready file missing");
    }catch(e){
        var message=stage+" / "+String(e.message||e)+(e.line?" (line "+e.line+")":"");
        try{record("Error: "+message);}catch(ignore){}
        alert("AE MCP\n"+message);
    }
}());
