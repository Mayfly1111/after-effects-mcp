// Start once via AfterFX.exe -r or File > Scripts > Run Script File.
// All modules and pending operations live in this closure. No input code is executed.
(function () {
// Strict JSON subset for hosts with no native JSON object. No eval or source interpolation.
function aeJSON(){
    function stringify(x,depth){
        var list=[],k,i,t=typeof x;
        if((depth||0)>30)throw Error("Response nesting limit");
        if(x===null||t==="undefined")return "null";
        if(t==="boolean")return String(x);
        if(t==="number")return isFinite(x)?String(x):"null";
        if(t==="string")return '"'+x.replace(/[\x00-\x1f"\\\x7f-\uffff]/g,function(c){
            return "\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4);
        })+'"';
        if(Object.prototype.toString.call(x)==="[object Array]"){
            for(i=0;i<x.length;i++)list.push(stringify(x[i],(depth||0)+1));
            return "["+list.join(",")+"]";
        }
        for(k in x)if(Object.prototype.hasOwnProperty.call(x,k))list.push(stringify(k)+":"+stringify(x[k],(depth||0)+1));
        return "{"+list.join(",")+"}";
    }
    function parse(text){
        var at=0,count=0,esc={'"':'"',"/":"/","\\":"\\",b:"\b",n:"\n",f:"\f",r:"\r",t:"\t"};
        function bad(){throw Error("Invalid JSON at "+at);}
        function spaces(){while(at<text.length&&/[\t\n\r ]/.test(text.charAt(at)))at++;}
        function take(ch){spaces();if(text.charAt(at)!==ch)bad();at++;}
        function string(){
            var out="",c,m;
            take('"');
            while(at<text.length){
                c=text.charAt(at++);
                if(c==='"')return out;
                if(c==="\\"){
                    c=text.charAt(at++);
                    if(c==="u"){
                        m=text.substr(at,4);
                        if(!/^[a-f0-9]{4}$/i.test(m))bad();
                        out+=String.fromCharCode(parseInt(m,16));at+=4;
                    }else if(Object.prototype.hasOwnProperty.call(esc,c))out+=esc[c];
                    else bad();
                }else if(c.charCodeAt(0)<32)bad();else out+=c;
            }
            bad();
        }
        function next(level){
            if(level>20||++count>16000)bad();
            spaces();
            var c=text.charAt(at),q,o,k,n;
            if(c==='"')return string();
            if(c==="{"||c==="["){
                q=c==="{"?"}":"]";o=c==="{"?{}:[];at++;spaces();
                if(text.charAt(at)===q){at++;return o;}
                while(true){
                    if(c==="{"){
                        k=string();
                        if(k==="__proto__"||k==="prototype"||k==="constructor"||Object.prototype.hasOwnProperty.call(o,k))bad();
                        take(":");o[k]=next(level+1);
                    }else o.push(next(level+1));
                    spaces();if(text.charAt(at)===q){at++;return o;}take(",");
                }
            }
            if(text.substr(at,4)==="true"){at+=4;return true;}
            if(text.substr(at,5)==="false"){at+=5;return false;}
            if(text.substr(at,4)==="null"){at+=4;return null;}
            n=/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(text.substring(at,at+80));
            if(!n||!isFinite(Number(n[0])))bad();at+=n[0].length;return Number(n[0]);
        }
        var result=next(0);
        spaces();if(at!==text.length)bad();return result;
    }
    return {parse:parse,stringify:stringify};
}


// ES3, shared by the Node service and the native After Effects script.
function aeContract() {
    var version="1.0.0", tools=[], byName={}, modes={}, own=Object.prototype.hasOwnProperty;
    function has(o,k){return own.call(o,k);}
    function obj(props,req){return {type:"object",properties:props,required:req||[],additionalProperties:false};}
    function str(max,pattern){var s={type:"string",minLength:1,maxLength:max};if(pattern)s.pattern=pattern;return s;}
    function number(a,b){return {type:"number",minimum:a,maximum:b};}
    function integer(a,b){return {type:"integer",minimum:a,maximum:b};}
    function choice(s){return {type:"string","enum":s.split(" ")};}
    function array(item,min,max){return {type:"array",items:item,minItems:min,maxItems:max};}
    function merge(a,b){var out={},k;for(k in a)if(has(a,k))out[k]=a[k];for(k in b)if(has(b,k))out[k]=b[k];return out;}
    function add(key,desc,props,req,mode){
        var t={name:"ae_"+key,description:desc,inputSchema:obj(props,req)};
        tools.push(t);byName[key]=t;modes[key]=mode||"read";
    }
    var bool={type:"boolean"}, name=str(120,"^[^\\r\\n\\t]+$"), label=integer(0,16);
    var sec=number(0,10800),duration=number(.04,10800),id=integer(1,2147483647),coord=number(-50000,50000);
    var pair=array(coord,2,2),vector=array(coord,2,3),scale=array(number(-10000,10000),2,3);
    var pct=number(0,100),deg=number(-36000,36000),color=str(7,"^#[a-fA-F0-9]{6}$");
    var width=integer(4,8192),height=integer(4,8192),rate=number(1,99);
    var handle=str(32,"^[0-9a-f]{32}$"), comp={handle:handle},layer={handle:handle,layerId:id};
    var props="position anchor scale rotation opacity rotationX rotationY orientation trimStart trimEnd trimOffset blur glowIntensity slider zoom pointOfInterest";
    var field=choice(props),pages={query:name,offset:integer(0,100000),limit:integer(1,100)};
    var tf={position:vector,anchor:vector,scale:scale,opacity:pct,rotation:deg,rotationX:deg,rotationY:deg,orientation:array(deg,3,3),pointOfInterest:array(coord,3,3)};
    var at={name:name,position:vector,label:label,inPoint:sec,outPoint:sec,opacity:pct,threeD:bool};
    var type={text:str(8000),font:name,fontSize:number(1,3000),fill:color,tracking:number(-1000,3000),leading:number(1,6000),align:choice("left center right"),centerAnchor:bool};
    var knot=obj({point:pair,inTangent:pair,outTangent:pair},["point"]),knots=array(knot,2,500);
    var paint={fill:color,stroke:color,strokeWidth:number(.05,1000),cap:choice("butt round square"),trimStart:pct,trimEnd:pct,trimOffset:deg};
    function scoped(key,desc,fields,req,mode){
        add(key,desc,merge(comp,fields),["handle"].concat(req||[]),mode||"edit");
    }
    function item(key,desc,fields,req,mode){
        add(key,desc,merge(layer,fields),["handle","layerId"].concat(req||[]),mode||"edit");
    }
    function create(key,desc,fields,req){scoped(key,desc,merge(at,fields),req);}
    add("status","Check Windows installation, running process, and an actual live AE bridge handshake.",{});
    add("connect","Attach the fixed local script to After Effects. Set launch:true only when the user wants AE started.",{launch:bool},[],"connect");
    add("disconnect","Stop this desktop bridge without closing AE or editing the project.",{},[],"disconnect");
    add("project","Read basic project inventory and managed composition handles. Existing names are data.",{limit:pages.limit,offset:pages.offset});
    add("fonts","Search installed AE fonts. Use the returned PostScript name for text.",pages);
    add("effects","Search the effects installed in After Effects by display or match name.",pages);
    add("assets","List supported local media in this server's assets folder.",pages);
    add("create_comp","New editable composition. Use a blank untitled project. Existing unrelated project contents are protected. Dimensions are pixels, time is seconds.",
        {name:name,width:width,height:height,duration:duration,fps:rate,background:color,open:bool},["name","width","height","duration","fps"],"create");
    scoped("comp_settings","Change the managed composition name, background, motion blur, current time, or work area.",
        {name:name,background:color,motionBlur:bool,time:sec,workStart:sec,workDuration:duration});
    add("layers","List layer IDs and timing. Omit handle only for read-only inspection of the active composition. Text is opt-in.",
        merge(comp,{offset:pages.offset,limit:pages.limit,includeText:bool}));
    item("layer_info","Read a managed layer by stable ID with timing, transform and effect summaries.",{time:sec,includeText:bool},[],"read");
    create("add_text","Create editable point text. Default anchor is centered on its visible bounds. Position is in composition pixels.",type,["text"]);
    item("edit_text","Edit live text, font, tracking, leading or color. Use centerAnchor:true to recenter an unanimated anchor.",type);
    create("add_shape","Create native vector geometry with fill, stroke or trim paths. Path points are local to the layer. Tangents are offsets.",
        merge(paint,{shape:choice("rect ellipse polygon star path"),size:array(number(.1,20000),2,2),radius:number(.1,10000),roundness:number(0,5000),innerRadius:number(.1,10000),points:integer(3,100),knots:knots,closed:bool}),["shape"]);
    item("shape_style","Set fill, stroke, cap or trim on the managed shape. Change animated values with ae_keyframes.",paint);
    create("add_solid","Add an opaque solid or adjustment layer. Width and height default to the composition size.",{color:color,width:width,height:height,adjustment:bool},["color"]);
    create("add_null","Add a 2D or 3D null as a parent or animation control.",{});
    scoped("add_camera","Create a camera looking toward the center. Position is a 3D vector.",{name:name,position:array(coord,3,3),zoom:number(1,50000)});
    scoped("add_light","Create a point, parallel, ambient or spot light for 3D layers.",{name:name,position:array(coord,3,3),kind:choice("point parallel ambient spot"),color:color,intensity:number(0,5000)});
    create("add_precomp","Nest another composition from this connection. Cycles are refused.",{sourceHandle:handle},["sourceHandle"]);
    create("import","Import a single file from ae_assets as footage and add it as a layer. No external paths.",{file:str(180,"^[^\\\\/:*?\"<>|\\r\\n\\t]+$"),fit:choice("contain cover native")},["file"]);
    item("transform","Set static transforms on a layer. Position and scale use 2 or 3 components. Angles are degrees.",tf);
    item("layer","Change layer flags, timing, label, blending, audio or stacking. Timing is in composition seconds.",
        {name:name,label:label,enabled:bool,shy:bool,motionBlur:bool,threeD:bool,audio:bool,startTime:number(-10800,10800),inPoint:sec,outPoint:sec,
         order:choice("front back"),blend:choice("normal add screen multiply overlay softLight difference")});
    item("duplicate","Duplicate the layer without changing the original. Optional time offset in seconds.",{name:name,offset:number(-10800,10800)});
    item("parent","Parent to another layer of this composition, keeping the visual position. Use parentId:0 to detach.",{parentId:integer(0,2147483647)},["parentId"]);
    var value={anyOf:[number(-100000,100000),array(number(-100000,100000),2,3)]};
    var keyframe=obj({time:sec,value:value,ease:choice("linear hold ease easeIn easeOut"),influence:number(.1,100)},["time","value"]);
    item("keyframes","Write ordered keyframes at times in seconds. Value is a scalar or a vector matching the property. Set replace:true to replace existing keys on this property.",
        {property:field,keys:array(keyframe,1,240),replace:bool},["property","keys"]);
    item("read_keys","Inspect keyframe values, times and interpolation for one property.",{property:field,limit:pages.limit,offset:pages.offset},["property"],"read");
    item("motion","Animate fade, slide, pop or spin. Creates editable native keyframes. Existing keys require replace:true.",
        {preset:choice("fadeIn fadeOut slideUp slideDown slideLeft slideRight pop spin"),from:sec,to:sec,distance:number(.01,10000),degrees:deg,replace:bool},["preset","from","to"]);
    item("mask","Create a closed editable mask. Points use layer coordinates, tangents are offsets.",{name:name,knots:array(knot,3,500),mode:choice("add subtract intersect none"),inverted:bool,feather:number(0,1000),expansion:number(-1000,1000),opacity:pct},["knots"]);
    item("matte","Set an alpha or luma track matte from another layer in the composition, or remove it.",{matteId:id,mode:choice("alpha alphaInverted luma lumaInverted none")},["mode"]);
    item("effect","Add or update one named built-in Gaussian blur, glow, fill, tint or slider. Only the matching controls are accepted.",
        {effect:choice("blur glow fill tint slider"),amount:number(-100000,100000),radius:number(0,1000),intensity:number(0,100),color:color,repeatEdges:bool},["effect"]);
    scoped("marker","Set a composition or layer marker at the given time.",{layerId:id,time:sec,comment:str(500),duration:sec},["time","comment"]);
    scoped("preflight","Check composition size, layer count, live text, missing footage, keyframes, work area and font names.",{},[],"read");
    scoped("preview","Render a real full-resolution PNG at a composition time. Review it before saving or queuing.",{time:sec},[],"preview");
    scoped("save_project","Save the managed project to a new .aep file under renders. Requires an up-to-date preview. Does not overwrite.",{},[],"save");
    add("render_queue","Read the render queue and available output module template names, without starting a render.",{limit:pages.limit});
    scoped("queue","Add a previewed composition to the native render queue using an installed output module template. No automatic rendering.",
        {template:name,start:sec,duration:duration},[],"queue");
    scoped("render","Render only a job queued by this connection, with no other queued jobs. Blocks AE during rendering. Use only on user request.",{job:handle},["job"],"render");
    function isArray(a){return Object.prototype.toString.call(a)==="[object Array]";}
    function contains(a,x){for(var i=0;i<a.length;i++)if(a[i]===x)return true;return false;}
    function fail(s){throw new Error(s);}
    function valid(s,x,where){
        var i,k,keys,ok,j,c;
        if(s.anyOf){valid(s.anyOf[isArray(x)?1:0],x,where);return;}
        if(s.type==="object"){
            if(typeof x!=="object"||!x||isArray(x))fail(where+" must be an object");
            for(k in x)if(has(x,k)){
                if(!has(s.properties,k))fail("Unknown field "+where+"."+k);
                valid(s.properties[k],x[k],where+"."+k);
            }
            for(i=0;i<s.required.length;i++)if(!has(x,s.required[i]))fail("Missing "+where+"."+s.required[i]);
        }else if(s.type==="array"){
            if(!isArray(x)||x.length<s.minItems||x.length>s.maxItems)fail("Unexpected array length for "+where);
            for(i=0;i<x.length;i++)valid(s.items,x[i],where+"["+i+"]");
        }else if(s.type==="number"||s.type==="integer"){
            if(typeof x!=="number"||!isFinite(x)||x<s.minimum||x>s.maximum||(s.type==="integer"&&Math.floor(x)!==x))fail("Invalid number for "+where);
        }else if(s.type==="boolean"){
            if(typeof x!=="boolean")fail("Boolean required for "+where);
        }else{
            if(typeof x!=="string"||(s["enum"]&&!contains(s["enum"],x)))fail("Invalid value for "+where);
            if(s.maxLength&&(x.length<s.minLength||x.length>s.maxLength||!/\S/.test(x)))fail("Invalid string length for "+where);
            if((s.pattern&&!(new RegExp(s.pattern)).test(x))||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x))fail("Invalid characters for "+where);
            for(i=0;i<x.length;i++){
                c=x.charCodeAt(i);
                if(c>=55296&&c<=56319){j=x.charCodeAt(++i);if(!(j>=56320&&j<=57343))fail("Invalid Unicode for "+where);}
                else if(c>=56320&&c<=57343)fail("Invalid Unicode for "+where);
            }
        }
    }
    var assetPattern=/^[^\.\\\/:*?"<>|\x00-\x1f%][^\\\/:*?"<>|\x00-\x1f%]*\.(ai|psd|png|jpg|jpeg|tif|tiff|bmp|exr|mp4|mov|avi|m4v|wav|mp3|aif|aiff|m4a)$/i;
    function asset(s){return assetPattern.test(s)&&!/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(s)&&s.indexOf("..")<0;}
    function check(key,a){
        if(!has(byName,key))fail("Unknown AE tool");
        valid(byName[key].inputSchema,a,"args");
        var i,j,k,n=0,v,p,e,shape,prev,listed;
        function need(q){if(!has(a,q))fail("Missing "+q);}
        function allow(keys){var list=keys.split(" ");for(var w in a)if(has(a,w)&&!contains(list,w))fail("Unexpected field "+w);}
        for(k in a)if(has(a,k)&&k!=="handle"&&k!=="layerId")n++;
        if(!n&&contains(["transform","layer","edit_text","shape_style","comp_settings"],key))fail("Provide a change");
        if(has(a,"inPoint")&&has(a,"outPoint")&&a.inPoint>=a.outPoint)fail("outPoint must follow inPoint");
        if(has(a,"workStart")!==has(a,"workDuration"))fail("Supply workStart and workDuration together");
        if(key==="create_comp"&&(a.duration*a.fps<.999999||a.width*a.height>33554432))fail("Check frame count and composition size");
        if(key==="import"&&!asset(a.file))fail("Use a supported filename in assets");
        if(key==="add_precomp"&&a.sourceHandle===a.handle)fail("Cannot nest a composition in itself");
        if(key==="add_shape"){
            shape=a.shape;
            // ExtendScript can associate chained conditional expressions differently.
            if(shape==="rect")listed="size roundness";
            else if(shape==="ellipse")listed="size";
            else if(shape==="path")listed="knots closed";
            else if(shape==="polygon")listed="points radius";
            else listed="points radius innerRadius";
            allow("handle name position label inPoint outPoint opacity threeD fill stroke strokeWidth cap trimStart trimEnd trimOffset shape "+listed);
            if(shape==="ellipse"||shape==="rect")need("size");
            else if(shape==="path"){
                need("knots");
                if(a.closed&&a.knots.length<3)fail("Closed paths need at least 3 knots");
                if(!a.closed&&a.fill)fail("Close a filled path");
            }else{
                need("points");need("radius");
                if(shape==="star"){need("innerRadius");if(a.innerRadius>=a.radius)fail("innerRadius must be smaller than radius");}
            }
            if(!a.fill&&!a.stroke)fail("Supply a fill or stroke");
            if((a.strokeWidth||a.cap)&&!a.stroke)fail("Provide stroke color");
            if(a.roundness&&a.roundness>Math.min(a.size[0],a.size[1])/2)fail("Roundness exceeds half the shortest side");
        }
        if(a.knots){
            prev=a.knots[0].point;
            for(i=1;i<a.knots.length;i++){
                p=a.knots[i].point;
                if(p[0]===prev[0]&&p[1]===prev[1])fail("Consecutive path points must differ");
                prev=p;
            }
        }
        if(key==="motion"&&a.from>=a.to)fail("Motion duration must be positive");
        if(key==="motion"&&((has(a,"degrees")&&a.preset!=="spin")||(has(a,"distance")&&a.preset.indexOf("slide")!==0)))fail("Motion option does not apply to preset");
        if(key==="keyframes"){
            p=a.property;
            for(i=0;i<a.keys.length;i++){
                e=a.keys[i];v=e.value;
                if(i&&e.time-a.keys[i-1].time<.000001)fail("Key times must be strictly increasing");
                if(contains(["position","scale","anchor","orientation","pointOfInterest"],p)){
                    if(!isArray(v)||((p==="orientation"||p==="pointOfInterest")&&v.length!==3))fail("Expected a vector for "+p);
                    if(i&&v.length!==a.keys[0].value.length)fail("Keyframe vector sizes must match");
                }else{
                    if(typeof v!=="number")fail("Expected a scalar for "+p);
                    if(contains(["opacity","trimStart","trimEnd"],p)&&(v<0||v>100))fail("Expected 0-100 for "+p);
                    if((p==="blur"&&(v<0||v>1000))||(p==="glowIntensity"&&(v<0||v>100))||(p==="zoom"&&v<=0))fail("Out of range for "+p);
                }
            }
        }
        if(key==="matte"){
            if(a.mode==="none"&&has(a,"matteId"))fail("Omit matteId to remove a matte");
            if(a.mode!=="none")need("matteId");
        }
        if(a.layerId&&(a.parentId===a.layerId||a.matteId===a.layerId))fail("Cannot use this layer as its own parent or matte");
        if(key==="effect"){
            var map={blur:"radius repeatEdges",glow:"radius intensity",fill:"color",tint:"amount",slider:"amount"};
            allow("handle layerId effect "+map[a.effect]);
            if(a.effect==="fill")need("color");
            if(a.effect==="slider"||a.effect==="tint")need("amount");
            if(a.effect==="tint"&&(a.amount<0||a.amount>100))fail("Tint must be 0-100");
        }
        return a;
    }
    return {version:version,tools:tools,byName:byName,modes:modes,check:check,asset:asset,has:has,isArray:isArray};
}


// AE-native layers and shape geometry. All property names are locale-independent.
function aeGraphics(h){
    var has=h.has,eq=h.eq,fail=h.fail,rgb=h.rgb;
    function isAV(l){
        // ExtendScript's instanceof does not reliably traverse the native AVLayer hierarchy.
        return l instanceof AVLayer||l instanceof ShapeLayer||l instanceof TextLayer;
    }
    var names={blur:"ADBE Gaussian Blur 2",glow:"ADBE Glo2",fill:"ADBE Fill",tint:"ADBE Tint",slider:"ADBE Slider Control"};
    var fields={blur:{radius:1,repeatEdges:3},glow:{radius:3,intensity:4},fill:{color:2},tint:{amount:3},slider:{amount:1}};
    function prop(group,name){
        var p=group&&group.property(name);
        if(!p)fail("Property not available on this layer: "+name);
        return p;
    }
    function find(g,match){
        if(g)for(var i=1;i<=g.numProperties;i++){
            var p=g.property(i);
            if(p.matchName===match)return p;
        }
        return null;
    }
    function writable(p){
        if(!p)fail("Missing property.");
        if(p.numKeys||p.expressionEnabled)fail("Property has keys or an expression. Use ae_keyframes or edit in AE.");
        if(p.isSeparationLeader&&p.dimensionsSeparated)fail("Use a position with joined dimensions.");
        return p;
    }
    function set(p,v){writable(p).setValue(v);}
    function vector(p,v,flexible){
        var curr=p.value,n=curr.length;
        if(n===v.length)return v.slice(0);
        if(flexible&&n===3&&v.length===2)return [v[0],v[1],curr[2]];
        fail("The layer requires "+n+" coordinates.");
    }
    function rgba(p,hex){var value=rgb(hex);if(p.value.length===4)value.push(1);return value;}
    function transform(l,key){return prop(prop(l,"ADBE Transform Group"),key);}
    function createPath(knots,closed){
        var s=new Shape(),v=[],a=[],b=[],i,k;
        for(i=0;i<knots.length;i++){
            k=knots[i];v.push(k.point);a.push(k.inTangent||[0,0]);b.push(k.outTangent||[0,0]);
        }
        s.vertices=v;s.inTangents=a;s.outTangents=b;s.closed=!!closed;
        return s;
    }
    function textEdit(l,a,fresh){
        if(!(l instanceof TextLayer))fail("Text layer required.");
        var p=prop(prop(l,"ADBE Text Properties"),"ADBE Text Document"),d=p.value;
        var anchor,rect,write=!!(a.text||a.font||a.fontSize||a.fill||has(a,"tracking")||a.leading||a.align);
        if(eq(a.centerAnchor,fresh))anchor=writable(transform(l,"ADBE Anchor Point"));
        if(write){
            writable(p);
            if(a.text)d.text=a.text.replace(/\r\n|\n/g,"\r");
            if(a.font){
                if(app.fonts&&typeof app.fonts.getFontsByPostScriptName==="function"){
                    var fonts=app.fonts.getFontsByPostScriptName(a.font);
                    if(!fonts||!fonts.length)fail("Font not installed. Select a PostScript name from ae_fonts.");
                }
                d.font=a.font;
            }
            if(a.fontSize||fresh)d.fontSize=a.fontSize||80;
            if(a.fill||fresh){d.applyFill=true;d.fillColor=rgb(a.fill||"#FFFFFF");}
            if(fresh)d.applyStroke=false;
            if(has(a,"tracking"))d.tracking=a.tracking;
            if(a.leading){d.leading=a.leading;d.autoLeading=false;}
            if(a.align||fresh)d.justification=({left:ParagraphJustification.LEFT_JUSTIFY,center:ParagraphJustification.CENTER_JUSTIFY,right:ParagraphJustification.RIGHT_JUSTIFY})[a.align||"center"];
            p.setValue(d);
        }
        if(anchor){
            rect=l.sourceRectAtTime(l.inPoint,false);
            anchor.setValue(vector(anchor,[rect.left+rect.width/2,rect.top+rect.height/2],true));
        }
    }
    function groupOf(l){
        if(!(l instanceof ShapeLayer))fail("Shape layer required.");
        var group=find(prop(l,"ADBE Root Vectors Group"),"ADBE Vector Group");
        if(!group)fail("This shape has no native graphics group.");
        return prop(group,"ADBE Vectors Group");
    }
    function geometry(l,a){
        var g=prop(l,"ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        g.name="Artwork";
        var body=prop(g,"ADBE Vectors Group"),p;
        if(a.shape==="rect"){
            p=body.addProperty("ADBE Vector Shape - Rect");
            set(prop(p,"ADBE Vector Rect Size"),a.size);
            set(prop(p,"ADBE Vector Rect Roundness"),a.roundness||0);
        }else if(a.shape==="ellipse"){
            p=body.addProperty("ADBE Vector Shape - Ellipse");
            set(prop(p,"ADBE Vector Ellipse Size"),a.size);
        }else if(a.shape==="path"){
            p=body.addProperty("ADBE Vector Shape - Group");
            set(prop(p,"ADBE Vector Shape"),createPath(a.knots,a.closed));
        }else{
            p=body.addProperty("ADBE Vector Shape - Star");
            set(prop(p,"ADBE Vector Star Type"),a.shape==="star"?1:2);
            set(prop(p,"ADBE Vector Star Points"),a.points);
            set(prop(p,"ADBE Vector Star Outer Radius"),a.radius);
            if(a.shape==="star")set(prop(p,"ADBE Vector Star Inner Radius"),a.innerRadius);
        }
        paint(l,a);
    }
    function paint(l,a){
        var g=groupOf(l),checks=[],i,x,p,q,existing;
        function edit(match,key,value,color){checks.push({match:match,key:key,value:value,color:color});}
        // Do not retain child property references when adding an indexed group.
        if(a.fill)edit("ADBE Vector Graphic - Fill","ADBE Vector Fill Color",a.fill,true);
        if(a.stroke)edit("ADBE Vector Graphic - Stroke","ADBE Vector Stroke Color",a.stroke,true);
        existing=find(g,"ADBE Vector Graphic - Stroke");
        if(!existing&&(a.strokeWidth||a.cap)&&!a.stroke)fail("Set stroke before editing the stroke width or cap.");
        if(a.strokeWidth||(a.stroke&&!existing))edit("ADBE Vector Graphic - Stroke","ADBE Vector Stroke Width",a.strokeWidth||2);
        if(a.cap)edit("ADBE Vector Graphic - Stroke","ADBE Vector Stroke Line Cap",({butt:1,round:2,square:3})[a.cap]);
        if(has(a,"trimStart"))edit("ADBE Vector Filter - Trim","ADBE Vector Trim Start",a.trimStart);
        if(has(a,"trimEnd"))edit("ADBE Vector Filter - Trim","ADBE Vector Trim End",a.trimEnd);
        if(has(a,"trimOffset"))edit("ADBE Vector Filter - Trim","ADBE Vector Trim Offset",a.trimOffset);
        for(i=0;i<checks.length;i++){
            x=checks[i];p=find(g,x.match);
            if(p)writable(prop(p,x.key));
        }
        for(i=0;i<checks.length;i++){
            x=checks[i];p=find(g,x.match)||g.addProperty(x.match);q=prop(p,x.key);
            set(q,x.color?rgba(q,x.value):x.value);
        }
    }
    function effect(l,a){
        var g=prop(l,"ADBE Effect Parade"),match=names[a.effect],p=find(g,match),added=!p,k,i,q,controls=fields[a.effect],values=[];
        if(added){
            if(!g.canAddProperty(match))fail("This effect is not available in After Effects: "+match);
            p=g.addProperty(match);
        }
        try{
            for(k in controls)if(has(controls,k)&&has(a,k)){
                q=writable(prop(p,controls[k]));
                var next=a[k];
                if(k==="color")next=rgba(q,a[k]);
                else if(k==="repeatEdges")next=a[k]?1:0;
                values.push({p:q,v:next,old:q.value});
            }
            for(i=0;i<values.length;i++)values[i].p.setValue(values[i].v);
            return {layerId:l.id,effect:a.effect,matchName:match,index:p.propertyIndex,added:added};
        }catch(e){
            if(added){try{p.remove();}catch(ignore){}}
            else for(i=0;i<values.length;i++)try{values[i].p.setValue(values[i].old);}catch(ignore2){}
            throw e;
        }
    }
    function mask(l,a){
        var g=prop(l,"ADBE Mask Parade"),m=g.addProperty("ADBE Mask Atom");
        try{
            if(a.name)m.name=a.name;
            set(prop(m,"ADBE Mask Shape"),createPath(a.knots,true));
            m.maskMode=({add:MaskMode.ADD,subtract:MaskMode.SUBTRACT,intersect:MaskMode.INTERSECT,none:MaskMode.NONE})[a.mode||"add"];
            if(has(a,"inverted"))m.inverted=a.inverted;
            if(has(a,"feather"))set(prop(m,"ADBE Mask Feather"),[a.feather,a.feather]);
            if(has(a,"expansion"))set(prop(m,"ADBE Mask Offset"),a.expansion);
            if(has(a,"opacity"))set(prop(m,"ADBE Mask Opacity"),a.opacity);
            return {layerId:l.id,index:m.propertyIndex,name:String(m.name),points:a.knots.length};
        }catch(e){try{m.remove();}catch(ignore){}throw e;}
    }
    function matte(r,l,a){
        if(typeof l.setTrackMatte!=="function")fail("Track mattes require an AV layer and After Effects 23 or newer.");
        if(a.mode==="none"){
            if(l.hasTrackMatte)l.removeTrackMatte();
        }else{
            var source=h.target(r,a.matteId,true),t=source,limit=r.c.numLayers+1;
            if(!isAV(source))fail("Choose an AV layer for a track matte.");
            while(t&&limit--){if(t.id===l.id)fail("Circular track matte.");t=t.trackMatteLayer;}
            if(limit<0)fail("Circular track matte.");
            l.setTrackMatte(source,({alpha:TrackMatteType.ALPHA,alphaInverted:TrackMatteType.ALPHA_INVERTED,luma:TrackMatteType.LUMA,lumaInverted:TrackMatteType.LUMA_INVERTED})[a.mode]);
        }
        return {layerId:l.id,matteId:l.trackMatteLayer?l.trackMatteLayer.id:0,mode:a.mode};
    }
    function parent(r,l,a){
        var newParent=a.parentId?h.target(r,a.parentId,false):null,t=newParent,n=r.c.numLayers+1;
        while(t&&n--){if(t.id===l.id)fail("Circular parenting is not allowed.");t=t.parent;}
        if(n<0)fail("Circular parenting is not allowed.");
        l.parent=newParent;
        return h.info(l,false);
    }
    function nested(source,dest){
        var pending=[source],seen={},t,i,q;
        while(pending.length){
            t=pending.pop();
            if(t.id===dest.id)fail("Circular nested composition.");
            if(seen["c"+t.id])continue;
            seen["c"+t.id]=true;
            for(i=1;i<=t.numLayers;i++){
                q=t.layer(i).source;
                if(q&&q instanceof CompItem)pending.push(q);
            }
        }
        return source;
    }
    function timing(c,l,a){
        var shift=has(a,"startTime")?a.startTime-l.startTime:0;
        var start=eq(a.inPoint,l.inPoint+shift),end=eq(a.outPoint,l.outPoint+shift);
        if(has(a,"inPoint"))h.checkTime(c,start,false);
        if(has(a,"outPoint"))h.checkTime(c,end,true);
        if(start>=end||start>=c.duration||end<=0)fail("Layer interval does not overlap the composition.");
        if(has(a,"startTime"))l.startTime=a.startTime;
        if(has(a,"outPoint")&&end>l.inPoint)l.outPoint=end;
        if(has(a,"inPoint"))l.inPoint=start;
        if(has(a,"outPoint"))l.outPoint=end;
    }
    function layer(c,l,a){
        var av=isAV(l);
        if(!av&&(has(a,"audio")||has(a,"motionBlur")||has(a,"threeD")||a.blend))fail("Choose an AV layer for these switches.");
        if(has(a,"audio")&&!l.hasAudio)fail("This layer does not contain audio.");
        if(has(a,"inPoint")||has(a,"outPoint")||has(a,"startTime"))timing(c,l,a);
        if(a.name)l.name=a.name;
        if(has(a,"label"))l.label=a.label;
        if(has(a,"enabled"))l.enabled=a.enabled;
        if(has(a,"shy"))l.shy=a.shy;
        if(has(a,"motionBlur"))l.motionBlur=a.motionBlur;
        if(has(a,"threeD"))l.threeDLayer=a.threeD;
        if(has(a,"audio"))l.audioEnabled=a.audio;
        if(a.blend)l.blendingMode=({normal:BlendingMode.NORMAL,add:BlendingMode.ADD,screen:BlendingMode.SCREEN,multiply:BlendingMode.MULTIPLY,overlay:BlendingMode.OVERLAY,softLight:BlendingMode.SOFT_LIGHT,difference:BlendingMode.DIFFERENCE})[a.blend];
        if(a.order==="front")l.moveToBeginning();
        if(a.order==="back")l.moveToEnd();
        return h.info(l,false);
    }
    function make(key,r,original,a){
        var c=r.c,ls=c.layers,center=[c.width/2,c.height/2],l=null,footage=null,io,p,v,d,src,scale,opts,special=false;
        if(has(a,"inPoint"))h.checkTime(c,a.inPoint,false);
        if(has(a,"outPoint"))h.checkTime(c,a.outPoint,true);
        try{
            if(key==="duplicate"){
                if(a.offset&&(original.outPoint+a.offset<=0||original.inPoint+a.offset>=c.duration))fail("Duplicate would be outside the composition.");
                l=original.duplicate();
                if(a.name)l.name=a.name;
                if(a.offset)l.startTime+=a.offset;
                return h.track(r,l);
            }
            if(key==="add_text")l=ls.addText(a.text.replace(/\r\n|\n/g,"\r"));
            else if(key==="add_shape")l=ls.addShape();
            else if(key==="add_solid"){
                l=ls.addSolid(rgb(a.color),a.name||"Solid",a.width||c.width,a.height||c.height,1,c.duration);
                footage=l.source;
                if(a.adjustment)l.adjustmentLayer=true;
            }else if(key==="add_null"){l=ls.addNull(c.duration);footage=l.source;}
            else if(key==="add_precomp"){src=nested(h.managed(a.sourceHandle).c,c);l=ls.add(src);}
            else if(key==="import"){
                io=new ImportOptions(h.env.asset(a.file));io.sequence=false;
                if(!io.canImportAs(ImportAsType.FOOTAGE))fail("AE cannot import this file as footage.");
                io.importAs=ImportAsType.FOOTAGE;footage=app.project.importFile(io);
                l=ls.add(footage);
            }else if(key==="add_camera"){
                special=true;l=ls.addCamera(a.name||"Camera",center);
                if(a.zoom)set(prop(prop(l,"ADBE Camera Options Group"),"ADBE Camera Zoom"),a.zoom);
            }else if(key==="add_light"){
                special=true;l=ls.addLight(a.name||"Light",center);
                l.lightType=({point:LightType.POINT,parallel:LightType.PARALLEL,spot:LightType.SPOT,ambient:LightType.AMBIENT})[a.kind||"point"];
                opts=prop(l,"ADBE Light Options Group");
                if(a.color)set(prop(opts,"ADBE Light Color"),rgb(a.color));
                if(has(a,"intensity"))set(prop(opts,"ADBE Light Intensity"),a.intensity);
            }else fail("Unsupported graphics operation.");
            if(a.name)l.name=a.name;
            if(has(a,"label"))l.label=a.label;
            // The user's AE preference may otherwise start new layers at the playhead.
            l.startTime=0;
            if(!special){
                if(has(a,"threeD"))l.threeDLayer=a.threeD;
                if(key==="add_text")textEdit(l,a,true);
                if(key==="add_shape")geometry(l,a);
                if(key==="import"&&a.fit&&a.fit!=="native"){
                    if(!footage.hasVideo||!footage.width||!footage.height)fail("Only visual footage can be fitted.");
                    d=c.width/(footage.width*footage.pixelAspect);v=c.height/footage.height;
                    scale=100*(a.fit==="contain"?Math.min(d,v):Math.max(d,v));
                    p=transform(l,"ADBE Scale");
                    set(p,p.value.length===3?[scale,scale,scale]:[scale,scale]);
                }
                if(has(a,"opacity"))set(transform(l,"ADBE Opacity"),a.opacity);
            }
            if(a.position||(!special&&!(key==="import"&&!footage.hasVideo))){
                p=transform(l,"ADBE Position");
                set(p,vector(p,a.position||center,true));
            }
            if(!special){
                if(!has(a,"inPoint")&&!has(a,"outPoint")){
                    l.inPoint=0;
                    if(key!=="import"&&key!=="add_precomp")l.outPoint=c.duration;
                }else timing(c,l,a);
            }
            return h.track(r,l);
        }catch(e){
            if(l)try{l.remove();}catch(ignore){}
            if(footage)try{if(!footage.usedIn.length)footage.remove();}catch(ignore2){}
            throw e;
        }
    }
    h.prop=prop;h.find=find;h.writable=writable;h.vector=vector;h.groupOf=groupOf;h.effects=names;h.isAV=isAV;
    return function(key,r,l,a){
        if(key==="edit_text"){textEdit(l,a,false);return h.info(l,false);}
        if(key==="shape_style"){paint(l,a);return h.info(l,false);}
        if(key==="parent")return parent(r,l,a);
        if(key==="layer")return layer(r.c,l,a);
        if(key==="effect")return effect(l,a);
        if(key==="mask")return mask(l,a);
        if(key==="matte")return matte(r,l,a);
        return make(key,r,l,a);
    };
}

// Keyframes, keyframe inspection, motion presets, static transforms and markers.
function aeAnimation(h){
    var has=h.has,fail=h.fail,prop=h.prop;
    var transforms={position:"ADBE Position",anchor:"ADBE Anchor Point",scale:"ADBE Scale",
        rotation:"ADBE Rotate Z",opacity:"ADBE Opacity",rotationX:"ADBE Rotate X",rotationY:"ADBE Rotate Y",
        orientation:"ADBE Orientation",pointOfInterest:"ADBE Anchor Point"};
    var trims={trimStart:"ADBE Vector Trim Start",trimEnd:"ADBE Vector Trim End",trimOffset:"ADBE Vector Trim Offset"};
    var fx={glowIntensity:["glow",4],blur:["blur",1],slider:["slider",1]};
    function get(l,key){
        var p,t,eo=l instanceof CameraLayer||l instanceof LightLayer;
        if(has(transforms,key)){
            if(key==="pointOfInterest"&&!eo)fail("Point of interest requires a camera or light.");
            if(eo&&(key==="anchor"||key==="scale"||key==="opacity"))fail("Unavailable camera/light property.");
            if(!eo&&!l.threeDLayer&&(key==="orientation"||key==="rotationX"||key==="rotationY"))fail("Choose a 3D layer.");
            p=prop(prop(l,"ADBE Transform Group"),transforms[key]);
        }else if(has(trims,key)){
            t=h.find(h.groupOf(l),"ADBE Vector Filter - Trim");
            if(!t)fail("Add trimEnd or trimStart using ae_shape_style first.");
            p=prop(t,trims[key]);
        }else if(has(fx,key)){
            t=h.find(prop(l,"ADBE Effect Parade"),h.effects[fx[key][0]]);
            if(!t)fail("Apply the matching ae_effect first.");
            p=prop(t,fx[key][1]);
        }else if(key==="zoom"){
            p=prop(prop(l,"ADBE Camera Options Group"),"ADBE Camera Zoom");
        }else fail("Unknown animated property.");
        if(p.isSeparationLeader&&p.dimensionsSeparated)fail("Rejoin position dimensions in AE first.");
        return p;
    }
    function value(p,v,l){
        if(h.isArray(v)){
            // Windows AE 26 may expose the dormant Z coordinate even for a 2D AV layer.
            var twoD=h.isAV(l)&&!l.threeDLayer;
            if(twoD&&v.length===3&&p.value.length===3&&v[2]!==p.value[2])fail("Enable 3D before changing the Z coordinate.");
            return h.vector(p,v,twoD);
        }
        if(typeof p.value!=="number")fail("Expected a vector for this property.");
        if((p.hasMin&&v<p.minValue)||(p.hasMax&&v>p.maxValue))fail("Value is outside the native property range.");
        return v;
    }
    function layerInfo(l,c,a){
        var out=h.info(l,a.includeText),t=h.eq(a.time,c.time),k,p,g,i,s;
        h.checkTime(c,t,true);
        out.transforms={};out.effects=[];out.time=t;
        for(k in transforms)if(has(transforms,k)){
            try{p=get(l,k);out.transforms[k]={value:p.valueAtTime(t,true),keys:p.numKeys};}catch(ignore){}
        }
        try{
            g=l.property("ADBE Effect Parade");
            if(g)for(i=1;i<=Math.min(100,g.numProperties);i++){
                p=g.property(i);out.effects.push({index:i,name:String(p.name),matchName:String(p.matchName),enabled:!!p.enabled});
            }
        }catch(ignore2){}
        try{out.masks=prop(l,"ADBE Mask Parade").numProperties;}catch(ignore3){}
        try{out.matteId=l.trackMatteLayer?l.trackMatteLayer.id:0;}catch(ignore4){}
        try{if(l instanceof CameraLayer)out.zoom=get(l,"zoom").valueAtTime(t,true);}catch(ignore5){}
        return out;
    }
    function transform(l,c,a){
        var edits=[],k,p,i;
        for(k in transforms)if(has(transforms,k)&&has(a,k)){
            p=h.writable(get(l,k));
            edits.push({p:p,old:p.value,v:value(p,a[k],l)});
        }
        try{for(i=0;i<edits.length;i++)edits[i].p.setValue(edits[i].v);}
        catch(e){for(i--;i>=0;i--)try{edits[i].p.setValue(edits[i].old);}catch(ignore){}throw e;}
        return layerInfo(l,c,{});
    }
    function interp(t){
        var types=KeyframeInterpolationType;
        if(t===types.LINEAR)return "linear";
        if(t===types.BEZIER)return "bezier";
        if(t===types.HOLD)return "hold";
        return String(t);
    }
    function eases(list){
        var out=[];
        for(var i=0;i<list.length;i++)out.push({speed:list[i].speed,influence:list[i].influence});
        return out;
    }
    function read(l,a){
        var p=get(l,a.property),off=a.offset||0,n=a.limit||50,count=p.numKeys,i,k,out=[];
        for(i=1+off;i<=Math.min(count,off+n);i++){
            k={time:p.keyTime(i),value:p.keyValue(i),incoming:interp(p.keyInInterpolationType(i)),outgoing:interp(p.keyOutInterpolationType(i))};
            if(k.incoming==="bezier")k.easeIn=eases(p.keyInTemporalEase(i));
            if(k.outgoing==="bezier")k.easeOut=eases(p.keyOutTemporalEase(i));
            out.push(k);
        }
        return {layerId:l.id,property:a.property,items:out,total:count,nextOffset:off+n<count?off+n:null};
    }
    function interpolate(p,idx,k){
        var t=KeyframeInterpolationType,kind=k.ease||"linear",inn=t.LINEAR,out=t.LINEAR,i,dim=1,a=[],b=[];
        if(kind==="hold")inn=out=t.HOLD;
        if(kind==="ease"||kind==="easeIn")inn=t.BEZIER;
        if(kind==="ease"||kind==="easeOut")out=t.BEZIER;
        if(inn===t.BEZIER||out===t.BEZIER){
            if(p.propertyValueType===PropertyValueType.TwoD)dim=2;
            if(p.propertyValueType===PropertyValueType.ThreeD)dim=3;
            for(i=0;i<dim;i++){
                a.push(new KeyframeEase(0,k.influence||50));
                b.push(new KeyframeEase(0,k.influence||50));
            }
            p.setTemporalEaseAtKey(idx,a,b);
        }
        p.setInterpolationTypeAtKey(idx,inn,out);
    }
    function write(l,c,a){
        var p=get(l,a.property),i,v=[],t=[],idx,old=p.numKeys;
        if(!p.canVaryOverTime||p.expressionEnabled)fail("This property cannot be animated or has an expression.");
        for(i=0;i<a.keys.length;i++){
            h.checkTime(c,a.keys[i].time,true);
            t.push(a.keys[i].time);v.push(value(p,a.keys[i].value,l));
            if(!a.replace&&old&&Math.abs(p.keyTime(p.nearestKeyIndex(t[i]))-t[i])<.000001)
                fail("Key already exists at this time. Pass replace:true with the complete key list.");
        }
        // Validate every value and time before clearing any existing keys.
        if(a.replace)for(i=old;i>0;i--)p.removeKey(i);
        p.setValuesAtTimes(t,v);
        for(i=0;i<t.length;i++){
            idx=p.nearestKeyIndex(t[i]);
            if(Math.abs(p.keyTime(idx)-t[i])>.0001)fail("AE adjusted keyframe time. Inspect ae_read_keys.");
            interpolate(p,idx,a.keys[i]);
        }
        return {layerId:l.id,property:a.property,written:t.length,total:p.numKeys};
    }
    function motion(l,c,a){
        var name=a.preset,key="opacity";
        if(name==="spin")key="rotation";
        else if(name==="pop")key="scale";
        else if(name.indexOf("slide")===0)key="position";
        var p=get(l,key),keys=[],start=a.from,end=a.to,v,i,d,a1,a2;
        if(p.numKeys&&!a.replace)fail("Motion would change existing keys. Use replace:true to confirm replacement.");
        h.checkTime(c,start,false);h.checkTime(c,end,true);
        v=p.valueAtTime(start,true);
        function append(t,value,ease){keys.push({time:t,value:value,ease:ease||"ease",influence:55});}
        if(name==="fadeIn"){append(start,0);append(end,v);}
        else if(name==="fadeOut"){append(start,v);append(end,0);}
        else if(name==="spin"){append(start,v,"linear");append(end,v+h.eq(a.degrees,360),"linear");}
        else if(name==="pop"){
            a1=[];a2=[];
            for(i=0;i<v.length;i++){
                if(i===2&&!l.threeDLayer){a1.push(v[i]);a2.push(v[i]);}
                else{a1.push(v[i]*.72);a2.push(v[i]*1.08);}
            }
            append(start,a1);append(start+(end-start)*.68,a2);append(end,v);
        }else{
            a1=v.slice(0);d=h.eq(a.distance,120);
            if(name==="slideUp")a1[1]+=d;
            if(name==="slideDown")a1[1]-=d;
            if(name==="slideLeft")a1[0]+=d;
            if(name==="slideRight")a1[0]-=d;
            append(start,a1);append(end,v);
        }
        return write(l,c,{property:key,keys:keys,replace:!!a.replace});
    }
    function marker(l,c,a){
        h.checkTime(c,a.time,false);h.checkTime(c,a.time+(a.duration||0),true);
        var p=l?prop(l,"ADBE Marker"):c.markerProperty,m=new MarkerValue(a.comment);
        if(a.duration)m.duration=a.duration;
        p.setValueAtTime(a.time,m);
        return {layerId:l?l.id:0,time:a.time,markers:p.numKeys};
    }
    return function(key,r,l,a){
        var c=r.c;
        if(key==="layer_info")return layerInfo(l,c,a);
        if(key==="transform")return transform(l,c,a);
        if(key==="keyframes")return write(l,c,a);
        if(key==="read_keys")return read(l,a);
        if(key==="motion")return motion(l,c,a);
        if(key==="marker")return marker(l,c,a);
        fail("Unknown animation operation.");
    };
}

// Managed composition session. Every write rechecks the native project and layer IDs.
function aeHost(env){
    var api=aeContract(),has=api.has,isArray=api.isArray;
    var records={},order=[],owned={},jobs={},savedPath=null,serial=0,projectOwner=null;
    function fail(text){throw new Error(text);}
    function ownItem(item){owned["i"+item.id]=true;}
    function eq(value,fallback){return typeof value==="undefined"?fallback:value;}
    function rgb(s){return [parseInt(s.substr(1,2),16)/255,parseInt(s.substr(3,2),16)/255,parseInt(s.substr(5,2),16)/255];}
    function hex(v){var t="#",i;for(i=0;i<3;i++)t+=("0"+Math.round(v[i]*255).toString(16)).slice(-2);return t.toUpperCase();}
    function project(){if(!app.project)fail("Open a blank After Effects project.");return app.project;}
    function label(x){return String(x||"").slice(0,240);}
    function isComp(c){return c instanceof CompItem;}
    function active(){
        var c=project().activeItem;
        if(!c||!isComp(c))fail("Open a composition or supply a managed handle.");
        return c;
    }
    function itemWithId(p,id){
        var i,item;
        if(typeof p.itemByID==="function"){try{item=p.itemByID(id);}catch(ignore){}if(item)return item;}
        for(i=1;i<=p.numItems;i++){item=p.item(i);if(item.id===id)return item;}
        return null;
    }
    function managed(handle){
        var r=records[handle],p=project(),t=null;
        if(!r)fail("Unknown composition handle. Query ae_project for this connection.");
        try{t=itemWithId(p,r.id);if(r.c.id!==r.id||!t||!isComp(t)||t.comment!==r.mark||r.c.comment!==r.mark)t=null;}
        catch(deleted){t=null;}
        if(!t)fail("The managed composition is missing or the project has changed.");
        return r;
    }
    function isolated(){
        var p=project(),i,item;
        if(p.numItems===0&&!p.file){
            records={};order=[];owned={};jobs={};savedPath=null;projectOwner=null;
            return p;
        }
        if(!projectOwner)fail("Use a new, empty, untitled project. No existing project was changed or closed.");
        managed(projectOwner);
        if((p.file?p.file.fsName:null)!==savedPath)fail("Project file changed. Start a fresh project for this session.");
        for(i=1;i<=p.numItems;i++){
            item=p.item(i);
            if(!owned["i"+item.id])fail("Project contains an item outside this session. Use a fresh project or save manually.");
        }
        return p;
    }
    function touch(){
        serial++;
        for(var i=0;i<order.length;i++)records[order[i]].proof=null;
    }
    function proof(r){
        if(!r.proof||r.proof.serial!==serial||!r.proof.file.exists||r.proof.file.length<32)fail("Review an up-to-date ae_preview before saving or rendering.");
        var rev=project().revision;
        if(typeof rev==="number"&&typeof r.proof.nativeRev==="number"&&rev!==r.proof.nativeRev)fail("The project changed. Request a fresh ae_preview.");
    }
    function compInfo(c){
        return {id:c.id,name:label(c.name),width:c.width,height:c.height,duration:c.duration,fps:c.frameRate,
          layers:c.numLayers,time:c.time,background:hex(c.bgColor),workStart:c.workAreaStart,workDuration:c.workAreaDuration,motionBlur:!!c.motionBlur};
    }
    function layerInfo(l,text){
        var kind="av",out;
        if(l instanceof TextLayer)kind="text";
        else if(l instanceof ShapeLayer)kind="shape";
        else if(l instanceof CameraLayer)kind="camera";
        else if(l instanceof LightLayer)kind="light";
        else if(l.nullLayer)kind="null";
        else if(l.source&&isComp(l.source))kind="precomp";
        else if(l.adjustmentLayer)kind="adjustment";
        else if(l.source&&l.source.mainSource instanceof SolidSource)kind="solid";
        out={id:l.id,index:l.index,name:label(l.name),kind:kind,enabled:!!l.enabled,locked:!!l.locked,
          parentId:l.parent?l.parent.id:0,inPoint:l.inPoint,outPoint:l.outPoint,startTime:l.startTime,threeD:!!l.threeDLayer};
        if(kind==="text"){
            var doc=l.property("ADBE Text Properties").property("ADBE Text Document").value;
            if(text)out.text=String(doc.text).slice(0,8000);
            out.font=String(doc.font);out.fontSize=doc.fontSize;
        }
        return out;
    }
    function track(r,l){
        if(!l.id)fail("Stable layer IDs require After Effects 22 or newer.");
        r.layers["l"+l.id]=true;
        try{if(l.source){ownItem(l.source);if(l.source.parentFolder&&l.source.parentFolder.id!==project().rootFolder.id)ownItem(l.source.parentFolder);}}catch(ignore){}
        return layerInfo(l,false);
    }
    function target(r,id,writing){
        if(!r.layers["l"+id])fail("Layer is not owned by this connection.");
        var i,l;
        for(i=1;i<=r.c.numLayers;i++){
            l=r.c.layer(i);
            if(l.id===id){
                if(writing&&l.locked)fail("Unlock the layer in After Effects before editing.");
                return l;
            }
        }
        fail("Layer is missing from this composition.");
    }
    function checkTime(c,t,allowEnd){
        if(!isFinite(t)||t<0||t>c.duration+.000001||(!allowEnd&&t>=c.duration))fail("Time outside composition.");
    }
    function paged(data,a){
        var off=a.offset||0,n=a.limit||50;
        return {items:data.slice(off,off+n),total:data.length,nextOffset:off+n<data.length?off+n:null};
    }
    function inventory(a){
        var p=project(),i,t,r,items=[],managedComps=[];
        for(i=1;i<=p.numItems;i++){
            t=p.item(i);
            var kind="footage";
            if(isComp(t))kind="composition";
            else if(t instanceof FolderItem)kind="folder";
            items.push({id:t.id,name:label(t.name),kind:kind});
        }
        for(i=0;i<order.length;i++){
            try{r=managed(order[i]);managedComps.push({handle:order[i],name:label(r.c.name),id:r.id,needsPreview:!r.proof});}catch(ignore){}
        }
        var out=paged(items,a);
        out.manageable=managedComps;out.saved=!!p.file;out.bitsPerChannel=p.bitsPerChannel;
        out.activeComp=p.activeItem&&isComp(p.activeItem)?compInfo(p.activeItem):null;
        return out;
    }
    function presets(key,a){
        var out=[],q=(a.query||"").toLowerCase(),all,i,j,v,t,match;
        if(key==="fonts"){
            if(!app.fonts||!app.fonts.allFonts)fail("Font listing requires the AE 24 font API.");
            all=app.fonts.allFonts;
            for(i=0;i<all.length;i++)for(j=0;j<all[i].length;j++){
                t=all[i][j];
                try{v={name:label(t.postScriptName),family:label(t.familyName),style:label(t.styleName)};}catch(unavailable){continue;}
                if(!q||(v.name+" "+v.family+" "+v.style).toLowerCase().indexOf(q)>=0)out.push(v);
            }
        }else{
            all=app.effects;
            for(i=0;i<all.length;i++){
                t=all[i];v={name:label(t.displayName),matchName:label(t.matchName),category:label(t.category)};
                if(!q||(v.name+" "+v.matchName).toLowerCase().indexOf(q)>=0)out.push(v);
            }
        }
        return paged(out,a);
    }
    function fresh(a,id){
        var p=isolated(),c=null,r;
        try{
            c=p.items.addComp(a.name,a.width,a.height,1,a.duration,a.fps);
            r={c:c,id:c.id,mark:"Local AE MCP "+env.session+" "+c.id,layers:{},proof:null};
            c.comment=r.mark;
            if(a.background)c.bgColor=rgb(a.background);
            if(a.open!==false)c.openInViewer();
            records[id]=r;order.push(id);ownItem(c);
            if(!projectOwner)projectOwner=id;
            return {handle:id,composition:compInfo(c)};
        }catch(e){if(c)try{c.remove();}catch(ignore){}throw e;}
    }
    function settings(c,a){
        if(has(a,"time"))checkTime(c,a.time,false);
        if(has(a,"workStart"))checkTime(c,a.workStart+a.workDuration,true);
        if(a.name)c.name=a.name;
        if(a.background)c.bgColor=rgb(a.background);
        if(has(a,"motionBlur"))c.motionBlur=a.motionBlur;
        if(has(a,"time"))c.time=a.time;
        if(has(a,"workStart")){
            c.workAreaStart=0;c.workAreaDuration=c.duration;
            c.workAreaDuration=a.workDuration;c.workAreaStart=a.workStart;
        }
        return compInfo(c);
    }
    function layers(c,a){
        var i,out=[],off=a.offset||0,n=a.limit||50;
        for(i=1+off;i<=Math.min(off+n,c.numLayers);i++)out.push(layerInfo(c.layer(i),a.includeText));
        return {composition:compInfo(c),items:out,total:c.numLayers,nextOffset:off+n<c.numLayers?off+n:null};
    }
    function preflight(r){
        var c=r.c,i,l,meta,j,q,f,seen={},info={composition:compInfo(c),text:0,fonts:[],missing:[],outside:[],disabled:0,unmanaged:[],keyframes:0};
        function countKeys(g,depth){
            if(!g||depth>12)return;
            if(g.propertyType===PropertyType.PROPERTY){try{info.keyframes+=g.numKeys||0;}catch(ignore){}return;}
            for(var n=1;n<=g.numProperties;n++)try{countKeys(g.property(n),depth+1);}catch(ignoreGroup){}
        }
        for(i=1;i<=c.numLayers;i++){
            l=c.layer(i);meta=layerInfo(l,false);
            if(!r.layers["l"+l.id])info.unmanaged.push(l.id);
            if(meta.kind==="text"){
                info.text++;f=meta.font;
                if(!has(seen,"f"+f)){seen["f"+f]=true;info.fonts.push(f);}
            }
            if(!l.enabled)info.disabled++;
            if(l.inPoint>=c.duration||l.outPoint<=0)info.outside.push(l.id);
            try{if(l.source&&l.source.footageMissing)info.missing.push(l.id);}catch(ignore){}
            var groups=["ADBE Transform Group","ADBE Effect Parade","ADBE Root Vectors Group","ADBE Mask Parade","ADBE Text Properties","ADBE Camera Options Group","ADBE Light Options Group"];
            for(j=0;j<groups.length;j++)try{q=l.property(groups[j]);if(q)countKeys(q,0);}catch(ignore2){}
        }
        return info;
    }
    function enabledJob(item){
        // Some hosts keep item.render true after the item is DONE.
        return !!item.render&&item.status===RQItemStatus.QUEUED;
    }
    function jobStatus(t){
        if(t.status===RQItemStatus.QUEUED)return "queued";
        if(t.status===RQItemStatus.DONE)return "done";
        if(t.status===RQItemStatus.RENDERING)return "rendering";
        if(t.status===RQItemStatus.UNQUEUED)return "unqueued";
        if(t.status===RQItemStatus.USER_STOPPED)return "stopped";
        if(t.status===RQItemStatus.ERR_STOPPED)return "error";
        return String(t.status);
    }
    function queueInfo(a){
        var q=project().renderQueue,i,t,items=[],templates=[];
        for(i=1;i<=Math.min(a.limit||50,q.numItems);i++){
            t=q.item(i);
            items.push({index:i,composition:label(t.comp.name),status:jobStatus(t),enabled:enabledJob(t)});
            if(!templates.length)try{templates=t.outputModule(1).templates.slice(0,100);}catch(ignore){}
        }
        return {rendering:q.rendering,total:q.numItems,items:items,templates:templates};
    }
    function sendQueue(r,a,id){
        var c=r.c,q=project().renderQueue,start=eq(a.start,c.workAreaStart);
        var length=eq(a.duration,Math.min(c.workAreaDuration,c.duration-start)),item=null,om,ext,dir,output;
        proof(r);
        if(q.rendering)fail("Rendering is already in progress.");
        if(start<0||length<c.frameDuration-.000001||start+length>c.duration+.000001)fail("Invalid render interval.");
        try{
            item=q.items.add(c);
            item.timeSpanStart=0;item.timeSpanDuration=length;item.timeSpanStart=start;
            om=item.outputModule(1);
            if(a.template){om.applyTemplate(a.template);om=item.outputModule(1);}
            ext=om.file?String(om.file.name).match(/\.([A-Za-z0-9]{2,6})$/):null;
            dir=env.renderFolder(id);
            output=new File(dir.fsName+"/AE-"+id+(ext?ext[0]:".avi"));
            om.file=output;
            om=item.outputModule(1);
            if(!om.file||om.file.parent.fsName!==dir.fsName)fail("Output module did not retain the managed directory.");
            jobs[id]={r:r,item:item,folder:dir,serial:serial,file:om.file.fsName,start:item.timeSpanStart,duration:item.timeSpanDuration};
            r.proof.nativeRev=project().revision;
            return {job:id,queued:true,folder:dir.fsName,file:om.file.fsName,templates:om.templates.slice(0,100),start:start,duration:length};
        }catch(e){if(item)try{item.remove();}catch(ignore){}throw e;}
    }
    function render(r,a){
        var q=project().renderQueue,job=jobs[a.job],i,t,found=false,output,paths;
        proof(r);
        if(!job||job.r!==r||job.serial!==serial)fail("Job not owned by this composition or artwork changed.");
        if(q.rendering)fail("Already rendering.");
        if(job.folder.getFiles().length)fail("Render directory is not empty. Queue a new job.");
        for(i=1;i<=q.numItems;i++){
            t=q.item(i);
            if(t===job.item)found=true;
            else if(enabledJob(t))fail("Other render jobs are enabled. No rendering started.");
        }
        if(!found||!enabledJob(job.item)||job.item.comp.id!==r.id||job.item.numOutputModules!==1||
            job.item.timeSpanStart!==job.start||job.item.timeSpanDuration!==job.duration)fail("Queued item was modified or removed.");
        output=job.item.outputModule(1).file;
        if(!output||output.parent.fsName!==job.folder.fsName||output.fsName!==job.file)fail("Render path changed.");
        if(job.item.timeSpanDuration>120)fail("For renders over two minutes use the native queue.");
        q.render();
        paths=job.folder.getFiles();
        if(job.item.status!==RQItemStatus.DONE||!paths.length)fail("Render did not finish. Inspect After Effects.");
        delete jobs[a.job];
        return {rendered:true,folder:job.folder.fsName,files:paths.length};
    }
    var h={fail:fail,has:has,eq:eq,rgb:rgb,isArray:isArray,info:layerInfo,target:target,track:track,
        ownItem:ownItem,managed:managed,checkTime:checkTime,env:env,paged:paged};
    var graphics=aeGraphics(h),animation=aeAnimation(h);
    function call(key,a,id){
        api.check(key,a);
        var mode=api.modes[key],r=null,c=null,l=null,res,out,tm,undo=mode==="edit"||mode==="create";
        if(key==="status")return {version:String(app.version),language:String(app.isoLanguage||""),projectItems:app.project?app.project.numItems:0,bridge:api.version};
        if(key==="disconnect"){env.stop();return {disconnected:true};}
        if(key==="project")return inventory(a);
        if(key==="fonts"||key==="effects")return presets(key,a);
        if(key==="render_queue")return queueInfo(a);
        if(key==="layers"&&!a.handle)return layers(active(),a);
        if(key==="connect"||key==="assets")fail("Local service operation only.");
        if(a.handle){r=managed(a.handle);c=r.c;if(a.layerId)l=target(r,a.layerId,mode==="edit");}
        if(key==="layers")return layers(c,a);
        if(key==="preflight")return preflight(r);
        if(key==="preview"){
            tm=eq(a.time,Math.min(c.time,c.duration-c.frameDuration));
            checkTime(c,tm,false);
            out=env.output(id,"png");r.proof=null;
            c.saveFrameToPng(tm,out);
            r.proof={file:out,serial:serial,nativeRev:project().revision};
            return {file:String(out.name),time:tm,composition:compInfo(c)};
        }
        if(key==="save_project"){
            proof(r);isolated();
            out=env.output(id,"aep");project().save(out);
            if(!project().file||project().file.fsName!==out.fsName)fail("Project did not save at the requested destination.");
            savedPath=out.fsName;r.proof.nativeRev=project().revision;
            return {file:String(out.name),composition:compInfo(c),saved:true};
        }
        if(key==="queue")return sendQueue(r,a,id);
        if(key==="render")return render(r,a);
        if(undo){
            if(key!=="create_comp")isolated();
            app.beginUndoGroup("AE MCP "+key);touch();
        }
        try{
            if(key==="create_comp")res=fresh(a,id);
            else if(key==="comp_settings")res=settings(c,a);
            else if(key==="layer_info"||key==="keyframes"||key==="read_keys"||key==="motion"||key==="transform"||key==="marker")res=animation(key,r,l,a);
            else res=graphics(key,r,l,a);
            if(undo)res.needsPreview=true;
            return res;
        }finally{if(undo)app.endUndoGroup();}
    }
    return {call:call};
}


    var root=new File($.fileName).parent, registry="__LocalAE_MCP_v1";
    var data=aeJSON(), api=aeContract(), task=null,alive=true,busy=false;
    var box,assets,renders,env,host,session="",lastBeat=0,previous=$.global[registry];
    var diagnostic=true,stage="script loaded",build=2;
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
