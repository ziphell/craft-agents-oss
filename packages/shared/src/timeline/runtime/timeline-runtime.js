"use strict";(()=>{var Br="noto-sans-sc",Qt=Br;var en=[{id:"noto-sans-sc",label:"\u601D\u6E90\u9ED1\u4F53",family:"Noto Sans SC",aliases:["\u601D\u6E90\u9ED1\u4F53","Source Han Sans SC","Noto Sans CJK SC"],license:"OFL-1.1",category:"sans"},{id:"alibaba-puhuiti",label:"\u963F\u91CC\u5DF4\u5DF4\u666E\u60E0\u4F53",family:"Alibaba PuHuiTi 3.0",aliases:["\u963F\u91CC\u5DF4\u5DF4\u666E\u60E0\u4F53","Alibaba PuHuiTi","Alibaba PuHuiTi 2.0","Alibaba PuHuiTi 3.0"],license:"Alibaba PuHuiTi License (free commercial use)",category:"sans"},{id:"noto-serif-sc",label:"\u601D\u6E90\u5B8B\u4F53",family:"Noto Serif SC",aliases:["\u601D\u6E90\u5B8B\u4F53","Source Han Serif SC","Noto Serif CJK SC"],license:"OFL-1.1",category:"serif"},{id:"smiley-sans",label:"\u5F97\u610F\u9ED1",family:"Smiley Sans",aliases:["\u5F97\u610F\u9ED1"],license:"OFL-1.1",category:"display"},{id:"lxgw-wenkai",label:"\u971E\u9E5C\u6587\u6977",family:"LXGW WenKai",aliases:["\u971E\u9E5C\u6587\u6977"],license:"OFL-1.1",category:"serif"},{id:"sarasa-gothic",label:"\u66F4\u7EB1\u9ED1\u4F53",family:"Sarasa Gothic SC",aliases:["\u66F4\u7EB1\u9ED1\u4F53","Sarasa Gothic"],license:"OFL-1.1",category:"sans"},{id:"zcool-kuaile",label:"\u7AD9\u9177\u5FEB\u4E50\u4F53",family:"ZCOOL KuaiLe",aliases:["\u7AD9\u9177\u5FEB\u4E50\u4F53"],license:"OFL-1.1",category:"display"},{id:"zcool-qingke",label:"\u7AD9\u9177\u5E86\u79D1\u9EC4\u6CB9\u4F53",family:"ZCOOL QingKe HuangYou",aliases:["\u7AD9\u9177\u5E86\u79D1\u9EC4\u6CB9\u4F53"],license:"OFL-1.1",category:"display"},{id:"zcool-xiaowei",label:"\u7AD9\u9177\u5C0F\u8587",family:"ZCOOL XiaoWei",aliases:["\u7AD9\u9177\u5C0F\u8587"],license:"OFL-1.1",category:"serif"},{id:"ma-shan-zheng",label:"\u9A6C\u5584\u653F\u6BDB\u7B14\u6977\u4E66",family:"Ma Shan Zheng",aliases:["\u9A6C\u5584\u653F\u6BDB\u7B14\u6977\u4E66"],license:"OFL-1.1",category:"hand"},{id:"zhi-mang-xing",label:"\u5FD7\u83BD\u884C\u4E66",family:"Zhi Mang Xing",aliases:["\u5FD7\u83BD\u884C\u4E66"],license:"OFL-1.1",category:"hand"},{id:"long-cang",label:"\u9F99\u85CF\u4F53",family:"Long Cang",aliases:["\u9F99\u85CF\u4F53"],license:"OFL-1.1",category:"hand"},{id:"jetbrains-mono",label:"JetBrains Mono",family:"JetBrains Mono",aliases:["JetBrains Mono","JetBrainsMono"],license:"OFL-1.1",category:"mono"},{id:"noto-sans-mono",label:"Noto Sans Mono",family:"Noto Sans Mono",aliases:["Noto Sans Mono"],license:"OFL-1.1",category:"mono"}],It=e=>e.toLowerCase().replace(/^['"]|['"]$/g,"").replace(/[^a-z0-9\u3400-\u9fff]+/g,""),Lr=new Set(["\u5FAE\u8F6F\u96C5\u9ED1","microsoftyahei","microsoftyaheiui","\u5FAE\u8F6F\u6B63\u9ED1\u4F53","microsoftjhenghei","microsoftjhengheiui","\u82F9\u65B9","\u82F9\u65B9\u7B80\u4F53","\u82F9\u65B9\u7E41\u4F53","pingfang","pingfangsc","pingfangtc","pingfanghk","pingfangui","\u51AC\u9752\u9ED1\u4F53","\u51AC\u9752\u9ED1\u4F53\u7B80\u4F53\u4E2D\u6587","hiraginosansgb","hiraginosans","\u534E\u6587\u9ED1\u4F53","\u534E\u6587\u7EC6\u9ED1","\u534E\u6587\u5B8B\u4F53","\u534E\u6587\u6977\u4F53","\u534E\u6587\u4EFF\u5B8B","\u534E\u6587\u4E2D\u5B8B","\u534E\u6587\u7425\u73C0","\u534E\u6587\u5F69\u4E91","\u534E\u6587\u65B0\u9B4F","\u534E\u6587\u884C\u6977","\u534E\u6587\u96B6\u4E66","stheiti","stxihei","stsong","stkaiti","stfangsong","stzhongsong","sthupo","stcaiyun","stxinwei","stxingkai","stliti","\u5B8B\u4F53","simsun","\u65B0\u5B8B\u4F53","nsimsun","\u9ED1\u4F53","simhei","\u6977\u4F53","simkai","kaiti","\u4EFF\u5B8B","simfang","fangsong","\u7B49\u7EBF","dengxian","\u7EC6\u660E\u4F53","mingliu","\u65B0\u7EC6\u660E\u4F53","pmingliu","\u6807\u6977\u4F53","dfkaisb","\u96B6\u4E66","lisu","\u5E7C\u5706","youyuan","songtisc","songtihk","songtist","kaitisc","kaithk","heitisc","yuanti","yuantisc","sanfrancisco","sfpro","sfprodisplay","sfprotext","helveticaneue"].map(It)),Hr=["\u5FAE\u8F6F\u96C5\u9ED1","microsoftyahei","microsoftjhenghei","\u5FAE\u8F6F\u6B63\u9ED1\u4F53","\u82F9\u65B9","pingfang","\u51AC\u9752\u9ED1\u4F53","hiragino","\u65B9\u6B63","fangzheng","\u6C49\u4EEA","hanyi","\u9020\u5B57\u5DE5\u623F","\u534E\u5EB7","huakang","\u6587\u9F0E","arphic","\u8499\u7EB3","monotype","\u5B57\u9B42","\u4E0A\u9996","\u9510\u5B57"].map(It),Wr=[/^fz[a-z0-9]/,/^hy[a-z0-9]/,/^df[a-z0-9]/];function xi(e){if(typeof e!="string"||!e.trim())return!1;for(let t of e.split(",")){let n=It(t);if(n&&(Lr.has(n)||Hr.some(i=>i.length>0&&n.includes(i))||Wr.some(i=>i.test(n))))return!0}return!1}function kt(e){if(typeof e!="string"||!e.trim())return;let t=It(e.split(",")[0]??"");if(t)return en.find(n=>[n.id.replace(/-/g,""),n.id,n.family,n.label,...n.aliases].some(i=>It(i)===t))}var zr=en.map(e=>e.id);function rt(e){return kt(e)?.id}function lt(e){return`fontFamily "${e}" is not a project font id. Use one of: ${zr.join(", ")}. System fonts, CSS family stacks and generic families are refused \u2014 a fallback could pick a commercial system font.`}function jr(e){if(e==null||!e.trim())return en[0];let t=kt(e);if(!t)throw new Error(lt(e));return t}function _n(e){return jr(e).id}function Pt(e){return`CraftTimelineFont-${e}`}function ut(e){return/\s/.test(e)?`"${e}"`:e}function ot(e){if(!e||!e.trim())return ut(en[0].family);let t=kt(e);return t?ut(t.family):e.trim()}var ki=new Set(["string","multiline","number","boolean","enum","color","asset","list"]),tn=e=>typeof e=="number"&&Number.isFinite(e);function Gr(e,t){let n=[];if(!e||typeof e!="object")return{issues:[{code:"motion-param-invalid",path:t,message:`${t} must be an object.`}]};let i=e,o=typeof i.key=="string"?i.key.trim():"";o||n.push({code:"motion-param-key",path:t,message:`${t}.key must be a non-empty string.`});let s=typeof i.type=="string"?i.type:"";if(ki.has(s)||n.push({code:"motion-param-type",path:t,message:`${t}.type must be one of ${[...ki].join(", ")}.`}),n.length>0)return{issues:n};let r={key:o,type:s};if(typeof i.label=="string"&&i.label.trim()&&(r.label=i.label.trim()),typeof i.description=="string"&&i.description.trim()&&(r.description=i.description.trim()),tn(i.min)&&(r.min=i.min),tn(i.max)&&(r.max=i.max),tn(i.step)&&i.step>0&&(r.step=i.step),s==="enum"){let a=Array.isArray(i.options)?i.options.filter(d=>typeof d=="string"&&d.length>0):[];a.length===0&&n.push({code:"motion-param-options",path:t,message:`${t}.options must list enum values.`}),r.options=a}if(s==="number"&&r.min!==void 0&&r.max!==void 0&&r.min>r.max&&n.push({code:"motion-param-range",path:t,message:`${t}.min cannot exceed max.`}),i.default!==void 0&&n.length===0){let a=Ln(r,i.default);a.error?n.push({code:"motion-param-default",path:t,message:`${t}.default: ${a.error}`}):r.default=a.value}return n.length>0?{issues:n}:{def:r,issues:n}}function Mi(e,t,n){if(!Array.isArray(e))return n.push({code:"motion-params-invalid",path:t,message:`${t} must be an array.`}),[];let i=new Set,o=[];for(let[s,r]of e.entries()){let a=Gr(r,`${t}[${s}]`);if(n.push(...a.issues),!!a.def){if(i.has(a.def.key)){n.push({code:"motion-param-duplicate",path:`${t}[${s}]`,message:`Duplicate parameter key "${a.def.key}".`});continue}i.add(a.def.key),o.push(a.def)}}return o}function vi(e){let t=[];if(!e||typeof e!="object")return{manifest:null,issues:[{code:"motion-manifest-invalid",message:"component.json must be a JSON object."}]};let n=e;Array.isArray(n.contentParams)||t.push({code:"motion-content-params-required",path:"contentParams",message:"component.json must declare a contentParams array.",hint:"Declare headline/copy/points/assets a person may edit, even if the list is empty for pure decoration."});let i=Array.isArray(n.contentParams)?Mi(n.contentParams,"contentParams",t):[],o=n.params===void 0?[]:Mi(n.params,"params",t),s=new Set(i.map(a=>a.key));for(let[a,d]of o.entries())s.has(d.key)&&t.push({code:"motion-param-duplicate",path:`params[${a}]`,message:`Parameter "${d.key}" is declared in both contentParams and params.`});let r={contentParams:i,...o.length>0?{params:o}:{}};if(typeof n.version=="number"&&Number.isInteger(n.version)&&n.version>0?r.version=n.version:n.version!==void 0&&t.push({code:"motion-version-invalid",path:"version",message:"version must be a positive integer."}),n.three!==void 0&&(typeof n.three=="boolean"?r.three=n.three:t.push({code:"motion-three-invalid",path:"three",message:"three must be boolean."})),n.fontFamily!==void 0)if(typeof n.fontFamily=="string"){let a=rt(n.fontFamily);a?r.fontFamily=a:t.push({code:"motion-font-invalid",path:"fontFamily",message:lt(n.fontFamily),hint:"Use a project font id and put its .ttf/.otf in timelines/fonts/."})}else t.push({code:"motion-font-invalid",path:"fontFamily",message:"fontFamily must be a project font id string."});if(n.defaultDuration!==void 0){let a=Number(n.defaultDuration);Number.isFinite(a)&&a>0?r.defaultDuration=a:t.push({code:"motion-duration-invalid",path:"defaultDuration",message:"defaultDuration must be positive."})}if(n.defaultBox!==void 0){let a=n.defaultBox;a&&typeof a=="object"&&["x","y","w","h"].every(d=>tn(a[d]))?r.defaultBox={x:Math.min(1,Math.max(0,a.x)),y:Math.min(1,Math.max(0,a.y)),w:Math.min(1,Math.max(.01,a.w)),h:Math.min(1,Math.max(.01,a.h))}:t.push({code:"motion-box-invalid",path:"defaultBox",message:"defaultBox must have numeric x, y, w and h."})}return t.length>0?{manifest:null,issues:t}:{manifest:r,issues:[]}}function Bn(e){return[...e.contentParams,...e.params??[]]}function Ln(e,t){if(Array.isArray(t))return e.type!=="list"?{error:`expects ${e.type}`}:t.every(n=>typeof n=="string")?{value:[...t]}:{error:"list entries must be strings"};if(e.type==="list"){if(typeof t!="string")return{error:"expects a JSON string array"};try{let n=JSON.parse(t);return!Array.isArray(n)||!n.every(i=>typeof i=="string")?{error:"expects a JSON string array"}:{value:n}}catch{return{error:"expects a JSON string array"}}}if(e.type==="number"){let n=typeof t=="number"?t:typeof t=="string"&&t.trim()!==""?Number(t):NaN;return Number.isFinite(n)?e.min!==void 0&&n<e.min?{error:`must be at least ${e.min}`}:e.max!==void 0&&n>e.max?{error:`must be at most ${e.max}`}:{value:n}:{error:"expects a number"}}if(e.type==="boolean"){if(typeof t=="boolean")return{value:t};if(typeof t=="string"){let n=t.trim().toLowerCase();if(n==="true"||n==="1")return{value:!0};if(n==="false"||n==="0")return{value:!1}}return{error:"expects true or false"}}return typeof t!="string"?{error:"expects a string"}:e.type==="enum"?!e.options||!e.options.includes(t)?{error:`must be one of: ${(e.options??[]).join(", ")}`}:{value:t}:{value:t}}function wi(e){if(!e||typeof e!="object"||Array.isArray(e))return;let t={};for(let[n,i]of Object.entries(e)){let o=n.trim();o&&(typeof i=="string"||typeof i=="number"||typeof i=="boolean"||i===null?t[o]=i:Array.isArray(i)&&i.every(s=>typeof s=="string")&&(t[o]=[...i]))}return Object.keys(t).length>0?t:void 0}function Ti(e,t){let n={};for(let i of e?Bn(e):[])i.default!==void 0&&(n[i.key]=i.default);return t&&Object.assign(n,t),n}var nn={normal:{label:"\u6B63\u5E38"},multiply:{label:"\u6B63\u7247\u53E0\u5E95"},screen:{label:"\u6EE4\u8272"},overlay:{label:"\u53E0\u52A0"},darken:{label:"\u53D8\u6697"},lighten:{label:"\u53D8\u4EAE"},"soft-light":{label:"\u67D4\u5149"},difference:{label:"\u5DEE\u503C"}},Kr=new Set(Object.keys(nn)),ft=e=>typeof e=="string"&&Kr.has(e),Mt=e=>!e||e==="normal"?"source-over":e;var Wn={fade:{label:"\u6DE1\u5165"},"slide-left":{label:"\u5DE6\u6ED1\u5165"},"slide-right":{label:"\u53F3\u6ED1\u5165"},"slide-up":{label:"\u4E0A\u6ED1\u5165"},"slide-down":{label:"\u4E0B\u6ED1\u5165"},scale:{label:"\u7F29\u653E"},typewriter:{label:"\u6253\u5B57\u673A"}},rn=e=>e.kind==="text"||e.kind==="caption",Dt={subtitle:{label:"\u5B57\u5E55",box:{x:.08,y:.78,w:.84,h:.16},style:{fontSize:46,color:"#ffffff",align:"center",backgroundColor:"rgba(0, 0, 0, 0.45)",lineHeight:1.3}},title:{label:"\u6807\u9898",box:{x:.1,y:.36,w:.8,h:.28},style:{fontSize:96,color:"#ffffff",align:"center",bold:!0,strokeColor:"#000000",strokeWidth:4,lineHeight:1.15}},neon:{label:"\u82B1\u5B57",box:{x:.1,y:.4,w:.8,h:.2},style:{fontSize:84,color:"#7df9ff",align:"center",bold:!0,strokeColor:"#0a2a3a",strokeWidth:3,shadowColor:"#38f6ff",shadowBlur:24,lineHeight:1.15}},label:{label:"\u6807\u7B7E",box:{x:.06,y:.08,w:.4,h:.08},style:{fontSize:36,color:"#111111",align:"center",bold:!0,backgroundColor:"#ffe066",lineHeight:1.2}}},Si=new Set(Object.keys(Dt)),Ur=new Set(Object.keys(Wn)),Ei=e=>typeof e=="string"&&Si.has(e),te=(e,t,n)=>Math.min(n,Math.max(t,e)),j=e=>typeof e=="number"&&Number.isFinite(e)?e:void 0;function zn(e){let t=e.preset?Dt[e.preset]:void 0,n=e.box??t?.box??(e.kind==="media"?{x:.68,y:.06,w:.28,h:.28}:e.kind==="motion"?{x:0,y:0,w:1,h:1}:e.kind==="shape"?{x:.1,y:.3,w:.8,h:.4}:{x:.08,y:.78,w:.84,h:.16});return{x:te(n.x,0,1),y:te(n.y,0,1),w:te(n.w,.01,1),h:te(n.h,.01,1)}}function Ai(e){return{fontSize:48,color:"#ffffff",align:"center",lineHeight:1.3,...(e.preset?Dt[e.preset]:void 0)?.style,...e.style}}function on(e){return e.kind!=="media"||e.muted!==!1?0:te(e.volume??1,0,1)}var Ci=e=>1-Math.pow(1-e,3),vt={linear:e=>e,"ease-in":e=>e*e,"ease-out":Ci,"ease-in-out":e=>e<.5?4*e*e*e:1-Math.pow(-2*e+2,3)/2,back:e=>{if(e<=0)return 0;if(e>=1)return 1;let t=1.70158;return 1+(t+1)*Math.pow(e-1,3)+t*Math.pow(e-1,2)}},jn={none:{label:"\u65E0"},pulse:{label:"\u8109\u51B2"},float:{label:"\u6F02\u6D6E"},sway:{label:"\u6447\u6446"},spin:{label:"\u65CB\u8F6C"}},Vr=.2;function qr(e,t){let n={x:0,y:0,scale:1,rotate:0,opacity:1},i=e.keyframes;if(!i||i.length===0)return n;let o=[],s=n;for(let h of i)s={x:h.x??s.x,y:h.y??s.y,scale:h.scale??s.scale,rotate:h.rotate??s.rotate,opacity:h.opacity??s.opacity},o.push({...s,at:h.at,easing:h.easing??"linear"});if(t<=o[0].at)return o[0];let r=o[o.length-1];if(t>=r.at)return r;let a=0;for(let h=0;h<o.length-1;h++)if(t>=o[h].at&&t<o[h+1].at){a=h;break}let d=o[a],u=o[a+1]??d,f=u.at-d.at,p=f>0?te((t-d.at)/f,0,1):1,g=(vt[d.easing]??vt.linear)(p);return{x:d.x+(u.x-d.x)*g,y:d.y+(u.y-d.y)*g,scale:d.scale+(u.scale-d.scale)*g,rotate:d.rotate+(u.rotate-d.rotate)*g,opacity:d.opacity+(u.opacity-d.opacity)*g}}function sn(e,t){let n=(e.text??"").length,i=qr(e,t),o={opacity:i.opacity,offsetX:i.x,offsetY:i.y,scale:i.scale,rotate:i.rotate,visible:n},s=e.animation;if(!s)return o;let r=vt[s.easing??"ease-out"]??Ci,a=Math.max(0,s.inDuration??.4),d=Math.max(0,s.outDuration??.3),u=Math.max(0,s.delay??0),f=t<u?0:a>0?te((t-u)/a,0,1):1,p=d>0?te((t-(e.duration-d))/d,0,1):0,m=r(f),g=te(m,0,1),h=te(r(p),0,1),b=g*(1-h),c=te(s.distance??Vr,0,1),l=0,k=0,S=1,C=0,x=n,E=e.kind==="text"||e.kind==="caption";switch(s.preset){case"fade":break;case"slide-left":l=-c*(1-m)-c*h;break;case"slide-right":l=c*(1-m)+c*h;break;case"slide-up":k=-c*(1-m)-c*h;break;case"slide-down":k=c*(1-m)+c*h;break;case"scale":S=(.6+.4*m)*(1-.2*h);break;case"typewriter":E&&(x=Math.round(g*n));break;default:break}let T=s.loop??"none";if(T!=="none"&&t>=u){let Y=Math.max(.2,s.loopPeriod??2),G=g*(1-h),ne=Math.PI*2*Math.max(0,t-u)/Y;T==="pulse"?S*=1+.06*G*Math.sin(ne):T==="float"?k+=.025*G*Math.sin(ne):T==="sway"?C+=3*G*Math.sin(ne):T==="spin"&&(C+=360*((t-u)/Y)*g)}let $=s.preset==="typewriter"&&E?1-h:b;return{opacity:te($*i.opacity,0,1),offsetX:l+i.x,offsetY:k+i.y,scale:S*i.scale,rotate:C+i.rotate,visible:x}}function Oi(e,t){return e.filter(n=>t>=n.start&&t<n.start+n.duration)}function Hn(e){if(!e||typeof e!="object"||Array.isArray(e))return;let t=e;if(!Array.isArray(t.colors))return;let n=t.colors.filter(s=>typeof s=="string"&&s.trim().length>0).map(s=>s.trim()).slice(0,8);if(n.length<2)return;let i=j(t.angle),o;if(Array.isArray(t.stops)&&t.stops.length===n.length){let s=t.stops.map(r=>j(r));s.every(r=>r!==void 0)&&(o=s.map(r=>Math.min(1,Math.max(0,r))))}return{...i!==void 0?{angle:i}:{},colors:n,...o?{stops:o}:{}}}function Xr(e){let t=[],n="",i=0,o=null;for(let s of e){if(o){n+=s,s===o&&(o=null);continue}if(s==='"'||s==="'"){o=s,n+=s;continue}s==="("?i+=1:s===")"&&(i=Math.max(0,i-1)),s===","&&i===0?(t.push(n),n=""):n+=s}return t.push(n),t}function an(e){let t=e.trim(),n=/^linear-gradient\((.*)\)$/i.exec(t);if(!n)return;let i=Xr(n[1]??"").map(m=>m.trim()),o,s=0,r=/^(-?\d+(?:\.\d+)?)deg$/i.exec(i[0]??"");r&&(o=Number(r[1]),s=1);let a=[],d=[],u=!1;for(let m of i.slice(s)){if(!m)continue;let g=/^(.*?)\s+(-?\d+(?:\.\d+)?)%$/.exec(m);g&&g[1]?.trim()?(a.push(g[1].trim()),d.push(Math.min(1,Math.max(0,Number(g[2])/100))),u=!0):(a.push(m),d.push(void 0))}if(a.length<2)return;let f=a.slice(0,8),p=u?f.map((m,g)=>d[g]??(f.length>1?g/(f.length-1):0)):void 0;return{...o!==void 0?{angle:o}:{},colors:f,...p?{stops:p}:{}}}function Gn(e){let t=/^\s*(\d+(?:\.\d+)?)(?:px)?\s+(.+)$/.exec(e);if(!t)return;let n=Number(t[1]),i=t[2]?.trim();if(!(!(n>0)||!i))return{width:n,color:i}}function Yr(e){if(!e||typeof e!="object")return;let t=e,n={};if(typeof t.fontFamily=="string"&&t.fontFamily.trim()){let l=t.fontFamily.trim();n.fontFamily=rt(l)??l}let i=j(t.fontSize);i!==void 0&&i>0&&(n.fontSize=i);let o=j(t.fontWeight);o!==void 0&&o>=100&&o<=900&&(n.fontWeight=Math.round(o/100)*100);let s=j(t.letterSpacing);s!==void 0&&(n.letterSpacing=Math.min(200,Math.max(-50,s))),typeof t.color=="string"&&t.color.trim()&&(n.color=t.color.trim()),(t.align==="left"||t.align==="center"||t.align==="right")&&(n.align=t.align),typeof t.bold=="boolean"&&(n.bold=t.bold),typeof t.italic=="boolean"&&(n.italic=t.italic),typeof t.strokeColor=="string"&&t.strokeColor.trim()&&(n.strokeColor=t.strokeColor.trim());let r=j(t.strokeWidth);r!==void 0&&r>=0&&(n.strokeWidth=r);let a=Hn(t.gradient);a&&(n.gradient=a),typeof t.backgroundColor=="string"&&t.backgroundColor.trim()&&(n.backgroundColor=t.backgroundColor.trim());let d=Hn(t.backgroundGradient);d&&(n.backgroundGradient=d);let u=j(t.backgroundRadius);u!==void 0&&u>=0&&(n.backgroundRadius=Math.min(400,u));let f=Ri(t.backgroundStroke);f&&(n.backgroundStroke=f),(t.backgroundFit==="text"||t.backgroundFit==="box")&&(n.backgroundFit=t.backgroundFit);let p=j(t.backgroundPadding);p!==void 0&&p>=0&&(n.backgroundPadding=Math.min(200,p)),typeof t.shadowColor=="string"&&t.shadowColor.trim()&&(n.shadowColor=t.shadowColor.trim());let m=j(t.shadowBlur);m!==void 0&&m>=0&&(n.shadowBlur=m);let g=j(t.shadowOffsetX);g!==void 0&&(n.shadowOffsetX=Math.min(300,Math.max(-300,g)));let h=j(t.shadowOffsetY);h!==void 0&&(n.shadowOffsetY=Math.min(300,Math.max(-300,h)));let b=j(t.rotate);if(b!==void 0&&(n.rotate=Math.min(360,Math.max(-360,b))),t.underline&&typeof t.underline=="object"&&!Array.isArray(t.underline)){let l=t.underline,k=typeof l.color=="string"&&l.color.trim()?l.color.trim():void 0,S=j(l.width),C=j(l.offset),x={...k?{color:k}:{},...S!==void 0&&S>0?{width:Math.min(50,S)}:{},...C!==void 0?{offset:Math.min(100,Math.max(-50,C))}:{}};Object.keys(x).length>0&&(n.underline=x)}let c=j(t.lineHeight);return c!==void 0&&c>0&&(n.lineHeight=c),t.typesetting==="vertical"&&(n.typesetting="vertical"),Object.keys(n).length>0?n:void 0}function Ri(e){if(!e||typeof e!="object"||Array.isArray(e))return;let t=e,n=j(t.width),i=typeof t.color=="string"?t.color.trim():"";if(!(n===void 0||n<=0||!i))return{width:Math.min(100,n),color:i}}var Fi=new Set(Object.keys(vt)),Jr=new Set(Object.keys(jn));function Zr(e){if(!e||typeof e!="object")return;let t=e;if(typeof t.preset!="string"||!Ur.has(t.preset))return;let n=j(t.inDuration),i=j(t.outDuration),o=j(t.delay),s=j(t.distance),r=j(t.loopPeriod),a=typeof t.easing=="string"&&Fi.has(t.easing)?t.easing:void 0,d=typeof t.loop=="string"&&Jr.has(t.loop)?t.loop:void 0;return{preset:t.preset,...n!==void 0&&n>=0?{inDuration:Math.min(10,n)}:{},...i!==void 0&&i>=0?{outDuration:Math.min(10,i)}:{},...o!==void 0&&o>0?{delay:Math.min(30,o)}:{},...a?{easing:a}:{},...s!==void 0?{distance:te(s,0,1)}:{},...d?{loop:d}:{},...r!==void 0?{loopPeriod:te(r,.2,60)}:{}}}function Qr(e){if(!Array.isArray(e))return;let t=[];for(let n of e.slice(0,200)){if(!n||typeof n!="object"||Array.isArray(n))continue;let i=n,o=j(i.at);if(o===void 0||o<0)continue;let s={at:o},r=j(i.x),a=j(i.y),d=j(i.scale),u=j(i.rotate),f=j(i.opacity);r!==void 0&&(s.x=r),a!==void 0&&(s.y=a),d!==void 0&&(s.scale=te(d,0,20)),u!==void 0&&(s.rotate=te(u,-3600,3600)),f!==void 0&&(s.opacity=te(f,0,1)),typeof i.easing=="string"&&Fi.has(i.easing)&&(s.easing=i.easing),t.push(s)}if(t.length!==0)return t.sort((n,i)=>n.at-i.at),t}function eo(e){if(!e||typeof e!="object")return;let t=e,n=j(t.x),i=j(t.y),o=j(t.w),s=j(t.h);if(!(n===void 0||i===void 0||o===void 0||s===void 0))return{x:te(n,0,1),y:te(i,0,1),w:te(o,.01,1),h:te(s,.01,1)}}function to(e){if(!e||typeof e!="object")return;let t=e,n=j(t.width);if(n===void 0||n<=0)return;let i=typeof t.color=="string"&&t.color.trim()?t.color.trim():"#ffffff",o=j(t.radius);return{width:te(n,.5,40),color:i,...o!==void 0?{radius:te(o,0,.5)}:{}}}function $i(e,t,n="text"){if(!e||typeof e!="object")return null;let i=e,o=i.kind==="motion"?"motion":i.kind==="media"?"media":i.kind==="shape"?"shape":i.kind==="caption"?"caption":i.kind==="text"?"text":n,s=typeof i.text=="string"?i.text:void 0,r=typeof i.src=="string"&&i.src.trim()?i.src.trim():void 0,a=typeof i.componentId=="string"&&i.componentId.trim()?i.componentId.trim():void 0;if(o==="media"&&!r||o==="motion"&&!a)return null;let d=Math.max(0,j(i.start)??0),u=Math.max(.05,j(i.duration)??2.5),f=typeof i.id=="string"&&i.id.trim()?i.id.trim():`ov-${t+1}`,p=eo(i.box),m=to(i.frame),g=Yr(i.style),h=Zr(i.animation),b=Qr(i.keyframes),c=j(i.in),l=j(i.opacity),k=ft(i.blendMode)&&i.blendMode!=="normal"?i.blendMode:void 0,S=j(i.volume);if(o==="motion"){let C=wi(i.params),x=j(i.componentVersion),E=j(i.seed);return{id:f,kind:"motion",componentId:a,...x!==void 0&&Number.isInteger(x)&&x>0?{componentVersion:x}:{},...C?{params:C}:{},...E!==void 0?{seed:E}:{},start:d,duration:u,...c!==void 0?{in:Math.max(0,c)}:{},...p?{box:p}:{},...l!==void 0?{opacity:te(l,0,1)}:{},...k?{blendMode:k}:{},...h?{animation:h}:{},...b?{keyframes:b}:{}}}if(o==="shape"){let C=i.shape==="ellipse"||i.shape==="line"||i.shape==="arrow"?i.shape:"rect",x=typeof i.fill=="string"&&i.fill.trim()?i.fill.trim():void 0,E=Hn(i.gradient),T=Ri(i.stroke),$=j(i.radius),Y=j(i.rotate);return{id:f,kind:"shape",shape:C,start:d,duration:u,box:p??{x:.1,y:.3,w:.8,h:.4},...x?{fill:x}:{},...E?{gradient:E}:{},...T?{stroke:T}:{},...$!==void 0?{radius:te($,0,.5)}:{},...Y!==void 0?{rotate:Math.min(360,Math.max(-360,Y))}:{},...l!==void 0?{opacity:te(l,0,1)}:{},...k?{blendMode:k}:{},...h?{animation:h}:{},...b?{keyframes:b}:{}}}return{id:f,kind:o,...o==="media"?{src:r}:{text:s??""},start:d,duration:u,...c!==void 0?{in:Math.max(0,c)}:{},...p?{box:p}:{},...o==="media"&&m?{frame:m}:{},...typeof i.preset=="string"&&Si.has(i.preset)?{preset:i.preset}:{},...g?{style:g}:{},...l!==void 0?{opacity:te(l,0,1)}:{},...k?{blendMode:k}:{},...S!==void 0?{volume:te(S,0,1)}:{},...typeof i.muted=="boolean"?{muted:i.muted}:{},...h?{animation:h}:{},...b?{keyframes:b}:{}}}var no={subtle:{label:"\u8F7B\u5FAE",settings:{threshold:-35,reduction:.4,attack:.15,release:.5,holdTime:.2}},moderate:{label:"\u9002\u4E2D",settings:{threshold:-30,reduction:.6,attack:.1,release:.3,holdTime:.2}},aggressive:{label:"\u5F3A\u529B",settings:{threshold:-25,reduction:.8,attack:.05,release:.2,holdTime:.2}},podcast:{label:"\u64AD\u5BA2",settings:{threshold:-28,reduction:.75,attack:.08,release:.4,holdTime:.3}}},Ta=no.moderate.settings;function Ii(e,t){if(!e||e.length===0)return 1;if(t<=e[0].time)return e[0].value;for(let n=1;n<e.length;n+=1){let i=e[n-1],o=e[n];if(t<=o.time){let s=o.time-i.time;return s<=0?o.value:i.value+(o.value-i.value)*(t-i.time)/s}}return e[e.length-1].value}var Pi={brightness:1,contrast:1,saturation:1,hue:0,blur:0},cn={none:{label:"\u539F\u7247",effect:Pi},cinema:{label:"\u7535\u5F71",effect:{brightness:.97,contrast:1.14,saturation:.88,hue:-4,blur:0}},warm:{label:"\u6696\u9633",effect:{brightness:1.04,contrast:1.02,saturation:1.08,hue:-10,blur:0}},cool:{label:"\u51B7\u8C03",effect:{brightness:.98,contrast:1.04,saturation:1.02,hue:12,blur:0}},vivid:{label:"\u9C9C\u8273",effect:{brightness:1.02,contrast:1.08,saturation:1.35,hue:0,blur:0}},mono:{label:"\u9ED1\u767D",effect:{brightness:1,contrast:1.06,saturation:0,hue:0,blur:0}},fade:{label:"\u892A\u8272",effect:{brightness:1.06,contrast:.9,saturation:.72,hue:0,blur:0}}},io=new Set(Object.keys(cn)),we=(e,t,n)=>Math.min(n,Math.max(t,e)),je=e=>typeof e=="number"&&Number.isFinite(e)?e:void 0;function Di(e){if(!e)return Pi;let t=e.preset&&e.preset!=="none"?cn[e.preset]?.effect:void 0;return{brightness:we(e.brightness??t?.brightness??1,0,2),contrast:we(e.contrast??t?.contrast??1,0,2),saturation:we(e.saturation??t?.saturation??1,0,2),hue:we(e.hue??t?.hue??0,-180,180),blur:we(e.blur??t?.blur??0,0,20)}}var Nt=e=>Math.round(e*1e3)/1e3;function Ni(e){let t=[];return e.brightness!==1&&t.push(`brightness(${Nt(e.brightness)})`),e.contrast!==1&&t.push(`contrast(${Nt(e.contrast)})`),e.saturation!==1&&t.push(`saturate(${Nt(e.saturation)})`),e.hue!==0&&t.push(`hue-rotate(${Nt(e.hue)}deg)`),e.blur>0&&t.push(`blur(${Nt(e.blur)}px)`),t.length>0?t.join(" "):"none"}function Kn(e){if(!e||typeof e!="object")return;let t=e,n={},i=je(t.brightness);i!==void 0&&i!==1&&(n.brightness=we(i,0,2));let o=je(t.contrast);o!==void 0&&o!==1&&(n.contrast=we(o,0,2));let s=je(t.saturation);s!==void 0&&s!==1&&(n.saturation=we(s,0,2));let r=je(t.hue);r!==void 0&&r!==0&&(n.hue=we(r,-180,180));let a=je(t.blur);if(a!==void 0&&a>0&&(n.blur=we(a,0,20)),typeof t.preset=="string"&&t.preset!=="none"&&io.has(t.preset)&&(n.preset=t.preset),Array.isArray(t.regions)){let d=[];for(let u of t.regions){if(!u||typeof u!="object")continue;let f=u,p=f.mode==="mosaic"?"mosaic":"blur",m=we(je(f.w)??.2,.01,1),g=we(je(f.h)??.2,.01,1),h=we(je(f.x)??0,0,1-m),b=we(je(f.y)??0,0,1-g),c=we(je(f.strength)??(p==="mosaic"?16:12),1,60);d.push({x:h,y:b,w:m,h:g,mode:p,strength:c})}d.length>0&&(n.regions=d)}return Object.keys(n).length>0?n:void 0}var ro={highpass:0,bass:0,mid:0,treble:0,compress:!1,normalize:!1,denoise:!1},_t={low:180,mid:1200,high:6e3,midQ:1},wt=(e,t,n)=>Math.min(n,Math.max(t,e)),_i=e=>typeof e=="number"&&Number.isFinite(e)?e:void 0;function Tt(e){return e?{highpass:e.highpass?wt(e.highpass,20,500):0,bass:wt(e.bass??0,-12,12),mid:wt(e.mid??0,-12,12),treble:wt(e.treble??0,-12,12),compress:e.compress===!0,normalize:e.normalize===!0,denoise:e.denoise===!0}:ro}function Un(e){if(!e||typeof e!="object")return;let t=e,n={},i=_i(t.highpass);i!==void 0&&i>0&&(n.highpass=wt(i,20,500));for(let o of["bass","mid","treble"]){let s=_i(t[o]);s!==void 0&&s!==0&&(n[o]=wt(s,-12,12))}return t.compress===!0&&(n.compress=!0),t.normalize===!0&&(n.normalize=!0),t.denoise===!0&&(n.denoise=!0),Object.keys(n).length>0?n:void 0}var Ge=e=>e==="caption"||e==="text"||e==="graphics",Xn=["red","orange","yellow","green","cyan","blue","purple","pink","magenta","black","white"],oo=new Set(Xn),un=e=>typeof e=="string"&&oo.has(e),so={linear:{label:"\u5300\u901F"},"ease-in":{label:"\u7F13\u5165"},"ease-out":{label:"\u7F13\u51FA"},"ease-in-out":{label:"\u7F13\u5165\u7F13\u51FA"}},ao=new Set(Object.keys(so)),Bt=e=>typeof e=="string"&&ao.has(e);function Ki(e,t){let n=Math.min(1,Math.max(0,t));switch(e){case"ease-in":return n*n;case"ease-out":return 1-(1-n)*(1-n);case"ease-in-out":return n<.5?2*n*n:1-(-2*n+2)**2/2;default:return n}}var Ui={x:0,y:0,scale:1,rotation:0,radius:0};var Yn={crossfade:{label:"\u4EA4\u53C9\u6DE1\u5316"},"dip-black":{label:"\u6DE1\u5165\u9ED1\u573A"},"dip-white":{label:"\u6DE1\u5165\u767D\u573A"},"wipe-left":{label:"\u64E6\u9664"},"slide-left":{label:"\u6ED1\u52A8"},zoom:{label:"\u7F29\u653E"}},co=new Set(["crossfade","wipe-left","slide-left","zoom"]),Vi=e=>co.has(e);function qi(e,t){let n=Math.min(1,Math.max(0,t));switch(e){case"crossfade":return{opacity:n,scale:1,wipe:1,slide:0};case"wipe-left":return{opacity:1,scale:1,wipe:n,slide:0};case"slide-left":return{opacity:1,scale:1,wipe:1,slide:1-n};case"zoom":return{opacity:n,scale:.85+.15*n,wipe:1,slide:0};default:return{opacity:1,scale:1,wipe:1,slide:0}}}var uo=new Set(Object.keys(Yn)),Jn={crossfade:{label:"\u4EA4\u53C9\u6DE1\u5316"}},lo=new Set(Object.keys(Jn)),St={width:1920,height:1080,frameRate:30},ln=1,fn=240;function fo(e,t=St.frameRate){let n=Number(e);return!Number.isFinite(n)||n<=0?t:Math.min(fn,Math.max(ln,n))}var mo=.05,Vn=.1,qn=100,mt=e=>Math.min(qn,Math.max(Vn,e.speed??1));function Zn(e,t){if(e.freeze)return Math.max(0,e.in);let n=mt(e),i=e.duration*n,o=Math.min(e.duration,Math.max(0,t)),s=e.in+o*n;return Math.min(e.in+i-.001,Math.max(e.in,s))}var po=e=>`${e}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;var ho=(e,t=St)=>({schemaVersion:3,revision:0,name:e,settings:t,tracks:[{id:"video-1",kind:"video",clips:[],items:[]}]});var go=e=>e.clips.reduce((t,n)=>Math.max(t,n.start+n.duration),e.items.reduce((t,n)=>Math.max(t,n.start+n.duration),0)),Lt=e=>e.tracks.reduce((t,n)=>Math.max(t,go(n)),0);var Xi=e=>e.tracks.flatMap(t=>t.items);function mn(e,t){return t.muted||t.kind==="audio"&&t.hidden?!1:!e.tracks.some(n=>n.solo)||t.solo===!0}var Ce=(e,t=0,n=1)=>Math.min(n,Math.max(t,Number.isFinite(e)?e:0)),Qn=[{x:.5,y:0},{x:1,y:.38},{x:.82,y:1},{x:.18,y:1},{x:0,y:.38}];function bo(e){if(!Array.isArray(e))return;let t=[];for(let n of e){if(!n||typeof n!="object")continue;let i=n,o=Number(i.x),s=Number(i.y);!Number.isFinite(o)||!Number.isFinite(s)||t.push({x:Ce(o),y:Ce(s)})}return t.length>=3?t:void 0}function yo(e,t){if(!Array.isArray(e))return;let n=new Map;for(let i of e){if(!i||typeof i!="object")continue;let o=i,s=Number(o.time);if(!Number.isFinite(s)||s<0)continue;let r=Ce(Number(o.width)||.5,.02,1),a=Ce(Number(o.height)||.5,.02,1),d=Ce(Number(o.x)||0,0,1-r),u=Ce(Number(o.y)||0,0,1-a),f=Number(o.opacity),p=Math.min(t,s),m={time:p,x:d,y:u,width:r,height:a,...Number.isFinite(f)?{opacity:Ce(f)}:{},...Bt(o.easing)?{easing:o.easing}:{}};n.set(Number(p.toFixed(6)),m)}return n.size>0?[...n.values()].sort((i,o)=>i.time-o.time):void 0}function xo(e,t,n=Number.POSITIVE_INFINITY){let i=typeof e.clipId=="string"?e.clipId:"";if(!i)return null;let o=e.shape==="ellipse"||e.shape==="polygon"?e.shape:"rectangle",s=Ce(Number(e.width)||.5,.02,1),r=Ce(Number(e.height)||.5,.02,1),a=o==="polygon"?bo(e.points)??[...Qn]:void 0,d=Number(e.x),u=Number(e.y),f=yo(e.keyframes,n);return{id:typeof e.id=="string"&&e.id?e.id:`mask-${t+1}`,clipId:i,shape:o,x:Ce(Number.isFinite(d)?d:(1-s)/2,0,1-s),y:Ce(Number.isFinite(u)?u:(1-r)/2,0,1-r),width:s,height:r,...a?{points:a}:{},feather:Ce(Number(e.feather)||0,0,200),expansion:Math.min(200,Math.max(-200,Number(e.expansion)||0)),inverted:e.inverted===!0,opacity:Ce(Number(e.opacity??1)),...f?{keyframes:f}:{}}}var ko=e=>e.masks??[],Yi=(e,t)=>ko(e).filter(n=>n.clipId===t);function Ji(e,t){let n=e.keyframes;if(!n||n.length===0)return e;let{keyframes:i,...o}=e,s=Math.max(0,t),r=n[0],a=n[n.length-1];if(s<=r.time)return{...o,x:r.x,y:r.y,width:r.width,height:r.height,opacity:r.opacity??1};if(s>=a.time)return{...o,x:a.x,y:a.y,width:a.width,height:a.height,opacity:a.opacity??1};let d=r,u=a;for(let g=1;g<n.length;g+=1)if(n[g].time>=s){d=n[g-1],u=n[g];break}let f=u.time-d.time,p=Ki(u.easing,f>0?(s-d.time)/f:0),m=(g,h)=>g+(h-g)*p;return{...o,x:m(d.x,u.x),y:m(d.y,u.y),width:m(d.width,u.width),height:m(d.height,u.height),opacity:m(d.opacity??1,u.opacity??1)}}var dn=e=>{if(!e||typeof e!="object")return;let t=e,n=Math.max(0,Number(t.fadeIn)||0),i=Math.max(0,Number(t.fadeOut)||0);return n>0||i>0?{fadeIn:n,fadeOut:i}:void 0},Bi=e=>{if(!Array.isArray(e))return;let t=[];for(let n of e){if(!n||typeof n!="object")continue;let i=n,o=Number(i.time),s=Number(i.value);!Number.isFinite(o)||!Number.isFinite(s)||o<0||t.push({time:o,value:Math.min(1,Math.max(0,s))})}return t.sort((n,i)=>n.time-i.time),t.length>0?t:void 0},Zi=e=>{let t=e&&typeof e=="object"?e:{},n=i=>{let o=Number(t[i]);return Number.isFinite(o)?o:Ui[i]};return{x:Math.min(1,Math.max(-1,n("x"))),y:Math.min(1,Math.max(-1,n("y"))),scale:Math.min(4,Math.max(.05,n("scale"))),rotation:Math.min(360,Math.max(-360,n("rotation"))),radius:Math.min(.5,Math.max(0,n("radius"))),...t.flipX===!0?{flipX:!0}:{}}},Mo=e=>e.x===0&&e.y===0&&e.scale===1&&e.rotation===0&&e.radius===0&&e.flipX!==!0,Li=e=>{if(!e||typeof e!="object")return;let t=Zi(e);return Mo(t)?void 0:t},Hi=e=>{if(!e||typeof e!="object")return;let t=e,n=(a,d)=>{let u=Number(t[a]);return Number.isFinite(u)?u:d},i=Math.min(1,Math.max(.02,n("w",1))),o=Math.min(1,Math.max(.02,n("h",1))),s=Math.min(1-i,Math.max(0,n("x",0))),r=Math.min(1-o,Math.max(0,n("y",0)));if(!(s===0&&r===0&&i===1&&o===1))return{x:s,y:r,w:i,h:o}},vo=(e,t)=>{if(!Array.isArray(e))return;let n=new Map;for(let o of e){if(!o||typeof o!="object")continue;let s=o,r=Number(s.time);if(!Number.isFinite(r))continue;let a=Math.min(Math.max(0,r),Math.max(0,t));n.set(a,{time:a,transform:Zi(s.transform),...Number.isFinite(Number(s.opacity))&&s.opacity!==void 0?{opacity:Math.min(1,Math.max(0,Number(s.opacity)))}:{},...Bt(s.easing)&&s.easing!=="linear"?{easing:s.easing}:{}})}let i=[...n.values()].sort((o,s)=>o.time-s.time);return i.length?i:void 0},Wi=e=>{if(!e||typeof e!="object")return;let t=e;if(typeof t.kind!="string"||!uo.has(t.kind))return;let n=Number(t.duration);if(!(!Number.isFinite(n)||n<=0))return{kind:t.kind,duration:Math.min(5,Math.max(.05,n))}},zi=e=>{if(!e||typeof e!="object")return;let t=e;if(typeof t.kind!="string"||!lo.has(t.kind))return;let n=Number(t.duration);if(!(!Number.isFinite(n)||n<=0))return{kind:t.kind,duration:Math.max(.05,n)}},ji=e=>{if(!e||typeof e!="object")return;let t=e;if(typeof t.sourceTrackId!="string"||!t.sourceTrackId.trim())return;let n=(i,o)=>{let s=Number(t[i]);return Number.isFinite(s)?s:o};return{sourceTrackId:t.sourceTrackId.trim(),threshold:Math.min(0,Math.max(-60,n("threshold",-30))),reduction:Math.min(1,Math.max(0,n("reduction",.6))),attack:Math.max(.01,n("attack",.1)),release:Math.max(.01,n("release",.3)),holdTime:Math.max(0,n("holdTime",.2))}},wo=e=>ft(e)&&e!=="normal"?e:void 0,To=(e,t)=>{if(!Array.isArray(e))return;let n=new Set,i=[];for(let o of e){if(typeof o!="string")continue;let s=o.trim();!s||s===t||n.has(s)||(n.add(s),i.push(s))}return i.length>0?i:void 0},So=e=>{if(!Array.isArray(e))return;let t=new Set,n=[];for(let i of e){if(!i||typeof i!="object")continue;let o=i,s=Number(o.time);if(!Number.isFinite(s)||s<0)continue;let r=Number(o.duration),a=typeof o.name=="string"&&o.name.trim()?o.name.trim():void 0,d=typeof o.comment=="string"&&o.comment.trim()?o.comment.trim():void 0,u=un(o.color)?o.color:void 0,f=typeof o.id=="string"&&o.id.trim()?o.id.trim():`cm-${n.length+1}`;for(;t.has(f);)f=`${f}-${n.length+1}`;t.add(f),n.push({id:f,time:s,...Number.isFinite(r)&&r>0?{duration:r}:{},...a?{name:a}:{},...d?{comment:d}:{},...u?{color:u}:{}})}return n.length>0?n.sort((i,o)=>i.time-o.time):void 0},Eo=e=>{if(!e||typeof e!="object"||Array.isArray(e))return;let t=e,n=typeof t.prompt=="string"&&t.prompt.trim()?t.prompt.trim():void 0,i=typeof t.model=="string"&&t.model.trim()?t.model.trim():void 0,o;if(t.params&&typeof t.params=="object"&&!Array.isArray(t.params))try{let a=JSON.parse(JSON.stringify(t.params));if(a&&typeof a=="object"&&!Array.isArray(a)){let d=a;Object.keys(d).length>0&&(o=d)}}catch{}let s=Array.isArray(t.references)?[...new Set(t.references.filter(a=>typeof a=="string").map(a=>a.trim()).filter(a=>a.length>0))]:void 0,r={...n?{prompt:n}:{},...i?{model:i}:{},...o?{params:o}:{},...s&&s.length>0?{references:s}:{}};return Object.keys(r).length>0?r:void 0},Qi=(e,t)=>{let n=ho(t);if(!e||typeof e!="object")return n;let i=e,o=typeof i.name=="string"&&i.name.trim()?i.name:t,s=i.settings??{},r=dn(s.masterFade),a={width:Number(s.width)>0?Number(s.width):St.width,height:Number(s.height)>0?Number(s.height):St.height,frameRate:fo(s.frameRate),...r?{masterFade:r}:{}},d=[];if(Array.isArray(i.tracks))for(let[b,c]of i.tracks.entries()){let l=c.kind==="audio"?"audio":c.kind==="caption"?"caption":c.kind==="text"?"text":c.kind==="graphics"?"graphics":"video",k=!Ge(l)&&Array.isArray(c.clips)?c.clips.map(T=>{let $=Math.max(mo,Number(T.duration)||0),Y=vo(T.keyframes,$),G=typeof T.src=="string"?T.src:"",ne=To(T.takes,G),q=So(T.markers),oe=wo(T.blendMode),Q=Eo(T.generation);return{id:typeof T.id=="string"?T.id:po("clip"),src:G,start:Math.max(0,Number(T.start)||0),in:Math.max(0,Number(T.in)||0),duration:$,...ne?{takes:ne}:{},...q?{markers:q}:{},...oe?{blendMode:oe}:{},...Q?{generation:Q}:{},...Number.isFinite(Number(T.speed))&&Math.min(qn,Math.max(Vn,Number(T.speed)))!==1?{speed:Math.min(qn,Math.max(Vn,Number(T.speed)))}:{},...Number.isFinite(Number(T.volume))?{volume:Math.min(1,Math.max(0,Number(T.volume)))}:{},...T.muted===!0?{muted:!0}:{},...dn(T.fade)?{fade:dn(T.fade)}:{},...Bi(T.automation)?{automation:Bi(T.automation)}:{},...ji(T.ducking)?{ducking:ji(T.ducking)}:{},...Li(T.transform)?{transform:Li(T.transform)}:{},...Hi(T.crop)?{crop:Hi(T.crop)}:{},...T.freeze===!0?{freeze:!0}:{},...Number.isFinite(Number(T.opacity))?{opacity:Math.min(1,Math.max(0,Number(T.opacity)))}:{},...Kn(T.effect)?{effect:Kn(T.effect)}:{},...Un(T.audioEffect)?{audioEffect:Un(T.audioEffect)}:{},...Wi(T.transition)?{transition:Wi(T.transition)}:{},...zi(T.audioTransition)?{audioTransition:zi(T.audioTransition)}:{},...Y?{keyframes:Y}:{}}}).filter(T=>T.src):[],S=l==="caption"?"caption":l==="graphics"?"media":"text",C=Ge(l)&&Array.isArray(c.items)?c.items.map((T,$)=>$i(T,$,S)).filter(T=>!!T).sort((T,$)=>T.start-$.start):[],x=!Ge(l)&&Number.isFinite(Number(c.volume))?Math.min(1,Math.max(0,Number(c.volume))):void 0,E=Ge(l)?void 0:dn(c.fade);d.push({id:typeof c.id=="string"?c.id:`${l}-${b+1}`,kind:l,clips:k,items:C,...typeof c.language=="string"&&c.language.trim()?{language:c.language.trim()}:{},...c.style&&typeof c.style=="object"?{style:c.style}:{},...c.muted===!0?{muted:!0}:{},...c.solo===!0?{solo:!0}:{},...x!==void 0?{volume:x}:{},...E?{fade:E}:{},...c.locked===!0?{locked:!0}:{},...c.hidden===!0?{hidden:!0}:{}})}d.length===0&&d.push({id:"video-1",kind:"video",clips:[],items:[]});let u=new Set,f=Array.isArray(i.markers)?i.markers.map((b,c)=>{let l=Number(b.time);if(!Number.isFinite(l)||l<0)return null;let k=typeof b.name=="string"&&b.name.trim()?b.name.trim():void 0,S=typeof b.id=="string"&&b.id?b.id:`marker-${c+1}`;for(;u.has(S);)S=`${S}-${c+1}`;return u.add(S),{id:S,time:l,...k?{name:k}:{}}}).filter(b=>!!b).sort((b,c)=>b.time-c.time):[],p=new Set(d.flatMap(b=>b.clips.map(c=>c.id))),m=new Map(d.flatMap(b=>b.clips.map(c=>[c.id,c.duration]))),g=Array.isArray(i.masks)?i.masks.map((b,c)=>xo(b,c,m.get(typeof b.clipId=="string"?b.clipId:"")??Number.POSITIVE_INFINITY)).filter(b=>!!b&&p.has(b.clipId)):[],h=typeof i.cover=="string"&&i.cover.trim()?i.cover.trim():void 0;return{schemaVersion:3,revision:Math.max(0,Number(i.revision)||0),name:o,settings:a,tracks:d,...f.length?{markers:f}:{},...g.length?{masks:g}:{},...h?{cover:h}:{}}};var Ao=e=>e.muted?0:Math.min(1,Math.max(0,e.volume??1)),Co=(e,t)=>{let n=Ao(e);if(n===0)return 0;let i=Math.max(0,e.fade?.fadeIn??0),o=Math.max(0,e.fade?.fadeOut??0),s=i>0?Math.min(1,Math.max(0,t/i)):1,r=o>0?Math.min(1,Math.max(0,(e.duration-t)/o)):1;return n*Math.min(s,r)*Ii(e.automation,t)},Gi=1e-4,Oo=e=>Math.min(1,Math.max(0,e.volume??1));function ei(e){if(e.clips.length===0)return null;let t=Number.POSITIVE_INFINITY,n=Number.NEGATIVE_INFINITY;for(let i of e.clips)t=Math.min(t,i.start),n=Math.max(n,i.start+i.duration);return n>t?{start:t,end:n}:null}function Ro(e,t,n){let i=Oo(e);if(i===0)return 0;let o=Math.max(0,e.fade?.fadeIn??0),s=Math.max(0,e.fade?.fadeOut??0);if(o===0&&s===0)return i;let r=t?.start??0,a=t?.end??r,d=Math.max(0,a-r),u=Math.min(d,Math.max(0,n-r)),f=o>0?Math.min(1,u/o):1,p=s>0?Math.min(1,(d-u)/s):1;return i*Math.min(f,p)}function ti(e,t){let n=(r,a)=>{let d=r.audioTransition?.duration??0;return d>0?Math.min(d/2,r.duration,a.duration):0},i=0;if(t.audioTransition?.kind==="crossfade"){let r=e.clips.filter(a=>a.id!==t.id&&Math.abs(a.start+a.duration-t.start)<=Gi).sort((a,d)=>a.start-d.start).at(-1);r&&(i=n(t,r))}let o=0,s=e.clips.filter(r=>r.id!==t.id&&r.audioTransition?.kind==="crossfade"&&Math.abs(r.start-(t.start+t.duration))<=Gi).sort((r,a)=>r.start-a.start)[0];return s&&(o=n(s,t)),{fadeIn:i,fadeOut:o}}function Fo(e,t,n){let{fadeIn:i,fadeOut:o}=ti(e,t),s=1;return i>0&&n<i&&(s*=Math.max(0,n)/i),o>0&&n>t.duration-o&&(s*=Math.max(0,(t.duration-n)/o)),Math.min(1,Math.max(0,s))}function Ht(e,t,n){let i=Math.max(0,e.masterFade?.fadeIn??0),o=Math.max(0,e.masterFade?.fadeOut??0);if(i===0&&o===0)return 1;let s=i>0?Math.min(1,Math.max(0,t/i)):1,r=o>0?Math.min(1,Math.max(0,(n-t)/o)):1;return Math.min(s,r)}function Wt(e,t,n,i){let o=i-n.start;return Co(n,o)*Fo(t,n,o)*Ro(t,ei(t),i)*Ht(e.settings,i,Lt(e))}function er(e,t){let n=e.keyframes;if(!n||n.length===0)return{transform:e.transform??Ui,...e.opacity!==void 0?{opacity:e.opacity}:{}};let i=Math.min(Math.max(0,t),Math.max(0,e.duration)),o=n[0],s=n[n.length-1];if(i<=o.time)return{transform:o.transform,...o.opacity!==void 0?{opacity:o.opacity}:{}};if(i>=s.time)return{transform:s.transform,...s.opacity!==void 0?{opacity:s.opacity}:{}};let r=o,a=s;for(let g=1;g<n.length;g+=1)if(n[g].time>=i){r=n[g-1],a=n[g];break}let d=a.time-r.time,u=Ki(a.easing,d>0?(i-r.time)/d:0),f=(g,h)=>g+(h-g)*u,p={x:f(r.transform.x,a.transform.x),y:f(r.transform.y,a.transform.y),scale:f(r.transform.scale,a.transform.scale),rotation:f(r.transform.rotation,a.transform.rotation),radius:f(r.transform.radius,a.transform.radius),...(u<.5?r.transform.flipX:a.transform.flipX)===!0?{flipX:!0}:{}},m=r.opacity===void 0&&a.opacity===void 0?void 0:f(r.opacity??1,a.opacity??1);return{transform:p,...m!==void 0?{opacity:m}:{}}}function tr(e,t,n){let i=(e.x+e.width/2)*t,o=(e.y+e.height/2)*n,s=Math.max(2,e.width*t+e.expansion*2),r=Math.max(2,e.height*n+e.expansion*2);return{x:i-s/2,y:o-r/2,width:s,height:r}}function $o(e,t,n){let i=tr(e,t,n);return(e.points?.length&&e.points.length>=3?e.points:Qn).map(s=>({x:i.x+s.x*i.width,y:i.y+s.y*i.height}))}function nr(e,t,n,i){let o=tr(t,n,i);if(e.beginPath(),t.shape==="ellipse"){e.ellipse(o.x+o.width/2,o.y+o.height/2,o.width/2,o.height/2,0,0,Math.PI*2),e.closePath();return}if(t.shape==="polygon"){$o(t,n,i).forEach((r,a)=>{a===0?e.moveTo(r.x,r.y):e.lineTo(r.x,r.y)}),e.closePath();return}e.rect(o.x,o.y,o.width,o.height),e.closePath()}function Io(e,t,n,i,o,s,r=1){let a=n.transform,d=a?.x??0,u=a?.y??0,f=a?.scale??1,p=a?.rotation??0,m=a?.radius??0;e.save(),e.globalAlpha=Math.min(1,Math.max(0,n.opacity??1))*Math.min(1,Math.max(0,r)),e.globalCompositeOperation=Mt(n.blendMode);let g=Ni(Di(n.effect));g!=="none"&&(e.filter=g),e.translate(t.width/2+d*t.width,t.height/2+u*t.height),e.rotate(p*Math.PI/180),e.scale(f,f),a?.flipX&&e.scale(-1,1);let h=n.crop;if(h){let C=Math.max(1,i*h.w),x=Math.max(1,o*h.h),E=Math.min(t.width/C,t.height/x),T=C*E,$=x*E,Y=i*E,G=o*E,ne=-T/2,q=-$/2;m>0&&(Ke(e,ne,q,T,$,Math.min(T,$)*m),e.clip());let oe=(h.x+h.w/2-.5)*Y,Q=(h.y+h.h/2-.5)*G;s(-Y/2-oe,-G/2-Q,Y,G),e.restore();return}let b=Math.min(t.width/i,t.height/o),c=i*b,l=o*b,k=-c/2,S=-l/2;m>0&&(Ke(e,k,S,c,l,Math.min(c,l)*m),e.clip()),s(k,S,c,l),e.restore()}function Ke(e,t,n,i,o,s){let r=Math.max(0,Math.min(s,i/2,o/2));e.beginPath(),e.moveTo(t+r,n),e.lineTo(t+i-r,n),e.quadraticCurveTo(t+i,n,t+i,n+r),e.lineTo(t+i,n+o-r),e.quadraticCurveTo(t+i,n+o,t+i-r,n+o),e.lineTo(t+r,n+o),e.quadraticCurveTo(t,n+o,t,n+o-r),e.lineTo(t,n+r),e.quadraticCurveTo(t,n,t+r,n),e.closePath()}var Po=new Set(Array.from("\u3002\uFF0C\u3001\uFF01\uFF1F\uFF1B\uFF1A,.!?;:)]}\u300D\u300F\u201D\u2019\u300B\u3011\uFF09\u300B\u2026\uFF05%")),Do=new Set(Array.from("\uFF08\u300C\u300E\u201C\u2018\u300A\u3010([{")),ir=/[A-Za-z0-9]/;function No(e,t){if(t<=0||t>=e.length)return!0;let n=e[t-1],i=e[t];return!(i===" "||i==="	"||Po.has(i)||Do.has(n)||ir.test(n)&&ir.test(i))}function rr(e,t,n){let i=[],o=e.length,s=0;for(;s<o;){for(;s<o&&e[s]===" ";)s+=1;if(s>=o)break;if(n(e.slice(s).trimEnd())<=t){i.push(e.slice(s).trimEnd());break}let r=s,a=s,d=-1;for(;r<o;){let p=e.slice(s,r+1).trimEnd();if(n(p)>t)break;a=r+1;let m=r+1;m<o&&No(e,m)&&(d=m),r+=1}if(a>=o){i.push(e.slice(s).trimEnd());break}let u=d>s?d:Math.max(s+1,a),f=e.slice(s,u).trimEnd();f&&i.push(f),s=u}return i.length>0?i:[""]}function _o(e,t,n){let i=rr(e,t,n),o=i.length;if(o<=1)return i;let s=0,r=t,a=i;for(let d=0;d<12;d+=1){let u=(s+r)/2;if(!(u>0))break;let f=rr(e,u,n);f.length<=o?(r=u,f.length===o&&(a=f)):s=u}return a}function Bo(e,t,n){let i=[];for(let o of e.split(`
`)){if(!o.trim()){i.push("");continue}i.push(..._o(o,t,n))}return i.length>0?i:[""]}function Lo(e,t,n,i,o){let s=Math.max(1,n.fontSize??48),r=Math.max(8,Math.round(s*.6)),a=c=>c*(n.lineHeight??1.3),d=n.fontWeight??(n.bold?700:400),u=n.letterSpacing??0,f=c=>`${n.italic?"italic ":""}${d} ${c}px ${n.fontFamily??ot()}`,p=c=>n.backgroundColor||n.backgroundGradient?n.backgroundPadding??Math.max(6,c*.3):0,m=c=>{let l=p(c),k=Math.max(10,i.width-l*2),S=Math.max(1,i.height-l*2);return e.font=f(c),("letterSpacing"in e||u!==0)&&(e.letterSpacing=`${u}px`),{size:c,lines:Bo(t,k,x=>e.measureText(x).width),lineHeight:a(c),padding:l,maxWidth:k,usableHeight:S}},g=c=>c.lines.length<=(o??Number.POSITIVE_INFINITY)&&c.lines.length*c.lineHeight<=c.usableHeight+.01,h=m(s),b;if(g(h))b=h;else{let c=m(r);if(r<s&&g(c)){let l=r,k=s,S=c;for(;k-l>1;){let C=Math.floor((l+k)/2),x=m(C);g(x)?(l=C,S=x):k=C}b=S}else{let l=Math.max(1,Math.floor(c.usableHeight/c.lineHeight)),k=c.lines;if(k.length>l){k=k.slice(0,l),e.font=f(r);let S=Array.from(k[k.length-1]??"");for(;S.length>1&&e.measureText(`${S.join("")}\u2026`).width>c.maxWidth;)S.pop();k[k.length-1]=`${S.join("")}\u2026`}b={...c,lines:k}}}return e.font=f(b.size),{fontSize:b.size,lineHeight:b.lineHeight,lines:b.lines,padding:b.padding,maxWidth:b.maxWidth}}function zt(e,t,n,i,o,s){if(typeof e.createLinearGradient!="function")return t.colors[0]??"#ffffff";let r=(t.angle??180)*Math.PI/180,a=Math.sin(r),d=-Math.cos(r),u=n+o/2,f=i+s/2,p=(Math.abs(o*a)+Math.abs(s*d))/2,m=e.createLinearGradient(u-a*p,f-d*p,u+a*p,f+d*p),g=t.colors.length;return t.colors.forEach((h,b)=>{let c=t.stops?.[b]??(g>1?b/(g-1):0);m.addColorStop(Math.min(1,Math.max(0,c)),h)}),m}function Ho(e,t,n,i,o){let{x:s,y:r,width:a,height:d,padding:u}=o,f=n.fontSize??48,p=(t.text??"").split(`
`).map(ie=>Array.from(ie)).filter(ie=>ie.length>0);if(p.length===0)return;let m=Math.max(...p.map(ie=>ie.length)),g=Math.max(.6,1+(n.letterSpacing??0)/f),h=Math.max(.8,n.lineHeight??1.3),b=Math.max(1,a-u*2),c=Math.max(1,d-u*2),l=Math.min(1,c/(f*m*g),b/(f*p.length*h)),k=Math.max(6,f*l),S=k*g,C=k*h,x=m*S,E=p.length*C,T=r+(d-x)/2,$=n.align==="left"?s+u:n.align==="right"?s+a-u-E:s+(a-E)/2,Y=n.fontWeight??(n.bold?700:400);e.font=`${n.italic?"italic ":""}${Y} ${k}px ${n.fontFamily??ot()}`;let G=e;if(("letterSpacing"in e||G.letterSpacing!==void 0)&&(G.letterSpacing="0px"),e.textAlign="center",e.textBaseline="middle",n.backgroundColor||n.backgroundGradient){let ie=n.backgroundFit==="box",de=ie?a:Math.min(a,E+u*2),me=x+u*2,ye=ie||n.align==="left"?s:n.align==="right"?s+a-de:s+(a-de)/2,xe=r+(d-me)/2,Oe=n.backgroundRadius??Math.min(14,u);e.fillStyle=n.backgroundGradient?zt(e,n.backgroundGradient,ye,xe,de,me):n.backgroundColor??"transparent",Ke(e,ye,xe,de,me,Oe),e.fill(),n.backgroundStroke&&(Ke(e,ye,xe,de,me,Oe),e.lineWidth=n.backgroundStroke.width,e.strokeStyle=n.backgroundStroke.color,e.stroke())}n.shadowColor&&(e.shadowColor=n.shadowColor,e.shadowBlur=n.shadowBlur??12,e.shadowOffsetX=n.shadowOffsetX??0,e.shadowOffsetY=n.shadowOffsetY??0);let ne=n.gradient?zt(e,n.gradient,s,r,a,d):n.color??"#ffffff",q=Math.max(0,Math.floor(i.visible)),oe=n.underline?.width??Math.max(2,k*.08),Q=n.underline?.offset??0;for(let ie=0;ie<p.length;ie+=1){let de=p[ie],me=Math.max(0,Math.min(de.length,q));if(q-=de.length,me<=0)continue;let ye=$+E-(ie+.5)*C;for(let xe=0;xe<me;xe+=1){let Oe=de[xe],he=T+xe*S+k/2;n.strokeWidth&&(e.lineWidth=n.strokeWidth,e.strokeStyle=n.strokeColor??"#000000",e.strokeText(Oe,ye,he)),e.fillStyle=ne,e.fillText(Oe,ye,he)}if(n.underline){let xe=ye+k*.55+Q,Oe=T+(S-k)/2,he=T+me*S-(S-k)/2;e.save(),e.shadowColor="transparent",e.beginPath(),e.moveTo(xe,Oe),e.lineTo(xe,he),e.lineWidth=oe,e.strokeStyle=n.underline.color??n.color??"#ffffff",e.stroke(),e.restore()}}}var Wo=e=>{throw new Error(`Timeline text cannot be drawn without a loaded project font${e?` ("${e}")`:""}; call ensureTimelineFonts and pass fontFamilyOf \u2014 system font fallback is disabled.`)};function zo(e,t,n,i,o=Wo){let s=zn(t),r=Ai(t),a={...r,fontFamily:o(r.fontFamily)},d=sn(t,i),u=s.x*n.width,f=s.y*n.height,p=s.w*n.width,m=s.h*n.height,g=a.typesetting==="vertical",h=t.kind==="caption"||t.preset==="subtitle"?2:void 0,b=g?null:Lo(e,t.text??"",a,{width:p,height:m},h),c=b?b.padding:Math.max(8,Math.min(p,m)*.06);e.save(),e.globalAlpha=(t.opacity??1)*d.opacity,e.globalCompositeOperation=Mt(t.blendMode);let l=(a.rotate??0)+d.rotate;if(d.offsetX!==0||d.offsetY!==0||d.scale!==1||l!==0){let q=u+p/2,oe=f+m/2;e.translate(q+d.offsetX*p,oe+d.offsetY*m),l!==0&&e.rotate(l*Math.PI/180),d.scale!==1&&e.scale(d.scale,d.scale),e.translate(-q,-oe)}if(g){Ho(e,t,a,d,{x:u,y:f,width:p,height:m,padding:c}),e.restore();return}let k=b,S=a.fontWeight??(a.bold?700:400);e.font=`${a.italic?"italic ":""}${S} ${k.fontSize}px ${a.fontFamily??ot()}`,("letterSpacing"in e||a.letterSpacing)&&(e.letterSpacing=`${a.letterSpacing??0}px`),e.textBaseline="top",e.textAlign=a.align;let C=Math.max(0,Math.floor(d.visible)),x=k.lines.map(q=>{if(C<=0)return"";let oe=Array.from(q),Q=oe.slice(0,C).join("");return C-=oe.length,Q}),E=k.lineHeight,T=Math.max(E,k.lines.length*E),$=Math.min(k.maxWidth,Math.max(0,...x.map(q=>e.measureText(q).width))),Y=f+(m-T)/2,G=a.align==="left"?u+c:a.align==="right"?u+p-c:u+p/2;if(a.backgroundColor||a.backgroundGradient){let q=a.backgroundFit==="box",oe=q?p:Math.min(p,$+c*2),Q=T+c*2,ie=q||a.align==="left"?u:a.align==="right"?u+p-oe:u+(p-oe)/2,de=f+(m-Q)/2,me=a.backgroundRadius??Math.min(14,c);e.fillStyle=a.backgroundGradient?zt(e,a.backgroundGradient,ie,de,oe,Q):a.backgroundColor??"transparent",Ke(e,ie,de,oe,Q,me),e.fill(),a.backgroundStroke&&(Ke(e,ie,de,oe,Q,me),e.lineWidth=a.backgroundStroke.width,e.strokeStyle=a.backgroundStroke.color,e.stroke())}a.shadowColor&&(e.shadowColor=a.shadowColor,e.shadowBlur=a.shadowBlur??12,e.shadowOffsetX=a.shadowOffsetX??0,e.shadowOffsetY=a.shadowOffsetY??0);let ne=a.gradient?zt(e,a.gradient,u,f,p,m):a.color;x.forEach((q,oe)=>{let Q=Y+oe*E;if(a.strokeWidth&&(e.lineWidth=a.strokeWidth,e.strokeStyle=a.strokeColor??"#000000",e.strokeText(q,G,Q)),e.fillStyle=ne,e.fillText(q,G,Q),a.underline&&q){let ie=e.measureText(q).width,de=a.underline.width??Math.max(2,k.fontSize*.08),me=a.align==="left"?G:a.align==="right"?G-ie:G-ie/2,ye=Q+k.fontSize+(a.underline.offset??0);e.save(),e.shadowColor="transparent",e.beginPath(),e.moveTo(me,ye),e.lineTo(me+ie,ye),e.lineWidth=de,e.strokeStyle=a.underline.color??a.color,e.stroke(),e.restore()}}),e.restore()}function jo(e,t,n,i=0){let o=t.box??{x:.1,y:.3,w:.8,h:.4},s=o.x*n.width,r=o.y*n.height,a=o.w*n.width,d=o.h*n.height,u=sn(t,i),f=(t.opacity??1)*u.opacity;if(!(f>0)||!(a>0)||!(d>0))return;let p=t.shape??"rect",m=t.stroke,g=!!(t.gradient||t.fill),h=t.gradient?zt(e,t.gradient,s,r,a,d):t.fill??"#ffffff";e.save(),e.globalAlpha=Math.min(1,Math.max(0,f)),e.globalCompositeOperation=Mt(t.blendMode);let b=(t.rotate??0)+u.rotate;if(u.offsetX!==0||u.offsetY!==0||u.scale!==1||b!==0){let c=s+a/2,l=r+d/2;e.translate(c+u.offsetX*a,l+u.offsetY*d),b!==0&&e.rotate(b*Math.PI/180),u.scale!==1&&e.scale(u.scale,u.scale),e.translate(-c,-l)}if(p==="rect"||p==="ellipse")p==="ellipse"?(e.beginPath(),e.ellipse(s+a/2,r+d/2,a/2,d/2,0,0,Math.PI*2),e.closePath()):Ke(e,s,r,a,d,(t.radius??0)*Math.min(a,d)),(g||!m)&&(e.fillStyle=h,e.fill()),m&&(e.lineWidth=m.width,e.strokeStyle=m.color,e.stroke());else{let c=r+d/2,l=s,k=s+a,S=m?.width??Math.max(2,Math.min(a,d)*.06),C=m?.color??t.fill??"#ffffff";if(e.beginPath(),e.moveTo(l,c),e.lineTo(k,c),p==="arrow"){let x=Math.min(Math.max(6,S*4),d/2,a/2);e.moveTo(k,c),e.lineTo(k-x,c-x*.7),e.moveTo(k,c),e.lineTo(k-x,c+x*.7)}e.lineWidth=S,e.strokeStyle=C,e.stroke()}e.restore()}function or(e,t,n,i,o=0){let s=zn(t),r=s.x*n.width,a=s.y*n.height,d=s.w*n.width,u=s.h*n.height,f=sn(t,o),p=Math.min(d/i.width,u/i.height),m=i.width*p,g=i.height*p,h=t.frame,b=h?.radius?Math.min(d,u)*h.radius:0,c=Math.min(1,Math.max(0,(t.opacity??1)*f.opacity));if(!(c>0))return;let l=r+d/2,k=a+u/2,S=()=>{(f.offsetX!==0||f.offsetY!==0||f.scale!==1||f.rotate!==0)&&(e.translate(l+f.offsetX*d,k+f.offsetY*u),f.rotate!==0&&e.rotate(f.rotate*Math.PI/180),f.scale!==1&&e.scale(f.scale,f.scale),e.translate(-l,-k))};if(e.save(),e.globalAlpha=c,e.globalCompositeOperation=Mt(t.blendMode),S(),h&&(Ke(e,r,a,d,u,b),e.fillStyle="#000000",e.fill(),Ke(e,r,a,d,u,b),e.clip()),i.draw(e,r+(d-m)/2,a+(u-g)/2,m,g),e.restore(),h&&h.width>0){let C=Math.min(h.width/2,d/2,u/2);e.save(),e.globalAlpha=c,e.globalCompositeOperation=Mt(t.blendMode),S(),e.strokeStyle=h.color,e.lineWidth=h.width,Ke(e,r+C,a+C,Math.max(1,d-C*2),Math.max(1,u-C*2),Math.max(0,b-C)),e.stroke(),e.restore()}}function Go(e,t){let n=null;for(let i of e)i.kind==="audio"||i.hidden||t<i.start||t>=i.start+i.duration||(!n||i.start>=n.start)&&(n=i);return n}function Ko(e){let t=new Map;for(let n of e){if(n.kind==="audio"||n.hidden)continue;let i=t.get(n.track)??[];i.push(n),t.set(n.track,i)}for(let n of t.values())n.sort((i,o)=>i.start-o.start);return t}var pn=(e,t)=>Math.min(Math.max(0,t),Math.max(0,e.duration-.001));function Uo(e,t){let n=e.find(s=>t>=s.start&&t<s.start+s.duration);if(!n)return null;let i=e.find(s=>Math.abs(s.start-(n.start+n.duration))<1e-6),o=e.find(s=>Math.abs(s.start+s.duration-n.start)<1e-6);if(i?.transition){let s=i.transition.duration/2,r=n.start+n.duration;if(t>=r-s)return{kind:i.transition.kind,progress:Math.min(1,Math.max(0,(t-(r-s))/i.transition.duration)),from:{clip:n,local:pn(n,t-n.start)},to:{clip:i,local:pn(i,t-i.start)}}}if(n.transition&&o){let s=n.transition.duration/2;if(t<n.start+s)return{kind:n.transition.kind,progress:Math.min(1,Math.max(0,(t-(n.start-s))/n.transition.duration)),from:{clip:o,local:pn(o,t-o.start)},to:{clip:n,local:pn(n,t-n.start)}}}return null}var ni=e=>typeof e?.then=="function",Et=null;function sr(e,t){if(typeof OffscreenCanvas<"u")try{return new OffscreenCanvas(e,t)}catch{return null}if(typeof document<"u"){let n=document.createElement("canvas");return n.width=e,n.height=t,n}return null}function ii(e,t){if(Et&&Et.width===e&&Et.height===t)return Et;let n=sr(e,t),i=sr(e,t);if(!n||!i)return null;let o=n.getContext("2d"),s=i.getContext("2d");return!o||!s?null:(Et={width:e,height:t,layer:n,layerCtx:o,mask:i,maskCtx:s},Et)}function Vo(e,t,n,i){e.save(),e.clearRect(0,0,n,i),e.fillStyle="#ffffff",e.filter="none";let o=!0;for(let s of t){let r=Math.min(1,Math.max(0,Number.isFinite(s.opacity)?s.opacity:1));r<=0||(o&&s.inverted&&(e.globalAlpha=1,e.globalCompositeOperation="source-over",e.fillRect(0,0,n,i)),o=!1,e.globalAlpha=r,e.globalCompositeOperation=s.inverted?"destination-out":"source-over",e.filter=s.feather>0?`blur(${s.feather}px)`:"none",nr(e,s,n,i),e.fill())}e.restore()}function qo(e,t,n,i){let o=ii(n,i);return o?(Vo(o.maskCtx,t,n,i),e.save(),e.globalCompositeOperation="destination-in",e.filter="none",e.drawImage(o.mask,0,0),e.restore(),!0):!1}function Xo(e,t,n,i){if(t.length===0)return;let o=ii(n,i);if(!o)return;let{mask:s,maskCtx:r}=o;for(let a of t){let d=Math.max(0,Math.min(n-1,a.x*n)),u=Math.max(0,Math.min(i-1,a.y*i)),f=Math.max(1,Math.min(n-d,a.w*n)),p=Math.max(1,Math.min(i-u,a.h*i));if(r.save(),r.globalCompositeOperation="source-over",r.globalAlpha=1,r.clearRect(0,0,n,i),a.mode==="mosaic"){let m=Math.max(2,Math.min(64,a.strength)),g=Math.max(1,Math.floor(f/m)),h=Math.max(1,Math.floor(p/m));r.imageSmoothingEnabled=!0,r.drawImage(e.canvas,d,u,f,p,0,0,g,h),e.save(),e.beginPath(),e.rect(d,u,f,p),e.clip(),e.imageSmoothingEnabled=!1,e.drawImage(s,0,0,g,h,d,u,f,p),e.imageSmoothingEnabled=!0,e.restore()}else r.filter=`blur(${Math.max(1,Math.min(60,a.strength))}px)`,r.drawImage(e.canvas,0,0),e.save(),e.beginPath(),e.rect(d,u,f,p),e.clip(),e.filter="none",e.drawImage(s,0,0),e.restore();r.restore()}}async function ar(e){let{ctx:t,canvas:n,clips:i,overlays:o,time:s,pictureOf:r,overlayPictureOf:a,motionOf:d,fontFamilyOf:u}=e;t.save(),t.globalAlpha=1,t.filter="none",t.fillStyle="#000",t.fillRect(0,0,n.width,n.height),t.restore();let f=Ko(i),p=async(h,b,c)=>{let l=r(h,b),k=ni(l)?await l:l;if(!k)return;let S=er(h,b),C={...h,transform:S.transform,opacity:S.opacity},x=$=>Io($,n,C,k.width,k.height,(Y,G,ne,q)=>k.draw($,Y,G,ne,q),c),E=(h.masks??[]).map($=>Ji($,b)),T=h.effect?.regions??[];if(E.length===0&&T.length===0)x(t);else{let $=ii(n.width,n.height);$?($.layerCtx.clearRect(0,0,n.width,n.height),x($.layerCtx),Xo($.layerCtx,T,n.width,n.height),E.length===0||qo($.layerCtx,E,n.width,n.height)?(t.save(),t.globalAlpha=1,t.filter="none",t.globalCompositeOperation="source-over",t.drawImage($.layer,0,0),t.restore()):x(t)):x(t)}k.release?.()},m=async h=>{if(Vi(h.kind)){await p(h.from.clip,h.from.local,1);let b=qi(h.kind,h.progress);t.save(),b.wipe<1&&(t.beginPath(),t.rect(0,0,n.width*b.wipe,n.height),t.clip()),b.slide>0&&t.translate(n.width*b.slide,0),b.scale!==1&&(t.translate(n.width/2,n.height/2),t.scale(b.scale,b.scale),t.translate(-n.width/2,-n.height/2)),await p(h.to.clip,h.to.local,b.opacity),t.restore()}else{let b=h.progress<.5?h.from:h.to;await p(b.clip,b.local,1);let c=1-Math.abs(h.progress*2-1);t.save(),t.globalAlpha=c,t.fillStyle=h.kind==="dip-black"?"#000000":"#ffffff",t.fillRect(0,0,n.width,n.height),t.restore()}},g=[...f.keys()].sort((h,b)=>h-b);for(let h of g){let b=f.get(h),c=Uo(b,s);if(c){await m(c);continue}let l=Go(b,s);l&&await p(l,s-l.start,1)}for(let h of Oi(o,s)){let b=s-h.start;if(rn(h)){zo(t,h,n,b,u);continue}if(h.kind==="shape"){jo(t,h,n,b);continue}if(h.kind==="motion"){if(!d)continue;let k=d(h,(h.in??0)+b),S=ni(k)?await k:k;if(!S)continue;or(t,h,n,S,b),S.release?.();continue}let c=a(h,b),l=ni(c)?await c:c;l&&(or(t,h,n,l,b),l.release?.())}}var Yo=/\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i,ri=e=>Yo.test(e);function cr(e){return e.tracks.flatMap((t,n)=>t.clips.map(i=>{let o=Yi(e,i.id);return{path:i.src,in:i.in,duration:i.duration,start:i.start,kind:t.kind==="audio"?"audio":ri(i.src)?"image":"video",track:n,transform:i.transform,opacity:i.opacity,blendMode:i.blendMode,keyframes:i.keyframes,crop:i.crop,freeze:i.freeze,effect:i.effect,transition:i.transition,speed:i.speed,hidden:t.hidden,...o.length?{masks:o}:{}}}))}function dr(e){return e.tracks.filter(t=>Ge(t.kind)&&!t.hidden).flatMap(t=>t.items.map(n=>t.style?{...n,style:{...t.style,...n.style}}:n))}var gn="text/tlml";function oi(e){return e.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,"&")}function Jo(e,t){let n=null;for(let i=t;i<e.length;i+=1){let o=e[i];if(n)o===n&&(n=null);else if(o==='"'||o==="'")n=o;else if(o===">")return i}return-1}function Zo(e){let t=[],n=[],i=0,o=1,s=r=>{for(let a of r)a===`
`&&(o+=1)};for(;i<e.length;){let r=e.indexOf("<",i);if(r<0){t.push({kind:"text",text:oi(e.slice(i)),line:o});break}if(r>i){let S=e.slice(i,r);t.push({kind:"text",text:oi(S),line:o}),s(S)}if(e.startsWith("<!--",r)){let S=e.indexOf("-->",r+4),C=S<0?e.length:S+3;s(e.slice(r,C)),i=C;continue}if(e.startsWith("<!",r)){let S=e.indexOf(">",r),C=S<0?e.length:S+1;s(e.slice(r,C)),i=C;continue}let a=Jo(e,r+1);if(a<0){n.push({severity:"error",code:"unterminated-tag",line:o,message:"A `<` never closed with `>`."});break}let d=e.slice(r+1,a);s(e.slice(r,a+1));let u=o;i=a+1;let f=/^(\/?)\s*([a-zA-Z][\w:-]*)([\s\S]*)$/.exec(d);if(!f){n.push({severity:"error",code:"bad-tag",line:u,message:`Could not read the tag <${d.slice(0,24)}>.`});continue}let p=f[1]==="/",m=f[2].toLowerCase(),g=f[3]??"",h=/\/\s*$/.test(g);h&&(g=g.replace(/\/\s*$/,""));let b={},c=/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,l;for(;l=c.exec(g);)b[l[1].toLowerCase()]=oi(l[2]??l[3]??l[4]??"");t.push({kind:"tag",tag:{name:m,attrs:b,selfClose:h,closing:p,line:u}});let k=m==="script"&&(b.type??"").toLowerCase()===gn;if(!p&&!h&&(m==="script"||m==="style")&&!k){let S=new RegExp(`</${m}\\s*>`,"i"),C=e.slice(i),x=S.exec(C),E=x?i+x.index+x[0].length:e.length;s(e.slice(i,E)),i=E}}return{tokens:t,issues:n}}var Qo=new Set(["width","height","fps","fade-in","fade-out","revision","cover"]),pr=["font-family","font-size","font-weight","letter-spacing","color","align","bold","italic","stroke-color","stroke-width","gradient","background-color","background-gradient","background-radius","background-stroke","background-fit","background-padding","shadow-color","shadow-blur","shadow-offset-x","shadow-offset-y","rotate","underline-color","underline-width","underline-offset","line-height","typesetting"],es=new Set(["kind","id","name","lang","muted","solo","volume","fade-in","fade-out","locked","hidden",...pr]),ts=new Set(["id","src","at","in","for","transition","audio-transition","blend","x","y","scale","rotate","border-radius","opacity","flip-x","volume","muted","fade-in","fade-out","speed","freeze","crop-x","crop-y","crop-w","crop-h"]),ns=new Set(["at","easing","x","y","scale","rotate","border-radius","opacity","flip-x"]),bn=["animation","animation-in","animation-out","animation-delay","animation-distance","animation-easing","animation-loop","animation-loop-period","keyframes"],si=["id","at","for","x","y","w","h","preset","opacity","blend","volume","muted","in",...bn,"frame-width","frame-color","frame-radius",...pr],is=new Set(si),rs=new Set(si),os=new Set([...si,"src"]),ss=new Set(["id","at","for","x","y","w","h","shape","fill","gradient","stroke","radius","rotate","opacity","blend",...bn]),as=new Set(["id","component","version","at","for","in","x","y","w","h","opacity","blend","seed",...bn]),cs=new Set(["src"]),ds=new Set(["id","at","for","name","comment","color"]),us=new Set(["prompt","model","params","references"]),ls=new Set(["name","value"]),fs=new Set([]),ms=new Set(["at","value"]),ps=new Set(["source-track","threshold","reduction","attack","release","hold-time"]),hs=new Set(["preset","brightness","contrast","saturation","hue","blur"]),gs=new Set(["x","y","w","h","mode","strength"]),bs=new Set(["highpass","bass","mid","treble","compress","normalize","denoise"]),ys=new Set(["id","at","name"]),xs=new Set(["id","clip","shape","x","y","w","h","feather","expansion","inverted","opacity"]),ks=new Set(["x","y"]),Ms=new Set(["at","x","y","w","h","opacity","easing"]),hn=new Set(["video","audio","caption","text","graphics"]),jt="Inside <timeline>: <track>, <marker>, <mask>. Inside <track>: <clip>, <cue>, <title>, <media>, <motion>, <shape>. Inside <motion>: <param>. Inside <clip>: <take>, <clip-marker>, <generation>, <keyframe>, <automation>, <ducking>, <effect>, <audio-effect>.";function pe(e,t,n,i,o){for(let s of Object.keys(t))n.has(s)||o.push({severity:"error",code:"unknown-attribute",line:i,message:`<${e}> has no attribute "${s}".`,hint:`Allowed: ${[...n].join(", ")}.`,example:`<${e} ${[...n][0]??"id"}="\u2026">`})}function vs(e){let{tokens:t,issues:n}=Zo(e),i=t.findIndex(b=>b.kind==="tag"&&!b.tag.closing&&b.tag.name==="timeline");if(i<0)return n.push({severity:"error",code:"missing-timeline",message:"No <timeline> element was found in this source.",hint:"The source is an HTML file whose <timeline>\u2026</timeline> element describes the timeline.",example:'<timeline width="1080" height="1920" fps="30">\u2026</timeline>'}),{ok:!1,issues:n};let o=t[i].tag;pe("timeline",o.attrs,Qo,o.line,n);let s={attrs:o.attrs,tracks:[],markers:[],masks:[],line:o.line},r=null,a=null,d=null,u=null,f=!1,p=null,m=null,g=()=>{m&&(m.track.items.push({type:m.type,attrs:m.attrs,text:m.text,line:m.line}),m=null)};for(i+=1;i<t.length;i+=1){let b=t[i];if(b.kind==="text"){m&&(m.text+=b.text);continue}let c=b.tag,l=c.name;if(c.closing){if(l==="timeline"){a&&n.push({severity:"error",code:"unclosed-clip",line:a.line,message:"A <clip> was not closed before </timeline>."}),d&&n.push({severity:"error",code:"unclosed-motion",line:d.line,message:"A <motion> was not closed before </timeline>."});break}if(m){if(l===m.type){g();continue}n.push({severity:"error",code:"unexpected-tag",line:c.line,message:`<${m.type}> only holds text \u2014 found </${l}> inside it.`}),g();continue}if(l==="track"){a&&(n.push({severity:"error",code:"unclosed-clip",line:a.line,message:"A <clip> was not closed before </track>."}),a=null,f=!1,p=null),d&&(n.push({severity:"error",code:"unclosed-motion",line:d.line,message:"A <motion> was not closed before </track>."}),d=null),r=null;continue}if(l==="motion"){d?d=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </motion> has no matching <motion>."});continue}if(l==="param"){d||n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </param> has no matching <param>."});continue}if(l==="clip"){a?(a=null,f=!1,p=null):n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </clip> has no matching <clip>."});continue}if(l==="mask"){u?u=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </mask> has no matching <mask>."});continue}if(l==="automation"){a&&f?f=!1:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </automation> has no matching <automation>."});continue}if(l==="effect"){a&&p?p=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </effect> has no matching <effect>."});continue}if(l==="cue"||l==="title"){n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:`A </${l}> has no matching <${l}>.`});continue}if(l==="media"||l==="shape"||l==="keyframe"||l==="region"||l==="gain"||l==="point"||l==="mask-keyframe"||l==="ducking"||l==="audio-effect"||l==="marker"||l==="take"||l==="clip-marker"||l==="generation")continue;n.push({severity:"error",code:"unknown-element",line:c.line,message:`Unexpected </${l}>.`,hint:jt});continue}if(m&&(n.push({severity:"error",code:"unexpected-tag",line:c.line,message:`<${m.type}> only holds text \u2014 found <${l}> inside it.`}),g()),d){if(l==="param"){pe("param",c.attrs,ls,c.line,n),c.attrs.name||n.push({severity:"error",code:"param-name-required",line:c.line,message:'<param> needs name="\u2026".',example:'<param name="headline" value="\u84DD\u8776"/>'}),c.attrs.value===void 0&&n.push({severity:"error",code:"param-value-required",line:c.line,message:'<param> needs value="\u2026".',example:'<param name="headline" value="\u84DD\u8776"/>'}),d.params.push({name:c.attrs.name,value:c.attrs.value??"",line:c.line});continue}n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${l}> cannot sit inside <motion> \u2014 only <param> children are allowed.`,hint:jt});continue}if(l==="track"){if(r){n.push({severity:"error",code:"nested-track",line:c.line,message:"A <track> cannot contain another <track>."});continue}pe("track",c.attrs,es,c.line,n),c.attrs.kind?hn.has(c.attrs.kind)||n.push({severity:"error",code:"unknown-track-kind",line:c.line,message:`Unknown track kind "${c.attrs.kind}".`,hint:`Use one of: ${[...hn].join(", ")}.`}):n.push({severity:"error",code:"track-kind-required",line:c.line,message:'<track> needs kind="\u2026".',example:'<track kind="video">\u2026</track>',hint:`One of: ${[...hn].join(", ")}.`}),r={kind:c.attrs.kind??"video",attrs:c.attrs,items:[],line:c.line},s.tracks.push(r);continue}if(l==="marker"||l==="mask"){if(r||a||u){n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${l}> belongs directly under <timeline>.`,hint:jt});continue}if(l==="marker"){pe("marker",c.attrs,ys,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"marker-at-required",line:c.line,message:'<marker> needs at="\u2026" (its time on the timeline).',example:'<marker at="1.5s" name="chorus"/>'}),s.markers.push({attrs:c.attrs,line:c.line});continue}pe("mask",c.attrs,xs,c.line,n),c.attrs.clip||n.push({severity:"error",code:"mask-clip-required",line:c.line,message:'<mask> needs clip="\u2026" (the clip it masks).',example:'<mask clip="clip-id" shape="rectangle" x="0.2" y="0.2" w="0.6" h="0.6"/>'});let k={attrs:c.attrs,points:[],keyframes:[],line:c.line};s.masks.push(k),c.selfClose||(u=k);continue}if(l==="motion"){if(!r){n.push({severity:"error",code:"element-outside-track",line:c.line,message:"<motion> belongs inside a <track>."});continue}r.kind!=="graphics"&&n.push({severity:"error",code:"motion-on-wrong-track",line:c.line,message:"<motion> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),pe("motion",c.attrs,as,c.line,n),c.attrs.component||n.push({severity:"error",code:"motion-component-required",line:c.line,message:'<motion> needs component="\u2026" (the template id).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'}),c.attrs.for||n.push({severity:"error",code:"item-duration-required",line:c.line,message:'<motion> needs for="\u2026" (how long it stays on screen).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'}),c.attrs.at||n.push({severity:"error",code:"item-start-required",line:c.line,message:'<motion> needs at="\u2026" (when it appears).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});let k={type:"motion",attrs:c.attrs,params:[],line:c.line};r.items.push(k),c.selfClose||(d=k);continue}if(l==="param"){n.push({severity:"error",code:"param-outside-motion",line:c.line,message:"<param> belongs inside <motion>\u2026</motion>.",example:'<motion component="blue-butterfly"><param name="headline" value="\u84DD\u8776"/></motion>'});continue}if(l==="clip"||l==="cue"||l==="title"||l==="media"||l==="shape"){if(!r){n.push({severity:"error",code:"element-outside-track",line:c.line,message:`<${l}> belongs inside a <track>.`});continue}if(l==="clip"){if(a){n.push({severity:"error",code:"nested-clip",line:c.line,message:"A <clip> cannot contain another <clip>.",hint:"Put each clip on the track, one after another."});continue}pe("clip",c.attrs,ts,c.line,n),c.attrs.src||n.push({severity:"error",code:"clip-src-required",line:c.line,message:'<clip> needs a src="\u2026" file.',example:'<clip src="assets/a.mp4" at="0s" for="4s"/>'}),c.attrs.for||n.push({severity:"error",code:"clip-duration-required",line:c.line,message:'<clip> needs for="\u2026" (how many seconds it occupies).',example:'<clip src="assets/a.mp4" at="0s" for="4s"/>',hint:"Time units: 4s (seconds) or 120f (frames at the timeline fps)."}),(r.kind==="caption"||r.kind==="text"||r.kind==="graphics")&&n.push({severity:"error",code:"clip-on-item-track",line:c.line,message:`<clip> cannot sit on a ${r.kind} track.`,hint:"Clips belong on video or audio tracks."});let C={type:"clip",attrs:c.attrs,takes:[],markers:[],keyframes:[],automation:[],line:c.line};r.items.push(C),c.selfClose||(a=C);continue}let k=l==="cue"?is:l==="title"?rs:l==="shape"?ss:os;if(pe(l,c.attrs,k,c.line,n),l==="cue"&&r.kind!=="caption"&&n.push({severity:"error",code:"cue-on-wrong-track",line:c.line,message:"<cue> belongs on a caption track.",hint:'<track kind="caption">\u2026</track>'}),l==="title"&&r.kind!=="text"&&n.push({severity:"error",code:"title-on-wrong-track",line:c.line,message:"<title> belongs on a text track.",hint:'<track kind="text">\u2026</track>'}),l==="media"&&r.kind!=="graphics"&&n.push({severity:"error",code:"media-on-wrong-track",line:c.line,message:"<media> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),l==="shape"&&r.kind!=="graphics"&&n.push({severity:"error",code:"shape-on-wrong-track",line:c.line,message:"<shape> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),c.attrs.for||n.push({severity:"error",code:"item-duration-required",line:c.line,message:`<${l}> needs for="\u2026" (how long it stays on screen).`,example:`<${l} at="0s" for="2s">\u2026</${l}>`}),c.attrs.at||n.push({severity:"error",code:"item-start-required",line:c.line,message:`<${l}> needs at="\u2026" (when it appears).`,example:`<${l} at="0s" for="2s">\u2026</${l}>`}),l==="media"){c.attrs.src||n.push({severity:"error",code:"overlay-src-required",line:c.line,message:'<media> needs a src="\u2026" file.',example:'<media src="assets/pip.mp4" at="0s" for="3s" x="0.7" y="0.05" w="0.25" h="0.25"/>'}),r.items.push({type:"media",attrs:c.attrs,text:"",line:c.line});continue}if(l==="shape"){c.attrs.shape!==void 0&&!["rect","ellipse","line","arrow"].includes(c.attrs.shape)&&n.push({severity:"error",code:"bad-shape",line:c.line,message:`shape="${c.attrs.shape}" must be rect, ellipse, line or arrow.`}),r.items.push({type:"shape",attrs:c.attrs,text:"",line:c.line});continue}let S=l==="cue"?"cue":"title";c.selfClose?r.items.push({type:S,attrs:c.attrs,text:"",line:c.line}):m={type:S,attrs:c.attrs,line:c.line,text:"",track:r};continue}if(l==="take"){if(!a||p||f){n.push({severity:"error",code:"take-outside-clip",line:c.line,message:"<take> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><take src="assets/b.mp4"/></clip>'});continue}pe("take",c.attrs,cs,c.line,n),c.attrs.src||n.push({severity:"error",code:"take-src-required",line:c.line,message:'<take> needs src="\u2026" file.',example:'<take src="assets/b.mp4"/>'}),a.takes.push({attrs:c.attrs,line:c.line});continue}if(l==="clip-marker"){if(!a||p||f){n.push({severity:"error",code:"clip-marker-outside-clip",line:c.line,message:"<clip-marker> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><clip-marker at="1.5s" name="\u56DE\u5934" color="red"/></clip>'});continue}pe("clip-marker",c.attrs,ds,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"clip-marker-at-required",line:c.line,message:'<clip-marker> needs at="\u2026" (its time in the source).',example:'<clip-marker at="1.5s" name="\u56DE\u5934"/>'}),c.attrs.color!==void 0&&!un(c.attrs.color)&&n.push({severity:"error",code:"bad-clip-marker-color",line:c.line,message:`color="${c.attrs.color}" must be one of: ${Xn.join(", ")}.`,example:'color="red"'}),a.markers.push({attrs:c.attrs,line:c.line});continue}if(l==="generation"){if(!a||p||f){n.push({severity:"error",code:"generation-outside-clip",line:c.line,message:"<generation> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><generation model="seedream-4.0" prompt="\u4E00\u53EA\u732B"/></clip>'});continue}pe("generation",c.attrs,us,c.line,n),a.generation={attrs:c.attrs,line:c.line};continue}if(l==="keyframe"){if(!a){n.push({severity:"error",code:"keyframe-outside-clip",line:c.line,message:"<keyframe> belongs inside a <clip>\u2026</clip>."});continue}if(p||f){n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${l}> does not belong here.`,hint:jt});continue}pe("keyframe",c.attrs,ns,c.line,n),c.attrs.at||n.push({severity:"error",code:"keyframe-at-required",line:c.line,message:'<keyframe> needs at="\u2026".',example:'<keyframe at="0s" scale="1.05"/>',hint:"Clip-local seconds (0.5s, 30f) or a percentage (50%, 100%)."}),a.keyframes.push({attrs:c.attrs,line:c.line});continue}if(l==="automation"){if(!a||p){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<automation> belongs inside a <clip>\u2026</clip>.",hint:'<clip \u2026><automation><gain at="0.5s" value="0.4"/></automation></clip>'});continue}pe("automation",c.attrs,fs,c.line,n),c.selfClose||(f=!0);continue}if(l==="gain"){if(!a||!f){n.push({severity:"error",code:"gain-outside-automation",line:c.line,message:"<gain> belongs inside <automation>\u2026</automation>.",example:'<automation><gain at="0.5s" value="0.4"/></automation>'});continue}pe("gain",c.attrs,ms,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"gain-at-required",line:c.line,message:'<gain> needs at="\u2026" (clip-local seconds).',example:'<gain at="0.5s" value="0.4"/>'}),c.attrs.value===void 0&&n.push({severity:"error",code:"gain-value-required",line:c.line,message:'<gain> needs value="\u2026" (0\u20131).',example:'<gain at="0.5s" value="0.4"/>'}),a.automation.push({attrs:c.attrs,line:c.line});continue}if(l==="ducking"){if(!a||p||f){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<ducking> belongs inside a <clip>\u2026</clip>.",hint:'<ducking source-track="dialogue-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>'});continue}pe("ducking",c.attrs,ps,c.line,n),a.ducking={attrs:c.attrs,line:c.line};continue}if(l==="effect"){if(!a||f){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<effect> belongs inside a <clip>\u2026</clip>.",hint:'<effect brightness="0.95" contrast="1.1"/>'});continue}pe("effect",c.attrs,hs,c.line,n);let k=a.effect??{attrs:c.attrs,regions:[],line:c.line};a.effect=k,c.selfClose||(p=k);continue}if(l==="region"){if(!a||!p){n.push({severity:"error",code:"region-outside-effect",line:c.line,message:"<region> belongs inside <effect>\u2026</effect>.",example:'<effect><region x="0.1" y="0.1" w="0.3" h="0.2" mode="blur" strength="12"/></effect>'});continue}pe("region",c.attrs,gs,c.line,n),p.regions.push({attrs:c.attrs,line:c.line});continue}if(l==="audio-effect"){if(!a||p||f){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<audio-effect> belongs inside a <clip>\u2026</clip>.",hint:'<audio-effect highpass="120" bass="3" compress="true"/>'});continue}pe("audio-effect",c.attrs,bs,c.line,n),a.audioEffect={attrs:c.attrs,line:c.line};continue}if(l==="point"||l==="mask-keyframe"){if(!u){n.push({severity:"error",code:l==="point"?"point-outside-mask":"mask-keyframe-outside-mask",line:c.line,message:`<${l}> belongs inside <mask>\u2026</mask>.`});continue}if(l==="point"){pe("point",c.attrs,ks,c.line,n),u.points.push({attrs:c.attrs,line:c.line});continue}pe("mask-keyframe",c.attrs,Ms,c.line,n),c.attrs.at||n.push({severity:"error",code:"mask-keyframe-at-required",line:c.line,message:'<mask-keyframe> needs at="\u2026".',example:'<mask-keyframe at="0.5s" x="0.1" y="0.1" w="0.4" h="0.4"/>'}),u.keyframes.push({attrs:c.attrs,line:c.line});continue}n.push({severity:"error",code:"unknown-element",line:c.line,message:`<${l}> is not part of the timeline source.`,hint:jt})}return m&&g(),{ok:!n.some(b=>b.severity==="error"),issues:n,ast:s}}function Gt(e,t){let n=e.trim();if(n==="0")return 0;let i=/^(-?\d+(?:\.\d+)?)(s|f)$/.exec(n);if(!i)return null;let o=Number(i[1]);return i[2]==="s"?o:o/t}function Be(e){let t=e.trim();return/^-?\d+(?:\.\d+)?$/.test(t)?Number(t):null}function ws(e){let t=e.trim(),n=/^(-?\d+(?:\.\d+)?)%$/.exec(t);return n?Number(n[1])/100:Be(t)}function Ts(e){let t=e.trim(),n=/^(-?\d+(?:\.\d+)?)deg$/.exec(t);return n?Number(n[1]):Be(t)}function Ss(e){let t=e.trim().toLowerCase();return t==="true"||t===""||t==="1"?!0:t==="false"||t==="0"?!1:null}var ur=new Set(Object.keys(Yn)),lr=new Set(Object.keys(Jn)),fr=new Set(Object.keys(cn)),mr=new Set(Object.keys(Wn));function hr(e,t){let n=vs(e),i=[...n.issues];if(!n.ast)return{ok:!1,issues:i};let o=n.ast,s=i.filter(y=>y.severity==="error").length,r=y=>{y.severity==="error"&&(s+=1),i.push(y)},a=new Set(Object.keys(vt)),d=new Set(Object.keys(jn)),u=(y,M)=>{if(!bn.filter(V=>V!=="keyframes").some(V=>y[V]!==void 0))return;let F="fade";if(y.animation!==void 0&&y.animation!==""){if(!mr.has(y.animation)){r({severity:"error",code:"unknown-animation",line:M,message:`Unknown animation "${y.animation}".`,hint:`Use one of: ${[...mr].join(", ")}.`,example:'animation="fade"'});return}F=y.animation}let W={preset:F},U=V=>{let X=C(y,V,M);if(X!==void 0){if(X<0){r({severity:"error",code:"out-of-range",line:M,message:`${V} cannot be negative.`});return}if(V==="animation-loop-period"&&(X<=0||X>60)){r({severity:"error",code:"out-of-range",line:M,message:"animation-loop-period must be between 0 and 60 seconds."});return}return X}},N=U("animation-in"),J=U("animation-out"),se=U("animation-delay"),fe=U("animation-loop-period");if(N!==void 0&&(W.inDuration=N),J!==void 0&&(W.outDuration=J),se!==void 0&&se>0&&(W.delay=se),fe!==void 0&&(W.loopPeriod=fe),y["animation-distance"]!==void 0){let V=Be(y["animation-distance"]);V===null||V<0||V>1?r({severity:"error",code:"out-of-range",line:M,message:"animation-distance must be a number between 0 and 1.",example:'animation-distance="0.25"'}):W.distance=V}return y["animation-easing"]!==void 0&&(a.has(y["animation-easing"])?W.easing=y["animation-easing"]:r({severity:"error",code:"bad-animation-easing",line:M,message:`Unknown animation easing "${y["animation-easing"]}".`,hint:`Use one of: ${[...a].join(", ")}.`})),y["animation-loop"]!==void 0&&(d.has(y["animation-loop"])?W.loop=y["animation-loop"]:r({severity:"error",code:"bad-animation-loop",line:M,message:`Unknown animation loop "${y["animation-loop"]}".`,hint:`Use one of: ${[...d].join(", ")}.`})),W},f=(y,M)=>{let v=y.keyframes;if(v===void 0||v.trim()==="")return;let F;try{F=JSON.parse(v)}catch(N){r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes is not valid JSON: ${N instanceof Error?N.message:String(N)}.`,example:'keyframes="[{"at":0,"scale":0.8},{"at":0.4,"scale":1,"easing":"back"}]"'});return}if(!Array.isArray(F)){r({severity:"error",code:"bad-overlay-keyframes",line:M,message:"keyframes must be a JSON array of objects."});return}if(F.length>200){r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`Too many keyframes (${F.length} > 200).`});return}let W=[],U=new Set(["at","x","y","scale","rotate","opacity","easing"]);for(let N=0;N<F.length;N++){let J=F[N];if(!J||typeof J!="object"||Array.isArray(J)){r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}] must be an object.`});continue}let se=J;for(let K of Object.keys(se))U.has(K)||r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}] has unknown field "${K}".`});let fe=se.at;if(typeof fe!="number"||!Number.isFinite(fe)||fe<0){r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}].at must be a number >= 0 (local seconds).`});continue}let V={at:fe},X=K=>{let O=se[K];if(O!==void 0){if(typeof O!="number"||!Number.isFinite(O)){r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}].${K} must be a finite number.`});return}return O}},Z=X("x"),Me=X("y"),ge=X("rotate");if(Z!==void 0&&(V.x=Z),Me!==void 0&&(V.y=Me),ge!==void 0&&(V.rotate=Math.min(3600,Math.max(-3600,ge))),se.scale!==void 0){let K=se.scale;typeof K!="number"||!Number.isFinite(K)||K<0||K>20?r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}].scale must be between 0 and 20.`}):V.scale=K}if(se.opacity!==void 0){let K=se.opacity;typeof K!="number"||!Number.isFinite(K)||K<0||K>1?r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}].opacity must be between 0 and 1.`}):V.opacity=K}se.easing!==void 0&&(typeof se.easing!="string"||!a.has(se.easing)?r({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${N}].easing must be one of: ${[...a].join(", ")}.`}):V.easing=se.easing),W.push(V)}return W.sort((N,J)=>N.at-J.at),W.length>0?W:void 0},p=o.attrs,m={...St},g=0;if(p.revision!==void 0){let y=Be(p.revision);y===null||y<0||!Number.isInteger(y)?r({severity:"error",code:"bad-revision",line:o.line,message:`revision must be a non-negative integer (got "${p.revision}").`}):g=y}if(p.width!==void 0){let y=Be(p.width);y===null||y<=0?r({severity:"error",code:"bad-width",line:o.line,message:`width must be a positive number (got "${p.width}").`,example:'width="1080"'}):m.width=y}if(p.height!==void 0){let y=Be(p.height);y===null||y<=0?r({severity:"error",code:"bad-height",line:o.line,message:`height must be a positive number (got "${p.height}").`,example:'height="1920"'}):m.height=y}if(p.fps!==void 0){let y=Be(p.fps);y===null||y<ln||y>fn?r({severity:"error",code:"bad-fps",line:o.line,message:`fps must be ${ln}\u2013${fn} (got "${p.fps}").`,example:'fps="30"'}):m.frameRate=y}let h={fadeIn:0,fadeOut:0};for(let[y,M]of[["fade-in","fadeIn"],["fade-out","fadeOut"]]){let v=p[y];if(v===void 0)continue;let F=Gt(v,m.frameRate);F===null||F<0?r({severity:"error",code:"bad-master-fade",line:o.line,message:`${y}="${v}" is not a non-negative time.`,example:`${y}="0.8s"`}):h[M]=F}(h.fadeIn>0||h.fadeOut>0)&&(m.masterFade=h);let b=t.resolveSrc??(y=>y),c=(p.cover??"").trim(),l=c?b(c):void 0,k=(y,M)=>{if(y.blend!==void 0){if(ft(y.blend))return y.blend==="normal"?void 0:y.blend;r({severity:"error",code:"unknown-blend-mode",line:M,message:`Unknown blend mode "${y.blend}".`,hint:`Use one of: ${Object.keys(nn).join(", ")}.`,example:'blend="screen"'})}},S=(y,M,v)=>{let F=Gt(y,m.frameRate);return F===null&&r({severity:"error",code:"bad-time",line:M,message:`${v}="${y}" is not a time.`,hint:"Write seconds as 4s (or 1.5s) and frames as 120f.",example:`${v}="2s"`}),F},C=(y,M,v)=>{let F=y[M];if(F!==void 0)return S(F,v,M)??void 0},x=(y,M,v,F,W,U)=>{let N=y[M];if(N===void 0)return;let J=Be(N);if(J===null){r({severity:"error",code:"bad-number",line:v,message:`${M}="${N}" is not a number.`,...U?{example:U}:{}});return}if(F!==void 0&&J<F){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${N}" must be at least ${F}.`});return}if(W!==void 0&&J>W){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${N}" must be at most ${W}.`});return}return J},E=(y,M,v,F,W,U)=>{let N=y[M];if(N===void 0)return;let J=ws(N);if(J===null){r({severity:"error",code:"bad-number",line:v,message:`${M}="${N}" is not a number.`,...U?{example:U}:{}});return}if(F!==void 0&&J<F){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${N}" must be at least ${F}.`});return}if(W!==void 0&&J>W){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${N}" must be at most ${W}.`});return}return J},T=(y,M,v,F,W)=>{let U=y[M];if(U===void 0)return;let N=Ts(U);if(N===null){r({severity:"error",code:"bad-number",line:v,message:`${M}="${U}" is not an angle.`,example:`${M}="15deg"`});return}if(F!==void 0&&N<F){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${U}" must be at least ${F}.`});return}if(W!==void 0&&N>W){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${U}" must be at most ${W}.`});return}return N},$=(y,M,v)=>{let F=y[M];if(F===void 0)return;let W=Ss(F);if(W===null){r({severity:"error",code:"bad-boolean",line:v,message:`${M}="${F}" must be true or false.`,example:`${M}="true"`});return}return W},Y=(y,M,v,F=1e-4,W)=>{let U=y[M];if(U===void 0)return;let N=Be(U);if(N===null){r({severity:"error",code:"bad-number",line:v,message:`${M}="${U}" is not a number.`,example:`${M}="48"`});return}if(N<F){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${U}" must be greater than ${F}.`});return}if(W!==void 0&&N>W){r({severity:"error",code:"out-of-range",line:v,message:`${M}="${U}" must be at most ${W}.`});return}return N},G=(y,M)=>{let v={};if(y["font-family"]!==void 0){let _=y["font-family"],Re=rt(_);Re?v.fontFamily=Re:xi(_)?v.fontFamily=_:r({severity:"error",code:"bad-font-family",line:M,message:lt(_),example:'font-family="noto-sans-sc"'})}let F=Y(y,"font-size",M);F!==void 0&&(v.fontSize=F);let W=x(y,"font-weight",M,100,900);W!==void 0&&(v.fontWeight=Math.round(W/100)*100);let U=x(y,"letter-spacing",M,-50,200);U!==void 0&&(v.letterSpacing=U),y.color!==void 0&&(v.color=y.color),y.align!==void 0&&(y.align==="left"||y.align==="center"||y.align==="right"?v.align=y.align:r({severity:"error",code:"bad-align",line:M,message:`align="${y.align}" must be left, center or right.`}));let N=$(y,"bold",M);N!==void 0&&(v.bold=N);let J=$(y,"italic",M);J!==void 0&&(v.italic=J),y["stroke-color"]!==void 0&&(v.strokeColor=y["stroke-color"]);let se=x(y,"stroke-width",M,0);if(se!==void 0&&(v.strokeWidth=se),y.gradient!==void 0){let _=an(y.gradient);_?v.gradient=_:r({severity:"error",code:"bad-gradient",line:M,message:`gradient="${y.gradient}" is not a linear gradient.`,example:'gradient="linear-gradient(180deg, #ffde59, #ff7a00)"'})}if(y["background-color"]!==void 0&&(v.backgroundColor=y["background-color"]),y["background-gradient"]!==void 0){let _=an(y["background-gradient"]);_?v.backgroundGradient=_:r({severity:"error",code:"bad-gradient",line:M,message:`background-gradient="${y["background-gradient"]}" is not a linear gradient.`,example:'background-gradient="linear-gradient(180deg, #1f2937, #111827)"'})}let fe=x(y,"background-radius",M,0,400);if(fe!==void 0&&(v.backgroundRadius=fe),y["background-stroke"]!==void 0){let _=Gn(y["background-stroke"]);_?v.backgroundStroke=_:r({severity:"error",code:"bad-background-stroke",line:M,message:`background-stroke="${y["background-stroke"]}" must be "<width>px <colour>".`,example:'background-stroke="2px #ffffff"'})}y["background-fit"]!==void 0&&(y["background-fit"]==="text"||y["background-fit"]==="box"?v.backgroundFit=y["background-fit"]:r({severity:"error",code:"bad-background-fit",line:M,message:`background-fit="${y["background-fit"]}" must be text or box.`}));let V=x(y,"background-padding",M,0,200);V!==void 0&&(v.backgroundPadding=V),y["shadow-color"]!==void 0&&(v.shadowColor=y["shadow-color"]);let X=x(y,"shadow-blur",M,0);X!==void 0&&(v.shadowBlur=X);let Z=x(y,"shadow-offset-x",M,-300,300);Z!==void 0&&(v.shadowOffsetX=Z);let Me=x(y,"shadow-offset-y",M,-300,300);Me!==void 0&&(v.shadowOffsetY=Me);let ge=T(y,"rotate",M,-360,360);ge!==void 0&&(v.rotate=ge);let K=y["underline-color"]?.trim(),O=x(y,"underline-width",M,.5,50),ae=x(y,"underline-offset",M,-50,100);(K||O!==void 0||ae!==void 0)&&(v.underline={...K?{color:K}:{},...O!==void 0?{width:O}:{},...ae!==void 0?{offset:ae}:{}});let I=Y(y,"line-height",M);return I!==void 0&&(v.lineHeight=I),y.typesetting!==void 0&&(y.typesetting==="vertical"||y.typesetting==="horizontal"?y.typesetting==="vertical"&&(v.typesetting="vertical"):r({severity:"error",code:"bad-typesetting",line:M,message:`typesetting="${y.typesetting}" must be horizontal or vertical.`})),Object.keys(v).length>0?v:void 0},ne=new Set,q=(y,M)=>ne.has(y)?(r({severity:"error",code:"duplicate-id",line:M,message:`id "${y}" is used more than once.`,hint:"Clip, item, track and mask ids must be unique in one timeline."}),!1):(ne.add(y),!0),oe=0,Q=0,ie=[],de=new Set,me=new Map;for(let y of o.tracks){let M=y.kind;if(!hn.has(M))continue;let v=y.attrs,F=y.line,W;if(v.id!==void 0&&v.id!=="")de.has(v.id)&&r({severity:"error",code:"duplicate-id",line:F,message:`track id "${v.id}" is used more than once.`}),de.add(v.id),W=v.id;else{let O=(me.get(M)??0)+1,ae=`${M}-${O}`;for(;de.has(ae);)O+=1,ae=`${M}-${O}`;de.add(ae),W=ae}me.set(M,(me.get(M)??0)+1);let U=$(v,"muted",F),N=$(v,"solo",F),J=$(v,"locked",F),se=$(v,"hidden",F),fe=x(v,"volume",F,0,1),V=C(v,"fade-in",F),X=C(v,"fade-out",F);V!==void 0&&V<0&&r({severity:"error",code:"out-of-range",line:F,message:"track fade-in cannot be negative."}),X!==void 0&&X<0&&r({severity:"error",code:"out-of-range",line:F,message:"track fade-out cannot be negative."}),Ge(M)&&(v.volume!==void 0||v["fade-in"]!==void 0||v["fade-out"]!==void 0)&&r({severity:"error",code:"track-not-sound",line:F,message:`<track kind="${M}"> cannot carry volume, fade-in or fade-out; those belong to sound tracks.`,hint:"Set them on a video or audio track (or on the clip itself)."});let Z=G(v,F),Me=[],ge=[],K=0;for(let O of y.items){let ae=s;if(O.type==="motion"){let R=O.attrs,B=O.line;if(R.at===void 0||R.for===void 0)continue;let Ze=S(R.at,B,"at"),Ne=S(R.for,B,"for");if(Ze===null||Ne===null)continue;if(Ne<=0||Ze<0){r({severity:"error",code:"item-time",line:B,message:"<motion> needs a non-negative start and a positive duration.",example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});continue}let _e=R.id;if(_e!==void 0&&_e!==""&&!q(_e,B))continue;let Qe;if(_e!==void 0&&_e!=="")Qe=_e;else{do Q+=1,Qe=`ov-${Q}`;while(ne.has(Qe));ne.add(Qe)}let Ie=R.component?.trim();if(!Ie)continue;let We=t.motionComponents,et=We?.[Ie];if(We&&!et){r({severity:"error",code:"unknown-motion-component",line:B,message:`Unknown motion component "${Ie}".`,hint:`Available: ${Object.keys(We).sort().join(", ")||"(none)"}.`,example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});continue}let bt;if(R.version!==void 0){let ue=Be(R.version);ue===null||!Number.isInteger(ue)||ue<=0?r({severity:"error",code:"bad-motion-version",line:B,message:`version="${R.version}" must be a positive integer.`,example:'version="1"'}):bt=ue}let yt;if(R.seed!==void 0){let ue=Be(R.seed);ue===null?r({severity:"error",code:"bad-motion-seed",line:B,message:`seed="${R.seed}" must be a number.`,example:'seed="42"'}):yt=ue}let tt;if(["x","y","w","h"].some(ue=>R[ue]!==void 0)){let ue=E(R,"x",B,0,1,'x="10%"'),Ae=E(R,"y",B,0,1,'y="10%"'),at=E(R,"w",B,.01,1,'w="80%"'),ct=E(R,"h",B,.01,1,'h="60%"');tt={x:ue??0,y:Ae??0,w:at??1,h:ct??1}}!tt&&et?.defaultBox&&(tt={...et.defaultBox});let Ot=x(R,"opacity",B,0,1),Rt=k(R,B),st=C(R,"in",B);st!==void 0&&st<0&&r({severity:"error",code:"out-of-range",line:B,message:"in cannot be negative."});let Ft=u(R,B),$t=f(R,B),xt=et?new Map(Bn(et).map(ue=>[ue.key,ue])):null,ze={},Ve=!1;for(let ue of O.params){let Ae=ue.name?.trim();if(!Ae)continue;if(Object.prototype.hasOwnProperty.call(ze,Ae)){r({severity:"error",code:"duplicate-motion-param",line:ue.line,message:`Parameter "${Ae}" appears more than once.`,hint:"Each <param> name may be set once."}),Ve=!0;continue}let at=xt?.get(Ae);if(xt&&!at){r({severity:"error",code:"unknown-motion-param",line:ue.line,message:`Component "${Ie}" has no parameter "${Ae}".`,hint:`Allowed: ${[...xt.keys()].sort().join(", ")||"(none)"}.`}),Ve=!0;continue}if(at){let ct=Ln(at,ue.value??"");if(ct.error){r({severity:"error",code:"bad-motion-param",line:ue.line,message:`${Ae}: ${ct.error}.`,example:`<param name="${Ae}" value="\u2026"/>`}),Ve=!0;continue}ze[Ae]=ct.value??""}else ze[Ae]=ue.value??""}if(s>ae||Ve)continue;ge.push({id:Qe,kind:"motion",componentId:Ie,...bt!==void 0?{componentVersion:bt}:{},...Object.keys(ze).length>0?{params:ze}:{},...yt!==void 0?{seed:yt}:{},start:Ze,duration:Ne,...st!==void 0?{in:st}:{},...tt?{box:tt}:{},...Ot!==void 0?{opacity:Ot}:{},...Rt?{blendMode:Rt}:{},...Ft?{animation:Ft}:{},...$t?{keyframes:$t}:{}});continue}if(O.type==="clip"){let R=O.attrs,B=O.line,Ze=R.src;if(!Ze)continue;let Ne=R.for!==void 0?S(R.for,B,"for"):null;if(Ne===null)continue;if(Ne<=0){r({severity:"error",code:"clip-duration",line:B,message:`for="${R.for}" must be greater than 0.`});continue}let _e=R.at!==void 0?S(R.at,B,"at"):null;if(R.at!==void 0&&_e===null)continue;if(_e!==null&&_e<0){r({severity:"error",code:"clip-start",line:B,message:`at="${R.at}" cannot be negative.`});continue}let Qe=R.in!==void 0?S(R.in,B,"in"):0;if(Qe===null)continue;let Ie=R.id;if(Ie!==void 0&&Ie!==""&&!q(Ie,B))continue;let We;if(Ie!==void 0&&Ie!=="")We=Ie;else{do oe+=1,We=`clip-${oe}`;while(ne.has(We));ne.add(We)}let et=E(R,"x",B,-1,1),bt=E(R,"y",B,-1,1),yt=x(R,"scale",B,.05,4),tt=T(R,"rotate",B,-360,360),Ot=E(R,"border-radius",B,0,.5),Rt=x(R,"opacity",B,0,1),st=k(R,B),Ft=$(R,"flip-x",B),$t=x(R,"volume",B,0,1),xt=$(R,"muted",B),ze=C(R,"fade-in",B),Ve=C(R,"fade-out",B);ze!==void 0&&ze<0&&r({severity:"error",code:"out-of-range",line:B,message:"fade-in cannot be negative."}),Ve!==void 0&&Ve<0&&r({severity:"error",code:"out-of-range",line:B,message:"fade-out cannot be negative."});let ue=x(R,"speed",B,.1,100),Ae=$(R,"freeze",B),at=E(R,"crop-x",B,0,1),ct=E(R,"crop-y",B,0,1),$r=E(R,"crop-w",B,.02,1),Ir=E(R,"crop-h",B,.02,1),Pr=["crop-x","crop-y","crop-w","crop-h"].some(P=>R[P]!==void 0),En;if(R.transition!==void 0){let P=R.transition.trim().split(/\s+/),A=P[0];if(!ur.has(A))r({severity:"error",code:"unknown-transition",line:B,message:`Unknown transition "${P[0]}".`,hint:`Use one of: ${[...ur].join(", ")}.`,example:'transition="crossfade 0.4s"'});else{let L=.5;if(P[1]!==void 0){let ee=Gt(P[1],m.frameRate);ee===null||ee<=0?r({severity:"error",code:"bad-transition-duration",line:B,message:`transition duration "${P[1]}" is not a positive time.`,example:'transition="crossfade 0.4s"'}):L=ee}En={kind:A,duration:L}}}let An;if(R["audio-transition"]!==void 0){let P=R["audio-transition"].trim().split(/\s+/),A=P[0];if(!lr.has(A))r({severity:"error",code:"unknown-audio-transition",line:B,message:`Unknown audio transition "${P[0]}".`,hint:`Use one of: ${[...lr].join(", ")}.`,example:'audio-transition="crossfade 0.5s"'});else{let L=.5;if(P[1]!==void 0){let ee=Gt(P[1],m.frameRate);ee===null||ee<=0?r({severity:"error",code:"bad-audio-transition-duration",line:B,message:`audio-transition duration "${P[1]}" is not a positive time.`,example:'audio-transition="crossfade 0.5s"'}):L=ee}An={kind:A,duration:L}}}let Cn=[];for(let P of O.takes){let A=(P.attrs.src??"").trim();A&&Cn.push(b(A))}let Yt=[];for(let P of O.markers){let A=P.attrs,L=P.line;if(A.at===void 0)continue;let ee=S(A.at,L,"at");if(ee===null)continue;if(ee<0){r({severity:"error",code:"out-of-range",line:L,message:"<clip-marker> at cannot be negative."});continue}let ce=A.for!==void 0?S(A.for,L,"for"):void 0;if(ce===null)continue;if(ce!==void 0&&ce<=0){r({severity:"error",code:"out-of-range",line:L,message:"<clip-marker> for must be greater than 0."});continue}if(A.color!==void 0&&!un(A.color))continue;let be=A.name?.trim()||void 0,le=A.comment?.trim()||void 0,ke=A.id?.trim();ke&&!q(ke,L)||Yt.push({id:ke||`cm-${We}-${Yt.length+1}`,time:ee,...ce!==void 0?{duration:ce}:{},...be?{name:be}:{},...le?{comment:le}:{},...A.color!==void 0?{color:A.color}:{}})}let Jt;if(O.generation){let P=O.generation.attrs,A=O.generation.line,L=P.prompt?.trim()||void 0,ee=P.model?.trim()||void 0,ce;if(P.params!==void 0)try{let le=JSON.parse(P.params);le&&typeof le=="object"&&!Array.isArray(le)?ce=le:r({severity:"error",code:"bad-generation-params",line:A,message:"generation params must be a JSON object.",example:`params='{"seed":42}'`})}catch{r({severity:"error",code:"bad-generation-params",line:A,message:"generation params is not valid JSON.",example:`params='{"seed":42}'`})}let be;if(P.references!==void 0)try{let le=JSON.parse(P.references);Array.isArray(le)&&le.every(ke=>typeof ke=="string")?be=le.map(ke=>b(ke.trim())).filter(Boolean):r({severity:"error",code:"bad-generation-references",line:A,message:"generation references must be a JSON string array.",example:`references='["assets/ref.png"]'`})}catch{r({severity:"error",code:"bad-generation-references",line:A,message:"generation references is not valid JSON.",example:`references='["assets/ref.png"]'`})}Jt={...L?{prompt:L}:{},...ee?{model:ee}:{},...ce?{params:ce}:{},...be&&be.length>0?{references:be}:{}}}let On=[];for(let P of O.keyframes){let A=P.attrs,L=P.line;if(A.at===void 0)continue;let ee=s,ce,be=/^(-?\d+(?:\.\d+)?)%$/.exec(A.at.trim());if(be?ce=Number(be[1])/100*Ne:ce=Gt(A.at,m.frameRate),ce===null){r({severity:"error",code:"bad-time",line:L,message:`keyframe at="${A.at}" is not a time or percentage.`,hint:"Use 0s, 0.5s, 30f or 100%.",example:'<keyframe at="100%" scale="1"/>'});continue}let le;A.easing!==void 0&&(Bt(A.easing)?le=A.easing:r({severity:"error",code:"unknown-easing",line:L,message:`Unknown easing "${A.easing}".`,hint:"Use linear, ease-in, ease-out or ease-in-out.",example:'easing="ease-out"'}));let ke=E(A,"x",L,-1,1),nt=E(A,"y",L,-1,1),dt=x(A,"scale",L,.05,4),Pe=T(A,"rotate",L,-360,360),it=E(A,"border-radius",L,0,.5),Zt=x(A,"opacity",L,0,1),Pn=$(A,"flip-x",L);if(s>ee)continue;let Dn={x:ke??0,y:nt??0,scale:dt??1,rotation:Pe??0,radius:it??0,...Pn===!0?{flipX:!0}:{}};On.push({time:ce,transform:Dn,...Zt!==void 0?{opacity:Zt}:{},...le!==void 0?{easing:le}:{}})}let Rn=[];for(let P of O.automation){let A=P.attrs,L=P.line;if(A.at===void 0||A.value===void 0)continue;let ee=S(A.at,L,"at");if(ee===null)continue;if(ee<0){r({severity:"error",code:"out-of-range",line:L,message:"<gain> at cannot be negative."});continue}let ce=x(A,"value",L,0,1);ce!==void 0&&Rn.push({time:ee,value:ce})}let Fn;if(O.ducking){let P=O.ducking.attrs,A=O.ducking.line,L=(P["source-track"]??"").trim();if(!L)r({severity:"error",code:"ducking-source-required",line:A,message:'<ducking> needs source-track="\u2026" (the track whose sound triggers the duck).',example:'<ducking source-track="video-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>'});else{let ee=x(P,"threshold",A,-60,0),ce=x(P,"reduction",A,0,1),be=x(P,"attack",A,.01),le=x(P,"release",A,.01),ke=x(P,"hold-time",A,0);Fn={sourceTrackId:L,threshold:ee??-30,reduction:ce??.6,attack:be??.1,release:le??.3,holdTime:ke??.2}}}let $n;if(O.effect){let P=O.effect.attrs,A=O.effect.line,L={};P.preset!==void 0&&(fr.has(P.preset)?L.preset=P.preset:r({severity:"error",code:"unknown-effect-preset",line:A,message:`Unknown effect preset "${P.preset}".`,hint:`Use one of: ${[...fr].join(", ")}.`,example:'preset="cinema"'}));let ee=x(P,"brightness",A,0,2);ee!==void 0&&(L.brightness=ee);let ce=x(P,"contrast",A,0,2);ce!==void 0&&(L.contrast=ce);let be=x(P,"saturation",A,0,2);be!==void 0&&(L.saturation=be);let le=x(P,"hue",A,-180,180);le!==void 0&&(L.hue=le);let ke=x(P,"blur",A,0,20);if(ke!==void 0&&(L.blur=ke),O.effect.regions.length>0){let nt=[];for(let dt of O.effect.regions){let Pe=dt.attrs,it=dt.line,Zt=s,Pn=E(Pe,"x",it,0,1),Dn=E(Pe,"y",it,0,1),Dr=E(Pe,"w",it,.01,1),Nr=E(Pe,"h",it,.01,1),Nn="blur";Pe.mode!==void 0&&(Pe.mode==="blur"||Pe.mode==="mosaic"?Nn=Pe.mode:r({severity:"error",code:"unknown-region-mode",line:it,message:`Unknown region mode "${Pe.mode}".`,hint:"Use blur or mosaic.",example:'mode="mosaic"'}));let _r=x(Pe,"strength",it,1,60);s>Zt||nt.push({x:Pn??0,y:Dn??0,w:Dr??.2,h:Nr??.2,mode:Nn,strength:_r??(Nn==="mosaic"?16:12)})}nt.length>0&&(L.regions=nt)}Object.keys(L).length>0&&($n=L)}let In;if(O.audioEffect){let P=O.audioEffect.attrs,A=O.audioEffect.line,L={},ee=x(P,"highpass",A,20,500);ee!==void 0&&(L.highpass=ee);let ce=x(P,"bass",A,-12,12);ce!==void 0&&(L.bass=ce);let be=x(P,"mid",A,-12,12);be!==void 0&&(L.mid=be);let le=x(P,"treble",A,-12,12);le!==void 0&&(L.treble=le);let ke=$(P,"compress",A);ke!==void 0&&(L.compress=ke);let nt=$(P,"normalize",A);nt!==void 0&&(L.normalize=nt);let dt=$(P,"denoise",A);dt!==void 0&&(L.denoise=dt),Object.keys(L).length>0&&(In=L)}if(s>ae)continue;let hi=et!==void 0||bt!==void 0||yt!==void 0||tt!==void 0||Ot!==void 0||Ft===!0?{x:et??0,y:bt??0,scale:yt??1,rotation:tt??0,radius:Ot??0,...Ft===!0?{flipX:!0}:{}}:void 0,gi=ze!==void 0||Ve!==void 0?{fadeIn:ze??0,fadeOut:Ve??0}:void 0,bi=Pr?{x:at??0,y:ct??0,w:$r??1,h:Ir??1}:void 0,yi=_e??K;Me.push({id:We,src:b(Ze),start:yi,in:Qe,duration:Ne,...Cn.length>0?{takes:Cn}:{},...Yt.length>0?{markers:[...Yt].sort((P,A)=>P.time-A.time)}:{},...st?{blendMode:st}:{},...Jt&&Object.keys(Jt).length>0?{generation:Jt}:{},...ue!==void 0?{speed:ue}:{},...$t!==void 0?{volume:$t}:{},...xt!==void 0?{muted:xt}:{},...gi?{fade:gi}:{},...Rn.length>0?{automation:Rn}:{},...Fn?{ducking:Fn}:{},...hi?{transform:hi}:{},...bi?{crop:bi}:{},...Ae===!0?{freeze:!0}:{},...Rt!==void 0?{opacity:Rt}:{},...$n?{effect:$n}:{},...In?{audioEffect:In}:{},...En?{transition:En}:{},...An?{audioTransition:An}:{},...On.length>0?{keyframes:On}:{}}),K=Math.max(K,yi+Ne);continue}let I=O.attrs,_=O.line;if(I.at===void 0||I.for===void 0)continue;let Re=S(I.at,_,"at"),Fe=S(I.for,_,"for");if(Re===null||Fe===null)continue;if(Fe<=0||Re<0){r({severity:"error",code:"item-time",line:_,message:`<${O.type}> needs a non-negative start and a positive duration.`,example:`<${O.type} at="0s" for="2s">\u2026</${O.type}>`});continue}(O.type==="cue"||O.type==="title")&&O.text.length===0&&r({severity:"warning",code:"empty-text",line:_,message:`<${O.type}> has no text.`});let De=I.id;if(De!==void 0&&De!==""&&!q(De,_))continue;let $e;if(De!==void 0&&De!=="")$e=De;else{do Q+=1,$e=`ov-${Q}`;while(ne.has($e));ne.add($e)}let ve=O.type==="cue"?"caption":O.type==="media"?"media":O.type==="shape"?"shape":"text",Se;if(["x","y","w","h"].some(R=>I[R]!==void 0)){let R=E(I,"x",_,0,1,'x="50%"'),B=E(I,"y",_,0,1,'y="50%"'),Ze=E(I,"w",_,.01,1,'w="80%"'),Ne=E(I,"h",_,.01,1,'h="20%"');Se={x:R??.1,y:B??.75,w:Ze??.8,h:Ne??.15}}let He=G(I,_),Ee;I.preset!==void 0&&(Ei(I.preset)?Ee=I.preset:r({severity:"error",code:"unknown-preset",line:_,message:`Unknown preset "${I.preset}".`,hint:`Use one of: ${Object.keys(Dt).join(", ")}.`,example:'preset="title"'}));let Xe=x(I,"opacity",_,0,1),Ue=k(I,_),At=x(I,"volume",_,0,1),Xt=$(I,"muted",_),pt=C(I,"in",_);pt!==void 0&&pt<0&&r({severity:"error",code:"out-of-range",line:_,message:"in cannot be negative."});let ht=u(I,_),gt=f(I,_),w;if(ve==="media"&&I["frame-width"]!==void 0){let R=x(I,"frame-width",_,.5,40);if(R!==void 0){let B=x(I,"frame-radius",_,0,.5);w={width:R,color:I["frame-color"]??"#ffffff",...B!==void 0?{radius:B}:{}}}}let D="rect",z,H,re,Ye,Je;if(ve==="shape"&&((I.shape==="ellipse"||I.shape==="line"||I.shape==="arrow")&&(D=I.shape),z=I.fill?.trim()||void 0,I.gradient!==void 0&&(H=an(I.gradient),H||r({severity:"error",code:"bad-gradient",line:_,message:`gradient="${I.gradient}" is not a linear gradient.`})),I.stroke!==void 0&&(re=Gn(I.stroke),re||r({severity:"error",code:"bad-shape-stroke",line:_,message:`stroke="${I.stroke}" must be "<width>px <colour>".`,example:'stroke="6px #ffffff"'})),Ye=x(I,"radius",_,0,.5),Je=T(I,"rotate",_,-360,360)),s>ae)continue;let Ct=ve==="media"&&I.src?b(I.src):void 0;ve==="media"&&!Ct||(ve==="shape"?ge.push({id:$e,kind:"shape",shape:D,start:Re,duration:Fe,...Se?{box:Se}:{},...z?{fill:z}:{},...H?{gradient:H}:{},...re?{stroke:re}:{},...Ye!==void 0?{radius:Ye}:{},...Je!==void 0?{rotate:Je}:{},...Xe!==void 0?{opacity:Xe}:{},...Ue?{blendMode:Ue}:{},...ht?{animation:ht}:{},...gt?{keyframes:gt}:{}}):ge.push({id:$e,kind:ve,...ve==="media"?{src:Ct}:{text:O.text},start:Re,duration:Fe,...pt!==void 0?{in:pt}:{},...Se?{box:Se}:{},...w?{frame:w}:{},...Ee?{preset:Ee}:{},...He?{style:He}:{},...Xe!==void 0?{opacity:Xe}:{},...Ue?{blendMode:Ue}:{},...At!==void 0?{volume:At}:{},...Xt!==void 0?{muted:Xt}:{},...ht?{animation:ht}:{},...gt?{keyframes:gt}:{}}))}ie.push({id:W,kind:M,clips:Me,items:ge,...v.lang!==void 0&&v.lang.trim()?{language:v.lang}:{},...Z?{style:Z}:{},...U===!0?{muted:!0}:{},...N===!0?{solo:!0}:{},...fe!==void 0&&!Ge(M)?{volume:fe}:{},...!Ge(M)&&(V||0)+(X||0)>0?{fade:{fadeIn:V??0,fadeOut:X??0}}:{},...J===!0?{locked:!0}:{},...se===!0?{hidden:!0}:{}})}let ye=[];for(let y of o.markers){let M=y.attrs;if(M.at===void 0)continue;let v=S(M.at,y.line,"at");if(v!==null){if(v<0){r({severity:"error",code:"marker-time",line:y.line,message:"<marker> at cannot be negative."});continue}ye.push({...M.id?{id:M.id}:{},time:v,...M.name&&M.name.trim()?{name:M.name}:{}})}}let xe=[];for(let y of o.masks){let M=y.attrs,v=y.line,F=s,W=M.clip;if(!W)continue;let U,N=M.shape??"rectangle";if(N==="rectangle"||N==="ellipse"||N==="polygon")U=N;else{r({severity:"error",code:"unknown-mask-shape",line:v,message:`Unknown mask shape "${N}".`,hint:"Use rectangle, ellipse or polygon.",example:'shape="ellipse"'});continue}let J=E(M,"x",v,0,1),se=E(M,"y",v,0,1),fe=E(M,"w",v,.02,1),V=E(M,"h",v,.02,1),X=x(M,"feather",v,0,200),Z=x(M,"expansion",v,-200,200),Me=$(M,"inverted",v),ge=x(M,"opacity",v,0,1),K=[];for(let ae of y.points){let I=E(ae.attrs,"x",ae.line,0,1),_=E(ae.attrs,"y",ae.line,0,1);I===void 0||_===void 0||K.push({x:I,y:_})}let O=[];for(let ae of y.keyframes){let I=ae.attrs,_=ae.line;if(I.at===void 0)continue;let Re=s,Fe=S(I.at,_,"at");if(Fe===null)continue;if(Fe<0){r({severity:"error",code:"out-of-range",line:_,message:"<mask-keyframe> at cannot be negative."});continue}let De=E(I,"x",_,0,1),$e=E(I,"y",_,0,1),ve=E(I,"w",_,.02,1),Se=E(I,"h",_,.02,1),He=x(I,"opacity",_,0,1),Ee;I.easing!==void 0&&(Bt(I.easing)?Ee=I.easing:r({severity:"error",code:"unknown-easing",line:_,message:`Unknown easing "${I.easing}".`,hint:"Use linear, ease-in, ease-out or ease-in-out.",example:'easing="ease-out"'})),!(s>Re)&&O.push({time:Fe,x:De??0,y:$e??0,width:ve??.5,height:Se??.5,...He!==void 0?{opacity:He}:{},...Ee!==void 0?{easing:Ee}:{}})}s>F||xe.push({...M.id?{id:M.id}:{},clipId:W,shape:U,...J!==void 0?{x:J}:{},...se!==void 0?{y:se}:{},...fe!==void 0?{width:fe}:{},...V!==void 0?{height:V}:{},...U==="polygon"&&K.length>=3?{points:K}:{},...X!==void 0?{feather:X}:{},...Z!==void 0?{expansion:Z}:{},...Me===!0?{inverted:!0}:{},...ge!==void 0?{opacity:ge}:{},...O.length>0?{keyframes:O}:{}})}if(s>0)return{ok:!1,issues:i};let Oe={schemaVersion:3,revision:g,name:t.name,settings:m,tracks:ie,...ye.length>0?{markers:ye}:{},...xe.length>0?{masks:xe}:{},...l?{cover:l}:{}},he;try{he=Qi(Oe,t.name)}catch(y){return r({severity:"error",code:"internal",message:`The compiled document did not validate: ${y.message}`}),{ok:!1,issues:i}}return{ok:!0,issues:i,doc:he}}var Es={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:.08,y:.2,w:.84,h:.5},contentParams:[{key:"headline",label:"\u4E3B\u6587\u6848",type:"string",default:"\u84DD\u8776"},{key:"subline",label:"\u526F\u6587\u6848",type:"string",default:"\u8F7B\u4E00\u70B9\uFF0C\u5FEB\u4E00\u70B9"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#3b82f6"}],params:[{key:"rise",label:"\u4E0A\u79FB\u5E45\u5EA6",type:"number",min:0,max:120,step:4,default:36}]},As=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const params = this.params
    const clamp = (v) => Math.min(1, Math.max(0, v))
    ctx.clearRect(0, 0, W, H)
    const duration = 4
    const enter = clamp(time / 0.8)
    const leave = clamp((time - (duration - 0.6)) / 0.6)
    const progress = 1 - Math.pow(1 - enter, 3)
    const offset = (1 - progress) * (params.rise ?? 36)
    const alpha = progress * (1 - leave)
    const family = this.family
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = String(params.accent ?? '#3b82f6')
    ctx.fillRect(W * 0.08, H * 0.52 + offset, W * 0.12, 6)
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '600 ' + Math.round(H * 0.14) + 'px ' + family
    ctx.fillText(String(params.headline ?? ''), W * 0.08, H * 0.46 + offset)
    ctx.globalAlpha = alpha * 0.72
    ctx.font = Math.round(H * 0.055) + 'px ' + family
    ctx.fillText(String(params.subline ?? ''), W * 0.085, H * 0.62 + offset)
    ctx.restore()
  },
  dispose() {},
})
`,Cs={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:.25,y:.22,w:.5,h:.5},contentParams:[{key:"title",label:"\u5361\u7247\u6807\u9898",type:"string",default:"Glass"},{key:"accent",label:"\u5F3A\u8C03\u8272",type:"color",default:"#38bdf8"}],params:[{key:"spin",label:"\u65CB\u8F6C\u901F\u5EA6",type:"number",min:0,max:2,step:.1,default:.8}]},Os=`
(function () {
  function accentRgba(hex, alpha) {
    const s = String(hex || '#38bdf8').replace('#', '')
    const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
    const n = parseInt(full, 16)
    if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + alpha + ')'
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')'
  }

  function roundedShape(T, w, h, r) {
    const s = new T.Shape()
    const x = -w / 2, y = -h / 2
    const rr = Math.min(r, w / 2, h / 2)
    s.moveTo(x + rr, y)
    s.lineTo(x + w - rr, y)
    s.quadraticCurveTo(x + w, y, x + w, y + rr)
    s.lineTo(x + w, y + h - rr)
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    s.lineTo(x + rr, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - rr)
    s.lineTo(x, y + rr)
    s.quadraticCurveTo(x, y, x + rr, y)
    return s
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr)
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr)
    ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }

  function faceTexture(T, text, accent, family, aspect) {
    const cw = 1024
    const ch = Math.round(cw / aspect)
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    const pad = Math.round(cw * 0.035)
    const radius = Math.round(cw * 0.075)
    ctx.clearRect(0, 0, cw, ch)

    // frosted glass body: soft white top-left, accent glow bottom-right
    const base = ctx.createLinearGradient(0, 0, cw, ch)
    base.addColorStop(0, 'rgba(255,255,255,0.34)')
    base.addColorStop(0.45, 'rgba(255,255,255,0.10)')
    base.addColorStop(1, 'rgba(255,255,255,0.04)')
    roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius)
    ctx.fillStyle = base
    ctx.fill()

    ctx.save()
    roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius)
    ctx.clip()
    const glow = ctx.createRadialGradient(cw * 0.82, ch * 0.86, 10, cw * 0.82, ch * 0.86, cw * 0.78)
    glow.addColorStop(0, accentRgba(accent, 0.62))
    glow.addColorStop(0.55, accentRgba(accent, 0.18))
    glow.addColorStop(1, accentRgba(accent, 0))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, cw, ch)

    // diagonal glass sheen
    const sheen = ctx.createLinearGradient(cw * 0.1, 0, cw * 0.6, ch)
    sheen.addColorStop(0, 'rgba(255,255,255,0)')
    sheen.addColorStop(0.42, 'rgba(255,255,255,0.20)')
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.03)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sheen
    ctx.beginPath()
    ctx.moveTo(cw * 0.16, 0)
    ctx.lineTo(cw * 0.44, 0)
    ctx.lineTo(cw * 0.04, ch)
    ctx.lineTo(cw * -0.24, ch)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // glowing rim
    roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius)
    ctx.lineWidth = Math.max(3, cw * 0.006)
    const rim = ctx.createLinearGradient(0, 0, cw, ch)
    rim.addColorStop(0, 'rgba(255,255,255,0.90)')
    rim.addColorStop(0.45, 'rgba(255,255,255,0.26)')
    rim.addColorStop(0.7, accentRgba(accent, 0.55))
    rim.addColorStop(1, 'rgba(255,255,255,0.70)')
    ctx.strokeStyle = rim
    ctx.stroke()

    // centered title (shrinks to fit)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let fontSize = Math.round(ch * 0.27)
    ctx.font = '700 ' + fontSize + 'px ' + family
    const maxW = cw - pad * 2 - cw * 0.18
    const title = String(text ?? '')
    while (title.length > 1 && ctx.measureText(title).width > maxW && fontSize > 24) {
      fontSize = Math.round(fontSize * 0.92)
      ctx.font = '700 ' + fontSize + 'px ' + family
    }
    ctx.shadowColor = 'rgba(0,0,0,0.32)'
    ctx.shadowBlur = Math.round(fontSize * 0.18)
    ctx.shadowOffsetY = Math.round(fontSize * 0.05)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(title, cw / 2, ch * 0.42)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0

    // accent underline
    const textW = ctx.measureText(title).width
    const barW = Math.min(cw * 0.26, Math.max(cw * 0.14, textW * 0.45))
    const barH = Math.max(6, Math.round(ch * 0.03))
    roundRectPath(ctx, cw / 2 - barW / 2, ch * 0.64, barW, barH, barH / 2)
    ctx.fillStyle = accent
    ctx.fill()

    // footer dots
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath()
      ctx.arc(cw / 2 + i * cw * 0.028, ch * 0.78, Math.max(3, cw * 0.006), 0, Math.PI * 2)
      ctx.fill()
    }

    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }

  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing; run timeline_tool preview to copy it')
      this.T = T
      this.width = host.width
      this.height = host.height
      this.params = params
      this.family = host.fontFamily
      if (!this.family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')

      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer

      const scene = new T.Scene()
      const aspect = host.width / host.height
      // keep the whole card inside the frame for landscape and portrait timelines
      const cameraZ = Math.max(2.7, 3.9 / Math.max(0.2, aspect))
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      camera.position.set(0, 0, cameraZ)
      this.scene = scene
      this.camera = camera

      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      this.fades = []

      const W = 2.2
      const H = 1.35
      const D = 0.12
      const shape = roundedShape(T, W, H, 0.16)
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: D,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 3,
        curveSegments: 12,
        steps: 1,
      })
      geometry.translate(0, 0, -D / 2)
      const bodyMaterial = new T.MeshStandardMaterial({
        color: new T.Color(accent),
        emissive: new T.Color(accent),
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.12,
        transparent: true,
        opacity: 0.58,
      })
      const body = new T.Mesh(geometry, bodyMaterial)
      group.add(body)
      this.disposables.push(geometry, bodyMaterial)
      this.fades.push({ material: bodyMaterial, base: 0.58 })

      const texture = faceTexture(T, params.title, accent, this.family, W / H)
      const faceGeometry = new T.PlaneGeometry(W, H)
      const faceMaterial = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })
      const face = new T.Mesh(faceGeometry, faceMaterial)
      face.position.z = D / 2 + 0.045
      face.renderOrder = 2
      group.add(face)
      this.disposables.push(texture, faceGeometry, faceMaterial)
      this.fades.push({ material: faceMaterial, base: 1 })

      const backMaterial = faceMaterial.clone()
      backMaterial.map = texture
      const back = new T.Mesh(faceGeometry, backMaterial)
      back.rotation.y = Math.PI
      back.position.z = -(D / 2 + 0.045)
      back.renderOrder = 2
      group.add(back)
      this.disposables.push(backMaterial)
      this.fades.push({ material: backMaterial, base: 1 })

      const key = new T.DirectionalLight(0xffffff, 2.0)
      key.position.set(3, 4, 5)
      scene.add(key)
      const rimLight = new T.DirectionalLight(new T.Color(accent), 1.4)
      rimLight.position.set(-3, -2, 4)
      scene.add(rimLight)
      scene.add(new T.AmbientLight(0xffffff, 0.75))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const enter = clamp(time / 0.8)
      const ease = 1 - Math.pow(1 - enter, 3)
      const speed = this.params.spin ?? 0.8
      this.group.rotation.y = Math.sin(time * speed) * 0.42 + (1 - ease) * 0.55
      this.group.rotation.x = Math.sin(time * speed * 0.7) * 0.14
      this.group.position.y = Math.sin(time * speed * 0.85) * 0.08
      this.group.scale.setScalar(0.78 + ease * 0.22)
      for (const entry of this.fades ?? []) entry.material.opacity = entry.base * ease
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.fades = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`,Rs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"name",label:"\u59D3\u540D",type:"string",default:"\u5F20\u660E"},{key:"role",label:"\u804C\u4F4D / \u8BF4\u660E",type:"string",default:"\u4EA7\u54C1\u8BBE\u8BA1\u5E08"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#3b82f6"}],params:[{key:"width",label:"\u5E95\u677F\u5BBD\u5EA6\u5360\u6BD4",type:"number",min:.25,max:.9,step:.05,default:.46},{key:"position",label:"\u4F4D\u7F6E",type:"enum",options:["left","center","right"],default:"left"}]},Fs=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#3b82f6')
    const name = String(p.name ?? '')
    const role = String(p.role ?? '')
    const panelW = clamp(Number(p.width ?? 0.46)) * W
    const panelH = Math.max(H * 0.13, Math.min(H * 0.17, panelW * 0.24))
    const margin = W * 0.06
    const pos = String(p.position ?? 'left')
    const finalX = pos === 'center' ? (W - panelW) / 2 : pos === 'right' ? W - margin - panelW : margin
    const finalY = H * 0.9 - panelH
    const radius = panelH * 0.16
    const pad = panelH * 0.22
    const barW = Math.max(6, panelW * 0.018)
    const pBar = easeOut(clamp(time / 0.35))
    const pPanel = easeOut(clamp((time - 0.12) / 0.5))
    const pName = easeOut(clamp((time - 0.28) / 0.45))
    const pRole = easeOut(clamp((time - 0.4) / 0.45))
    const offsetX = -(1 - pPanel) * W * 0.1
    ctx.save()
    ctx.translate(offsetX, 0)
    ctx.globalAlpha = pPanel
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = panelH * 0.25
    ctx.shadowOffsetY = panelH * 0.06
    ctx.beginPath()
    const x0 = finalX, y0 = finalY
    ctx.moveTo(x0 + radius, y0)
    ctx.lineTo(x0 + panelW - radius, y0)
    ctx.quadraticCurveTo(x0 + panelW, y0, x0 + panelW, y0 + radius)
    ctx.lineTo(x0 + panelW, y0 + panelH - radius)
    ctx.quadraticCurveTo(x0 + panelW, y0 + panelH, x0 + panelW - radius, y0 + panelH)
    ctx.lineTo(x0 + radius, y0 + panelH)
    ctx.quadraticCurveTo(x0, y0 + panelH, x0, y0 + panelH - radius)
    ctx.lineTo(x0, y0 + radius)
    ctx.quadraticCurveTo(x0, y0, x0 + radius, y0)
    ctx.closePath()
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)'
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.lineWidth = Math.max(1, panelH * 0.012)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.stroke()
    const barH = (panelH - pad * 2) * pBar
    const barX = finalX + pad + barW / 2
    const barY = finalY + panelH / 2
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(barX - barW / 2, barY - barH / 2, barW, barH, barW / 2)
    ctx.fill()
    const textX = finalX + pad + barW + pad * 0.9
    const maxTextW = finalX + panelW - pad - textX
    let nameSize = panelH * 0.34
    ctx.font = '700 ' + Math.round(nameSize) + 'px ' + family
    while (name.length > 1 && ctx.measureText(name).width > maxTextW && nameSize > 12) {
      nameSize = nameSize * 0.94
      ctx.font = '700 ' + Math.round(nameSize) + 'px ' + family
    }
    let roleSize = panelH * 0.23
    ctx.font = Math.round(roleSize) + 'px ' + family
    while (role.length > 1 && ctx.measureText(role).width > maxTextW && roleSize > 10) {
      roleSize = roleSize * 0.94
      ctx.font = Math.round(roleSize) + 'px ' + family
    }
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const nameY = finalY + panelH * 0.47
    const roleY = finalY + panelH * 0.78
    ctx.globalAlpha = pPanel * pName
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 ' + Math.round(nameSize) + 'px ' + family
    ctx.fillText(name, textX, nameY + (1 - pName) * panelH * 0.1)
    ctx.globalAlpha = pPanel * pRole * 0.78
    ctx.fillStyle = '#e2e8f0'
    ctx.font = Math.round(roleSize) + 'px ' + family
    ctx.fillText(role, textX, roleY + (1 - pRole) * panelH * 0.08)
    ctx.restore()
  },
  dispose() {},
})
`,$s={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u8BF4\u660E",type:"string",default:"\u7D2F\u8BA1\u64AD\u653E"},{key:"value",label:"\u76EE\u6807\u6570\u503C",type:"number",default:26888},{key:"prefix",label:"\u524D\u7F00",type:"string",default:""},{key:"suffix",label:"\u540E\u7F00",type:"string",default:"\u5143"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"duration",label:"\u6EDA\u52A8\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:5,step:.1,default:1.4},{key:"decimals",label:"\u5C0F\u6570\u4F4D",type:"number",min:0,max:2,step:1,default:0}]},Is=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const duration = Math.max(0.1, Number(p.duration ?? 1.4))
    const decimals = Math.max(0, Math.min(2, Math.round(Number(p.decimals ?? 0))))
    const target = Number(p.value ?? 0)
    const progress = 1 - Math.pow(1 - clamp(time / duration), 4)
    const current = target * progress
    const fmt = function (n) {
      const fixed = Math.abs(n).toFixed(decimals)
      const parts = fixed.split('.')
      let s = parts[0]
      let out = ''
      for (let i = 0; i < s.length; i++) {
        if (i > 0 && (s.length - i) % 3 === 0) out += ','
        out += s[i]
      }
      return (n < 0 ? '-' : '') + out + (parts[1] ? '.' + parts[1] : '')
    }
    const intro = easeOut(clamp(time / 0.35))
    const label = String(p.label ?? '')
    const prefix = String(p.prefix ?? '')
    const suffix = String(p.suffix ?? '')
    const numberText = fmt(current)
    const cy = H * 0.5
    const labelSize = Math.max(14, Math.round(H * 0.052))
    let numberSize = Math.max(28, Math.round(H * 0.19))
    const sideSize = Math.max(16, Math.round(numberSize * 0.42))
    ctx.save()
    ctx.translate(W / 2, cy)
    const scale = 0.92 + 0.08 * intro
    ctx.scale(scale, scale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = intro
    if (label) {
      ctx.font = '600 ' + labelSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.78)'
      ctx.fillText(label, 0, -H * 0.19)
    }
    ctx.fillStyle = accent
    const lineW = Math.min(W * 0.16, labelSize * 4) * intro
    const lineH = Math.max(3, Math.round(H * 0.006))
    ctx.globalAlpha = intro
    ctx.beginPath()
    ctx.roundRect(-lineW / 2, -H * 0.135, lineW, lineH, lineH / 2)
    ctx.fill()
    ctx.font = '700 ' + numberSize + 'px ' + family
    let valueW = ctx.measureText(numberText).width
    ctx.font = '700 ' + sideSize + 'px ' + family
    const prefixW = prefix ? ctx.measureText(prefix).width + sideSize * 0.12 : 0
    const suffixW = suffix ? ctx.measureText(suffix).width + sideSize * 0.12 : 0
    const totalW = prefixW + valueW + suffixW
    const maxW = W * 0.86
    if (totalW > maxW) {
      numberSize = Math.max(20, Math.round(numberSize * maxW / totalW))
      ctx.font = '700 ' + numberSize + 'px ' + family
      valueW = ctx.measureText(numberText).width
    }
    let x = -totalW / 2
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    if (prefix) {
      ctx.font = '600 ' + sideSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.fillText(prefix, x, numberSize * 0.06)
      x += prefixW
    }
    ctx.font = '700 ' + numberSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = accent
    ctx.shadowBlur = numberSize * 0.22
    ctx.fillText(numberText, x, 0)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    x += valueW
    if (suffix) {
      ctx.font = '600 ' + sideSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.fillText(suffix, x, numberSize * 0.06)
    }
    ctx.restore()
  },
  dispose() {},
})
`,Ps={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6307\u6807\u540D\u79F0",type:"string",default:"\u76EE\u6807\u5B8C\u6210\u5EA6"},{key:"value",label:"\u767E\u5206\u6BD4",type:"number",default:72},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u589E\u957F\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:5,step:.1,default:1.2},{key:"showPercent",label:"\u663E\u793A\u767E\u5206\u6BD4",type:"boolean",default:!0}]},Ds=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#22c55e')
    const pct = clamp(Number(p.value ?? 0) / 100)
    const duration = Math.max(0.1, Number(p.duration ?? 1.2))
    const intro = easeOut(clamp(time / duration))
    const alpha = easeOut(clamp(time / 0.3))
    const barW = W * 0.76
    const barH = Math.max(10, H * 0.032)
    const x0 = (W - barW) / 2
    const y0 = H * 0.54
    const radius = barH / 2
    const labelSize = Math.max(14, Math.round(H * 0.048))
    const label = String(p.label ?? '')
    const showPct = p.showPercent !== false
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.font = '600 ' + labelSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x0, y0 - barH * 1.8)
    if (showPct) {
      ctx.textAlign = 'right'
      ctx.fillStyle = accent
      ctx.fillText(Math.round(pct * 100 * intro) + '%', x0 + barW, y0 - barH * 1.8)
    }
    ctx.beginPath()
    ctx.roundRect(x0, y0, barW, barH, radius)
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    ctx.fill()
    const fillW = barW * pct * intro
    if (fillW > 1) {
      const r = Math.min(radius, fillW / 2)
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x0, y0, Math.max(fillW, r * 2), barH, r)
      ctx.clip()
      const grad = ctx.createLinearGradient(x0, y0, x0 + barW, y0)
      grad.addColorStop(0, accent)
      grad.addColorStop(1, 'rgba(255,255,255,0.9)')
      ctx.fillStyle = grad
      ctx.fillRect(x0, y0, fillW, barH)
      ctx.fillStyle = 'rgba(255,255,255,0.32)'
      ctx.fillRect(x0, y0 + barH * 0.14, fillW, barH * 0.22)
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`,Ns={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4FC3\u9500\u8BED",type:"string",default:"\u9650\u65F6\u7279\u60E0"},{key:"price",label:"\u4EF7\u683C / \u4E3B\u6587\u6848",type:"string",default:"\xA599"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ef4444"}],params:[{key:"pulse",label:"\u547C\u5438\u5149\u73AF",type:"boolean",default:!0},{key:"wobble",label:"\u6446\u52A8\u89D2\u5EA6",type:"number",min:0,max:10,step:1,default:3}]},_s=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    const hexRgb = function (hex) {
      const s = String(hex || '#ef4444').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return [239, 68, 68]
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    const mix = function (rgb, to, amount) {
      return 'rgb(' + Math.round(rgb[0] + (to - rgb[0]) * amount) + ',' + Math.round(rgb[1] + (to - rgb[1]) * amount) + ',' + Math.round(rgb[2] + (to - rgb[2]) * amount) + ')'
    }
    const rgba = function (rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')' }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#ef4444')
    const rgb = hexRgb(accent)
    const headline = String(p.headline ?? '')
    const price = String(p.price ?? '')
    const enter = clamp(time / 0.45)
    const scaleIn = 0.55 + 0.45 * back(enter)
    const wobble = (Number(p.wobble ?? 3) * Math.PI) / 180
    const rotate = enter > 0.6 ? Math.sin(time * 4.2) * wobble * easeOut(clamp((time - 0.6) / 0.5)) : 0
    const cx = W / 2
    const cy = H * 0.36
    const priceSize = Math.max(26, Math.round(H * 0.105))
    const headSize = Math.max(13, Math.round(H * 0.042))
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rotate)
    ctx.scale(scaleIn, scaleIn)
    ctx.globalAlpha = easeOut(clamp(time / 0.3))
    ctx.font = '700 ' + priceSize + 'px ' + family
    const priceW = ctx.measureText(price).width
    ctx.font = '600 ' + headSize + 'px ' + family
    const headW = headline ? ctx.measureText(headline).width : 0
    const badgeW = Math.max(W * 0.36, Math.max(priceW, headW) + H * 0.12)
    const badgeH = H * 0.19
    const radius = badgeH * 0.24
    if (p.pulse !== false && time > 0.4) {
      const cycle = ((time - 0.4) % 1.4) / 1.4
      const grow = badgeH * 0.22 * cycle
      ctx.save()
      ctx.globalAlpha = (1 - cycle) * 0.55 * easeOut(clamp((time - 0.4) / 0.4))
      ctx.lineWidth = Math.max(2, badgeH * 0.03)
      ctx.strokeStyle = rgba(rgb, 1)
      ctx.beginPath()
      ctx.roundRect(-badgeW / 2 - grow, -badgeH / 2 - grow, badgeW + grow * 2, badgeH + grow * 2, radius + grow)
      ctx.stroke()
      ctx.restore()
    }
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = badgeH * 0.22
    ctx.shadowOffsetY = badgeH * 0.06
    const grad = ctx.createLinearGradient(-badgeW / 2, -badgeH / 2, badgeW / 2, badgeH / 2)
    grad.addColorStop(0, mix(rgb, 255, 0.18))
    grad.addColorStop(1, mix(rgb, 0, 0.22))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.roundRect(-badgeW / 2, -badgeH / 2, badgeW, badgeH, radius)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.lineWidth = Math.max(1.5, badgeH * 0.018)
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (headline) {
      ctx.font = '600 ' + headSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.fillText(headline, 0, -badgeH * 0.24)
    }
    ctx.font = '700 ' + priceSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(price, 0, badgeH * (headline ? 0.15 : 0.02))
    const sparkPhase = time * 2.4
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.5
      const dist = Math.max(badgeW, badgeH) * (0.62 + 0.06 * Math.sin(sparkPhase + i))
      const sx = Math.cos(ang) * dist
      const sy = Math.sin(ang) * dist * 0.55
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(sparkPhase + i * 1.7))
      ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * tw).toFixed(3) + ')'
      const sr = Math.max(2, H * 0.008) * (0.7 + 0.5 * tw)
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  },
  dispose() {},
})
`,Bs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:10,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6807\u9898",type:"string",default:"\u9650\u65F6\u5012\u8BA1\u65F6"},{key:"seconds",label:"\u5012\u8BA1\u65F6\u79D2\u6570",type:"number",default:10},{key:"unit",label:"\u5355\u4F4D",type:"string",default:"\u79D2"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ef4444"}],params:[]},Ls=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#ef4444')
    const total = Math.max(0.1, Number(p.seconds ?? 10))
    const unit = String(p.unit ?? '\u79D2')
    const label = String(p.label ?? '')
    const progress = clamp(time / total)
    const remaining = Math.max(0, total - time)
    const shown = remaining > 0.001 ? Math.ceil(remaining) : 0
    const cx = W / 2
    const cy = H * 0.45
    const R = Math.min(W, H) * 0.17
    const lw = R * 0.16
    const intro = easeOut(clamp(time / 0.4))
    const urgent = remaining <= 3 && remaining > 0 ? 0.03 * Math.sin(time * 12) : 0
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1 + urgent, 1 + urgent)
    ctx.globalAlpha = intro
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    ctx.beginPath()
    ctx.arc(0, 0, R, 0, Math.PI * 2)
    ctx.stroke()
    const remainFrac = 1 - progress
    if (remainFrac > 0.001) {
      ctx.strokeStyle = accent
      ctx.shadowColor = accent
      ctx.shadowBlur = R * 0.18
      ctx.beginPath()
      ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainFrac)
      ctx.stroke()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const numSize = Math.max(24, Math.round(R * 0.86))
    ctx.font = '700 ' + numSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(String(shown), 0, -R * 0.04)
    if (unit) {
      const unitSize = Math.max(12, Math.round(R * 0.22))
      ctx.font = '600 ' + unitSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.72)'
      ctx.fillText(unit, 0, R * 0.42)
    }
    ctx.restore()
    if (label) {
      ctx.save()
      ctx.globalAlpha = intro
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const labelSize = Math.max(14, Math.round(H * 0.048))
      ctx.font = '600 ' + labelSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.fillText(label, cx, cy + R + lw * 0.5 + labelSize * 1.2)
      ctx.restore()
    }
  },
  dispose() {},
})
`,Hs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u4E3B\u6587\u6848",type:"string",default:"\u606D\u559C"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"count",label:"\u5F69\u7EB8\u6570\u91CF",type:"number",min:20,max:120,step:10,default:60}]},Ws=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.particles = []
    const count = Math.max(10, Math.min(160, Math.round(Number(params.count ?? 60))))
    const hash = function (n) {
      let x = Math.imul((n + 1) >>> 0, 2654435761) >>> 0
      x ^= x >>> 16
      x = Math.imul(x, 2246822519) >>> 0
      x ^= x >>> 13
      x = Math.imul(x, 3266489917) >>> 0
      x ^= x >>> 16
      return (x >>> 0) / 4294967296
    }
    for (let i = 0; i < count; i++) {
      const base = i * 7
      const angle = -Math.PI / 2 + (hash(base) - 0.5) * Math.PI * 1.6
      const speed = 0.18 + hash(base + 1) * 0.42
      this.particles.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 0.6 + hash(base + 2) * 0.9,
        spin: (hash(base + 3) - 0.5) * 10,
        rot: hash(base + 4) * Math.PI * 2,
        color: Math.floor(hash(base + 5) * 7),
        round: hash(base + 6) > 0.65,
        delay: hash(base + 2) * 0.12,
      })
    }
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const palette = [accent, '#fde047', '#fb7185', '#38bdf8', '#a78bfa', '#34d399', '#ffffff']
    const title = String(p.title ?? '')
    const cx = W / 2
    const cy = H * 0.45
    const pop = clamp(time / 0.5)
    if (title) {
      const titleSize = Math.max(24, Math.round(H * 0.12))
      ctx.save()
      ctx.translate(cx, cy)
      const s = 0.6 + 0.4 * back(pop)
      ctx.scale(s, s)
      ctx.globalAlpha = easeOut(clamp(time / 0.25))
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = accent
      ctx.shadowBlur = titleSize * 0.35
      ctx.fillText(title, 0, 0)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.restore()
    }
    const life = 2.6
    if (time > life + 0.2) return
    const fade = 1 - clamp((time - 1.9) / 0.8)
    if (fade <= 0) return
    const unit = Math.min(W, H)
    const g = unit * 0.55
    ctx.save()
    ctx.globalAlpha = fade
    for (const part of this.particles) {
      const t = time - part.delay
      if (t <= 0) continue
      const ox = cx
      const oy = cy + H * 0.02
      const x = ox + part.vx * unit * t
      const y = oy + part.vy * unit * t + 0.5 * g * t * t
      if (y > H * 1.15 || x < -W * 0.2 || x > W * 1.2) continue
      const size = Math.max(4, unit * 0.016 * part.size)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(part.rot + part.spin * t)
      ctx.fillStyle = palette[part.color % palette.length]
      if (part.round) {
        ctx.beginPath()
        ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillRect(-size * 0.5, -size * 0.28, size, size * 0.56)
      }
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`,gr={"builtin/confetti-burst":{manifest:Hs,code:Ws},"builtin/count-up":{manifest:$s,code:Is},"builtin/countdown-ring":{manifest:Bs,code:Ls},"builtin/glass-card-three":{manifest:Cs,code:Os},"builtin/lower-third":{manifest:Rs,code:Fs},"builtin/promo-badge":{manifest:Ns,code:_s},"builtin/progress-bar":{manifest:Ps,code:Ds},"builtin/title-rise":{manifest:Es,code:As}},nc=Object.keys(gr).sort();function br(e){let t=gr[e];return t?{manifest:t.manifest,code:t.code}:null}function zs(e){return e<32||e>=127&&e<=159?!0:e===173||e===847||e===1564||e>=4447&&e<=4448||e>=6068&&e<=6069||e>=6155&&e<=6158||e>=8203&&e<=8207||e>=8234&&e<=8238||e>=8288&&e<=8303||e===12644||e>=65024&&e<=65039||e===65279||e===65440||e>=65520&&e<=65528||e>=113824&&e<=113827||e>=119155&&e<=119162||e>=917504&&e<=921599}var Te=(e,t)=>{if(t<0||t+2>e.length)throw new Error("font table is truncated");return e[t]<<8|e[t+1]},qe=(e,t)=>{if(t<0||t+4>e.length)throw new Error("font table is truncated");return(e[t]<<24|e[t+1]<<16|e[t+2]<<8|e[t+3])>>>0},ai=(e,t)=>{if(t<0||t+4>e.length)throw new Error("font table is truncated");return String.fromCharCode(e[t],e[t+1],e[t+2],e[t+3])},Kt=(e,t,n)=>{n<t||t>1114111||e.push([Math.max(0,t),Math.min(1114111,n)])},js=(e,t,n)=>{let i=Te(e,t+6)>>1,o=t+14,s=o+i*2+2,r=s+i*2,a=r+i*2,d=a+i*2;for(let u=0;u<i;u+=1){let f=Te(e,s+u*2),p=Te(e,o+u*2);if(f===65535&&p===65535||p<f)continue;let m=Te(e,r+u*2),g=Te(e,a+u*2),h=-1;for(let b=f;b<=p&&b<=65534;b+=1){let c;if(g===0)c=b+m&65535;else{let l=a+u*2+g+(b-f)*2;c=l+2<=e.length?Te(e,l):0,c!==0&&(c=c+m&65535)}c!==0?h<0&&(h=b):h>=0&&(Kt(n,h,b-1),h=-1)}h>=0&&Kt(n,h,Math.min(p,65534))}},Gs=(e,t,n)=>{let i=qe(e,t+12);for(let o=0;o<i;o+=1){let s=t+16+o*12,r=qe(e,s),a=qe(e,s+4),d=qe(e,s+8);if(a<r)continue;let u=d===0?r+1:r;Kt(n,u,a)}},Ks=(e,t,n)=>{let i=Te(e,t+6),o=Te(e,t+8);for(let s=0;s<o;s+=1)Te(e,t+10+s*2)!==0&&Kt(n,i+s,i+s)},Us=(e,t,n)=>{for(let i=0;i<256;i+=1)e[t+6+i]!==0&&Kt(n,i,i)},Vs=e=>{e.sort((n,i)=>n[0]-i[0]||n[1]-i[1]);let t=[];for(let n of e){let i=t[t.length-1];i&&n[0]<=i[1]+1?n[1]>i[1]&&(i[1]=n[1]):t.push([n[0],n[1]])}return t};function yr(e){if(e.length<12)throw new Error("the file is too small to be a font");let t=ai(e,0);if(t==="wOFF"||t==="wOF2")throw new Error("WOFF/WOFF2 fonts cannot be checked; use a .ttf or .otf file");let n=0;if(t==="ttcf"){if(qe(e,8)<1)throw new Error("the TrueType collection has no fonts");n=qe(e,12)}else{let u=qe(e,0),f=ai(e,0);if(u!==65536&&f!=="OTTO"&&f!=="true"&&f!=="typ1")throw new Error("the file is not a TrueType/OpenType font")}let i=Te(e,n+4),o=-1;for(let u=0;u<i;u+=1){let f=n+12+u*16;if(ai(e,f)==="cmap"){o=qe(e,f+8);break}}if(o<0)throw new Error("the font has no cmap table");let s=Te(e,o+2),r=[],a=0;for(let u=0;u<s;u+=1){let f=o+4+u*8,p=Te(e,f),m=Te(e,f+2),g=o+qe(e,f+4);if(!(p===0||p===3&&(m===1||m===10)))continue;let h=Te(e,g);h===4?(js(e,g,r),a+=1):h===12?(Gs(e,g,r),a+=1):h===6?(Ks(e,g,r),a+=1):h===0&&(Us(e,g,r),a+=1)}if(a===0)throw new Error("the font has no supported Unicode cmap subtable");let d=Vs(r);return{ranges:d,covers(u){let f=0,p=d.length-1;for(;f<=p;){let m=f+p>>1,[g,h]=d[m];if(u<g)p=m-1;else if(u>h)f=m+1;else return!0}return!1}}}var qs=e=>{let t=e.codePointAt(0);return t===void 0||zs(t)?!1:!/\s/u.test(e)};function yn(e,t){let n=[];for(let i of Array.from(t)){if(!qs(i)||n.includes(i))continue;let o=i.codePointAt(0);e.covers(o)||n.push(i)}return n}function xn(e){return e.slice(0,12).map(t=>{let n=t.codePointAt(0)??0;return`${t} (U+${n.toString(16).toUpperCase().padStart(4,"0")})`}).join(", ")}var Xs=[".ttf",".otf"],kn=new Map,ci=new Map,Ys=(e,t)=>`${e.replace(/[\\/]+$/,"")}/${t}`;function Js(e){let t=kt(e);return t?[...new Set([t.family,...t.aliases,t.label])]:[]}function Zs(e){if(typeof document>"u")return;let t=document.createElement("canvas").getContext("2d");if(!t)return;let n="mmmmmmmmmmlliWw\u6C49\u5B57\u6D4B\u8BD50123456789",i=["monospace","serif","sans-serif"],o=i.map(s=>(t.font=`72px ${s}`,t.measureText(n).width));for(let s of Js(e))if(i.some((a,d)=>(t.font=`72px ${ut(s)}, ${a}`,Math.abs(t.measureText(n).width-o[d])>.01)))return s}async function xr(e,t){let n=kn.get(e);if(n)return n;let i=ci.get(e);if(i)return i;let o=(async()=>{let s=t.fontDirectory?.trim()??"",r=null,a="";if(s)for(let p of Xs){let m=Ys(s,`${e}${p}`);try{let g=await t.readFile(m);if(g.byteLength>0){r=g,a=m;break}}catch{}}if(!r){let p=Zs(e);if(!p){let g=kt(e),h=s?`put ${e}.ttf (or ${e}.otf) in ${s}`:"no font directory was given (expected <workspace>/timelines/fonts)";throw new Error(`Project font "${e}" is missing: ${h}`+(g?`, or install "${g.family}" (${g.label}) on this machine. `:". ")+"Text is not rendered with a fallback font.")}let m={path:p,systemFamily:p};return kn.set(e,m),m}let d;try{d=yr(r)}catch(p){throw new Error(`Project font "${e}" at ${a} could not be read: ${p instanceof Error?p.message:String(p)}`)}try{if(typeof document<"u"&&typeof FontFace=="function"){let p=r.buffer.slice(r.byteOffset,r.byteOffset+r.byteLength),m=new FontFace(Pt(e),p);await m.load(),document.fonts.add(m)}}catch(p){throw new Error(`Project font "${e}" at ${a} could not be loaded in this browser: ${p instanceof Error?p.message:String(p)}`)}let u=new Uint8Array(r.byteLength);u.set(r);let f={coverage:d,path:a,bytes:u};return kn.set(e,f),f})();ci.set(e,o);try{return await o}finally{ci.delete(e)}}function Qs(e){let t=new Map;for(let n of e){if(!rn(n))continue;let i=n.style?.fontFamily,o=Qt;if(i&&i.trim()){let a=rt(i);if(!a)throw new Error(lt(i));o=a}let s=n.text??"";if(!s.trim())continue;let r=t.get(o)??[];r.push(s),t.set(o,r)}return t}async function kr(e,t){let n=Qs(e);for(let[i,o]of n){let s=await xr(i,t);if(!s.coverage)continue;let r=[];for(let a of o)for(let d of yn(s.coverage,a))r.includes(d)||r.push(d);if(r.length>0)throw new Error(`Project font "${i}" has no glyph for ${xn(r)}. Change the text or the font \u2014 the render is refused rather than falling back to a system font.`)}}async function Mr(e,t){let n=_n(e),i=await xr(n,t);return{id:n,path:i.path,...i.bytes?{bytes:i.bytes}:{},...i.coverage?{coverage:i.coverage}:{},...i.systemFamily?{systemFamily:i.systemFamily}:{}}}function vr(e){let t=_n(e),n=kn.get(t);if(!n)throw new Error(`Project font "${t}" is not loaded; call ensureTimelineFonts before drawing \u2014 system font fallback is disabled.`);return ut(n.systemFamily??Pt(t))}var Le=class extends Error{constructor(n,i,o,s){super(n);this.kind=i;this.stage=o;this.detail=s;this.name="MotionFailureError"}};function wr(e){if(e instanceof Le)return e;let t=e instanceof Error?e.message:String(e);return new Le(t,"component-error")}var ea=`
let __motionDefinition = null;
let __motionCanvas = null;
let __motionHostTime = 0;
let __motionAssetBase = null;
let __motionFontFamily = null;
try { if (typeof self.window === 'undefined') self.window = self; } catch (_) {}
function __motionSeedRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  self.Math.random = function () {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function __motionResolveAsset(src) {
  if (typeof src !== 'string' || !src.trim()) return null;
  if (/^(https?:|data:|blob:|craft-local:|file:)/i.test(src)) return src;
  if (!__motionAssetBase) return null;
  // Electron hosts map the component folder through the app media allowlist:
  // assetBase = "craft-local://media/?path=<encoded folder>/".
  if (__motionAssetBase.indexOf('craft-local://media/?path=') === 0) {
    const folder = decodeURIComponent(__motionAssetBase.slice('craft-local://media/?path='.length));
    const clean = String(src).replace(/^[\\\\/]+/, '');
    if (!clean || clean.split(/[\\\\/]/).indexOf('..') >= 0) return null;
    const joined = folder.replace(/[\\\\/]+$/, '') + '/' + clean;
    return 'craft-local://media/?path=' + encodeURIComponent(joined);
  }
  try {
    const base = new URL(__motionAssetBase);
    const resolved = new URL(src, base);
    // A relative asset drops the base URL's query; the preview token in it must survive.
    if (resolved.origin === base.origin) {
      for (const [key, value] of base.searchParams) {
        if (!resolved.searchParams.has(key)) resolved.searchParams.set(key, value);
      }
    }
    return resolved.href;
  } catch { return null; }
}
self.CraftMotion = {
  define: function (definition) {
    __motionDefinition = definition;
  },
};
`,ta=`
try {
  Date.now = function () { return Math.round(__motionHostTime * 1000); };
  if (self.performance && typeof self.performance.now === 'function') {
    try {
      Object.defineProperty(self.performance, 'now', {
        value: function () { return __motionHostTime * 1000; },
        configurable: true,
      });
    } catch (_) {}
  }
} catch (_) {}
self.onmessage = async function (event) {
  const message = event && event.data ? event.data : {};
  try {
    if (message.type === 'init') {
      __motionAssetBase = message.assetBase || null;
      __motionSeedRandom(message.seed);
      __motionHostTime = 0;
      if (!__motionDefinition) {
        throw new Error('component.js did not call CraftMotion.define({...})');
      }
      if (message.font) {
        if (typeof FontFace !== 'function' || !self.fonts || typeof self.fonts.add !== 'function') {
          throw new Error('this browser cannot load project fonts inside a motion worker');
        }
        const face = new FontFace(message.font.family, message.font.bytes);
        await face.load();
        self.fonts.add(face);
        __motionFontFamily = message.font.family;
      } else if (message.fontFamily) {
        __motionFontFamily = message.fontFamily;
      }
      __motionCanvas = new OffscreenCanvas(message.width, message.height);
      if (typeof __motionCanvas.addEventListener === 'function' && !__motionCanvas.__motionLostHook) {
        __motionCanvas.__motionLostHook = true;
        __motionCanvas.addEventListener('webglcontextlost', function (event) {
          if (event && typeof event.preventDefault === 'function') event.preventDefault();
          self.postMessage({ type: 'context-lost' });
        });
      }
      const host = {
        canvas: __motionCanvas,
        width: message.width,
        height: message.height,
        seed: message.seed,
        resolveAsset: __motionResolveAsset,
        fontFamily: __motionFontFamily,
        THREE: typeof THREE !== 'undefined' ? THREE : undefined,
      };
      await __motionDefinition.mount?.(host, message.params || {});
      self.postMessage({ type: 'ready' });
      return;
    }
    if (message.type === 'render') {
      if (!__motionDefinition || !__motionCanvas) {
        throw new Error('motion component is not mounted');
      }
      __motionHostTime = Number(message.time) || 0;
      await __motionDefinition.renderFrame?.(__motionHostTime);
      const bitmap = __motionCanvas.transferToImageBitmap();
      self.postMessage({ type: 'frame', id: message.id, bitmap }, [bitmap]);
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      id: message.id,
      stage: message.type === 'init' ? 'mount' : message.type === 'render' ? 'renderFrame' : 'worker',
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error && error.stack ? String(error.stack).slice(0, 800) : '',
    });
  }
};
`;function na(e){let t=URL.createObjectURL(new Blob([e],{type:"text/javascript"})),n=new Worker(t),i={onMessage:null,onError:null,postMessage(o,s){s&&s.length>0?n.postMessage(o,s):n.postMessage(o)},terminate(){try{n.terminate()}catch{}try{URL.revokeObjectURL(t)}catch{}}};return n.onmessage=o=>i.onMessage?.(o.data),n.onerror=o=>i.onError?.(o.message||"motion worker failed"),i}function Tr(e,t,n,i,o,s,r){let a=Math.max(8,Math.min(i,o)*.08),d=Math.min(12,Math.max(3,Math.min(i,o)*.03));e.save(),e.beginPath(),typeof e.roundRect=="function"?e.roundRect(t,n,i,o,d):e.rect(t,n,i,o),e.fillStyle="rgba(38, 12, 18, 0.82)",e.fill(),e.strokeStyle="rgba(255, 112, 132, 0.9)",e.lineWidth=Math.max(1,Math.min(i,o)*.006),typeof e.setLineDash=="function"&&e.setLineDash([8,5]),e.stroke(),typeof e.setLineDash=="function"&&e.setLineDash([]);let u=Math.max(11,Math.min(22,Math.min(i,o)*.08)),f=Math.max(9,u*.62);e.textAlign="left",e.textBaseline="top",e.fillStyle="rgba(255, 226, 231, 0.96)",e.font=`600 ${u}px system-ui, -apple-system, "Segoe UI", sans-serif`;let p="Motion \u7EC4\u4EF6\u6E32\u67D3\u5931\u8D25";e.measureText(p).width<i-a*2&&e.fillText(p,t+a,n+a),e.fillStyle="rgba(255, 196, 205, 0.92)",e.font=`${f}px system-ui, -apple-system, "Segoe UI", sans-serif`;let g=`${s} \xB7 ${r}`;if(e.measureText(g).width>i-a*2){for(;g.length>4&&e.measureText(`${g}\u2026`).width>i-a*2;)g=g.slice(0,-2);g=`${g}\u2026`}let h=u+a*.35;e.measureText(g).width<=i-a*2&&o>=a*2+h+f&&e.fillText(g,t+a,n+a+h),e.restore()}var Mn=class{constructor(t){this.options=t}entries=new Map;missingReported=new Set;frame(t,n){let i=t.componentId?.trim();if(!i)return Promise.resolve(null);let o=this.options.components[i];if(!o)return this.missingReported.has(i)||(this.missingReported.add(i),console.warn("[motion] component is missing:",i),this.options.onFailure?.({overlayId:t.id,componentId:i,message:`component "${i}" is missing`,kind:"missing-component"})),this.options.failurePlaceholder===!1?Promise.resolve(null):Promise.resolve({width:this.options.width,height:this.options.height,draw:(d,u,f,p,m)=>Tr(d,u,f,p,m,i,`component "${i}" is missing`)});let s=JSON.stringify({componentId:i,params:t.params??{},seed:t.seed??0,width:this.options.width,height:this.options.height,assetBase:o.assetBase??null}),r=this.entries.get(t.id);(!r||r.key!==s||r.disposed)&&(this.drop(t.id),r=this.createEntry(t,o,s,i),this.entries.set(t.id,r));let a=r;return new Promise(d=>{let u=async()=>{if(a.disposed){d(null);return}try{await a.ready;let f=await this.renderFrame(a,n);d({width:f.width,height:f.height,draw:(p,m,g,h,b)=>p.drawImage(f,m,g,h,b),release:()=>f.close()})}catch(f){let p=wr(f);if(p.kind==="disposed"){d(null);return}let m=!a.reported;if(a.reported=!0,m&&(console.warn("[motion] frame failed:",p.message),p.detail&&console.warn("[motion] component error:",p.detail),this.options.onFailure?.({overlayId:t.id,componentId:i,message:p.message,kind:p.kind,...p.stage?{stage:p.stage}:{},...p.detail?{detail:p.detail}:{}})),this.drop(t.id),this.options.failurePlaceholder===!1){d(null);return}d({width:this.options.width,height:this.options.height,draw:(g,h,b,c,l)=>Tr(g,h,b,c,l,i,p.message)})}};a.chain=a.chain.then(u,u)})}prune(t){let n=new Set(t),i=0;for(let o of[...this.entries.keys()])n.has(o)||(this.drop(o),i+=1);return i}dispose(){for(let t of[...this.entries.keys()])this.drop(t)}createEntry(t,n,i,o){let s=n.manifest.three===!0&&n.threeCode?`${n.threeCode}
;
`:"",r=[ea,`
`,s,n.code,`
`,ta].join(""),a=(this.options.createWorker??na)(r),d=new Map,u,f,p=new Promise((c,l)=>{u=c,f=l}),m={worker:a,key:i,ready:p,failReady:f,readySettled:!1,chain:Promise.resolve(),seq:0,pending:d,disposed:!1,reported:!1};p.catch(()=>{});let g=c=>{m.readySettled||(m.readySettled=!0,m.failReady(c));for(let[l,k]of d)clearTimeout(k.timer),k.reject(c),d.delete(l)},h;return a.onMessage=c=>{let l=c;if(l.type==="ready"){clearTimeout(h),m.readySettled||(m.readySettled=!0,u());return}if(l.type==="frame"&&typeof l.id=="number"&&l.bitmap){let k=d.get(l.id);if(!k){l.bitmap.close();return}clearTimeout(k.timer),d.delete(l.id),k.resolve(l.bitmap);return}if(l.type==="context-lost"){clearTimeout(h),g(new Le("webgl context lost","context-lost","renderFrame"));return}if(l.type==="error"){let k=l.stage??"worker",S=new Le(l.message??"motion component failed","component-error",k,l.stack||void 0);if(typeof l.id=="number"){let C=d.get(l.id);if(C){clearTimeout(C.timer),d.delete(l.id),C.reject(S);return}}clearTimeout(h),g(S)}},a.onError=c=>{clearTimeout(h);let l=c||void 0;g(new Le(l||"motion worker failed","worker-error","worker",l))},(async()=>{let c=Ti(n.manifest,t.params),l=n.manifest.fontFamily??Qt,k=null,S=null,C=this.options.fontReader;if(C)try{let x=await Mr(l,C);if(x.systemFamily)S=ut(x.systemFamily);else{if(!x.bytes||!x.coverage)throw new Error(`Project font "${l}" has no readable font file`);let E=[];for(let Y of n.manifest.contentParams){let G=c[Y.key];if(typeof G=="string")E.push(G);else if(Array.isArray(G))for(let ne of G)typeof ne=="string"&&E.push(ne)}let T=[];for(let Y of E)for(let G of yn(x.coverage,Y))T.includes(G)||T.push(G);if(T.length>0)throw new Error(`Project font "${l}" has no glyph for ${xn(T)}`);let $=x.bytes.slice();k={family:Pt(x.id),bytes:$.buffer}}}catch(x){if(!this.options.allowFontFallback)throw new Le(x instanceof Error?x.message:String(x),"component-error","mount");let E=x instanceof Error?x.message:String(x);this.options.onFailure?.({overlayId:t.id,componentId:o,message:E,kind:"font-fallback",stage:"mount"}),S=ot(l)}h=setTimeout(()=>{g(new Le("motion mount timed out","mount-timeout","mount"))},this.options.initTimeoutMs??3e3),a.postMessage({type:"init",width:this.options.width,height:this.options.height,params:c,seed:t.seed??0,assetBase:n.assetBase??null,...k?{font:k}:{},...S?{fontFamily:S}:{}},k?[k.bytes]:[])})().catch(c=>{clearTimeout(h),g(wr(c))}),m}renderFrame(t,n){return new Promise((i,o)=>{let s=t.seq+=1,r=setTimeout(()=>{t.pending.delete(s),o(new Le("motion renderFrame timed out","render-timeout","renderFrame"))},this.options.frameTimeoutMs??1e3);t.pending.set(s,{resolve:i,reject:o,timer:r}),t.worker.postMessage({type:"render",id:s,time:n})})}drop(t){let n=this.entries.get(t);if(n){this.entries.delete(t),n.disposed=!0;for(let i of n.pending.values())clearTimeout(i.timer),i.reject(new Le("motion host disposed","disposed"));n.pending.clear();try{n.worker.terminate()}catch{}}}};function ia(e){if(!/^file:\/\//i.test(e))return null;let t=e.replace(/^file:\/\//i,"");try{t=decodeURIComponent(t)}catch{}return/^\/[A-Za-z]:/.test(t)&&(t=t.slice(1)),/^[A-Za-z]:/.test(t)?t.replace(/\//g,"\\"):t.startsWith("/")?t:null}function Sr(e){let t=ia(e);return t||(/^[A-Za-z]:[\\/]/.test(e)||e.startsWith("/")?e:null)}function Er(e,t,n){let i=null;if(n)try{i=new URL(n).protocol}catch{i=null}if(n&&(i==="http:"||i==="https:")){let o=Sr(e);if(o)return`${n.replace(/\/+$/,"")}/api/media?path=${encodeURIComponent(o)}`}if(n&&i==="craft-local:"){let o=Sr(e);if(o)return`craft-local://media/?path=${encodeURIComponent(o)}`}try{return new URL(e,t).href}catch{return/^[A-Za-z]:[\\/]/.test(e)?`file:///${encodeURI(e.replace(/\\/g,"/"))}`:e}}var ra={threshold:-24,knee:30,ratio:4,attack:.003,release:.25},oa={threshold:0,knee:0,ratio:1,attack:.003,release:.25};function vn(e,t){let n=e.createBiquadFilter();n.type="highpass",n.Q.value=.707;let i=e.createBiquadFilter();i.type="lowshelf",i.frequency.value=_t.low;let o=e.createBiquadFilter();o.type="peaking",o.frequency.value=_t.mid,o.Q.value=_t.midQ;let s=e.createBiquadFilter();s.type="highshelf",s.frequency.value=_t.high;let r=e.createDynamicsCompressor();n.connect(i),i.connect(o),o.connect(s),s.connect(r);let a=d=>{let u=Tt(d);n.frequency.value=u.highpass>0?u.highpass:20,i.gain.value=u.bass,o.gain.value=u.mid,s.gain.value=u.treble;let f=u.compress?ra:oa;r.threshold.value=f.threshold,r.knee.value=f.knee,r.ratio.value=f.ratio,r.attack.value=f.attack,r.release.value=f.release};return a(t),{input:n,output:r,update:a}}var Ut=e=>10**(e/20),Ar=(e,t,n)=>Math.min(n,Math.max(t,e));function wn(e){let t=0,n=0;for(let i of e)for(let o=0;o<i.length;o+=4){let s=i[o]??0;t+=s*s,n+=1}return n>0?Math.sqrt(t/n):0}function Vt(e){return e>1e-6?Ar(Ut(-18)/e,Ut(-12),Ut(12)):1}function Tn(e,t=48e3){let n=e.reduce((u,f)=>Math.max(u,f.length),0),i=Math.max(1,Math.round(.02*Math.max(1,t))),o=Math.max(1,Math.ceil(n/i)),s=Ut(-45),r=Ut(-18),a=new Float32Array(o),d=1;for(let u=0;u<o;u+=1){let f=u*i,p=Math.min(n,f+i),m=0,g=0;for(let c=f;c<p;c+=1){let l=0;for(let k of e){let S=Math.abs(k[c]??0);S>l&&(l=S)}m+=l*l,g+=1}let b=(g>0?Math.sqrt(m/g):0)>=s?1:r;d+=(b-d)*(b>d?.55:.08),a[u]=d}return a}function di(e,t){if(e.length===0)return 1;let n=Ar(t/.02,0,e.length-1),i=Math.floor(n),o=Math.min(e.length-1,i+1),s=n-i;return(e[i]??1)+((e[o]??1)-(e[i]??1))*s}function Cr(e,t,n,i,o=50){let s=Math.max(2,Math.ceil(Math.max(0,i)*o)+1),r=n-t,a=new Float32Array(s);for(let d=0;d<s;d+=1){let u=d/(s-1);a[d]=di(e,t+r*u)}return a}var Sn=class{context;offset=0;startedAt=0;running=!1;limit=Number.POSITIVE_INFINITY;listeners=new Set;frame=0;constructor(t){this.context=t??new AudioContext}get time(){if(!this.running)return this.offset;let t=Math.max(0,this.context.currentTime-this.startedAt);return Math.min(this.limit,this.offset+t)}get playing(){return this.running}setLimit(t){this.limit=Math.max(.1,t)}contextTimeOf(t){return this.running?this.startedAt+(t-this.offset):this.context.currentTime}async play(t=0){this.running||(this.context.state==="suspended"&&await this.context.resume(),this.offset>=this.limit-1e-6&&(this.offset=0),this.startedAt=this.context.currentTime+Math.max(0,t),this.running=!0,this.emit(),this.tick())}pause(){this.running&&(this.offset=this.time,this.running=!1,cancelAnimationFrame(this.frame),this.emit())}seek(t){this.offset=Math.min(this.limit,Math.max(0,t)),this.startedAt=this.context.currentTime,this.emit()}subscribe(t){return this.listeners.add(t),t(this.time,this.running),()=>this.listeners.delete(t)}emit(){for(let t of this.listeners)t(this.time,this.running)}tick=()=>{if(this.running){if(this.time>=this.limit-1e-6){this.offset=this.limit,this.running=!1,this.emit();return}this.emit(),this.frame=requestAnimationFrame(this.tick)}}};var ui=/\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i,Or=.2,sa=100,Rr=(e,t)=>Math.min(t,Math.max(0,e));function aa(e,t,n,i){let o=n.duration,s=new Set([0,o]),r=h=>{h>0&&h<o&&s.add(h)},a=Math.max(0,n.fade?.fadeIn??0),d=Math.max(0,n.fade?.fadeOut??0);a>0&&a<o&&s.add(a),d>0&&o-d>0&&s.add(o-d);for(let h of n.automation??[])h.time>0&&h.time<o&&s.add(h.time);let u=ti(t,n);u.fadeIn>0&&r(u.fadeIn),u.fadeOut>0&&r(o-u.fadeOut);let f=ei(t);f&&t.fade&&(t.fade.fadeIn>0&&r(f.start+t.fade.fadeIn-n.start),t.fade.fadeOut>0&&r(f.end-t.fade.fadeOut-n.start)),e.settings.masterFade&&(e.settings.masterFade.fadeIn>0&&r(e.settings.masterFade.fadeIn-n.start),e.settings.masterFade.fadeOut>0&&r(i-e.settings.masterFade.fadeOut-n.start));let p=[...s].sort((h,b)=>h-b),m=[],g=h=>Wt(e,t,n,n.start+h);for(let[h,b]of p.entries()){m.push({time:b,value:g(b)});let c=p[h+1];if(c!==void 0){let l=(b+c)/2;m.push({time:l,value:g(l)})}}return m}var ca=(e,t,n,i)=>`${n.muted?"m":n.volume??1}|${n.fade?.fadeIn??0}|${n.fade?.fadeOut??0}|${JSON.stringify(n.automation??null)}|${JSON.stringify(n.audioTransition??null)}|${t.volume??1}|${JSON.stringify(t.fade??null)}|${JSON.stringify(e.settings.masterFade??null)}|${i}`,da=e=>`${e.src}|${e.start}|${e.in}|${e.duration}|${mt(e)}|${e.audioEffect?.normalize===!0}|${e.audioEffect?.denoise===!0}`,ua=(e,t)=>e.kind==="audio"||!ui.test(t.src),qt=class{constructor(t){this.clock=t;this.context=t.context,this.master=this.context.createGain(),this.master.connect(this.context.destination)}context;master;trackGains=new Map;active=new Map;buffers=new Map;decoding=new Map;mastered=new Map;doc=null;urlOf=()=>null;playing=!1;timer=null;lastScheduled=0;apply(t,n){this.doc=t,this.urlOf=n;let i=this.itemsOf(t),o=new Set([...t.tracks.map(r=>r.id),"overlay"]);for(let r of t.tracks){let a=this.trackGain(r.id),d=mn(t,r);Math.abs(a.gain.value-(d?1:0))>1e-6&&this.ramp(a.gain,d?1:0)}for(let[r,a]of this.trackGains)o.has(r)||(a.disconnect(),this.trackGains.delete(r));for(let r of i.values())ui.test(r.src)||this.ensureBuffer(r.src);let s=!1;for(let[r,a]of this.active){let d=i.get(r);if(!d||d.signature!==a.item.signature){this.stop(a),this.active.delete(r),s=!0;continue}a.tone.update(d.effect),d.envelope!==a.item.envelope&&(a.item=d,this.writeEnvelope(a))}s&&this.playing&&(this.lastScheduled=Math.min(this.lastScheduled,this.clock.time))}async prepare(){if(!this.doc)return;let t=this.clock.time,n=t+Or,i=[];for(let o of this.itemsOf(this.doc).values()){if(o.start>n||o.start+o.duration<=t||this.buffers.has(o.src))continue;this.ensureBuffer(o.src);let s=this.decoding.get(o.src);s&&i.push(s)}i.length>0&&await Promise.all(i)}play(){this.playing||(this.playing=!0,this.lastScheduled=this.clock.time,this.tick(),this.timer=setInterval(()=>this.tick(),sa))}pause(){this.playing=!1,this.timer!==null&&(clearInterval(this.timer),this.timer=null),this.stopAll()}seek(t){this.lastScheduled=t,this.playing&&(this.stopAll(),this.tick())}setVolume(t){this.ramp(this.master.gain,Math.min(1,Math.max(0,t)))}dispose(){this.pause();for(let t of this.trackGains.values())t.disconnect();this.trackGains.clear(),this.buffers.clear(),this.decoding.clear(),this.mastered.clear(),this.master.disconnect()}tick=()=>{if(!this.playing||!this.clock.playing||!this.doc)return;let n=this.clock.time+Or;if(!(n<=this.lastScheduled)){for(let i of this.itemsOf(this.doc).values()){if(this.active.has(i.key)||i.start>n||i.start+i.duration<=this.lastScheduled)continue;let o=this.bufferFor(i.src);o&&this.schedule(i,o)}this.lastScheduled=n}};schedule(t,n){let i=this.clock.time,o=Rr(i-t.start,t.duration),s=t.duration-o;if(s<=0)return;let r=t.in+o*t.speed;if(r>=n.duration-1e-4)return;let a=this.context.createBufferSource();a.buffer=n,a.playbackRate.value=t.speed;let d=vn(this.context,t.effect),u=this.context.createGain();a.connect(d.input);let f=this.mastered.get(t.src),p=d.output,m,g;t.effect?.denoise===!0&&f&&(m=this.context.createGain(),p.connect(m),p=m),t.effect?.normalize===!0&&f&&(g=this.context.createGain(),g.gain.value=f.gain,p.connect(g),p=g),p.connect(u),u.connect(this.trackGain(t.trackId));let h=Math.min(s,(n.duration-r)/t.speed),b=this.clock.contextTimeOf(Math.max(i,t.start));a.start(b,r),a.stop(b+h),m&&f&&m.gain.setValueCurveAtTime(Cr(f.gate,r,r+h*t.speed,h),b,h);let c={item:t,source:a,tone:d,gain:u,...m?{gate:m}:{},...g?{makeup:g}:{},start:t.start,offset:o};this.writeEnvelope(c),a.onended=()=>{this.active.get(t.key)===c&&(this.active.delete(t.key),this.release(c))},this.active.set(t.key,c)}writeEnvelope(t){let{item:n,gain:i}=t,o=this.clock.time,s=Rr(o-n.start,n.duration),r=this.clock.contextTimeOf(Math.max(o,n.start));i.gain.cancelScheduledValues(r),i.gain.setValueAtTime(n.gainAt(s),r);for(let a of n.points)a.time<=s||i.gain.linearRampToValueAtTime(a.value,r+(a.time-s))}itemsOf(t){let n=new Map,i=Lt(t);for(let o of t.tracks)for(let s of o.clips)ua(o,s)&&n.set(s.id,{key:s.id,trackId:o.id,src:s.src,start:s.start,duration:s.duration,in:s.in,speed:mt(s),effect:s.audioEffect,signature:da(s),envelope:ca(t,o,s,i),points:aa(t,o,s,i),gainAt:r=>Wt(t,o,s,s.start+r)});for(let o of Xi(t)){if(o.kind!=="media"||!o.src||ui.test(o.src))continue;let s=on(o),r=o.start,a=o.duration,d=m=>Ht(t.settings,m,i),u=new Set([0,a]);if(t.settings.masterFade?.fadeIn){let m=t.settings.masterFade.fadeIn-r;m>0&&m<a&&u.add(m)}if(t.settings.masterFade?.fadeOut){let m=i-t.settings.masterFade.fadeOut-r;m>0&&m<a&&u.add(m)}let p=[...u].sort((m,g)=>m-g).map(m=>({time:m,value:s*d(r+m)}));n.set(`overlay:${o.id}`,{key:`overlay:${o.id}`,trackId:"overlay",src:o.src,start:r,duration:a,in:o.in??0,speed:1,signature:`${o.src}|${r}|${o.in??0}|${a}|1`,envelope:`${s}|${JSON.stringify(t.settings.masterFade??null)}|${i}`,points:p,gainAt:m=>s*d(r+m)})}return n}trackGain(t){let n=this.trackGains.get(t);if(n)return n;let i=this.context.createGain();return i.connect(this.master),this.trackGains.set(t,i),i}ramp(t,n){let i=this.context.currentTime;t.cancelScheduledValues(i),t.setValueAtTime(t.value,i),t.linearRampToValueAtTime(n,i+.02)}bufferFor(t){return this.buffers.has(t)?this.buffers.get(t)??null:(this.ensureBuffer(t),null)}ensureBuffer(t){if(this.buffers.has(t)||this.decoding.has(t))return;let n=this.urlOf(t);if(!n){this.buffers.set(t,null);return}let i=fetch(n).then(o=>o.arrayBuffer()).then(o=>this.context.decodeAudioData(o)).then(o=>{let s=Array.from({length:o.numberOfChannels},(r,a)=>o.getChannelData(a));return this.mastered.set(t,{gain:Vt(wn(s)),gate:Tn(s,o.sampleRate)}),this.buffers.set(t,o),this.decoding.delete(t),o}).catch(()=>(this.buffers.set(t,null),this.decoding.delete(t),null));this.decoding.set(t,i)}stop(t){t.source.onended=null;try{t.source.stop()}catch{}this.release(t)}release(t){t.source.disconnect(),t.tone.output.disconnect(),t.gate?.disconnect(),t.makeup?.disconnect(),t.gain.disconnect()}stopAll(){for(let t of this.active.values())this.stop(t);this.active.clear()}};function li(e){let t=document.createElement("pre");t.style.cssText="white-space:pre-wrap;font:13px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;padding:16px 20px;color:#ff8a8a;background:#15151b;margin:0";let n=["This timeline source did not compile:"];for(let i of e)n.push(`\xB7 ${i.severity} [${i.code}]${i.line?` line ${i.line}`:""}: ${i.message}`),i.hint&&n.push(`    hint: ${i.hint}`),i.example&&n.push(`    example: ${i.example}`);t.textContent=n.join(`
`),document.body.innerHTML="",document.body.appendChild(t)}var fi=class{entries=new Map;used=new Set;pendingSeeks=new Map;seekRaf=null;onFrameReady=null;entry(t,n){let i=this.entries.get(t);if(i)return i;let o=document.createElement("video");o.preload="auto",o.muted=!0,o.playsInline=!0,o.style.cssText="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px",document.body.appendChild(o);let s=new Promise(d=>{let u=!1,f=()=>{u||(u=!0,o.removeEventListener("loadedmetadata",f),o.removeEventListener("error",f),d())};o.addEventListener("loadedmetadata",f),o.addEventListener("error",f),setTimeout(f,4e3)}),r=()=>this.onFrameReady?.();o.addEventListener("loadeddata",r),o.addEventListener("seeked",r),o.src=n;let a={el:o,ready:s,playBlocked:!1};return this.entries.set(t,a),a}beginFrame(){this.used.clear()}endFrame(){for(let[t,{el:n}]of this.entries)!this.used.has(t)&&!n.paused&&n.pause()}pauseAll(){for(let{el:t}of this.entries.values())t.paused||t.pause()}requestSeek(t,n){if(Math.abs(t.currentTime-n)<=5e-4){this.pendingSeeks.delete(t);return}this.pendingSeeks.set(t,n),this.seekRaf===null&&(this.seekRaf=requestAnimationFrame(()=>this.flushSeeks()))}flushSeeks(){this.seekRaf=null;for(let[t,n]of[...this.pendingSeeks])if(!t.seeking&&(this.pendingSeeks.delete(t),!(Math.abs(t.currentTime-n)<=5e-4)))try{t.currentTime=n}catch{}}async waitForFrame(t){t.readyState>=2||await new Promise(n=>{let i=()=>n();t.addEventListener("loadeddata",i,{once:!0}),setTimeout(i,800)})}async frame(t,n,i,o){let s=this.entry(t,n),{el:r,ready:a}=s;await a,this.used.add(t);let d=Math.max(0,(Number.isFinite(r.duration)?r.duration:0)-.001),u=Math.min(Math.max(0,i),d);if(o?.playing&&!s.playBlocked){this.pendingSeeks.delete(r);let f=Math.min(16,Math.max(.1,o.rate??1));if(Math.abs(r.playbackRate-f)>.001&&(r.playbackRate=f),r.paused){if(Math.abs(r.currentTime-u)>.05)try{r.currentTime=u}catch{}r.play().catch(()=>{s.playBlocked=!0})}else if(Math.abs(r.currentTime-u)>.2)try{r.currentTime=u}catch{}await this.waitForFrame(r)}else{r.paused||r.pause();let f=u===0&&r.readyState<2?Math.min(.001,d):u;this.requestSeek(r,f)}return r.videoWidth===0||r.videoHeight===0?null:{width:r.videoWidth,height:r.videoHeight,draw:(f,p,m,g,h)=>f.drawImage(r,p,m,g,h)}}},mi=class{constructor(t){this.ctx=t}entries=new Map;mastered=new Map;context(){return this.ctx}prefetch(t){for(let n of t)this.decode(n)}decode(t){if(this.mastered.has(t))return;let n=this.context();if(!n){this.mastered.set(t,"failed");return}this.mastered.set(t,"pending"),fetch(t).then(i=>{if(!i.ok)throw new Error(`HTTP ${i.status}`);return i.arrayBuffer()}).then(i=>n.decodeAudioData(i)).then(i=>{let o=Array.from({length:i.numberOfChannels},(s,r)=>i.getChannelData(r));this.mastered.set(t,{gain:Vt(wn(o)),gate:Tn(o,i.sampleRate)})}).catch(()=>{this.mastered.set(t,"failed")})}masteredInfo(t){let n=this.mastered.get(t);return n&&typeof n=="object"?n:null}ensureGraph(t,n){if(t.graph)return t.graph;let i=this.context();if(!i)return null;try{let o=Tt(n),s=i.createMediaElementSource(t.el),r=vn(i,n);s.connect(r.input);let a=r.output,d;o.denoise&&(d=i.createScriptProcessor(1024,2,2),d.onaudioprocess=p=>{let m=p.inputBuffer,g=p.outputBuffer,h=g.numberOfChannels,b=t.gateCurve,c=m.sampleRate;if(b){let x=t.el.currentTime,E=t.el.playbackRate/c;for(let T=0;T<h;T+=1){let $=m.getChannelData(Math.min(T,m.numberOfChannels-1)),Y=g.getChannelData(T);for(let G=0;G<Y.length;G+=1)Y[G]=$[G]*di(b,x+G*E)}return}let l=t.gateFallback,k=10**(-45/20),S=10**(-18/20),C=Math.max(1,Math.round(.02*c));for(let x=0;x<m.length;x+=1){let E=0;for(let T=0;T<h;T+=1){let $=Math.abs(m.getChannelData(Math.min(T,m.numberOfChannels-1))[x]??0);$>E&&(E=$)}if(l.sum+=E*E,l.count+=1,l.count>=C){let $=Math.sqrt(l.sum/l.count)>=k?1:S;l.gain+=($-l.gain)*($>l.gain?.55:.08),l.sum=0,l.count=0}for(let T=0;T<h;T+=1){let $=m.getChannelData(Math.min(T,m.numberOfChannels-1));g.getChannelData(T)[x]=$[x]*l.gain}}},a.connect(d),a=d);let u;o.normalize&&(u=i.createAnalyser(),u.fftSize=2048,a.connect(u),a=u);let f=i.createGain();return f.gain.value=1,a.connect(f),f.connect(i.destination),t.graph={chain:r,...d?{gate:d}:{},...u?{analyser:u}:{},makeup:f},t.graph}catch{return null}}syncMastering(t,n,i,o){let s=Tt(i),r=this.masteredInfo(o);if(n.gate&&(t.gateCurve=r?r.gate:null),!s.normalize){n.makeup.gain.value=1;return}if(r){t.makeupEstimate=r.gain,n.makeup.gain.value=r.gain;return}let a=n.analyser;if(!a){n.makeup.gain.value=1;return}(!t.rmsBuffer||t.rmsBuffer.length!==a.fftSize)&&(t.rmsBuffer=new Float32Array(a.fftSize)),a.getFloatTimeDomainData(t.rmsBuffer);let d=0;for(let p=0;p<t.rmsBuffer.length;p+=1){let m=t.rmsBuffer[p]??0;d+=m*m}let u=Math.sqrt(d/t.rmsBuffer.length);t.rmsEstimate=t.rmsEstimate>0?t.rmsEstimate+(u-t.rmsEstimate)*.08:u;let f=Vt(t.rmsEstimate);t.makeupEstimate+=(f-t.makeupEstimate)*.08,n.makeup.gain.value=t.makeupEstimate}entry(t,n){let i=this.entries.get(t);if(!i){let o=document.createElement("audio");o.preload="auto",i={el:o,gateCurve:null,gateFallback:{gain:1,sum:0,count:0},rmsEstimate:0,makeupEstimate:1},this.entries.set(t,i)}return/^(https?|craft-local):/i.test(n)&&i.el.crossOrigin!=="anonymous"&&(i.el.crossOrigin="anonymous"),i.el.src!==n&&(i.el.src=n),i}sync(t,n){let i=new Set(t.map(s=>s.key));for(let[s,r]of this.entries)i.has(s)||r.el.pause();if(!n){for(let s of this.entries.values())s.el.pause();return}let o=this.context();o&&o.state==="suspended"&&o.resume().catch(()=>{});for(let s of t){let r=this.entry(s.key,s.url),{el:a}=r;a.volume=Math.min(1,Math.max(0,s.volume));let d=Math.min(16,Math.max(.1,s.rate));Math.abs(a.playbackRate-d)>.001&&(a.playbackRate=d);let u=s.tone;if(u){let p=Tt(u);(p.normalize||p.denoise)&&this.decode(s.url);let m=this.ensureGraph(r,u);m&&(m.chain.update(u),this.syncMastering(r,m,u,s.url))}else r.graph&&(r.graph.chain.update(void 0),r.graph.makeup.gain.value=1);let f=Math.abs(a.currentTime-s.sourceTime);if(a.paused||f>.25){try{a.currentTime=s.sourceTime}catch{}s.volume>0&&a.play().catch(()=>{})}}}pauseAll(){for(let t of this.entries.values())t.el.pause()}},pi=class{constructor(t,n,i,o){this.clock=n;this.sourcesAt=i;this.masteredUrls=o;this.bank=new mi(t)}bank;stop=null;prefetched=!1;async prepare(){this.prefetched||(this.prefetched=!0,this.masteredUrls.size>0&&this.bank.prefetch([...this.masteredUrls]))}play(){this.stop||(this.bank.sync(this.sourcesAt(this.clock.time),!0),this.stop=this.clock.subscribe((t,n)=>{n&&this.bank.sync(this.sourcesAt(t),!0)}))}pause(){this.stop?.(),this.stop=null,this.bank.pauseAll()}seek(t){this.stop&&this.bank.sync(this.sourcesAt(this.clock.time),!0)}dispose(){this.pause()}};function Fr(){let t=document.querySelector(`script[type="${gn}"]`)?.textContent??"";if(!t.trim()){li([{severity:"error",code:"missing-source",message:`This page has no <script type="${gn}"> block holding the timeline.`,hint:"Keep the timeline markup inside that script block, as index.tlml.html does."}]);return}let n=hr(t,{name:document.title||"timeline"});if(!n.ok||!n.doc){li(n.issues);return}let i=n.doc,o=cr(i),s=dr(i),r=Lt(i),a=i.settings.frameRate,d=Math.max(1,Math.round(r*a));window.__timeline=void 0,document.body.style.margin=document.body.style.margin||"0",document.body.style.background="#0b0b0f";let u=document.createElement("canvas");u.width=i.settings.width,u.height=i.settings.height,u.style.cssText="display:block;max-width:100%;max-height:calc(100vh - 48px);width:auto;height:auto;margin:0 auto;background:#000";let f=u.getContext("2d");if(!f){li([{severity:"error",code:"no-canvas",message:"This browser gave no 2d canvas context."}]);return}let p=document.createElement("div");p.style.cssText='display:flex;align-items:center;gap:10px;padding:8px 12px;background:#15151b;color:#d8d8e0;font:12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;user-select:none';let m=document.createElement("button");m.type="button",m.textContent="\u25B6",m.style.cssText="min-width:34px;padding:5px 8px;border:1px solid #2e2e3a;border-radius:6px;background:#20202a;color:#e8e8f0;cursor:pointer;font-size:12px";let g=document.createElement("input");g.type="range",g.min="0",g.max=String(Math.max(.001,r)),g.step=String(1/a),g.value="0",g.style.cssText="flex:1;accent-color:#e5484d;min-width:80px";let h=document.createElement("span");h.style.cssText="font-variant-numeric:tabular-nums;color:#a8a8b4;white-space:nowrap",p.append(m,g,h);let b=document.createElement("div");b.style.cssText="padding:0;background:#000",b.appendChild(u),document.body.innerHTML="",document.body.append(b,p);let c=document.baseURI,l=(()=>{try{return new URL(location.href).origin}catch{return location.origin}})(),k=/^(https?|craft-local):$/i.test(location.protocol)?location.origin&&location.origin!=="null"?location.origin:l:null,S=new URLSearchParams(location.search).get("preview")??"",C=k&&/^https?:$/i.test(location.protocol)&&k!=="null"?k:null,x=w=>{if(!S)return w;try{let D=new URL(w,c);return!C||D.origin!==C?w:(D.searchParams.set("preview",S),D.href)}catch{return w}},E=w=>x(Er(w,c,k)),T=!1,$=Array.from(document.scripts).find(w=>/\/timeline-runtime\.js(\?|$)/.test(w.src)),Y=$?.src?new URL("./",$.src):c,q={fontDirectory:new URL("../fonts/",Y).href,readFile:async w=>{let D=await fetch(x(w));if(!D.ok)throw new Error(`font request failed: ${D.status}`);return new Uint8Array(await D.arrayBuffer())}},oe=!1,Q=null,ie=w=>{Q||(Q=document.createElement("div"),Q.style.cssText='padding:8px 12px;background:#f59e0b;color:#111;font:12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:pre-wrap',document.body.insertBefore(Q,document.body.firstChild)),Q.textContent=`Preview is using a fallback font (export is refused): ${w}`},de=null,me=()=>(de||(de=kr(s,q).catch(w=>{oe=!0,ie(w instanceof Error?w.message:String(w))})),de),ye=new Map,xe=w=>{let D=ye.get(w);if(D)return D;let z=new Promise(H=>{let re=new Image;re.onload=()=>H(re),re.onerror=()=>H(null),re.src=w});return ye.set(w,z),z},Oe=async w=>{let D=await xe(w);return D?{width:D.naturalWidth,height:D.naturalHeight,draw:(z,H,re,Ye,Je)=>z.drawImage(D,H,re,Ye,Je)}:null},he=new Sn;he.setLimit(r);let y=w=>{let D=[];for(let z of i.tracks)if(mn(i,z)){for(let H of z.clips){if(w<H.start||w>=H.start+H.duration)continue;let re=Wt(i,z,H,w);re<=0||D.push({key:`clip:${z.id}:${H.id}`,url:E(H.src),sourceTime:Zn(H,w-H.start),volume:re,rate:mt(H),...H.audioEffect?{tone:H.audioEffect}:{}})}for(let H of z.items){if(H.kind!=="media"||!H.src||w<H.start||w>=H.start+H.duration)continue;let re=on(H)*Ht(i.settings,w,r);re<=0||D.push({key:`overlay:${H.id}`,url:E(H.src),sourceTime:(H.in??0)+(w-H.start),volume:re,rate:1})}}return D},M=new Set;for(let w of i.tracks)for(let D of w.clips){let z=D.audioEffect;z&&(z.normalize===!0||z.denoise===!0)&&M.add(E(D.src))}let v=location.protocol==="file:"?new pi(he.context,he,y,M):new qt(he);v instanceof qt&&v.apply(i,E);let F=new fi,W=async(w,D)=>{if(w.kind==="audio"||w.hidden)return null;let z=E(w.path);if(w.kind==="image")return Oe(z);let H=w.freeze?w.in:Zn(w,D);return F.frame(`clip:${w.track}:${w.start}:${w.path}`,z,H,{playing:Z&&!w.freeze,rate:mt(w)})},U=async(w,D)=>{if(w.kind!=="media"||!w.src)return null;let z=E(w.src);return ri(w.src)?Oe(z):F.frame(`overlay:${w.id}`,z,(w.in??0)+D,{playing:Z,rate:1})},N=new Set(i.tracks.flatMap(w=>w.items.flatMap(D=>D.kind==="motion"&&D.componentId?[D.componentId]:[]))),J=async()=>{let w={};if(await Promise.all([...N].map(async z=>{let H=br(z);if(H){w[z]=H;return}let re=new URL(`${z.split("/").map(encodeURIComponent).join("/")}/`,new URL("templates/",c)).href;try{let[Ye,Je]=await Promise.all([fetch(x(`${re}component.json`)),fetch(x(`${re}component.js`))]);if(!Ye.ok||!Je.ok)return;let Ct=vi(await Ye.json());if(!Ct.manifest)return;w[z]={manifest:Ct.manifest,code:await Je.text(),assetBase:x(re)}}catch{}})),Object.values(w).some(z=>z.manifest.three===!0))try{let z=await fetch(x(new URL("../timeline-three.js",new URL("templates/",c)).href));if(z.ok){let H=await z.text();for(let re of Object.values(w))re.manifest.three===!0&&(re.threeCode=H)}}catch{}return w},se=N.size>0?J():Promise.resolve({}),fe=null,V=async(w,D)=>{if(!fe){let z=await se;fe=new Mn({width:i.settings.width,height:i.settings.height,components:z,fontReader:q,allowFontFallback:!0,onFailure:H=>{if(H.kind==="font-fallback"){ie(H.message);return}console.warn(`[motion] ${H.componentId} ${H.kind}: ${H.message}`)}}),fe.prune(i.tracks.flatMap(H=>H.items.flatMap(re=>re.kind==="motion"?[re.id]:[])))}return fe.frame({id:w.id,componentId:w.componentId,params:w.params,seed:w.seed},D)},X=0,Z=!1,Me=0,ge=Promise.resolve(),K=!1,O=null,ae=!1,I=0,_=!1,Re=w=>Math.min(Math.max(0,w),Math.max(0,r-.001)),Fe=(w,D=!1)=>{let z=performance.now();if(!(!D&&z-I<(Z?450:150))){I=z;try{let H=`#t=${w.toFixed(2)}`;location.hash!==H&&history.replaceState(null,"",H)}catch{}}},De=0,$e=()=>{!K&&(Z||O===null)&&(g.value=String(X));let w=performance.now();Z&&w-De<100||(De=w,h.textContent=`${X.toFixed(2)}s / ${r.toFixed(2)}s \xB7 f${Math.round(X*a)}`)},ve=async w=>{let D=Re(w);T||(await me(),T=!0),F.beginFrame();try{await ar({ctx:f,canvas:u,clips:o,overlays:s,time:D,pictureOf:W,overlayPictureOf:U,...N.size>0?{motionOf:V}:{},fontFamilyOf:oe?ot:vr})}finally{F.endFrame()}X=D,$e();let z=_&&!Z&&!K&&O===null;Fe(D,z),z&&(_=!1)},Se=w=>(ge=ge.then(w,w),ge),He=w=>(O=w,ae?ge:(ae=!0,Se(async()=>{try{for(;O!==null;){let D=O;O=null,await ve(D)}}finally{ae=!1}})));F.onFrameReady=()=>{!Z&&O===null&&He(X)};let Ee=()=>{Me+=1,Z=!1,O=null,v.pause(),F.pauseAll(),he.pause(),m.textContent="\u25B6",$e(),Fe(X,!0)},Xe=()=>{if(Z||r<=0)return;K=!1;let w=X>=r-.001?0:X;he.seek(w),Z=!0;let D=++Me;m.textContent="\u23F8",(async()=>{try{if(await v.prepare(),!Z||D!==Me)return;if(await he.play(.05),!Z){he.pause();return}if(D!==Me)return;v.play()}catch{D===Me&&Ee()}})()};he.subscribe((w,D)=>{if(D){He(w);return}Z&&He(w).then(()=>Ee())}),m.addEventListener("click",()=>{Z?Ee():Xe()});let Ue=()=>{K&&(K=!1,$e(),_=!0,!ae&&O===null&&(Fe(X,!0),_=!1))};g.addEventListener("pointerdown",()=>{K=!0}),window.addEventListener("pointerup",Ue),window.addEventListener("pointercancel",Ue),g.addEventListener("change",Ue),g.addEventListener("blur",Ue),g.addEventListener("input",()=>{Z&&Ee(),K=!0;let w=Number(g.value);He(w),h.textContent=`${w.toFixed(2)}s / ${r.toFixed(2)}s \xB7 f${Math.round(w*a)}`});let At=()=>{let w=/(?:^|[#&])t=(\d+(?:\.\d+)?)/.exec(location.hash);if(!w)return;let D=Number(w[1]);Number.isFinite(D)&&Se(()=>ve(D))};window.addEventListener("hashchange",Xt);function Xt(){At()}let pt=/^(1|true|yes)$/i.test(new URLSearchParams(location.search).get("autoplay")??""),ht=Se(()=>ve(0)).then(At).then(()=>{pt&&Xe()}).catch(()=>{}),gt={doc:i,duration:r,fps:a,frameCount:d,get time(){return X},get playing(){return Z},applyFrame:w=>Se(()=>ve(w/a)),seek:w=>{let D=Re(w);return Z&&(he.seek(D),v.seek(D)),Se(()=>ve(D))},play:Xe,pause:Ee};window.__timeline=gt,document.documentElement.setAttribute("data-timeline-ready","1")}typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Fr,{once:!0}):Fr());})();
