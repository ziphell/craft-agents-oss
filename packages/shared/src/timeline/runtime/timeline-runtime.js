"use strict";(()=>{var ua=Object.defineProperty;var fa=(t,e,n)=>e in t?ua(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n;var _=(t,e,n)=>fa(t,typeof e!="symbol"?e+"":e,n);var ma="noto-sans-sc",ln=ma;var dn=[{id:"noto-sans-sc",label:"\u601D\u6E90\u9ED1\u4F53",family:"Noto Sans SC",aliases:["\u601D\u6E90\u9ED1\u4F53","Source Han Sans SC","Noto Sans CJK SC"],license:"OFL-1.1",category:"sans"},{id:"alibaba-puhuiti",label:"\u963F\u91CC\u5DF4\u5DF4\u666E\u60E0\u4F53",family:"Alibaba PuHuiTi 3.0",aliases:["\u963F\u91CC\u5DF4\u5DF4\u666E\u60E0\u4F53","Alibaba PuHuiTi","Alibaba PuHuiTi 2.0","Alibaba PuHuiTi 3.0"],license:"Alibaba PuHuiTi License (free commercial use)",category:"sans"},{id:"noto-serif-sc",label:"\u601D\u6E90\u5B8B\u4F53",family:"Noto Serif SC",aliases:["\u601D\u6E90\u5B8B\u4F53","Source Han Serif SC","Noto Serif CJK SC"],license:"OFL-1.1",category:"serif"},{id:"smiley-sans",label:"\u5F97\u610F\u9ED1",family:"Smiley Sans",aliases:["\u5F97\u610F\u9ED1"],license:"OFL-1.1",category:"display"},{id:"lxgw-wenkai",label:"\u971E\u9E5C\u6587\u6977",family:"LXGW WenKai",aliases:["\u971E\u9E5C\u6587\u6977"],license:"OFL-1.1",category:"serif"},{id:"sarasa-gothic",label:"\u66F4\u7EB1\u9ED1\u4F53",family:"Sarasa Gothic SC",aliases:["\u66F4\u7EB1\u9ED1\u4F53","Sarasa Gothic"],license:"OFL-1.1",category:"sans"},{id:"zcool-kuaile",label:"\u7AD9\u9177\u5FEB\u4E50\u4F53",family:"ZCOOL KuaiLe",aliases:["\u7AD9\u9177\u5FEB\u4E50\u4F53"],license:"OFL-1.1",category:"display"},{id:"zcool-qingke",label:"\u7AD9\u9177\u5E86\u79D1\u9EC4\u6CB9\u4F53",family:"ZCOOL QingKe HuangYou",aliases:["\u7AD9\u9177\u5E86\u79D1\u9EC4\u6CB9\u4F53"],license:"OFL-1.1",category:"display"},{id:"zcool-xiaowei",label:"\u7AD9\u9177\u5C0F\u8587",family:"ZCOOL XiaoWei",aliases:["\u7AD9\u9177\u5C0F\u8587"],license:"OFL-1.1",category:"serif"},{id:"ma-shan-zheng",label:"\u9A6C\u5584\u653F\u6BDB\u7B14\u6977\u4E66",family:"Ma Shan Zheng",aliases:["\u9A6C\u5584\u653F\u6BDB\u7B14\u6977\u4E66"],license:"OFL-1.1",category:"hand"},{id:"zhi-mang-xing",label:"\u5FD7\u83BD\u884C\u4E66",family:"Zhi Mang Xing",aliases:["\u5FD7\u83BD\u884C\u4E66"],license:"OFL-1.1",category:"hand"},{id:"long-cang",label:"\u9F99\u85CF\u4F53",family:"Long Cang",aliases:["\u9F99\u85CF\u4F53"],license:"OFL-1.1",category:"hand"},{id:"jetbrains-mono",label:"JetBrains Mono",family:"JetBrains Mono",aliases:["JetBrains Mono","JetBrainsMono"],license:"OFL-1.1",category:"mono"},{id:"noto-sans-mono",label:"Noto Sans Mono",family:"Noto Sans Mono",aliases:["Noto Sans Mono"],license:"OFL-1.1",category:"mono"}],_e=t=>t.toLowerCase().replace(/^['"]|['"]$/g,"").replace(/[^a-z0-9\u3400-\u9fff]+/g,""),ha=new Set(["\u5FAE\u8F6F\u96C5\u9ED1","microsoftyahei","microsoftyaheiui","\u5FAE\u8F6F\u6B63\u9ED1\u4F53","microsoftjhenghei","microsoftjhengheiui","\u82F9\u65B9","\u82F9\u65B9\u7B80\u4F53","\u82F9\u65B9\u7E41\u4F53","pingfang","pingfangsc","pingfangtc","pingfanghk","pingfangui","\u51AC\u9752\u9ED1\u4F53","\u51AC\u9752\u9ED1\u4F53\u7B80\u4F53\u4E2D\u6587","hiraginosansgb","hiraginosans","\u534E\u6587\u9ED1\u4F53","\u534E\u6587\u7EC6\u9ED1","\u534E\u6587\u5B8B\u4F53","\u534E\u6587\u6977\u4F53","\u534E\u6587\u4EFF\u5B8B","\u534E\u6587\u4E2D\u5B8B","\u534E\u6587\u7425\u73C0","\u534E\u6587\u5F69\u4E91","\u534E\u6587\u65B0\u9B4F","\u534E\u6587\u884C\u6977","\u534E\u6587\u96B6\u4E66","stheiti","stxihei","stsong","stkaiti","stfangsong","stzhongsong","sthupo","stcaiyun","stxinwei","stxingkai","stliti","\u5B8B\u4F53","simsun","\u65B0\u5B8B\u4F53","nsimsun","\u9ED1\u4F53","simhei","\u6977\u4F53","simkai","kaiti","\u4EFF\u5B8B","simfang","fangsong","\u7B49\u7EBF","dengxian","\u7EC6\u660E\u4F53","mingliu","\u65B0\u7EC6\u660E\u4F53","pmingliu","\u6807\u6977\u4F53","dfkaisb","\u96B6\u4E66","lisu","\u5E7C\u5706","youyuan","songtisc","songtihk","songtist","kaitisc","kaithk","heitisc","yuanti","yuantisc","sanfrancisco","sfpro","sfprodisplay","sfprotext","helveticaneue"].map(_e)),pa=["\u5FAE\u8F6F\u96C5\u9ED1","microsoftyahei","microsoftjhenghei","\u5FAE\u8F6F\u6B63\u9ED1\u4F53","\u82F9\u65B9","pingfang","\u51AC\u9752\u9ED1\u4F53","hiragino","\u65B9\u6B63","fangzheng","\u6C49\u4EEA","hanyi","\u9020\u5B57\u5DE5\u623F","\u534E\u5EB7","huakang","\u6587\u9F0E","arphic","\u8499\u7EB3","monotype","\u5B57\u9B42","\u4E0A\u9996","\u9510\u5B57"].map(_e),ga=[/^fz[a-z0-9]/,/^hy[a-z0-9]/,/^df[a-z0-9]/];function Wi(t){if(typeof t!="string"||!t.trim())return!1;for(let e of t.split(",")){let n=_e(e);if(n&&(ha.has(n)||pa.some(i=>i.length>0&&n.includes(i))||ga.some(i=>i.test(n))))return!0}return!1}function Re(t){if(typeof t!="string"||!t.trim())return;let e=_e(t.split(",")[0]??"");if(e)return dn.find(n=>[n.id.replace(/-/g,""),n.id,n.family,n.label,...n.aliases].some(i=>_e(i)===e))}var xa=dn.map(t=>t.id);function se(t){return Re(t)?.id}function xe(t){return`fontFamily "${t}" is not a project font id. Use one of: ${xa.join(", ")}. System fonts, CSS family stacks and generic families are refused \u2014 a fallback could pick a commercial system font.`}function ya(t){if(t==null||!t.trim())return dn[0];let e=Re(t);if(!e)throw new Error(xe(t));return e}function Xn(t){return ya(t).id}function Be(t){return`CraftTimelineFont-${t}`}function ge(t){return/\s/.test(t)?`"${t}"`:t}function ce(t){if(!t||!t.trim())return ge(dn[0].family);let e=Re(t);return e?ge(e.family):t.trim()}var zi=new Set(["string","multiline","number","boolean","enum","color","asset","list"]),un=t=>typeof t=="number"&&Number.isFinite(t);function ba(t,e){let n=[];if(!t||typeof t!="object")return{issues:[{code:"motion-param-invalid",path:e,message:`${e} must be an object.`}]};let i=t,a=typeof i.key=="string"?i.key.trim():"";a||n.push({code:"motion-param-key",path:e,message:`${e}.key must be a non-empty string.`});let r=typeof i.type=="string"?i.type:"";if(zi.has(r)||n.push({code:"motion-param-type",path:e,message:`${e}.type must be one of ${[...zi].join(", ")}.`}),n.length>0)return{issues:n};let o={key:a,type:r};if(typeof i.label=="string"&&i.label.trim()&&(o.label=i.label.trim()),typeof i.description=="string"&&i.description.trim()&&(o.description=i.description.trim()),un(i.min)&&(o.min=i.min),un(i.max)&&(o.max=i.max),un(i.step)&&i.step>0&&(o.step=i.step),r==="enum"){let s=Array.isArray(i.options)?i.options.filter(l=>typeof l=="string"&&l.length>0):[];s.length===0&&n.push({code:"motion-param-options",path:e,message:`${e}.options must list enum values.`}),o.options=s}if(r==="number"&&o.min!==void 0&&o.max!==void 0&&o.min>o.max&&n.push({code:"motion-param-range",path:e,message:`${e}.min cannot exceed max.`}),i.default!==void 0&&n.length===0){let s=qn(o,i.default);s.error?n.push({code:"motion-param-default",path:e,message:`${e}.default: ${s.error}`}):o.default=s.value}return n.length>0?{issues:n}:{def:o,issues:n}}function Di(t,e,n){if(!Array.isArray(t))return n.push({code:"motion-params-invalid",path:e,message:`${e} must be an array.`}),[];let i=new Set,a=[];for(let[r,o]of t.entries()){let s=ba(o,`${e}[${r}]`);if(n.push(...s.issues),!!s.def){if(i.has(s.def.key)){n.push({code:"motion-param-duplicate",path:`${e}[${r}]`,message:`Duplicate parameter key "${s.def.key}".`});continue}i.add(s.def.key),a.push(s.def)}}return a}function $i(t){let e=[];if(!t||typeof t!="object")return{manifest:null,issues:[{code:"motion-manifest-invalid",message:"component.json must be a JSON object."}]};let n=t;Array.isArray(n.contentParams)||e.push({code:"motion-content-params-required",path:"contentParams",message:"component.json must declare a contentParams array.",hint:"Declare headline/copy/points/assets a person may edit, even if the list is empty for pure decoration."});let i=Array.isArray(n.contentParams)?Di(n.contentParams,"contentParams",e):[],a=n.params===void 0?[]:Di(n.params,"params",e),r=new Set(i.map(s=>s.key));for(let[s,l]of a.entries())r.has(l.key)&&e.push({code:"motion-param-duplicate",path:`params[${s}]`,message:`Parameter "${l.key}" is declared in both contentParams and params.`});let o={contentParams:i,...a.length>0?{params:a}:{}};if(typeof n.version=="number"&&Number.isInteger(n.version)&&n.version>0?o.version=n.version:n.version!==void 0&&e.push({code:"motion-version-invalid",path:"version",message:"version must be a positive integer."}),n.three!==void 0&&(typeof n.three=="boolean"?o.three=n.three:e.push({code:"motion-three-invalid",path:"three",message:"three must be boolean."})),n.fontFamily!==void 0)if(typeof n.fontFamily=="string"){let s=se(n.fontFamily);s?o.fontFamily=s:e.push({code:"motion-font-invalid",path:"fontFamily",message:xe(n.fontFamily),hint:"Use a project font id and put its .ttf/.otf in timelines/fonts/."})}else e.push({code:"motion-font-invalid",path:"fontFamily",message:"fontFamily must be a project font id string."});if(n.defaultDuration!==void 0){let s=Number(n.defaultDuration);Number.isFinite(s)&&s>0?o.defaultDuration=s:e.push({code:"motion-duration-invalid",path:"defaultDuration",message:"defaultDuration must be positive."})}if(n.defaultBox!==void 0){let s=n.defaultBox;s&&typeof s=="object"&&["x","y","w","h"].every(l=>un(s[l]))?o.defaultBox={x:Math.min(1,Math.max(0,s.x)),y:Math.min(1,Math.max(0,s.y)),w:Math.min(1,Math.max(.01,s.w)),h:Math.min(1,Math.max(.01,s.h))}:e.push({code:"motion-box-invalid",path:"defaultBox",message:"defaultBox must have numeric x, y, w and h."})}return e.length>0?{manifest:null,issues:e}:{manifest:o,issues:[]}}function Yn(t){return[...t.contentParams,...t.params??[]]}function qn(t,e){if(Array.isArray(e))return t.type!=="list"?{error:`expects ${t.type}`}:e.every(n=>typeof n=="string")?{value:[...e]}:{error:"list entries must be strings"};if(t.type==="list"){if(typeof e!="string")return{error:"expects a JSON string array"};try{let n=JSON.parse(e);return!Array.isArray(n)||!n.every(i=>typeof i=="string")?{error:"expects a JSON string array"}:{value:n}}catch{return{error:"expects a JSON string array"}}}if(t.type==="number"){let n=typeof e=="number"?e:typeof e=="string"&&e.trim()!==""?Number(e):NaN;return Number.isFinite(n)?t.min!==void 0&&n<t.min?{error:`must be at least ${t.min}`}:t.max!==void 0&&n>t.max?{error:`must be at most ${t.max}`}:{value:n}:{error:"expects a number"}}if(t.type==="boolean"){if(typeof e=="boolean")return{value:e};if(typeof e=="string"){let n=e.trim().toLowerCase();if(n==="true"||n==="1")return{value:!0};if(n==="false"||n==="0")return{value:!1}}return{error:"expects true or false"}}return typeof e!="string"?{error:"expects a string"}:t.type==="enum"?!t.options||!t.options.includes(e)?{error:`must be one of: ${(t.options??[]).join(", ")}`}:{value:e}:{value:e}}function Ni(t){if(!t||typeof t!="object"||Array.isArray(t))return;let e={};for(let[n,i]of Object.entries(t)){let a=n.trim();a&&(typeof i=="string"||typeof i=="number"||typeof i=="boolean"||i===null?e[a]=i:Array.isArray(i)&&i.every(r=>typeof r=="string")&&(e[a]=[...i]))}return Object.keys(e).length>0?e:void 0}function _i(t,e){let n={};for(let i of t?Yn(t):[])i.default!==void 0&&(n[i.key]=i.default);return e&&Object.assign(n,e),n}var fn={normal:{label:"\u6B63\u5E38"},multiply:{label:"\u6B63\u7247\u53E0\u5E95"},screen:{label:"\u6EE4\u8272"},overlay:{label:"\u53E0\u52A0"},darken:{label:"\u53D8\u6697"},lighten:{label:"\u53D8\u4EAE"},"soft-light":{label:"\u67D4\u5149"},difference:{label:"\u5DEE\u503C"}},ka=new Set(Object.keys(fn)),ye=t=>typeof t=="string"&&ka.has(t),le=t=>!t||t==="normal"?"source-over":t;var Jn={fade:{label:"\u6DE1\u5165"},"slide-left":{label:"\u5DE6\u6ED1\u5165"},"slide-right":{label:"\u53F3\u6ED1\u5165"},"slide-up":{label:"\u4E0A\u6ED1\u5165"},"slide-down":{label:"\u4E0B\u6ED1\u5165"},scale:{label:"\u7F29\u653E"},typewriter:{label:"\u6253\u5B57\u673A"}},mn=t=>t.kind==="text"||t.kind==="caption",Le={subtitle:{label:"\u5B57\u5E55",box:{x:.08,y:.78,w:.84,h:.16},style:{fontSize:46,color:"#ffffff",align:"center",backgroundColor:"rgba(0, 0, 0, 0.45)",lineHeight:1.3}},title:{label:"\u6807\u9898",box:{x:.1,y:.36,w:.8,h:.28},style:{fontSize:96,color:"#ffffff",align:"center",bold:!0,strokeColor:"#000000",strokeWidth:4,lineHeight:1.15}},neon:{label:"\u82B1\u5B57",box:{x:.1,y:.4,w:.8,h:.2},style:{fontSize:84,color:"#7df9ff",align:"center",bold:!0,strokeColor:"#0a2a3a",strokeWidth:3,shadowColor:"#38f6ff",shadowBlur:24,lineHeight:1.15}},label:{label:"\u6807\u7B7E",box:{x:.06,y:.08,w:.4,h:.08},style:{fontSize:36,color:"#111111",align:"center",bold:!0,backgroundColor:"#ffe066",lineHeight:1.2}}},Bi=new Set(Object.keys(Le)),wa=new Set(Object.keys(Jn)),Li=t=>typeof t=="string"&&Bi.has(t),et=(t,e,n)=>Math.min(n,Math.max(e,t)),K=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0;function Zn(t){let e=t.preset?Le[t.preset]:void 0,n=t.box??e?.box??(t.kind==="media"?{x:.68,y:.06,w:.28,h:.28}:t.kind==="motion"?{x:0,y:0,w:1,h:1}:t.kind==="shape"?{x:.1,y:.3,w:.8,h:.4}:{x:.08,y:.78,w:.84,h:.16});return{x:et(n.x,0,1),y:et(n.y,0,1),w:et(n.w,.01,1),h:et(n.h,.01,1)}}function Gi(t){return{fontSize:48,color:"#ffffff",align:"center",lineHeight:1.3,...(t.preset?Le[t.preset]:void 0)?.style,...t.style}}function hn(t){return t.kind!=="media"||t.muted!==!1?0:et(t.volume??1,0,1)}var ji=t=>1-Math.pow(1-t,3),Oe={linear:t=>t,"ease-in":t=>t*t,"ease-out":ji,"ease-in-out":t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,back:t=>{if(t<=0)return 0;if(t>=1)return 1;let e=1.70158;return 1+(e+1)*Math.pow(t-1,3)+e*Math.pow(t-1,2)}},Qn={none:{label:"\u65E0"},pulse:{label:"\u8109\u51B2"},float:{label:"\u6F02\u6D6E"},sway:{label:"\u6447\u6446"},spin:{label:"\u65CB\u8F6C"}},Ma=.2;function va(t,e){let n={x:0,y:0,scale:1,rotate:0,opacity:1},i=t.keyframes;if(!i||i.length===0)return n;let a=[],r=n;for(let x of i)r={x:x.x??r.x,y:x.y??r.y,scale:x.scale??r.scale,rotate:x.rotate??r.rotate,opacity:x.opacity??r.opacity},a.push({...r,at:x.at,easing:x.easing??"linear"});if(e<=a[0].at)return a[0];let o=a[a.length-1];if(e>=o.at)return o;let s=0;for(let x=0;x<a.length-1;x++)if(e>=a[x].at&&e<a[x+1].at){s=x;break}let l=a[s],d=a[s+1]??l,u=d.at-l.at,h=u>0?et((e-l.at)/u,0,1):1,p=(Oe[l.easing]??Oe.linear)(h);return{x:l.x+(d.x-l.x)*p,y:l.y+(d.y-l.y)*p,scale:l.scale+(d.scale-l.scale)*p,rotate:l.rotate+(d.rotate-l.rotate)*p,opacity:l.opacity+(d.opacity-l.opacity)*p}}function pn(t,e){let n=(t.text??"").length,i=va(t,e),a={opacity:i.opacity,offsetX:i.x,offsetY:i.y,scale:i.scale,rotate:i.rotate,visible:n},r=t.animation;if(!r)return a;let o=Oe[r.easing??"ease-out"]??ji,s=Math.max(0,r.inDuration??.4),l=Math.max(0,r.outDuration??.3),d=Math.max(0,r.delay??0),u=e<d?0:s>0?et((e-d)/s,0,1):1,h=l>0?et((e-(t.duration-l))/l,0,1):0,f=o(u),p=et(f,0,1),x=et(o(h),0,1),g=p*(1-x),c=et(r.distance??Ma,0,1),m=0,w=0,T=1,E=0,b=n,v=t.kind==="text"||t.kind==="caption";switch(r.preset){case"fade":break;case"slide-left":m=-c*(1-f)-c*x;break;case"slide-right":m=c*(1-f)+c*x;break;case"slide-up":w=-c*(1-f)-c*x;break;case"slide-down":w=c*(1-f)+c*x;break;case"scale":T=(.6+.4*f)*(1-.2*x);break;case"typewriter":v&&(b=Math.round(p*n));break;default:break}let M=r.loop??"none";if(M!=="none"&&e>=d){let j=Math.max(.2,r.loopPeriod??2),z=p*(1-x),X=Math.PI*2*Math.max(0,e-d)/j;M==="pulse"?T*=1+.06*z*Math.sin(X):M==="float"?w+=.025*z*Math.sin(X):M==="sway"?E+=3*z*Math.sin(X):M==="spin"&&(E+=360*((e-d)/j)*p)}let R=r.preset==="typewriter"&&v?1-x:g;return{opacity:et(R*i.opacity,0,1),offsetX:m+i.x,offsetY:w+i.y,scale:T*i.scale,rotate:E+i.rotate,visible:b}}function Ui(t,e){return t.filter(n=>e>=n.start&&e<n.start+n.duration)}function Vn(t){if(!t||typeof t!="object"||Array.isArray(t))return;let e=t;if(!Array.isArray(e.colors))return;let n=e.colors.filter(r=>typeof r=="string"&&r.trim().length>0).map(r=>r.trim()).slice(0,8);if(n.length<2)return;let i=K(e.angle),a;if(Array.isArray(e.stops)&&e.stops.length===n.length){let r=e.stops.map(o=>K(o));r.every(o=>o!==void 0)&&(a=r.map(o=>Math.min(1,Math.max(0,o))))}return{...i!==void 0?{angle:i}:{},colors:n,...a?{stops:a}:{}}}function Sa(t){let e=[],n="",i=0,a=null;for(let r of t){if(a){n+=r,r===a&&(a=null);continue}if(r==='"'||r==="'"){a=r,n+=r;continue}r==="("?i+=1:r===")"&&(i=Math.max(0,i-1)),r===","&&i===0?(e.push(n),n=""):n+=r}return e.push(n),e}function gn(t){let e=t.trim(),n=/^linear-gradient\((.*)\)$/i.exec(e);if(!n)return;let i=Sa(n[1]??"").map(f=>f.trim()),a,r=0,o=/^(-?\d+(?:\.\d+)?)deg$/i.exec(i[0]??"");o&&(a=Number(o[1]),r=1);let s=[],l=[],d=!1;for(let f of i.slice(r)){if(!f)continue;let p=/^(.*?)\s+(-?\d+(?:\.\d+)?)%$/.exec(f);p&&p[1]?.trim()?(s.push(p[1].trim()),l.push(Math.min(1,Math.max(0,Number(p[2])/100))),d=!0):(s.push(f),l.push(void 0))}if(s.length<2)return;let u=s.slice(0,8),h=d?u.map((f,p)=>l[p]??(u.length>1?p/(u.length-1):0)):void 0;return{...a!==void 0?{angle:a}:{},colors:u,...h?{stops:h}:{}}}function ti(t){let e=/^\s*(\d+(?:\.\d+)?)(?:px)?\s+(.+)$/.exec(t);if(!e)return;let n=Number(e[1]),i=e[2]?.trim();if(!(!(n>0)||!i))return{width:n,color:i}}function Ta(t){if(!t||typeof t!="object")return;let e=t,n={};if(typeof e.fontFamily=="string"&&e.fontFamily.trim()){let m=e.fontFamily.trim();n.fontFamily=se(m)??m}let i=K(e.fontSize);i!==void 0&&i>0&&(n.fontSize=i);let a=K(e.fontWeight);a!==void 0&&a>=100&&a<=900&&(n.fontWeight=Math.round(a/100)*100);let r=K(e.letterSpacing);r!==void 0&&(n.letterSpacing=Math.min(200,Math.max(-50,r))),typeof e.color=="string"&&e.color.trim()&&(n.color=e.color.trim()),(e.align==="left"||e.align==="center"||e.align==="right")&&(n.align=e.align),typeof e.bold=="boolean"&&(n.bold=e.bold),typeof e.italic=="boolean"&&(n.italic=e.italic),typeof e.strokeColor=="string"&&e.strokeColor.trim()&&(n.strokeColor=e.strokeColor.trim());let o=K(e.strokeWidth);o!==void 0&&o>=0&&(n.strokeWidth=o);let s=Vn(e.gradient);s&&(n.gradient=s),typeof e.backgroundColor=="string"&&e.backgroundColor.trim()&&(n.backgroundColor=e.backgroundColor.trim());let l=Vn(e.backgroundGradient);l&&(n.backgroundGradient=l);let d=K(e.backgroundRadius);d!==void 0&&d>=0&&(n.backgroundRadius=Math.min(400,d));let u=Ki(e.backgroundStroke);u&&(n.backgroundStroke=u),(e.backgroundFit==="text"||e.backgroundFit==="box")&&(n.backgroundFit=e.backgroundFit);let h=K(e.backgroundPadding);h!==void 0&&h>=0&&(n.backgroundPadding=Math.min(200,h)),typeof e.shadowColor=="string"&&e.shadowColor.trim()&&(n.shadowColor=e.shadowColor.trim());let f=K(e.shadowBlur);f!==void 0&&f>=0&&(n.shadowBlur=f);let p=K(e.shadowOffsetX);p!==void 0&&(n.shadowOffsetX=Math.min(300,Math.max(-300,p)));let x=K(e.shadowOffsetY);x!==void 0&&(n.shadowOffsetY=Math.min(300,Math.max(-300,x)));let g=K(e.rotate);if(g!==void 0&&(n.rotate=Math.min(360,Math.max(-360,g))),e.underline&&typeof e.underline=="object"&&!Array.isArray(e.underline)){let m=e.underline,w=typeof m.color=="string"&&m.color.trim()?m.color.trim():void 0,T=K(m.width),E=K(m.offset),b={...w?{color:w}:{},...T!==void 0&&T>0?{width:Math.min(50,T)}:{},...E!==void 0?{offset:Math.min(100,Math.max(-50,E))}:{}};Object.keys(b).length>0&&(n.underline=b)}let c=K(e.lineHeight);return c!==void 0&&c>0&&(n.lineHeight=c),e.typesetting==="vertical"&&(n.typesetting="vertical"),Object.keys(n).length>0?n:void 0}function Ki(t){if(!t||typeof t!="object"||Array.isArray(t))return;let e=t,n=K(e.width),i=typeof e.color=="string"?e.color.trim():"";if(!(n===void 0||n<=0||!i))return{width:Math.min(100,n),color:i}}var Xi=new Set(Object.keys(Oe)),Ca=new Set(Object.keys(Qn));function Ea(t){if(!t||typeof t!="object")return;let e=t;if(typeof e.preset!="string"||!wa.has(e.preset))return;let n=K(e.inDuration),i=K(e.outDuration),a=K(e.delay),r=K(e.distance),o=K(e.loopPeriod),s=typeof e.easing=="string"&&Xi.has(e.easing)?e.easing:void 0,l=typeof e.loop=="string"&&Ca.has(e.loop)?e.loop:void 0;return{preset:e.preset,...n!==void 0&&n>=0?{inDuration:Math.min(10,n)}:{},...i!==void 0&&i>=0?{outDuration:Math.min(10,i)}:{},...a!==void 0&&a>0?{delay:Math.min(30,a)}:{},...s?{easing:s}:{},...r!==void 0?{distance:et(r,0,1)}:{},...l?{loop:l}:{},...o!==void 0?{loopPeriod:et(o,.2,60)}:{}}}function Aa(t){if(!Array.isArray(t))return;let e=[];for(let n of t.slice(0,200)){if(!n||typeof n!="object"||Array.isArray(n))continue;let i=n,a=K(i.at);if(a===void 0||a<0)continue;let r={at:a},o=K(i.x),s=K(i.y),l=K(i.scale),d=K(i.rotate),u=K(i.opacity);o!==void 0&&(r.x=o),s!==void 0&&(r.y=s),l!==void 0&&(r.scale=et(l,0,20)),d!==void 0&&(r.rotate=et(d,-3600,3600)),u!==void 0&&(r.opacity=et(u,0,1)),typeof i.easing=="string"&&Xi.has(i.easing)&&(r.easing=i.easing),e.push(r)}if(e.length!==0)return e.sort((n,i)=>n.at-i.at),e}function Ra(t){if(!t||typeof t!="object")return;let e=t,n=K(e.x),i=K(e.y),a=K(e.w),r=K(e.h);if(!(n===void 0||i===void 0||a===void 0||r===void 0))return{x:et(n,0,1),y:et(i,0,1),w:et(a,.01,1),h:et(r,.01,1)}}function Oa(t){if(!t||typeof t!="object")return;let e=t,n=K(e.width);if(n===void 0||n<=0)return;let i=typeof e.color=="string"&&e.color.trim()?e.color.trim():"#ffffff",a=K(e.radius);return{width:et(n,.5,40),color:i,...a!==void 0?{radius:et(a,0,.5)}:{}}}function Yi(t,e,n="text"){if(!t||typeof t!="object")return null;let i=t,a=i.kind==="motion"?"motion":i.kind==="media"?"media":i.kind==="shape"?"shape":i.kind==="caption"?"caption":i.kind==="text"?"text":n,r=typeof i.text=="string"?i.text:void 0,o=typeof i.src=="string"&&i.src.trim()?i.src.trim():void 0,s=typeof i.componentId=="string"&&i.componentId.trim()?i.componentId.trim():void 0;if(a==="media"&&!o||a==="motion"&&!s)return null;let l=Math.max(0,K(i.start)??0),d=Math.max(.05,K(i.duration)??2.5),u=typeof i.id=="string"&&i.id.trim()?i.id.trim():`ov-${e+1}`,h=Ra(i.box),f=Oa(i.frame),p=Ta(i.style),x=Ea(i.animation),g=Aa(i.keyframes),c=K(i.in),m=K(i.opacity),w=ye(i.blendMode)&&i.blendMode!=="normal"?i.blendMode:void 0,T=K(i.volume);if(a==="motion"){let E=Ni(i.params),b=K(i.componentVersion),v=K(i.seed);return{id:u,kind:"motion",componentId:s,...b!==void 0&&Number.isInteger(b)&&b>0?{componentVersion:b}:{},...E?{params:E}:{},...v!==void 0?{seed:v}:{},start:l,duration:d,...c!==void 0?{in:Math.max(0,c)}:{},...h?{box:h}:{},...m!==void 0?{opacity:et(m,0,1)}:{},...w?{blendMode:w}:{},...x?{animation:x}:{},...g?{keyframes:g}:{}}}if(a==="shape"){let E=i.shape==="ellipse"||i.shape==="line"||i.shape==="arrow"?i.shape:"rect",b=typeof i.fill=="string"&&i.fill.trim()?i.fill.trim():void 0,v=Vn(i.gradient),M=Ki(i.stroke),R=K(i.radius),j=K(i.rotate);return{id:u,kind:"shape",shape:E,start:l,duration:d,box:h??{x:.1,y:.3,w:.8,h:.4},...b?{fill:b}:{},...v?{gradient:v}:{},...M?{stroke:M}:{},...R!==void 0?{radius:et(R,0,.5)}:{},...j!==void 0?{rotate:Math.min(360,Math.max(-360,j))}:{},...m!==void 0?{opacity:et(m,0,1)}:{},...w?{blendMode:w}:{},...x?{animation:x}:{},...g?{keyframes:g}:{}}}return{id:u,kind:a,...a==="media"?{src:o}:{text:r??""},start:l,duration:d,...c!==void 0?{in:Math.max(0,c)}:{},...h?{box:h}:{},...a==="media"&&f?{frame:f}:{},...typeof i.preset=="string"&&Bi.has(i.preset)?{preset:i.preset}:{},...p?{style:p}:{},...m!==void 0?{opacity:et(m,0,1)}:{},...w?{blendMode:w}:{},...T!==void 0?{volume:et(T,0,1)}:{},...typeof i.muted=="boolean"?{muted:i.muted}:{},...x?{animation:x}:{},...g?{keyframes:g}:{}}}var Pa={subtle:{label:"\u8F7B\u5FAE",settings:{threshold:-35,reduction:.4,attack:.15,release:.5,holdTime:.2}},moderate:{label:"\u9002\u4E2D",settings:{threshold:-30,reduction:.6,attack:.1,release:.3,holdTime:.2}},aggressive:{label:"\u5F3A\u529B",settings:{threshold:-25,reduction:.8,attack:.05,release:.2,holdTime:.2}},podcast:{label:"\u64AD\u5BA2",settings:{threshold:-28,reduction:.75,attack:.08,release:.4,holdTime:.3}}},Jc=Pa.moderate.settings;function qi(t,e){if(!t||t.length===0)return 1;if(e<=t[0].time)return t[0].value;for(let n=1;n<t.length;n+=1){let i=t[n-1],a=t[n];if(e<=a.time){let r=a.time-i.time;return r<=0?a.value:i.value+(a.value-i.value)*(e-i.time)/r}}return t[t.length-1].value}var Vi={brightness:1,contrast:1,saturation:1,hue:0,blur:0},xn={none:{label:"\u539F\u7247",effect:Vi},cinema:{label:"\u7535\u5F71",effect:{brightness:.97,contrast:1.14,saturation:.88,hue:-4,blur:0}},warm:{label:"\u6696\u9633",effect:{brightness:1.04,contrast:1.02,saturation:1.08,hue:-10,blur:0}},cool:{label:"\u51B7\u8C03",effect:{brightness:.98,contrast:1.04,saturation:1.02,hue:12,blur:0}},vivid:{label:"\u9C9C\u8273",effect:{brightness:1.02,contrast:1.08,saturation:1.35,hue:0,blur:0}},mono:{label:"\u9ED1\u767D",effect:{brightness:1,contrast:1.06,saturation:0,hue:0,blur:0}},fade:{label:"\u892A\u8272",effect:{brightness:1.06,contrast:.9,saturation:.72,hue:0,blur:0}}},Ia=new Set(Object.keys(xn)),St=(t,e,n)=>Math.min(n,Math.max(e,t)),Xt=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0;function Ji(t){if(!t)return Vi;let e=t.preset&&t.preset!=="none"?xn[t.preset]?.effect:void 0;return{brightness:St(t.brightness??e?.brightness??1,0,2),contrast:St(t.contrast??e?.contrast??1,0,2),saturation:St(t.saturation??e?.saturation??1,0,2),hue:St(t.hue??e?.hue??0,-180,180),blur:St(t.blur??e?.blur??0,0,20)}}var Ge=t=>Math.round(t*1e3)/1e3;function Zi(t){let e=[];return t.brightness!==1&&e.push(`brightness(${Ge(t.brightness)})`),t.contrast!==1&&e.push(`contrast(${Ge(t.contrast)})`),t.saturation!==1&&e.push(`saturate(${Ge(t.saturation)})`),t.hue!==0&&e.push(`hue-rotate(${Ge(t.hue)}deg)`),t.blur>0&&e.push(`blur(${Ge(t.blur)}px)`),e.length>0?e.join(" "):"none"}function ei(t){if(!t||typeof t!="object")return;let e=t,n={},i=Xt(e.brightness);i!==void 0&&i!==1&&(n.brightness=St(i,0,2));let a=Xt(e.contrast);a!==void 0&&a!==1&&(n.contrast=St(a,0,2));let r=Xt(e.saturation);r!==void 0&&r!==1&&(n.saturation=St(r,0,2));let o=Xt(e.hue);o!==void 0&&o!==0&&(n.hue=St(o,-180,180));let s=Xt(e.blur);if(s!==void 0&&s>0&&(n.blur=St(s,0,20)),typeof e.preset=="string"&&e.preset!=="none"&&Ia.has(e.preset)&&(n.preset=e.preset),Array.isArray(e.regions)){let l=[];for(let d of e.regions){if(!d||typeof d!="object")continue;let u=d,h=u.mode==="mosaic"?"mosaic":"blur",f=St(Xt(u.w)??.2,.01,1),p=St(Xt(u.h)??.2,.01,1),x=St(Xt(u.x)??0,0,1-f),g=St(Xt(u.y)??0,0,1-p),c=St(Xt(u.strength)??(h==="mosaic"?16:12),1,60);l.push({x,y:g,w:f,h:p,mode:h,strength:c})}l.length>0&&(n.regions=l)}return Object.keys(n).length>0?n:void 0}var Bt={threshold:-24,knee:30,ratio:4,attack:.003,release:.25},Fa={highpass:0,lowpass:0,bass:0,mid:0,treble:0,compress:!1,threshold:Bt.threshold,ratio:Bt.ratio,attack:Bt.attack,release:Bt.release,normalize:!1,denoise:!1},Ue={low:180,mid:1200,high:6e3,midQ:1},Pt=(t,e,n)=>Math.min(n,Math.max(e,t)),yn=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0,Qi=["threshold","ratio","attack","release"],je={threshold:[-60,0],ratio:[1,20],attack:[0,1],release:[0,2]};function Pe(t){if(!t)return Fa;let e=Qi.some(n=>t[n]!==void 0);return{highpass:t.highpass?Pt(t.highpass,20,500):0,lowpass:t.lowpass?Pt(t.lowpass,500,2e4):0,bass:Pt(t.bass??0,-12,12),mid:Pt(t.mid??0,-12,12),treble:Pt(t.treble??0,-12,12),compress:t.compress===!0||t.compress!==!1&&e,threshold:Pt(t.threshold??Bt.threshold,...je.threshold),ratio:Pt(t.ratio??Bt.ratio,...je.ratio),attack:Pt(t.attack??Bt.attack,...je.attack),release:Pt(t.release??Bt.release,...je.release),normalize:t.normalize===!0,denoise:t.denoise===!0}}function ni(t){if(!t||typeof t!="object")return;let e=t,n={},i=yn(e.highpass);i!==void 0&&i>0&&(n.highpass=Pt(i,20,500));let a=yn(e.lowpass);a!==void 0&&a>0&&(n.lowpass=Pt(a,500,2e4));for(let s of["bass","mid","treble"]){let l=yn(e[s]);l!==void 0&&l!==0&&(n[s]=Pt(l,-12,12))}let r={};for(let s of Qi){let l=yn(e[s]);if(l===void 0)continue;let[d,u]=je[s],h=Pt(l,d,u);h!==Bt[s]&&(r[s]=h)}let o=Object.keys(r).length>0;return e.compress===!0?n.compress=!0:e.compress===!1&&o&&(n.compress=!1),Object.assign(n,r),e.normalize===!0&&(n.normalize=!0),e.denoise===!0&&(n.denoise=!0),Object.keys(n).length>0?n:void 0}var Yt=t=>t==="caption"||t==="text"||t==="graphics",ai=["red","orange","yellow","green","cyan","blue","purple","pink","magenta","black","white"],Ha=new Set(ai),kn=t=>typeof t=="string"&&Ha.has(t),Wa={linear:{label:"\u5300\u901F"},"ease-in":{label:"\u7F13\u5165"},"ease-out":{label:"\u7F13\u51FA"},"ease-in-out":{label:"\u7F13\u5165\u7F13\u51FA"}},za=new Set(Object.keys(Wa)),Ke=t=>typeof t=="string"&&za.has(t);function so(t,e){let n=Math.min(1,Math.max(0,e));switch(t){case"ease-in":return n*n;case"ease-out":return 1-(1-n)*(1-n);case"ease-in-out":return n<.5?2*n*n:1-(-2*n+2)**2/2;default:return n}}var co={x:0,y:0,scale:1,rotation:0,radius:0};var ri={crossfade:{label:"\u4EA4\u53C9\u6DE1\u5316"},"dip-black":{label:"\u6DE1\u5165\u9ED1\u573A"},"dip-white":{label:"\u6DE1\u5165\u767D\u573A"},"wipe-left":{label:"\u64E6\u9664"},"slide-left":{label:"\u6ED1\u52A8"},zoom:{label:"\u7F29\u653E"}},Da=new Set(["crossfade","wipe-left","slide-left","zoom"]),lo=t=>Da.has(t);function uo(t,e){let n=Math.min(1,Math.max(0,e));switch(t){case"crossfade":return{opacity:n,scale:1,wipe:1,slide:0};case"wipe-left":return{opacity:1,scale:1,wipe:n,slide:0};case"slide-left":return{opacity:1,scale:1,wipe:1,slide:1-n};case"zoom":return{opacity:n,scale:.85+.15*n,wipe:1,slide:0};default:return{opacity:1,scale:1,wipe:1,slide:0}}}var $a=new Set(Object.keys(ri)),si={crossfade:{label:"\u4EA4\u53C9\u6DE1\u5316"}},Na=new Set(Object.keys(si));var ci=t=>t==="add"||t==="subtract"||t==="intersect",Ie={width:1920,height:1080,frameRate:30},wn=1,Mn=240;function _a(t,e=Ie.frameRate){let n=Number(t);return!Number.isFinite(n)||n<=0?e:Math.min(Mn,Math.max(wn,n))}var Ba=.05,ii=.1,oi=100,be=t=>Math.min(oi,Math.max(ii,t.speed??1));function li(t,e){if(t.freeze)return Math.max(0,t.in);let n=be(t),i=t.duration*n,a=Math.min(t.duration,Math.max(0,e)),r=t.in+a*n;return Math.min(t.in+i-.001,Math.max(t.in,r))}var La=t=>`${t}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;var Ga=(t,e=Ie)=>({schemaVersion:3,revision:0,name:t,settings:e,tracks:[{id:"video-1",kind:"video",clips:[],items:[]}]});var ja=t=>t.clips.reduce((e,n)=>Math.max(e,n.start+n.duration),t.items.reduce((e,n)=>Math.max(e,n.start+n.duration),0)),Xe=t=>t.tracks.reduce((e,n)=>Math.max(e,ja(n)),0);var fo=t=>t.tracks.flatMap(e=>e.items);function vn(t,e){return e.muted||e.kind==="audio"&&e.hidden?!1:!t.tracks.some(n=>n.solo)||e.solo===!0}var It=(t,e=0,n=1)=>Math.min(n,Math.max(e,Number.isFinite(t)?t:0)),di=[{x:.5,y:0},{x:1,y:.38},{x:.82,y:1},{x:.18,y:1},{x:0,y:.38}];function Ua(t){if(!Array.isArray(t))return;let e=[];for(let n of t){if(!n||typeof n!="object")continue;let i=n,a=Number(i.x),r=Number(i.y);!Number.isFinite(a)||!Number.isFinite(r)||e.push({x:It(a),y:It(r)})}return e.length>=3?e:void 0}function Ka(t,e){if(!Array.isArray(t))return;let n=new Map;for(let i of t){if(!i||typeof i!="object")continue;let a=i,r=Number(a.time);if(!Number.isFinite(r)||r<0)continue;let o=It(Number(a.width)||.5,.02,1),s=It(Number(a.height)||.5,.02,1),l=It(Number(a.x)||0,0,1-o),d=It(Number(a.y)||0,0,1-s),u=Number(a.opacity),h=Math.min(e,r),f={time:h,x:l,y:d,width:o,height:s,...Number.isFinite(u)?{opacity:It(u)}:{},...Ke(a.easing)?{easing:a.easing}:{}};n.set(Number(h.toFixed(6)),f)}return n.size>0?[...n.values()].sort((i,a)=>i.time-a.time):void 0}function Xa(t,e,n=Number.POSITIVE_INFINITY){let i=typeof t.clipId=="string"?t.clipId:"";if(!i)return null;let a=t.shape==="ellipse"||t.shape==="polygon"?t.shape:"rectangle",r=It(Number(t.width)||.5,.02,1),o=It(Number(t.height)||.5,.02,1),s=a==="polygon"?Ua(t.points)??[...di]:void 0,l=Number(t.x),d=Number(t.y),u=Ka(t.keyframes,n),h=ci(t.combine)?t.combine:t.inverted===!0?"subtract":"add";return{id:typeof t.id=="string"&&t.id?t.id:`mask-${e+1}`,clipId:i,shape:a,x:It(Number.isFinite(l)?l:(1-r)/2,0,1-r),y:It(Number.isFinite(d)?d:(1-o)/2,0,1-o),width:r,height:o,...s?{points:s}:{},feather:It(Number(t.feather)||0,0,200),expansion:Math.min(200,Math.max(-200,Number(t.expansion)||0)),combine:h,inverted:h==="subtract",opacity:It(Number(t.opacity??1)),...u?{keyframes:u}:{}}}var Ya=t=>t.masks??[],mo=(t,e)=>Ya(t).filter(n=>n.clipId===e);function ho(t,e){let n=t.keyframes;if(!n||n.length===0)return t;let{keyframes:i,...a}=t,r=Math.max(0,e),o=n[0],s=n[n.length-1];if(r<=o.time)return{...a,x:o.x,y:o.y,width:o.width,height:o.height,opacity:o.opacity??1};if(r>=s.time)return{...a,x:s.x,y:s.y,width:s.width,height:s.height,opacity:s.opacity??1};let l=o,d=s;for(let p=1;p<n.length;p+=1)if(n[p].time>=r){l=n[p-1],d=n[p];break}let u=d.time-l.time,h=so(d.easing,u>0?(r-l.time)/u:0),f=(p,x)=>p+(x-p)*h;return{...a,x:f(l.x,d.x),y:f(l.y,d.y),width:f(l.width,d.width),height:f(l.height,d.height),opacity:f(l.opacity??1,d.opacity??1)}}var bn=t=>{if(!t||typeof t!="object")return;let e=t,n=Math.max(0,Number(e.fadeIn)||0),i=Math.max(0,Number(e.fadeOut)||0);return n>0||i>0?{fadeIn:n,fadeOut:i}:void 0},to=t=>{if(!Array.isArray(t))return;let e=[];for(let n of t){if(!n||typeof n!="object")continue;let i=n,a=Number(i.time),r=Number(i.value);!Number.isFinite(a)||!Number.isFinite(r)||a<0||e.push({time:a,value:Math.min(1,Math.max(0,r))})}return e.sort((n,i)=>n.time-i.time),e.length>0?e:void 0},po=t=>{let e=t&&typeof t=="object"?t:{},n=i=>{let a=Number(e[i]);return Number.isFinite(a)?a:co[i]};return{x:Math.min(1,Math.max(-1,n("x"))),y:Math.min(1,Math.max(-1,n("y"))),scale:Math.min(4,Math.max(.05,n("scale"))),rotation:Math.min(360,Math.max(-360,n("rotation"))),radius:Math.min(.5,Math.max(0,n("radius"))),...e.flipX===!0?{flipX:!0}:{}}},qa=t=>t.x===0&&t.y===0&&t.scale===1&&t.rotation===0&&t.radius===0&&t.flipX!==!0,eo=t=>{if(!t||typeof t!="object")return;let e=po(t);return qa(e)?void 0:e},no=t=>{if(!t||typeof t!="object")return;let e=t,n=(s,l)=>{let d=Number(e[s]);return Number.isFinite(d)?d:l},i=Math.min(1,Math.max(.02,n("w",1))),a=Math.min(1,Math.max(.02,n("h",1))),r=Math.min(1-i,Math.max(0,n("x",0))),o=Math.min(1-a,Math.max(0,n("y",0)));if(!(r===0&&o===0&&i===1&&a===1))return{x:r,y:o,w:i,h:a}},Va=(t,e)=>{if(!Array.isArray(t))return;let n=new Map;for(let a of t){if(!a||typeof a!="object")continue;let r=a,o=Number(r.time);if(!Number.isFinite(o))continue;let s=Math.min(Math.max(0,o),Math.max(0,e));n.set(s,{time:s,transform:po(r.transform),...Number.isFinite(Number(r.opacity))&&r.opacity!==void 0?{opacity:Math.min(1,Math.max(0,Number(r.opacity)))}:{},...Ke(r.easing)&&r.easing!=="linear"?{easing:r.easing}:{}})}let i=[...n.values()].sort((a,r)=>a.time-r.time);return i.length?i:void 0},io=t=>{if(!t||typeof t!="object")return;let e=t;if(typeof e.kind!="string"||!$a.has(e.kind))return;let n=Number(e.duration);if(!(!Number.isFinite(n)||n<=0))return{kind:e.kind,duration:Math.min(5,Math.max(.05,n))}},oo=t=>{if(!t||typeof t!="object")return;let e=t;if(typeof e.kind!="string"||!Na.has(e.kind))return;let n=Number(e.duration);if(!(!Number.isFinite(n)||n<=0))return{kind:e.kind,duration:Math.max(.05,n)}},ao=t=>{if(!t||typeof t!="object")return;let e=t;if(typeof e.sourceTrackId!="string"||!e.sourceTrackId.trim())return;let n=(i,a)=>{let r=Number(e[i]);return Number.isFinite(r)?r:a};return{sourceTrackId:e.sourceTrackId.trim(),threshold:Math.min(0,Math.max(-60,n("threshold",-30))),reduction:Math.min(1,Math.max(0,n("reduction",.6))),attack:Math.max(.01,n("attack",.1)),release:Math.max(.01,n("release",.3)),holdTime:Math.max(0,n("holdTime",.2))}},Ja=t=>ye(t)&&t!=="normal"?t:void 0,Za=(t,e)=>{if(!Array.isArray(t))return;let n=new Set,i=[];for(let a of t){if(typeof a!="string")continue;let r=a.trim();!r||r===e||n.has(r)||(n.add(r),i.push(r))}return i.length>0?i:void 0},Qa=t=>{if(!Array.isArray(t))return;let e=new Set,n=[];for(let i of t){if(!i||typeof i!="object")continue;let a=i,r=Number(a.time);if(!Number.isFinite(r)||r<0)continue;let o=Number(a.duration),s=typeof a.name=="string"&&a.name.trim()?a.name.trim():void 0,l=typeof a.comment=="string"&&a.comment.trim()?a.comment.trim():void 0,d=kn(a.color)?a.color:void 0,u=typeof a.id=="string"&&a.id.trim()?a.id.trim():`cm-${n.length+1}`;for(;e.has(u);)u=`${u}-${n.length+1}`;e.add(u),n.push({id:u,time:r,...Number.isFinite(o)&&o>0?{duration:o}:{},...s?{name:s}:{},...l?{comment:l}:{},...d?{color:d}:{}})}return n.length>0?n.sort((i,a)=>i.time-a.time):void 0},tr=t=>{if(!t||typeof t!="object"||Array.isArray(t))return;let e=t,n=typeof e.prompt=="string"&&e.prompt.trim()?e.prompt.trim():void 0,i=typeof e.model=="string"&&e.model.trim()?e.model.trim():void 0,a;if(e.params&&typeof e.params=="object"&&!Array.isArray(e.params))try{let s=JSON.parse(JSON.stringify(e.params));if(s&&typeof s=="object"&&!Array.isArray(s)){let l=s;Object.keys(l).length>0&&(a=l)}}catch{}let r=Array.isArray(e.references)?[...new Set(e.references.filter(s=>typeof s=="string").map(s=>s.trim()).filter(s=>s.length>0))]:void 0,o={...n?{prompt:n}:{},...i?{model:i}:{},...a?{params:a}:{},...r&&r.length>0?{references:r}:{}};return Object.keys(o).length>0?o:void 0},go=(t,e)=>{let n=Ga(e);if(!t||typeof t!="object")return n;let i=t,a=typeof i.name=="string"&&i.name.trim()?i.name:e,r=i.settings??{},o=bn(r.masterFade),s={width:Number(r.width)>0?Number(r.width):Ie.width,height:Number(r.height)>0?Number(r.height):Ie.height,frameRate:_a(r.frameRate),...o?{masterFade:o}:{}},l=[];if(Array.isArray(i.tracks))for(let[g,c]of i.tracks.entries()){let m=c.kind==="audio"?"audio":c.kind==="caption"?"caption":c.kind==="text"?"text":c.kind==="graphics"?"graphics":"video",w=!Yt(m)&&Array.isArray(c.clips)?c.clips.map(M=>{let R=Math.max(Ba,Number(M.duration)||0),j=Va(M.keyframes,R),z=typeof M.src=="string"?M.src:"",X=Za(M.takes,z),at=Qa(M.markers),wt=Ja(M.blendMode),mt=tr(M.generation);return{id:typeof M.id=="string"?M.id:La("clip"),src:z,start:Math.max(0,Number(M.start)||0),in:Math.max(0,Number(M.in)||0),duration:R,...X?{takes:X}:{},...at?{markers:at}:{},...wt?{blendMode:wt}:{},...mt?{generation:mt}:{},...Number.isFinite(Number(M.speed))&&Math.min(oi,Math.max(ii,Number(M.speed)))!==1?{speed:Math.min(oi,Math.max(ii,Number(M.speed)))}:{},...Number.isFinite(Number(M.volume))?{volume:Math.min(1,Math.max(0,Number(M.volume)))}:{},...M.muted===!0?{muted:!0}:{},...bn(M.fade)?{fade:bn(M.fade)}:{},...to(M.automation)?{automation:to(M.automation)}:{},...ao(M.ducking)?{ducking:ao(M.ducking)}:{},...eo(M.transform)?{transform:eo(M.transform)}:{},...no(M.crop)?{crop:no(M.crop)}:{},...M.freeze===!0?{freeze:!0}:{},...Number.isFinite(Number(M.opacity))?{opacity:Math.min(1,Math.max(0,Number(M.opacity)))}:{},...ei(M.effect)?{effect:ei(M.effect)}:{},...ni(M.audioEffect)?{audioEffect:ni(M.audioEffect)}:{},...io(M.transition)?{transition:io(M.transition)}:{},...oo(M.audioTransition)?{audioTransition:oo(M.audioTransition)}:{},...j?{keyframes:j}:{}}}).filter(M=>M.src):[],T=m==="caption"?"caption":m==="graphics"?"media":"text",E=Yt(m)&&Array.isArray(c.items)?c.items.map((M,R)=>Yi(M,R,T)).filter(M=>!!M).sort((M,R)=>M.start-R.start):[],b=!Yt(m)&&Number.isFinite(Number(c.volume))?Math.min(1,Math.max(0,Number(c.volume))):void 0,v=Yt(m)?void 0:bn(c.fade);l.push({id:typeof c.id=="string"?c.id:`${m}-${g+1}`,kind:m,clips:w,items:E,...typeof c.language=="string"&&c.language.trim()?{language:c.language.trim()}:{},...c.style&&typeof c.style=="object"?{style:c.style}:{},...c.muted===!0?{muted:!0}:{},...c.solo===!0?{solo:!0}:{},...b!==void 0?{volume:b}:{},...v?{fade:v}:{},...c.locked===!0?{locked:!0}:{},...c.hidden===!0?{hidden:!0}:{}})}l.length===0&&l.push({id:"video-1",kind:"video",clips:[],items:[]});let d=new Set,u=Array.isArray(i.markers)?i.markers.map((g,c)=>{let m=Number(g.time);if(!Number.isFinite(m)||m<0)return null;let w=typeof g.name=="string"&&g.name.trim()?g.name.trim():void 0,T=typeof g.id=="string"&&g.id?g.id:`marker-${c+1}`;for(;d.has(T);)T=`${T}-${c+1}`;return d.add(T),{id:T,time:m,...w?{name:w}:{}}}).filter(g=>!!g).sort((g,c)=>g.time-c.time):[],h=new Set(l.flatMap(g=>g.clips.map(c=>c.id))),f=new Map(l.flatMap(g=>g.clips.map(c=>[c.id,c.duration]))),p=Array.isArray(i.masks)?i.masks.map((g,c)=>Xa(g,c,f.get(typeof g.clipId=="string"?g.clipId:"")??Number.POSITIVE_INFINITY)).filter(g=>!!g&&h.has(g.clipId)):[],x=typeof i.cover=="string"&&i.cover.trim()?i.cover.trim():void 0;return{schemaVersion:3,revision:Math.max(0,Number(i.revision)||0),name:a,settings:s,tracks:l,...u.length?{markers:u}:{},...p.length?{masks:p}:{},...x?{cover:x}:{}}};var er=t=>t.muted?0:Math.min(1,Math.max(0,t.volume??1)),nr=(t,e)=>{let n=er(t);if(n===0)return 0;let i=Math.max(0,t.fade?.fadeIn??0),a=Math.max(0,t.fade?.fadeOut??0),r=i>0?Math.min(1,Math.max(0,e/i)):1,o=a>0?Math.min(1,Math.max(0,(t.duration-e)/a)):1;return n*Math.min(r,o)*qi(t.automation,e)},ro=1e-4,ir=t=>Math.min(1,Math.max(0,t.volume??1));function ui(t){if(t.clips.length===0)return null;let e=Number.POSITIVE_INFINITY,n=Number.NEGATIVE_INFINITY;for(let i of t.clips)e=Math.min(e,i.start),n=Math.max(n,i.start+i.duration);return n>e?{start:e,end:n}:null}function or(t,e,n){let i=ir(t);if(i===0)return 0;let a=Math.max(0,t.fade?.fadeIn??0),r=Math.max(0,t.fade?.fadeOut??0);if(a===0&&r===0)return i;let o=e?.start??0,s=e?.end??o,l=Math.max(0,s-o),d=Math.min(l,Math.max(0,n-o)),u=a>0?Math.min(1,d/a):1,h=r>0?Math.min(1,(l-d)/r):1;return i*Math.min(u,h)}function fi(t,e){let n=(o,s)=>{let l=o.audioTransition?.duration??0;return l>0?Math.min(l/2,o.duration,s.duration):0},i=0;if(e.audioTransition?.kind==="crossfade"){let o=t.clips.filter(s=>s.id!==e.id&&Math.abs(s.start+s.duration-e.start)<=ro).sort((s,l)=>s.start-l.start).at(-1);o&&(i=n(e,o))}let a=0,r=t.clips.filter(o=>o.id!==e.id&&o.audioTransition?.kind==="crossfade"&&Math.abs(o.start-(e.start+e.duration))<=ro).sort((o,s)=>o.start-s.start)[0];return r&&(a=n(r,e)),{fadeIn:i,fadeOut:a}}function ar(t,e,n){let{fadeIn:i,fadeOut:a}=fi(t,e),r=1;return i>0&&n<i&&(r*=Math.max(0,n)/i),a>0&&n>e.duration-a&&(r*=Math.max(0,(e.duration-n)/a)),Math.min(1,Math.max(0,r))}function Ye(t,e,n){let i=Math.max(0,t.masterFade?.fadeIn??0),a=Math.max(0,t.masterFade?.fadeOut??0);if(i===0&&a===0)return 1;let r=i>0?Math.min(1,Math.max(0,e/i)):1,o=a>0?Math.min(1,Math.max(0,(n-e)/a)):1;return Math.min(r,o)}function qe(t,e,n,i){let a=i-n.start;return nr(n,a)*ar(e,n,a)*or(e,ui(e),i)*Ye(t.settings,i,Xe(t))}function xo(t,e){let n=t.keyframes;if(!n||n.length===0)return{transform:t.transform??co,...t.opacity!==void 0?{opacity:t.opacity}:{}};let i=Math.min(Math.max(0,e),Math.max(0,t.duration)),a=n[0],r=n[n.length-1];if(i<=a.time)return{transform:a.transform,...a.opacity!==void 0?{opacity:a.opacity}:{}};if(i>=r.time)return{transform:r.transform,...r.opacity!==void 0?{opacity:r.opacity}:{}};let o=a,s=r;for(let p=1;p<n.length;p+=1)if(n[p].time>=i){o=n[p-1],s=n[p];break}let l=s.time-o.time,d=so(s.easing,l>0?(i-o.time)/l:0),u=(p,x)=>p+(x-p)*d,h={x:u(o.transform.x,s.transform.x),y:u(o.transform.y,s.transform.y),scale:u(o.transform.scale,s.transform.scale),rotation:u(o.transform.rotation,s.transform.rotation),radius:u(o.transform.radius,s.transform.radius),...(d<.5?o.transform.flipX:s.transform.flipX)===!0?{flipX:!0}:{}},f=o.opacity===void 0&&s.opacity===void 0?void 0:u(o.opacity??1,s.opacity??1);return{transform:h,...f!==void 0?{opacity:f}:{}}}function yo(t,e,n){let i=(t.x+t.width/2)*e,a=(t.y+t.height/2)*n,r=Math.max(2,t.width*e+t.expansion*2),o=Math.max(2,t.height*n+t.expansion*2);return{x:i-r/2,y:a-o/2,width:r,height:o}}function rr(t,e,n){let i=yo(t,e,n);return(t.points?.length&&t.points.length>=3?t.points:di).map(r=>({x:i.x+r.x*i.width,y:i.y+r.y*i.height}))}function bo(t,e,n,i){let a=yo(e,n,i);if(t.beginPath(),e.shape==="ellipse"){t.ellipse(a.x+a.width/2,a.y+a.height/2,a.width/2,a.height/2,0,0,Math.PI*2),t.closePath();return}if(e.shape==="polygon"){rr(e,n,i).forEach((o,s)=>{s===0?t.moveTo(o.x,o.y):t.lineTo(o.x,o.y)}),t.closePath();return}t.rect(a.x,a.y,a.width,a.height),t.closePath()}function sr(t,e,n,i,a,r,o=1){let s=n.transform,l=s?.x??0,d=s?.y??0,u=s?.scale??1,h=s?.rotation??0,f=s?.radius??0;t.save(),t.globalAlpha=Math.min(1,Math.max(0,n.opacity??1))*Math.min(1,Math.max(0,o)),t.globalCompositeOperation=le(n.blendMode);let p=Zi(Ji(n.effect));p!=="none"&&(t.filter=p),t.translate(e.width/2+l*e.width,e.height/2+d*e.height),t.rotate(h*Math.PI/180),t.scale(u,u),s?.flipX&&t.scale(-1,1);let x=n.crop;if(x){let E=Math.max(1,i*x.w),b=Math.max(1,a*x.h),v=Math.min(e.width/E,e.height/b),M=E*v,R=b*v,j=i*v,z=a*v,X=-M/2,at=-R/2;f>0&&(qt(t,X,at,M,R,Math.min(M,R)*f),t.clip());let wt=(x.x+x.w/2-.5)*j,mt=(x.y+x.h/2-.5)*z;r(-j/2-wt,-z/2-mt,j,z),t.restore();return}let g=Math.min(e.width/i,e.height/a),c=i*g,m=a*g,w=-c/2,T=-m/2;f>0&&(qt(t,w,T,c,m,Math.min(c,m)*f),t.clip()),r(w,T,c,m),t.restore()}function qt(t,e,n,i,a,r){let o=Math.max(0,Math.min(r,i/2,a/2));t.beginPath(),t.moveTo(e+o,n),t.lineTo(e+i-o,n),t.quadraticCurveTo(e+i,n,e+i,n+o),t.lineTo(e+i,n+a-o),t.quadraticCurveTo(e+i,n+a,e+i-o,n+a),t.lineTo(e+o,n+a),t.quadraticCurveTo(e,n+a,e,n+a-o),t.lineTo(e,n+o),t.quadraticCurveTo(e,n,e+o,n),t.closePath()}var cr=new Set(Array.from("\u3002\uFF0C\u3001\uFF01\uFF1F\uFF1B\uFF1A,.!?;:)]}\u300D\u300F\u201D\u2019\u300B\u3011\uFF09\u300B\u2026\uFF05%")),lr=new Set(Array.from("\uFF08\u300C\u300E\u201C\u2018\u300A\u3010([{")),ko=/[A-Za-z0-9]/;function dr(t,e){if(e<=0||e>=t.length)return!0;let n=t[e-1],i=t[e];return!(i===" "||i==="	"||cr.has(i)||lr.has(n)||ko.test(n)&&ko.test(i))}function wo(t,e,n){let i=[],a=t.length,r=0;for(;r<a;){for(;r<a&&t[r]===" ";)r+=1;if(r>=a)break;if(n(t.slice(r).trimEnd())<=e){i.push(t.slice(r).trimEnd());break}let o=r,s=r,l=-1;for(;o<a;){let h=t.slice(r,o+1).trimEnd();if(n(h)>e)break;s=o+1;let f=o+1;f<a&&dr(t,f)&&(l=f),o+=1}if(s>=a){i.push(t.slice(r).trimEnd());break}let d=l>r?l:Math.max(r+1,s),u=t.slice(r,d).trimEnd();u&&i.push(u),r=d}return i.length>0?i:[""]}function ur(t,e,n){let i=wo(t,e,n),a=i.length;if(a<=1)return i;let r=0,o=e,s=i;for(let l=0;l<12;l+=1){let d=(r+o)/2;if(!(d>0))break;let u=wo(t,d,n);u.length<=a?(o=d,u.length===a&&(s=u)):r=d}return s}function fr(t,e,n){let i=[];for(let a of t.split(`
`)){if(!a.trim()){i.push("");continue}i.push(...ur(a,e,n))}return i.length>0?i:[""]}var Mo=new WeakMap,mr=1;function hr(t){let e=t,n=Mo.get(e);return n===void 0&&(n=mr++,Mo.set(e,n)),n}var ke=new Map,pr=256;function gr(t,e,n,i,a){return JSON.stringify([hr(t),e,n.fontSize,n.lineHeight,n.fontWeight,n.bold,n.italic,n.fontFamily,n.letterSpacing,!!(n.backgroundColor||n.backgroundGradient),n.backgroundPadding,i.width,i.height,a??null])}function vo(t,e,n,i,a){let r=gr(t,e,n,i,a),o=ke.get(r);if(o)return ke.delete(r),ke.set(r,o),o;let s=xr(t,e,n,i,a);for(ke.set(r,s);ke.size>pr;){let l=ke.keys().next().value;if(l===void 0)break;ke.delete(l)}return s}function xr(t,e,n,i,a){let r=Math.max(1,n.fontSize??48),o=Math.max(8,Math.round(r*.6)),s=c=>c*(n.lineHeight??1.3),l=n.fontWeight??(n.bold?700:400),d=n.letterSpacing??0,u=c=>`${n.italic?"italic ":""}${l} ${c}px ${n.fontFamily??ce()}`,h=c=>n.backgroundColor||n.backgroundGradient?n.backgroundPadding??Math.max(6,c*.3):0,f=c=>{let m=h(c),w=Math.max(10,i.width-m*2),T=Math.max(1,i.height-m*2);return t.font=u(c),("letterSpacing"in t||d!==0)&&(t.letterSpacing=`${d}px`),{size:c,lines:fr(e,w,b=>t.measureText(b).width),lineHeight:s(c),padding:m,maxWidth:w,usableHeight:T}},p=c=>c.lines.length<=(a??Number.POSITIVE_INFINITY)&&c.lines.length*c.lineHeight<=c.usableHeight+.01,x=f(r),g;if(p(x))g=x;else{let c=f(o);if(o<r&&p(c)){let m=o,w=r,T=c;for(;w-m>1;){let E=Math.floor((m+w)/2),b=f(E);p(b)?(m=E,T=b):w=E}g=T}else{let m=Math.max(1,Math.floor(c.usableHeight/c.lineHeight)),w=c.lines;if(w.length>m){w=w.slice(0,m),t.font=u(o);let T=Array.from(w[w.length-1]??"");for(;T.length>1&&t.measureText(`${T.join("")}\u2026`).width>c.maxWidth;)T.pop();w[w.length-1]=`${T.join("")}\u2026`}g={...c,lines:w}}}return t.font=u(g.size),{fontSize:g.size,lineHeight:g.lineHeight,lines:g.lines,padding:g.padding,maxWidth:g.maxWidth}}function Ve(t,e,n,i,a,r){if(typeof t.createLinearGradient!="function")return e.colors[0]??"#ffffff";let o=(e.angle??180)*Math.PI/180,s=Math.sin(o),l=-Math.cos(o),d=n+a/2,u=i+r/2,h=(Math.abs(a*s)+Math.abs(r*l))/2,f=t.createLinearGradient(d-s*h,u-l*h,d+s*h,u+l*h),p=e.colors.length;return e.colors.forEach((x,g)=>{let c=e.stops?.[g]??(p>1?g/(p-1):0);f.addColorStop(Math.min(1,Math.max(0,c)),x)}),f}function yr(t,e,n,i,a){let{x:r,y:o,width:s,height:l,padding:d}=a,u=n.fontSize??48,h=(e.text??"").split(`
`).map(ht=>Array.from(ht)).filter(ht=>ht.length>0);if(h.length===0)return;let f=Math.max(...h.map(ht=>ht.length)),p=Math.max(.6,1+(n.letterSpacing??0)/u),x=Math.max(.8,n.lineHeight??1.3),g=Math.max(1,s-d*2),c=Math.max(1,l-d*2),m=Math.min(1,c/(u*f*p),g/(u*h.length*x)),w=Math.max(6,u*m),T=w*p,E=w*x,b=f*T,v=h.length*E,M=o+(l-b)/2,R=n.align==="left"?r+d:n.align==="right"?r+s-d-v:r+(s-v)/2,j=n.fontWeight??(n.bold?700:400);t.font=`${n.italic?"italic ":""}${j} ${w}px ${n.fontFamily??ce()}`;let z=t;if(("letterSpacing"in t||z.letterSpacing!==void 0)&&(z.letterSpacing="0px"),t.textAlign="center",t.textBaseline="middle",n.backgroundColor||n.backgroundGradient){let ht=n.backgroundFit==="box",pt=ht?s:Math.min(s,v+d*2),Tt=b+d*2,Ct=ht||n.align==="left"?r:n.align==="right"?r+s-pt:r+(s-pt)/2,yt=o+(l-Tt)/2,Ft=n.backgroundRadius??Math.min(14,d);t.fillStyle=n.backgroundGradient?Ve(t,n.backgroundGradient,Ct,yt,pt,Tt):n.backgroundColor??"transparent",qt(t,Ct,yt,pt,Tt,Ft),t.fill(),n.backgroundStroke&&(qt(t,Ct,yt,pt,Tt,Ft),t.lineWidth=n.backgroundStroke.width,t.strokeStyle=n.backgroundStroke.color,t.stroke())}n.shadowColor&&(t.shadowColor=n.shadowColor,t.shadowBlur=n.shadowBlur??12,t.shadowOffsetX=n.shadowOffsetX??0,t.shadowOffsetY=n.shadowOffsetY??0);let X=n.gradient?Ve(t,n.gradient,r,o,s,l):n.color??"#ffffff",at=Math.max(0,Math.floor(i.visible)),wt=n.underline?.width??Math.max(2,w*.08),mt=n.underline?.offset??0;for(let ht=0;ht<h.length;ht+=1){let pt=h[ht],Tt=Math.max(0,Math.min(pt.length,at));if(at-=pt.length,Tt<=0)continue;let Ct=R+v-(ht+.5)*E;for(let yt=0;yt<Tt;yt+=1){let Ft=pt[yt],gt=M+yt*T+w/2;n.strokeWidth&&(t.lineWidth=n.strokeWidth,t.strokeStyle=n.strokeColor??"#000000",t.strokeText(Ft,Ct,gt)),t.fillStyle=X,t.fillText(Ft,Ct,gt)}if(n.underline){let yt=Ct+w*.55+mt,Ft=M+(T-w)/2,gt=M+Tt*T-(T-w)/2;t.save(),t.shadowColor="transparent",t.beginPath(),t.moveTo(yt,Ft),t.lineTo(yt,gt),t.lineWidth=wt,t.strokeStyle=n.underline.color??n.color??"#ffffff",t.stroke(),t.restore()}}}var br=t=>{throw new Error(`Timeline text cannot be drawn without a loaded project font${t?` ("${t}")`:""}; call ensureTimelineFonts and pass fontFamilyOf \u2014 system font fallback is disabled.`)},Je=class{constructor(e,n){this.maxEntries=e;this.maxPixels=n;_(this,"entries",new Map);_(this,"pixels",0)}get(e){let n=this.entries.get(e);if(n)return this.entries.delete(e),this.entries.set(e,n),n}set(e,n){let i=this.entries.get(e);for(i&&(this.pixels-=i.width*i.height,this.entries.delete(e)),this.entries.set(e,n),this.pixels+=n.width*n.height;this.entries.size>this.maxEntries||this.pixels>this.maxPixels;){let a=this.entries.keys().next().value;if(a===void 0)break;let r=this.entries.get(a);this.entries.delete(a),this.pixels-=r.width*r.height}}clear(){this.entries.clear(),this.pixels=0}},So=new Je(64,24e6),To=new Je(64,8e6),Co=new Je(32,16e6),Fe=null;function Po(t){let e=t.getTransform;if(typeof e!="function")return 1;try{let n=e.call(t);if(Number.isFinite(n.a)&&n.a===n.d&&n.a>0)return Math.min(3,Math.max(1,n.a))}catch{}return 1}function pi(t,e){let n=hi(t,e);if(!n)return null;let i=n.getContext("2d");return i?{canvas:n,ctx:i}:null}function Tn(t,e,n,i,a,r,o){if(r.offsetX!==0||r.offsetY!==0||r.scale!==1||o!==0){let s=e+i/2,l=n+a/2;t.translate(s+r.offsetX*i,l+r.offsetY*a),o!==0&&t.rotate(o*Math.PI/180),r.scale!==1&&t.scale(r.scale,r.scale),t.translate(-s,-l)}}function kr(t){let e=t.shadowColor?(t.shadowBlur??12)*2+Math.max(Math.abs(t.shadowOffsetX??0),Math.abs(t.shadowOffsetY??0)):0,n=t.underline?(t.underline.width??8)+Math.abs(t.underline.offset??0):0;return Math.ceil(4+(t.strokeWidth??0)/2+(t.backgroundStroke?.width??0)/2+e+n)}function Eo(t,e){let{overlay:n,style:i,animation:a,x:r,y:o,width:s,height:l,padding:d,vertical:u,layout:h}=e;if(u){yr(t,n,i,a,{x:r,y:o,width:s,height:l,padding:d});return}let f=h,p=i.fontWeight??(i.bold?700:400);t.font=`${i.italic?"italic ":""}${p} ${f.fontSize}px ${i.fontFamily??ce()}`,("letterSpacing"in t||i.letterSpacing)&&(t.letterSpacing=`${i.letterSpacing??0}px`),t.textBaseline="top",t.textAlign=i.align;let x=Math.max(0,Math.floor(a.visible)),g=f.lines.map(v=>{if(x<=0)return"";let M=Array.from(v),R=M.slice(0,x).join("");return x-=M.length,R}),c=f.lineHeight,m=Math.max(c,f.lines.length*c),w=Math.min(f.maxWidth,Math.max(0,...g.map(v=>t.measureText(v).width))),T=o+(l-m)/2,E=i.align==="left"?r+d:i.align==="right"?r+s-d:r+s/2;if(i.backgroundColor||i.backgroundGradient){let v=i.backgroundFit==="box",M=v?s:Math.min(s,w+d*2),R=m+d*2,j=v||i.align==="left"?r:i.align==="right"?r+s-M:r+(s-M)/2,z=o+(l-R)/2,X=i.backgroundRadius??Math.min(14,d);t.fillStyle=i.backgroundGradient?Ve(t,i.backgroundGradient,j,z,M,R):i.backgroundColor??"transparent",qt(t,j,z,M,R,X),t.fill(),i.backgroundStroke&&(qt(t,j,z,M,R,X),t.lineWidth=i.backgroundStroke.width,t.strokeStyle=i.backgroundStroke.color,t.stroke())}i.shadowColor&&(t.shadowColor=i.shadowColor,t.shadowBlur=i.shadowBlur??12,t.shadowOffsetX=i.shadowOffsetX??0,t.shadowOffsetY=i.shadowOffsetY??0);let b=i.gradient?Ve(t,i.gradient,r,o,s,l):i.color;g.forEach((v,M)=>{let R=T+M*c;if(i.strokeWidth&&(t.lineWidth=i.strokeWidth,t.strokeStyle=i.strokeColor??"#000000",t.strokeText(v,E,R)),t.fillStyle=b,t.fillText(v,E,R),i.underline&&v){let j=t.measureText(v).width,z=i.underline.width??Math.max(2,f.fontSize*.08),X=i.align==="left"?E:i.align==="right"?E-j:E-j/2,at=R+f.fontSize+(i.underline.offset??0);t.save(),t.shadowColor="transparent",t.beginPath(),t.moveTo(X,at),t.lineTo(X+j,at),t.lineWidth=z,t.strokeStyle=i.underline.color??i.color,t.stroke(),t.restore()}})}function wr(t,e,n,i,a=br,r=""){let o=Zn(e),s=Gi(e),l={...s,fontFamily:a(s.fontFamily)},d=pn(e,i),u=o.x*n.width,h=o.y*n.height,f=o.w*n.width,p=o.h*n.height,x=l.typesetting==="vertical",g=e.kind==="caption"||e.preset==="subtitle"?2:void 0,c=e.text??"",m=(e.opacity??1)*d.opacity,w=(l.rotate??0)+d.rotate;if(d.visible>=c.length){let b=Po(t),v=kr(l),M=JSON.stringify([c,l,o.x,o.y,o.w,o.h,n.width,n.height,g??null,b,r]),R=So.get(M);if(!R){let j=Math.ceil((f+v*2)*b),z=Math.ceil((p+v*2)*b);if(j>0&&z>0&&j<=8192&&z<=8192){let X=pi(j,z);if(X){let at=x?null:vo(t,c,l,{width:f,height:p},g),wt=at?at.padding:Math.max(8,Math.min(f,p)*.06);X.ctx.save(),X.ctx.scale(b,b),Eo(X.ctx,{overlay:e,style:l,animation:d,x:v,y:v,width:f,height:p,padding:wt,vertical:x,layout:at}),X.ctx.restore(),R={canvas:X.canvas,width:j,height:z},So.set(M,R)}}}if(R){t.save(),t.globalAlpha=m,t.globalCompositeOperation=le(e.blendMode),Tn(t,u,h,f,p,d,w),t.drawImage(R.canvas,u-v,h-v,f+v*2,p+v*2),t.restore();return}}let T=x?null:vo(t,c,l,{width:f,height:p},g),E=T?T.padding:Math.max(8,Math.min(f,p)*.06);t.save(),t.globalAlpha=m,t.globalCompositeOperation=le(e.blendMode),Tn(t,u,h,f,p,d,w),Eo(t,{overlay:e,style:l,animation:d,x:u,y:h,width:f,height:p,padding:E,vertical:x,layout:T}),t.restore()}function Ao(t,e,n,i,a,r){let o=e.shape??"rect",s=e.stroke,l=!!(e.gradient||e.fill),d=e.gradient?Ve(t,e.gradient,n,i,a,r):e.fill??"#ffffff";if(o==="rect"||o==="ellipse")o==="ellipse"?(t.beginPath(),t.ellipse(n+a/2,i+r/2,a/2,r/2,0,0,Math.PI*2),t.closePath()):qt(t,n,i,a,r,(e.radius??0)*Math.min(a,r)),(l||!s)&&(t.fillStyle=d,t.fill()),s&&(t.lineWidth=s.width,t.strokeStyle=s.color,t.stroke());else{let u=i+r/2,h=n,f=n+a,p=s?.width??Math.max(2,Math.min(a,r)*.06),x=s?.color??e.fill??"#ffffff";if(t.beginPath(),t.moveTo(h,u),t.lineTo(f,u),o==="arrow"){let g=Math.min(Math.max(6,p*4),r/2,a/2);t.moveTo(f,u),t.lineTo(f-g,u-g*.7),t.moveTo(f,u),t.lineTo(f-g,u+g*.7)}t.lineWidth=p,t.strokeStyle=x,t.stroke()}}function Mr(t,e,n,i=0){let a=e.box??{x:.1,y:.3,w:.8,h:.4},r=a.x*n.width,o=a.y*n.height,s=a.w*n.width,l=a.h*n.height,d=pn(e,i),u=(e.opacity??1)*d.opacity;if(!(u>0)||!(s>0)||!(l>0))return;let h=e.shape??"rect",f=(e.rotate??0)+d.rotate,p=Po(t),x=h==="rect"||h==="ellipse"?e.stroke?.width??0:e.stroke?.width??Math.max(2,Math.min(s,l)*.06),g=Math.ceil(2+x/2),c=JSON.stringify([h,a.x,a.y,a.w,a.h,n.width,n.height,e.fill??null,e.gradient??null,e.stroke??null,e.radius??null,p]),m=To.get(c);if(!m){let w=Math.ceil((s+g*2)*p),T=Math.ceil((l+g*2)*p);if(w>0&&T>0&&w<=8192&&T<=8192){let E=pi(w,T);E&&(E.ctx.save(),E.ctx.scale(p,p),Ao(E.ctx,e,g,g,s,l),E.ctx.restore(),m={canvas:E.canvas,width:w,height:T},To.set(c,m))}}if(m){t.save(),t.globalAlpha=Math.min(1,Math.max(0,u)),t.globalCompositeOperation=le(e.blendMode),Tn(t,r,o,s,l,d,f),t.drawImage(m.canvas,r-g,o-g,s+g*2,l+g*2),t.restore();return}t.save(),t.globalAlpha=Math.min(1,Math.max(0,u)),t.globalCompositeOperation=le(e.blendMode),Tn(t,r,o,s,l,d,f),Ao(t,e,r,o,s,l),t.restore()}function Ro(t,e,n,i,a=0){let r=Zn(e),o=r.x*n.width,s=r.y*n.height,l=r.w*n.width,d=r.h*n.height,u=pn(e,a),h=Math.min(l/i.width,d/i.height),f=i.width*h,p=i.height*h,x=e.frame,g=x?.radius?Math.min(l,d)*x.radius:0,c=Math.min(1,Math.max(0,(e.opacity??1)*u.opacity));if(!(c>0))return;let m=o+l/2,w=s+d/2,T=()=>{(u.offsetX!==0||u.offsetY!==0||u.scale!==1||u.rotate!==0)&&(t.translate(m+u.offsetX*l,w+u.offsetY*d),u.rotate!==0&&t.rotate(u.rotate*Math.PI/180),u.scale!==1&&t.scale(u.scale,u.scale),t.translate(-m,-w))};if(t.save(),t.globalAlpha=c,t.globalCompositeOperation=le(e.blendMode),T(),x&&(qt(t,o,s,l,d,g),t.fillStyle="#000000",t.fill(),qt(t,o,s,l,d,g),t.clip()),i.draw(t,o+(l-f)/2,s+(d-p)/2,f,p),t.restore(),x&&x.width>0){let E=Math.min(x.width/2,l/2,d/2);t.save(),t.globalAlpha=c,t.globalCompositeOperation=le(e.blendMode),T(),t.strokeStyle=x.color,t.lineWidth=x.width,qt(t,o+E,s+E,Math.max(1,l-E*2),Math.max(1,d-E*2),Math.max(0,g-E)),t.stroke(),t.restore()}}function vr(t,e){let n=null;for(let i of t)i.kind==="audio"||i.hidden||e<i.start||e>=i.start+i.duration||(!n||i.start>=n.start)&&(n=i);return n}function Sr(t){let e=new Map;for(let n of t){if(n.kind==="audio"||n.hidden)continue;let i=e.get(n.track)??[];i.push(n),e.set(n.track,i)}for(let n of e.values())n.sort((i,a)=>i.start-a.start);return e}var Sn=(t,e)=>Math.min(Math.max(0,e),Math.max(0,t.duration-.001));function Tr(t,e){let n=t.find(r=>e>=r.start&&e<r.start+r.duration);if(!n)return null;let i=t.find(r=>Math.abs(r.start-(n.start+n.duration))<1e-6),a=t.find(r=>Math.abs(r.start+r.duration-n.start)<1e-6);if(i?.transition){let r=i.transition.duration/2,o=n.start+n.duration;if(e>=o-r)return{kind:i.transition.kind,progress:Math.min(1,Math.max(0,(e-(o-r))/i.transition.duration)),from:{clip:n,local:Sn(n,e-n.start)},to:{clip:i,local:Sn(i,e-i.start)}}}if(n.transition&&a){let r=n.transition.duration/2;if(e<n.start+r)return{kind:n.transition.kind,progress:Math.min(1,Math.max(0,(e-(n.start-r))/n.transition.duration)),from:{clip:a,local:Sn(a,e-a.start)},to:{clip:n,local:Sn(n,e-n.start)}}}return null}var mi=t=>typeof t?.then=="function";function hi(t,e){if(typeof OffscreenCanvas<"u")try{return new OffscreenCanvas(t,e)}catch{return null}if(typeof document<"u"){let n=document.createElement("canvas");return n.width=t,n.height=e,n}return null}function gi(t,e){if(Fe&&Fe.width===t&&Fe.height===e)return Fe;let n=hi(t,e),i=hi(t,e);if(!n||!i)return null;let a=n.getContext("2d"),r=i.getContext("2d");return!a||!r?null:(Fe={width:t,height:e,layer:n,layerCtx:a,mask:i,maskCtx:r},Fe)}function Oo(t,e,n,i){t.save(),t.clearRect(0,0,n,i),t.fillStyle="#ffffff",t.filter="none";let a=!0;for(let r of e){let o=Math.min(1,Math.max(0,Number.isFinite(r.opacity)?r.opacity:1));if(o<=0)continue;let s=r.combine??(r.inverted?"subtract":"add");a&&s!=="add"&&(t.globalAlpha=1,t.globalCompositeOperation="source-over",t.fillRect(0,0,n,i)),a=!1,t.globalAlpha=o,t.globalCompositeOperation=s==="subtract"?"destination-out":s==="intersect"?"destination-in":"source-over",t.filter=r.feather>0?`blur(${r.feather}px)`:"none",bo(t,r,n,i),t.fill()}t.restore()}function Cr(t,e,n,i,a=!0){let r=gi(n,i);if(!r)return!1;if(a){let o=JSON.stringify([n,i,e]),s=Co.get(o);if(!s){let l=pi(n,i);if(!l)return!1;Oo(l.ctx,e,n,i),s={canvas:l.canvas,width:n,height:i},Co.set(o,s)}return t.save(),t.globalCompositeOperation="destination-in",t.filter="none",t.drawImage(s.canvas,0,0),t.restore(),!0}return Oo(r.maskCtx,e,n,i),t.save(),t.globalCompositeOperation="destination-in",t.filter="none",t.drawImage(r.mask,0,0),t.restore(),!0}function Er(t,e,n,i){if(e.length===0)return;let a=gi(n,i);if(!a)return;let{mask:r,maskCtx:o}=a;for(let s of e){let l=Math.max(0,Math.min(n-1,s.x*n)),d=Math.max(0,Math.min(i-1,s.y*i)),u=Math.max(1,Math.min(n-l,s.w*n)),h=Math.max(1,Math.min(i-d,s.h*i));if(o.save(),o.globalCompositeOperation="source-over",o.globalAlpha=1,o.clearRect(0,0,n,i),s.mode==="mosaic"){let f=Math.max(2,Math.min(64,s.strength)),p=Math.max(1,Math.floor(u/f)),x=Math.max(1,Math.floor(h/f));o.imageSmoothingEnabled=!0,o.drawImage(t.canvas,l,d,u,h,0,0,p,x),t.save(),t.beginPath(),t.rect(l,d,u,h),t.clip(),t.imageSmoothingEnabled=!1,t.drawImage(r,0,0,p,x,l,d,u,h),t.imageSmoothingEnabled=!0,t.restore()}else o.filter=`blur(${Math.max(1,Math.min(60,s.strength))}px)`,o.drawImage(t.canvas,0,0),t.save(),t.beginPath(),t.rect(l,d,u,h),t.clip(),t.filter="none",t.drawImage(r,0,0),t.restore();o.restore()}}async function Io(t){let{ctx:e,canvas:n,clips:i,overlays:a,time:r,pictureOf:o,overlayPictureOf:s,motionOf:l,fontFamilyOf:d,fontVersion:u}=t;e.save(),e.globalAlpha=1,e.filter="none",e.fillStyle="#000",e.fillRect(0,0,n.width,n.height),e.restore();let h=Sr(i),f=async(g,c,m)=>{let w=o(g,c),T=mi(w)?await w:w;if(!T)return;let E=xo(g,c),b={...g,transform:E.transform,opacity:E.opacity},v=z=>sr(z,n,b,T.width,T.height,(X,at,wt,mt)=>T.draw(z,X,at,wt,mt),m),M=(g.masks??[]).map(z=>ho(z,c)),R=(g.masks??[]).some(z=>(z.keyframes?.length??0)>0),j=g.effect?.regions??[];if(M.length===0&&j.length===0)v(e);else{let z=gi(n.width,n.height);z?(z.layerCtx.clearRect(0,0,n.width,n.height),v(z.layerCtx),Er(z.layerCtx,j,n.width,n.height),M.length===0||Cr(z.layerCtx,M,n.width,n.height,!R)?(e.save(),e.globalAlpha=1,e.filter="none",e.globalCompositeOperation="source-over",e.drawImage(z.layer,0,0),e.restore()):v(e)):v(e)}T.release?.()},p=async g=>{if(lo(g.kind)){await f(g.from.clip,g.from.local,1);let c=uo(g.kind,g.progress);e.save(),c.wipe<1&&(e.beginPath(),e.rect(0,0,n.width*c.wipe,n.height),e.clip()),c.slide>0&&e.translate(n.width*c.slide,0),c.scale!==1&&(e.translate(n.width/2,n.height/2),e.scale(c.scale,c.scale),e.translate(-n.width/2,-n.height/2)),await f(g.to.clip,g.to.local,c.opacity),e.restore()}else{let c=g.progress<.5?g.from:g.to;await f(c.clip,c.local,1);let m=1-Math.abs(g.progress*2-1);e.save(),e.globalAlpha=m,e.fillStyle=g.kind==="dip-black"?"#000000":"#ffffff",e.fillRect(0,0,n.width,n.height),e.restore()}},x=[...h.keys()].sort((g,c)=>g-c);for(let g of x){let c=h.get(g),m=Tr(c,r);if(m){await p(m);continue}let w=vr(c,r);w&&await f(w,r-w.start,1)}for(let g of Ui(a,r)){let c=r-g.start;if(mn(g)){wr(e,g,n,c,d,u===void 0?"":String(u));continue}if(g.kind==="shape"){Mr(e,g,n,c);continue}if(g.kind==="motion"){if(!l)continue;let T=l(g,(g.in??0)+c),E=mi(T)?await T:T;if(!E)continue;Ro(e,g,n,E,c),E.release?.();continue}let m=s(g,c),w=mi(m)?await m:m;w&&(Ro(e,g,n,w,c),w.release?.())}}var Ar=/\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i,xi=t=>Ar.test(t);function Fo(t){return t.tracks.flatMap((e,n)=>e.clips.map(i=>{let a=mo(t,i.id);return{path:i.src,in:i.in,duration:i.duration,start:i.start,kind:e.kind==="audio"?"audio":xi(i.src)?"image":"video",track:n,transform:i.transform,opacity:i.opacity,blendMode:i.blendMode,keyframes:i.keyframes,crop:i.crop,freeze:i.freeze,effect:i.effect,transition:i.transition,speed:i.speed,hidden:e.hidden,...a.length?{masks:a}:{}}}))}function Ho(t){return t.tracks.filter(e=>Yt(e.kind)&&!e.hidden).flatMap(e=>e.items.map(n=>e.style?{...n,style:{...e.style,...n.style}}:n))}var En="text/tlml";function yi(t){return t.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,"&")}function Rr(t,e){let n=null;for(let i=e;i<t.length;i+=1){let a=t[i];if(n)a===n&&(n=null);else if(a==='"'||a==="'")n=a;else if(a===">")return i}return-1}function Or(t){let e=[],n=[],i=0,a=1,r=o=>{for(let s of o)s===`
`&&(a+=1)};for(;i<t.length;){let o=t.indexOf("<",i);if(o<0){e.push({kind:"text",text:yi(t.slice(i)),line:a});break}if(o>i){let T=t.slice(i,o);e.push({kind:"text",text:yi(T),line:a}),r(T)}if(t.startsWith("<!--",o)){let T=t.indexOf("-->",o+4),E=T<0?t.length:T+3;r(t.slice(o,E)),i=E;continue}if(t.startsWith("<!",o)){let T=t.indexOf(">",o),E=T<0?t.length:T+1;r(t.slice(o,E)),i=E;continue}let s=Rr(t,o+1);if(s<0){n.push({severity:"error",code:"unterminated-tag",line:a,message:"A `<` never closed with `>`."});break}let l=t.slice(o+1,s);r(t.slice(o,s+1));let d=a;i=s+1;let u=/^(\/?)\s*([a-zA-Z][\w:-]*)([\s\S]*)$/.exec(l);if(!u){n.push({severity:"error",code:"bad-tag",line:d,message:`Could not read the tag <${l.slice(0,24)}>.`});continue}let h=u[1]==="/",f=u[2].toLowerCase(),p=u[3]??"",x=/\/\s*$/.test(p);x&&(p=p.replace(/\/\s*$/,""));let g={},c=/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,m;for(;m=c.exec(p);)g[m[1].toLowerCase()]=yi(m[2]??m[3]??m[4]??"");e.push({kind:"tag",tag:{name:f,attrs:g,selfClose:x,closing:h,line:d}});let w=f==="script"&&(g.type??"").toLowerCase()===En;if(!h&&!x&&(f==="script"||f==="style")&&!w){let T=new RegExp(`</${f}\\s*>`,"i"),E=t.slice(i),b=T.exec(E),v=b?i+b.index+b[0].length:t.length;r(t.slice(i,v)),i=v}}return{tokens:e,issues:n}}var Pr=new Set(["width","height","fps","fade-in","fade-out","revision","cover"]),No=["font-family","font-size","font-weight","letter-spacing","color","align","bold","italic","stroke-color","stroke-width","gradient","background-color","background-gradient","background-radius","background-stroke","background-fit","background-padding","shadow-color","shadow-blur","shadow-offset-x","shadow-offset-y","rotate","underline-color","underline-width","underline-offset","line-height","typesetting"],Ir=new Set(["kind","id","name","lang","muted","solo","volume","fade-in","fade-out","locked","hidden",...No]),Fr=new Set(["id","src","at","in","for","transition","audio-transition","blend","x","y","scale","rotate","border-radius","opacity","flip-x","volume","muted","fade-in","fade-out","speed","freeze","crop-x","crop-y","crop-w","crop-h"]),Hr=new Set(["at","easing","x","y","scale","rotate","border-radius","opacity","flip-x"]),An=["animation","animation-in","animation-out","animation-delay","animation-distance","animation-easing","animation-loop","animation-loop-period","keyframes"],bi=["id","at","for","x","y","w","h","preset","opacity","blend","volume","muted","in",...An,"frame-width","frame-color","frame-radius",...No],Wr=new Set(bi),zr=new Set(bi),Dr=new Set([...bi,"src"]),$r=new Set(["id","at","for","x","y","w","h","shape","fill","gradient","stroke","radius","rotate","opacity","blend",...An]),Nr=new Set(["id","component","version","at","for","in","x","y","w","h","opacity","blend","seed",...An]),_r=new Set(["src"]),Br=new Set(["id","at","for","name","comment","color"]),Lr=new Set(["prompt","model","params","references"]),Gr=new Set(["name","value"]),jr=new Set([]),Ur=new Set(["at","value"]),Kr=new Set(["source-track","threshold","reduction","attack","release","hold-time"]),Xr=new Set(["preset","brightness","contrast","saturation","hue","blur"]),Yr=new Set(["x","y","w","h","mode","strength"]),qr=new Set(["highpass","lowpass","bass","mid","treble","compress","threshold","ratio","attack","release","normalize","denoise"]),Vr=new Set(["id","at","name"]),Jr=new Set(["id","clip","shape","x","y","w","h","feather","expansion","combine","inverted","opacity"]),Zr=new Set(["x","y"]),Qr=new Set(["at","x","y","w","h","opacity","easing"]),Cn=new Set(["video","audio","caption","text","graphics"]),Ze="Inside <timeline>: <track>, <marker>, <mask>. Inside <track>: <clip>, <cue>, <title>, <media>, <motion>, <shape>. Inside <motion>: <param>. Inside <clip>: <take>, <clip-marker>, <generation>, <keyframe>, <automation>, <ducking>, <effect>, <audio-effect>.";function ft(t,e,n,i,a){for(let r of Object.keys(e))n.has(r)||a.push({severity:"error",code:"unknown-attribute",line:i,message:`<${t}> has no attribute "${r}".`,hint:`Allowed: ${[...n].join(", ")}.`,example:`<${t} ${[...n][0]??"id"}="\u2026">`})}function ts(t){let{tokens:e,issues:n}=Or(t),i=e.findIndex(g=>g.kind==="tag"&&!g.tag.closing&&g.tag.name==="timeline");if(i<0)return n.push({severity:"error",code:"missing-timeline",message:"No <timeline> element was found in this source.",hint:"The source is an HTML file whose <timeline>\u2026</timeline> element describes the timeline.",example:'<timeline width="1080" height="1920" fps="30">\u2026</timeline>'}),{ok:!1,issues:n};let a=e[i].tag;ft("timeline",a.attrs,Pr,a.line,n);let r={attrs:a.attrs,tracks:[],markers:[],masks:[],line:a.line},o=null,s=null,l=null,d=null,u=!1,h=null,f=null,p=()=>{f&&(f.track.items.push({type:f.type,attrs:f.attrs,text:f.text,line:f.line}),f=null)};for(i+=1;i<e.length;i+=1){let g=e[i];if(g.kind==="text"){f&&(f.text+=g.text);continue}let c=g.tag,m=c.name;if(c.closing){if(m==="timeline"){s&&n.push({severity:"error",code:"unclosed-clip",line:s.line,message:"A <clip> was not closed before </timeline>."}),l&&n.push({severity:"error",code:"unclosed-motion",line:l.line,message:"A <motion> was not closed before </timeline>."});break}if(f){if(m===f.type){p();continue}n.push({severity:"error",code:"unexpected-tag",line:c.line,message:`<${f.type}> only holds text \u2014 found </${m}> inside it.`}),p();continue}if(m==="track"){s&&(n.push({severity:"error",code:"unclosed-clip",line:s.line,message:"A <clip> was not closed before </track>."}),s=null,u=!1,h=null),l&&(n.push({severity:"error",code:"unclosed-motion",line:l.line,message:"A <motion> was not closed before </track>."}),l=null),o=null;continue}if(m==="motion"){l?l=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </motion> has no matching <motion>."});continue}if(m==="param"){l||n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </param> has no matching <param>."});continue}if(m==="clip"){s?(s=null,u=!1,h=null):n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </clip> has no matching <clip>."});continue}if(m==="mask"){d?d=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </mask> has no matching <mask>."});continue}if(m==="automation"){s&&u?u=!1:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </automation> has no matching <automation>."});continue}if(m==="effect"){s&&h?h=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </effect> has no matching <effect>."});continue}if(m==="cue"||m==="title"){n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:`A </${m}> has no matching <${m}>.`});continue}if(m==="media"||m==="shape"||m==="keyframe"||m==="region"||m==="gain"||m==="point"||m==="mask-keyframe"||m==="ducking"||m==="audio-effect"||m==="marker"||m==="take"||m==="clip-marker"||m==="generation")continue;n.push({severity:"error",code:"unknown-element",line:c.line,message:`Unexpected </${m}>.`,hint:Ze});continue}if(f&&(n.push({severity:"error",code:"unexpected-tag",line:c.line,message:`<${f.type}> only holds text \u2014 found <${m}> inside it.`}),p()),l){if(m==="param"){ft("param",c.attrs,Gr,c.line,n),c.attrs.name||n.push({severity:"error",code:"param-name-required",line:c.line,message:'<param> needs name="\u2026".',example:'<param name="headline" value="\u84DD\u8776"/>'}),c.attrs.value===void 0&&n.push({severity:"error",code:"param-value-required",line:c.line,message:'<param> needs value="\u2026".',example:'<param name="headline" value="\u84DD\u8776"/>'}),l.params.push({name:c.attrs.name,value:c.attrs.value??"",line:c.line});continue}n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${m}> cannot sit inside <motion> \u2014 only <param> children are allowed.`,hint:Ze});continue}if(m==="track"){if(o){n.push({severity:"error",code:"nested-track",line:c.line,message:"A <track> cannot contain another <track>."});continue}ft("track",c.attrs,Ir,c.line,n),c.attrs.kind?Cn.has(c.attrs.kind)||n.push({severity:"error",code:"unknown-track-kind",line:c.line,message:`Unknown track kind "${c.attrs.kind}".`,hint:`Use one of: ${[...Cn].join(", ")}.`}):n.push({severity:"error",code:"track-kind-required",line:c.line,message:'<track> needs kind="\u2026".',example:'<track kind="video">\u2026</track>',hint:`One of: ${[...Cn].join(", ")}.`}),o={kind:c.attrs.kind??"video",attrs:c.attrs,items:[],line:c.line},r.tracks.push(o);continue}if(m==="marker"||m==="mask"){if(o||s||d){n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${m}> belongs directly under <timeline>.`,hint:Ze});continue}if(m==="marker"){ft("marker",c.attrs,Vr,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"marker-at-required",line:c.line,message:'<marker> needs at="\u2026" (its time on the timeline).',example:'<marker at="1.5s" name="chorus"/>'}),r.markers.push({attrs:c.attrs,line:c.line});continue}ft("mask",c.attrs,Jr,c.line,n),c.attrs.clip||n.push({severity:"error",code:"mask-clip-required",line:c.line,message:'<mask> needs clip="\u2026" (the clip it masks).',example:'<mask clip="clip-id" shape="rectangle" x="0.2" y="0.2" w="0.6" h="0.6"/>'});let w={attrs:c.attrs,points:[],keyframes:[],line:c.line};r.masks.push(w),c.selfClose||(d=w);continue}if(m==="motion"){if(!o){n.push({severity:"error",code:"element-outside-track",line:c.line,message:"<motion> belongs inside a <track>."});continue}o.kind!=="graphics"&&n.push({severity:"error",code:"motion-on-wrong-track",line:c.line,message:"<motion> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),ft("motion",c.attrs,Nr,c.line,n),c.attrs.component||n.push({severity:"error",code:"motion-component-required",line:c.line,message:'<motion> needs component="\u2026" (the template id).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'}),c.attrs.for||n.push({severity:"error",code:"item-duration-required",line:c.line,message:'<motion> needs for="\u2026" (how long it stays on screen).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'}),c.attrs.at||n.push({severity:"error",code:"item-start-required",line:c.line,message:'<motion> needs at="\u2026" (when it appears).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});let w={type:"motion",attrs:c.attrs,params:[],line:c.line};o.items.push(w),c.selfClose||(l=w);continue}if(m==="param"){n.push({severity:"error",code:"param-outside-motion",line:c.line,message:"<param> belongs inside <motion>\u2026</motion>.",example:'<motion component="blue-butterfly"><param name="headline" value="\u84DD\u8776"/></motion>'});continue}if(m==="clip"||m==="cue"||m==="title"||m==="media"||m==="shape"){if(!o){n.push({severity:"error",code:"element-outside-track",line:c.line,message:`<${m}> belongs inside a <track>.`});continue}if(m==="clip"){if(s){n.push({severity:"error",code:"nested-clip",line:c.line,message:"A <clip> cannot contain another <clip>.",hint:"Put each clip on the track, one after another."});continue}ft("clip",c.attrs,Fr,c.line,n),c.attrs.src||n.push({severity:"error",code:"clip-src-required",line:c.line,message:'<clip> needs a src="\u2026" file.',example:'<clip src="assets/a.mp4" at="0s" for="4s"/>'}),c.attrs.for||n.push({severity:"error",code:"clip-duration-required",line:c.line,message:'<clip> needs for="\u2026" (how many seconds it occupies).',example:'<clip src="assets/a.mp4" at="0s" for="4s"/>',hint:"Time units: 4s (seconds) or 120f (frames at the timeline fps)."}),(o.kind==="caption"||o.kind==="text"||o.kind==="graphics")&&n.push({severity:"error",code:"clip-on-item-track",line:c.line,message:`<clip> cannot sit on a ${o.kind} track.`,hint:"Clips belong on video or audio tracks."});let E={type:"clip",attrs:c.attrs,takes:[],markers:[],keyframes:[],automation:[],line:c.line};o.items.push(E),c.selfClose||(s=E);continue}let w=m==="cue"?Wr:m==="title"?zr:m==="shape"?$r:Dr;if(ft(m,c.attrs,w,c.line,n),m==="cue"&&o.kind!=="caption"&&n.push({severity:"error",code:"cue-on-wrong-track",line:c.line,message:"<cue> belongs on a caption track.",hint:'<track kind="caption">\u2026</track>'}),m==="title"&&o.kind!=="text"&&n.push({severity:"error",code:"title-on-wrong-track",line:c.line,message:"<title> belongs on a text track.",hint:'<track kind="text">\u2026</track>'}),m==="media"&&o.kind!=="graphics"&&n.push({severity:"error",code:"media-on-wrong-track",line:c.line,message:"<media> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),m==="shape"&&o.kind!=="graphics"&&n.push({severity:"error",code:"shape-on-wrong-track",line:c.line,message:"<shape> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),c.attrs.for||n.push({severity:"error",code:"item-duration-required",line:c.line,message:`<${m}> needs for="\u2026" (how long it stays on screen).`,example:`<${m} at="0s" for="2s">\u2026</${m}>`}),c.attrs.at||n.push({severity:"error",code:"item-start-required",line:c.line,message:`<${m}> needs at="\u2026" (when it appears).`,example:`<${m} at="0s" for="2s">\u2026</${m}>`}),m==="media"){c.attrs.src||n.push({severity:"error",code:"overlay-src-required",line:c.line,message:'<media> needs a src="\u2026" file.',example:'<media src="assets/pip.mp4" at="0s" for="3s" x="0.7" y="0.05" w="0.25" h="0.25"/>'}),o.items.push({type:"media",attrs:c.attrs,text:"",line:c.line});continue}if(m==="shape"){c.attrs.shape!==void 0&&!["rect","ellipse","line","arrow"].includes(c.attrs.shape)&&n.push({severity:"error",code:"bad-shape",line:c.line,message:`shape="${c.attrs.shape}" must be rect, ellipse, line or arrow.`}),o.items.push({type:"shape",attrs:c.attrs,text:"",line:c.line});continue}let T=m==="cue"?"cue":"title";c.selfClose?o.items.push({type:T,attrs:c.attrs,text:"",line:c.line}):f={type:T,attrs:c.attrs,line:c.line,text:"",track:o};continue}if(m==="take"){if(!s||h||u){n.push({severity:"error",code:"take-outside-clip",line:c.line,message:"<take> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><take src="assets/b.mp4"/></clip>'});continue}ft("take",c.attrs,_r,c.line,n),c.attrs.src||n.push({severity:"error",code:"take-src-required",line:c.line,message:'<take> needs src="\u2026" file.',example:'<take src="assets/b.mp4"/>'}),s.takes.push({attrs:c.attrs,line:c.line});continue}if(m==="clip-marker"){if(!s||h||u){n.push({severity:"error",code:"clip-marker-outside-clip",line:c.line,message:"<clip-marker> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><clip-marker at="1.5s" name="\u56DE\u5934" color="red"/></clip>'});continue}ft("clip-marker",c.attrs,Br,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"clip-marker-at-required",line:c.line,message:'<clip-marker> needs at="\u2026" (its time in the source).',example:'<clip-marker at="1.5s" name="\u56DE\u5934"/>'}),c.attrs.color!==void 0&&!kn(c.attrs.color)&&n.push({severity:"error",code:"bad-clip-marker-color",line:c.line,message:`color="${c.attrs.color}" must be one of: ${ai.join(", ")}.`,example:'color="red"'}),s.markers.push({attrs:c.attrs,line:c.line});continue}if(m==="generation"){if(!s||h||u){n.push({severity:"error",code:"generation-outside-clip",line:c.line,message:"<generation> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><generation model="seedream-4.0" prompt="\u4E00\u53EA\u732B"/></clip>'});continue}ft("generation",c.attrs,Lr,c.line,n),s.generation={attrs:c.attrs,line:c.line};continue}if(m==="keyframe"){if(!s){n.push({severity:"error",code:"keyframe-outside-clip",line:c.line,message:"<keyframe> belongs inside a <clip>\u2026</clip>."});continue}if(h||u){n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${m}> does not belong here.`,hint:Ze});continue}ft("keyframe",c.attrs,Hr,c.line,n),c.attrs.at||n.push({severity:"error",code:"keyframe-at-required",line:c.line,message:'<keyframe> needs at="\u2026".',example:'<keyframe at="0s" scale="1.05"/>',hint:"Clip-local seconds (0.5s, 30f) or a percentage (50%, 100%)."}),s.keyframes.push({attrs:c.attrs,line:c.line});continue}if(m==="automation"){if(!s||h){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<automation> belongs inside a <clip>\u2026</clip>.",hint:'<clip \u2026><automation><gain at="0.5s" value="0.4"/></automation></clip>'});continue}ft("automation",c.attrs,jr,c.line,n),c.selfClose||(u=!0);continue}if(m==="gain"){if(!s||!u){n.push({severity:"error",code:"gain-outside-automation",line:c.line,message:"<gain> belongs inside <automation>\u2026</automation>.",example:'<automation><gain at="0.5s" value="0.4"/></automation>'});continue}ft("gain",c.attrs,Ur,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"gain-at-required",line:c.line,message:'<gain> needs at="\u2026" (clip-local seconds).',example:'<gain at="0.5s" value="0.4"/>'}),c.attrs.value===void 0&&n.push({severity:"error",code:"gain-value-required",line:c.line,message:'<gain> needs value="\u2026" (0\u20131).',example:'<gain at="0.5s" value="0.4"/>'}),s.automation.push({attrs:c.attrs,line:c.line});continue}if(m==="ducking"){if(!s||h||u){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<ducking> belongs inside a <clip>\u2026</clip>.",hint:'<ducking source-track="dialogue-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>'});continue}ft("ducking",c.attrs,Kr,c.line,n),s.ducking={attrs:c.attrs,line:c.line};continue}if(m==="effect"){if(!s||u){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<effect> belongs inside a <clip>\u2026</clip>.",hint:'<effect brightness="0.95" contrast="1.1"/>'});continue}ft("effect",c.attrs,Xr,c.line,n);let w=s.effect??{attrs:c.attrs,regions:[],line:c.line};s.effect=w,c.selfClose||(h=w);continue}if(m==="region"){if(!s||!h){n.push({severity:"error",code:"region-outside-effect",line:c.line,message:"<region> belongs inside <effect>\u2026</effect>.",example:'<effect><region x="0.1" y="0.1" w="0.3" h="0.2" mode="blur" strength="12"/></effect>'});continue}ft("region",c.attrs,Yr,c.line,n),h.regions.push({attrs:c.attrs,line:c.line});continue}if(m==="audio-effect"){if(!s||h||u){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<audio-effect> belongs inside a <clip>\u2026</clip>.",hint:'<audio-effect highpass="120" bass="3" compress="true"/>'});continue}ft("audio-effect",c.attrs,qr,c.line,n),s.audioEffect={attrs:c.attrs,line:c.line};continue}if(m==="point"||m==="mask-keyframe"){if(!d){n.push({severity:"error",code:m==="point"?"point-outside-mask":"mask-keyframe-outside-mask",line:c.line,message:`<${m}> belongs inside <mask>\u2026</mask>.`});continue}if(m==="point"){ft("point",c.attrs,Zr,c.line,n),d.points.push({attrs:c.attrs,line:c.line});continue}ft("mask-keyframe",c.attrs,Qr,c.line,n),c.attrs.at||n.push({severity:"error",code:"mask-keyframe-at-required",line:c.line,message:'<mask-keyframe> needs at="\u2026".',example:'<mask-keyframe at="0.5s" x="0.1" y="0.1" w="0.4" h="0.4"/>'}),d.keyframes.push({attrs:c.attrs,line:c.line});continue}n.push({severity:"error",code:"unknown-element",line:c.line,message:`<${m}> is not part of the timeline source.`,hint:Ze})}return f&&p(),{ok:!n.some(g=>g.severity==="error"),issues:n,ast:r}}function Qe(t,e){let n=t.trim();if(n==="0")return 0;let i=/^(-?\d+(?:\.\d+)?)(s|f)$/.exec(n);if(!i)return null;let a=Number(i[1]);return i[2]==="s"?a:a/e}function Lt(t){let e=t.trim();return/^-?\d+(?:\.\d+)?$/.test(e)?Number(e):null}function es(t){let e=t.trim(),n=/^(-?\d+(?:\.\d+)?)%$/.exec(e);return n?Number(n[1])/100:Lt(e)}function ns(t){let e=t.trim(),n=/^(-?\d+(?:\.\d+)?)deg$/.exec(e);return n?Number(n[1]):Lt(e)}function is(t){let e=t.trim().toLowerCase();return e==="true"||e===""||e==="1"?!0:e==="false"||e==="0"?!1:null}var Wo=new Set(Object.keys(ri)),zo=new Set(Object.keys(si)),Do=new Set(Object.keys(xn)),$o=new Set(Object.keys(Jn));function _o(t,e){let n=ts(t),i=[...n.issues];if(!n.ast)return{ok:!1,issues:i};let a=n.ast,r=i.filter(y=>y.severity==="error").length,o=y=>{y.severity==="error"&&(r+=1),i.push(y)},s=new Set(Object.keys(Oe)),l=new Set(Object.keys(Qn)),d=(y,k)=>{if(!An.filter(V=>V!=="keyframes").some(V=>y[V]!==void 0))return;let I="fade";if(y.animation!==void 0&&y.animation!==""){if(!$o.has(y.animation)){o({severity:"error",code:"unknown-animation",line:k,message:`Unknown animation "${y.animation}".`,hint:`Use one of: ${[...$o].join(", ")}.`,example:'animation="fade"'});return}I=y.animation}let G={preset:I},q=V=>{let J=E(y,V,k);if(J!==void 0){if(J<0){o({severity:"error",code:"out-of-range",line:k,message:`${V} cannot be negative.`});return}if(V==="animation-loop-period"&&(J<=0||J>60)){o({severity:"error",code:"out-of-range",line:k,message:"animation-loop-period must be between 0 and 60 seconds."});return}return J}},D=q("animation-in"),Z=q("animation-out"),it=q("animation-delay"),lt=q("animation-loop-period");if(D!==void 0&&(G.inDuration=D),Z!==void 0&&(G.outDuration=Z),it!==void 0&&it>0&&(G.delay=it),lt!==void 0&&(G.loopPeriod=lt),y["animation-distance"]!==void 0){let V=Lt(y["animation-distance"]);V===null||V<0||V>1?o({severity:"error",code:"out-of-range",line:k,message:"animation-distance must be a number between 0 and 1.",example:'animation-distance="0.25"'}):G.distance=V}return y["animation-easing"]!==void 0&&(s.has(y["animation-easing"])?G.easing=y["animation-easing"]:o({severity:"error",code:"bad-animation-easing",line:k,message:`Unknown animation easing "${y["animation-easing"]}".`,hint:`Use one of: ${[...s].join(", ")}.`})),y["animation-loop"]!==void 0&&(l.has(y["animation-loop"])?G.loop=y["animation-loop"]:o({severity:"error",code:"bad-animation-loop",line:k,message:`Unknown animation loop "${y["animation-loop"]}".`,hint:`Use one of: ${[...l].join(", ")}.`})),G},u=(y,k)=>{let S=y.keyframes;if(S===void 0||S.trim()==="")return;let I;try{I=JSON.parse(S)}catch(D){o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes is not valid JSON: ${D instanceof Error?D.message:String(D)}.`,example:'keyframes="[{"at":0,"scale":0.8},{"at":0.4,"scale":1,"easing":"back"}]"'});return}if(!Array.isArray(I)){o({severity:"error",code:"bad-overlay-keyframes",line:k,message:"keyframes must be a JSON array of objects."});return}if(I.length>200){o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`Too many keyframes (${I.length} > 200).`});return}let G=[],q=new Set(["at","x","y","scale","rotate","opacity","easing"]);for(let D=0;D<I.length;D++){let Z=I[D];if(!Z||typeof Z!="object"||Array.isArray(Z)){o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}] must be an object.`});continue}let it=Z;for(let Y of Object.keys(it))q.has(Y)||o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}] has unknown field "${Y}".`});let lt=it.at;if(typeof lt!="number"||!Number.isFinite(lt)||lt<0){o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}].at must be a number >= 0 (local seconds).`});continue}let V={at:lt},J=Y=>{let O=it[Y];if(O!==void 0){if(typeof O!="number"||!Number.isFinite(O)){o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}].${Y} must be a finite number.`});return}return O}},Q=J("x"),ut=J("y"),bt=J("rotate");if(Q!==void 0&&(V.x=Q),ut!==void 0&&(V.y=ut),bt!==void 0&&(V.rotate=Math.min(3600,Math.max(-3600,bt))),it.scale!==void 0){let Y=it.scale;typeof Y!="number"||!Number.isFinite(Y)||Y<0||Y>20?o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}].scale must be between 0 and 20.`}):V.scale=Y}if(it.opacity!==void 0){let Y=it.opacity;typeof Y!="number"||!Number.isFinite(Y)||Y<0||Y>1?o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}].opacity must be between 0 and 1.`}):V.opacity=Y}it.easing!==void 0&&(typeof it.easing!="string"||!s.has(it.easing)?o({severity:"error",code:"bad-overlay-keyframes",line:k,message:`keyframes[${D}].easing must be one of: ${[...s].join(", ")}.`}):V.easing=it.easing),G.push(V)}return G.sort((D,Z)=>D.at-Z.at),G.length>0?G:void 0},h=a.attrs,f={...Ie},p=0;if(h.revision!==void 0){let y=Lt(h.revision);y===null||y<0||!Number.isInteger(y)?o({severity:"error",code:"bad-revision",line:a.line,message:`revision must be a non-negative integer (got "${h.revision}").`}):p=y}if(h.width!==void 0){let y=Lt(h.width);y===null||y<=0?o({severity:"error",code:"bad-width",line:a.line,message:`width must be a positive number (got "${h.width}").`,example:'width="1080"'}):f.width=y}if(h.height!==void 0){let y=Lt(h.height);y===null||y<=0?o({severity:"error",code:"bad-height",line:a.line,message:`height must be a positive number (got "${h.height}").`,example:'height="1920"'}):f.height=y}if(h.fps!==void 0){let y=Lt(h.fps);y===null||y<wn||y>Mn?o({severity:"error",code:"bad-fps",line:a.line,message:`fps must be ${wn}\u2013${Mn} (got "${h.fps}").`,example:'fps="30"'}):f.frameRate=y}let x={fadeIn:0,fadeOut:0};for(let[y,k]of[["fade-in","fadeIn"],["fade-out","fadeOut"]]){let S=h[y];if(S===void 0)continue;let I=Qe(S,f.frameRate);I===null||I<0?o({severity:"error",code:"bad-master-fade",line:a.line,message:`${y}="${S}" is not a non-negative time.`,example:`${y}="0.8s"`}):x[k]=I}(x.fadeIn>0||x.fadeOut>0)&&(f.masterFade=x);let g=e.resolveSrc??(y=>y),c=(h.cover??"").trim(),m=c?g(c):void 0,w=(y,k)=>{if(y.blend!==void 0){if(ye(y.blend))return y.blend==="normal"?void 0:y.blend;o({severity:"error",code:"unknown-blend-mode",line:k,message:`Unknown blend mode "${y.blend}".`,hint:`Use one of: ${Object.keys(fn).join(", ")}.`,example:'blend="screen"'})}},T=(y,k,S)=>{let I=Qe(y,f.frameRate);return I===null&&o({severity:"error",code:"bad-time",line:k,message:`${S}="${y}" is not a time.`,hint:"Write seconds as 4s (or 1.5s) and frames as 120f.",example:`${S}="2s"`}),I},E=(y,k,S)=>{let I=y[k];if(I!==void 0)return T(I,S,k)??void 0},b=(y,k,S,I,G,q)=>{let D=y[k];if(D===void 0)return;let Z=Lt(D);if(Z===null){o({severity:"error",code:"bad-number",line:S,message:`${k}="${D}" is not a number.`,...q?{example:q}:{}});return}if(I!==void 0&&Z<I){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${D}" must be at least ${I}.`});return}if(G!==void 0&&Z>G){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${D}" must be at most ${G}.`});return}return Z},v=(y,k,S,I,G,q)=>{let D=y[k];if(D===void 0)return;let Z=es(D);if(Z===null){o({severity:"error",code:"bad-number",line:S,message:`${k}="${D}" is not a number.`,...q?{example:q}:{}});return}if(I!==void 0&&Z<I){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${D}" must be at least ${I}.`});return}if(G!==void 0&&Z>G){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${D}" must be at most ${G}.`});return}return Z},M=(y,k,S,I,G)=>{let q=y[k];if(q===void 0)return;let D=ns(q);if(D===null){o({severity:"error",code:"bad-number",line:S,message:`${k}="${q}" is not an angle.`,example:`${k}="15deg"`});return}if(I!==void 0&&D<I){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${q}" must be at least ${I}.`});return}if(G!==void 0&&D>G){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${q}" must be at most ${G}.`});return}return D},R=(y,k,S)=>{let I=y[k];if(I===void 0)return;let G=is(I);if(G===null){o({severity:"error",code:"bad-boolean",line:S,message:`${k}="${I}" must be true or false.`,example:`${k}="true"`});return}return G},j=(y,k,S,I=1e-4,G)=>{let q=y[k];if(q===void 0)return;let D=Lt(q);if(D===null){o({severity:"error",code:"bad-number",line:S,message:`${k}="${q}" is not a number.`,example:`${k}="48"`});return}if(D<I){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${q}" must be greater than ${I}.`});return}if(G!==void 0&&D>G){o({severity:"error",code:"out-of-range",line:S,message:`${k}="${q}" must be at most ${G}.`});return}return D},z=(y,k)=>{let S={};if(y["font-family"]!==void 0){let H=y["font-family"],ct=se(H);ct?S.fontFamily=ct:Wi(H)?S.fontFamily=H:o({severity:"error",code:"bad-font-family",line:k,message:xe(H),example:'font-family="noto-sans-sc"'})}let I=j(y,"font-size",k);I!==void 0&&(S.fontSize=I);let G=b(y,"font-weight",k,100,900);G!==void 0&&(S.fontWeight=Math.round(G/100)*100);let q=b(y,"letter-spacing",k,-50,200);q!==void 0&&(S.letterSpacing=q),y.color!==void 0&&(S.color=y.color),y.align!==void 0&&(y.align==="left"||y.align==="center"||y.align==="right"?S.align=y.align:o({severity:"error",code:"bad-align",line:k,message:`align="${y.align}" must be left, center or right.`}));let D=R(y,"bold",k);D!==void 0&&(S.bold=D);let Z=R(y,"italic",k);Z!==void 0&&(S.italic=Z),y["stroke-color"]!==void 0&&(S.strokeColor=y["stroke-color"]);let it=b(y,"stroke-width",k,0);if(it!==void 0&&(S.strokeWidth=it),y.gradient!==void 0){let H=gn(y.gradient);H?S.gradient=H:o({severity:"error",code:"bad-gradient",line:k,message:`gradient="${y.gradient}" is not a linear gradient.`,example:'gradient="linear-gradient(180deg, #ffde59, #ff7a00)"'})}if(y["background-color"]!==void 0&&(S.backgroundColor=y["background-color"]),y["background-gradient"]!==void 0){let H=gn(y["background-gradient"]);H?S.backgroundGradient=H:o({severity:"error",code:"bad-gradient",line:k,message:`background-gradient="${y["background-gradient"]}" is not a linear gradient.`,example:'background-gradient="linear-gradient(180deg, #1f2937, #111827)"'})}let lt=b(y,"background-radius",k,0,400);if(lt!==void 0&&(S.backgroundRadius=lt),y["background-stroke"]!==void 0){let H=ti(y["background-stroke"]);H?S.backgroundStroke=H:o({severity:"error",code:"bad-background-stroke",line:k,message:`background-stroke="${y["background-stroke"]}" must be "<width>px <colour>".`,example:'background-stroke="2px #ffffff"'})}y["background-fit"]!==void 0&&(y["background-fit"]==="text"||y["background-fit"]==="box"?S.backgroundFit=y["background-fit"]:o({severity:"error",code:"bad-background-fit",line:k,message:`background-fit="${y["background-fit"]}" must be text or box.`}));let V=b(y,"background-padding",k,0,200);V!==void 0&&(S.backgroundPadding=V),y["shadow-color"]!==void 0&&(S.shadowColor=y["shadow-color"]);let J=b(y,"shadow-blur",k,0);J!==void 0&&(S.shadowBlur=J);let Q=b(y,"shadow-offset-x",k,-300,300);Q!==void 0&&(S.shadowOffsetX=Q);let ut=b(y,"shadow-offset-y",k,-300,300);ut!==void 0&&(S.shadowOffsetY=ut);let bt=M(y,"rotate",k,-360,360);bt!==void 0&&(S.rotate=bt);let Y=y["underline-color"]?.trim(),O=b(y,"underline-width",k,.5,50),dt=b(y,"underline-offset",k,-50,100);(Y||O!==void 0||dt!==void 0)&&(S.underline={...Y?{color:Y}:{},...O!==void 0?{width:O}:{},...dt!==void 0?{offset:dt}:{}});let N=j(y,"line-height",k);return N!==void 0&&(S.lineHeight=N),y.typesetting!==void 0&&(y.typesetting==="vertical"||y.typesetting==="horizontal"?y.typesetting==="vertical"&&(S.typesetting="vertical"):o({severity:"error",code:"bad-typesetting",line:k,message:`typesetting="${y.typesetting}" must be horizontal or vertical.`})),Object.keys(S).length>0?S:void 0},X=new Set,at=(y,k)=>X.has(y)?(o({severity:"error",code:"duplicate-id",line:k,message:`id "${y}" is used more than once.`,hint:"Clip, item, track and mask ids must be unique in one timeline."}),!1):(X.add(y),!0),wt=0,mt=0,ht=[],pt=new Set,Tt=new Map;for(let y of a.tracks){let k=y.kind;if(!Cn.has(k))continue;let S=y.attrs,I=y.line,G;if(S.id!==void 0&&S.id!=="")pt.has(S.id)&&o({severity:"error",code:"duplicate-id",line:I,message:`track id "${S.id}" is used more than once.`}),pt.add(S.id),G=S.id;else{let O=(Tt.get(k)??0)+1,dt=`${k}-${O}`;for(;pt.has(dt);)O+=1,dt=`${k}-${O}`;pt.add(dt),G=dt}Tt.set(k,(Tt.get(k)??0)+1);let q=R(S,"muted",I),D=R(S,"solo",I),Z=R(S,"locked",I),it=R(S,"hidden",I),lt=b(S,"volume",I,0,1),V=E(S,"fade-in",I),J=E(S,"fade-out",I);V!==void 0&&V<0&&o({severity:"error",code:"out-of-range",line:I,message:"track fade-in cannot be negative."}),J!==void 0&&J<0&&o({severity:"error",code:"out-of-range",line:I,message:"track fade-out cannot be negative."}),Yt(k)&&(S.volume!==void 0||S["fade-in"]!==void 0||S["fade-out"]!==void 0)&&o({severity:"error",code:"track-not-sound",line:I,message:`<track kind="${k}"> cannot carry volume, fade-in or fade-out; those belong to sound tracks.`,hint:"Set them on a video or audio track (or on the clip itself)."});let Q=z(S,I),ut=[],bt=[],Y=0;for(let O of y.items){let dt=r;if(O.type==="motion"){let P=O.attrs,B=O.line;if(P.at===void 0||P.for===void 0)continue;let ne=T(P.at,B,"at"),$t=T(P.for,B,"for");if(ne===null||$t===null)continue;if($t<=0||ne<0){o({severity:"error",code:"item-time",line:B,message:"<motion> needs a non-negative start and a positive duration.",example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});continue}let Nt=P.id;if(Nt!==void 0&&Nt!==""&&!at(Nt,B))continue;let ie;if(Nt!==void 0&&Nt!=="")ie=Nt;else{do mt+=1,ie=`ov-${mt}`;while(X.has(ie));X.add(ie)}let Dt=P.component?.trim();if(!Dt)continue;let Ut=e.motionComponents,oe=Ut?.[Dt];if(Ut&&!oe){o({severity:"error",code:"unknown-motion-component",line:B,message:`Unknown motion component "${Dt}".`,hint:`Available: ${Object.keys(Ut).sort().join(", ")||"(none)"}.`,example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});continue}let Se;if(P.version!==void 0){let rt=Lt(P.version);rt===null||!Number.isInteger(rt)||rt<=0?o({severity:"error",code:"bad-motion-version",line:B,message:`version="${P.version}" must be a positive integer.`,example:'version="1"'}):Se=rt}let Te;if(P.seed!==void 0){let rt=Lt(P.seed);rt===null?o({severity:"error",code:"bad-motion-seed",line:B,message:`seed="${P.seed}" must be a number.`,example:'seed="42"'}):Te=rt}let ae;if(["x","y","w","h"].some(rt=>P[rt]!==void 0)){let rt=v(P,"x",B,0,1,'x="10%"'),Ot=v(P,"y",B,0,1,'y="10%"'),fe=v(P,"w",B,.01,1,'w="80%"'),me=v(P,"h",B,.01,1,'h="60%"');ae={x:rt??0,y:Ot??0,w:fe??1,h:me??1}}!ae&&oe?.defaultBox&&(ae={...oe.defaultBox});let ze=b(P,"opacity",B,0,1),De=w(P,B),ue=E(P,"in",B);ue!==void 0&&ue<0&&o({severity:"error",code:"out-of-range",line:B,message:"in cannot be negative."});let $e=d(P,B),Ne=u(P,B),Ce=oe?new Map(Yn(oe).map(rt=>[rt.key,rt])):null,Kt={},Zt=!1;for(let rt of O.params){let Ot=rt.name?.trim();if(!Ot)continue;if(Object.prototype.hasOwnProperty.call(Kt,Ot)){o({severity:"error",code:"duplicate-motion-param",line:rt.line,message:`Parameter "${Ot}" appears more than once.`,hint:"Each <param> name may be set once."}),Zt=!0;continue}let fe=Ce?.get(Ot);if(Ce&&!fe){o({severity:"error",code:"unknown-motion-param",line:rt.line,message:`Component "${Dt}" has no parameter "${Ot}".`,hint:`Allowed: ${[...Ce.keys()].sort().join(", ")||"(none)"}.`}),Zt=!0;continue}if(fe){let me=qn(fe,rt.value??"");if(me.error){o({severity:"error",code:"bad-motion-param",line:rt.line,message:`${Ot}: ${me.error}.`,example:`<param name="${Ot}" value="\u2026"/>`}),Zt=!0;continue}Kt[Ot]=me.value??""}else Kt[Ot]=rt.value??""}if(r>dt||Zt)continue;bt.push({id:ie,kind:"motion",componentId:Dt,...Se!==void 0?{componentVersion:Se}:{},...Object.keys(Kt).length>0?{params:Kt}:{},...Te!==void 0?{seed:Te}:{},start:ne,duration:$t,...ue!==void 0?{in:ue}:{},...ae?{box:ae}:{},...ze!==void 0?{opacity:ze}:{},...De?{blendMode:De}:{},...$e?{animation:$e}:{},...Ne?{keyframes:Ne}:{}});continue}if(O.type==="clip"){let P=O.attrs,B=O.line,ne=P.src;if(!ne)continue;let $t=P.for!==void 0?T(P.for,B,"for"):null;if($t===null)continue;if($t<=0){o({severity:"error",code:"clip-duration",line:B,message:`for="${P.for}" must be greater than 0.`});continue}let Nt=P.at!==void 0?T(P.at,B,"at"):null;if(P.at!==void 0&&Nt===null)continue;if(Nt!==null&&Nt<0){o({severity:"error",code:"clip-start",line:B,message:`at="${P.at}" cannot be negative.`});continue}let ie=P.in!==void 0?T(P.in,B,"in"):0;if(ie===null)continue;let Dt=P.id;if(Dt!==void 0&&Dt!==""&&!at(Dt,B))continue;let Ut;if(Dt!==void 0&&Dt!=="")Ut=Dt;else{do wt+=1,Ut=`clip-${wt}`;while(X.has(Ut));X.add(Ut)}let oe=v(P,"x",B,-1,1),Se=v(P,"y",B,-1,1),Te=b(P,"scale",B,.05,4),ae=M(P,"rotate",B,-360,360),ze=v(P,"border-radius",B,0,.5),De=b(P,"opacity",B,0,1),ue=w(P,B),$e=R(P,"flip-x",B),Ne=b(P,"volume",B,0,1),Ce=R(P,"muted",B),Kt=E(P,"fade-in",B),Zt=E(P,"fade-out",B);Kt!==void 0&&Kt<0&&o({severity:"error",code:"out-of-range",line:B,message:"fade-in cannot be negative."}),Zt!==void 0&&Zt<0&&o({severity:"error",code:"out-of-range",line:B,message:"fade-out cannot be negative."});let rt=b(P,"speed",B,.1,100),Ot=R(P,"freeze",B),fe=v(P,"crop-x",B,0,1),me=v(P,"crop-y",B,0,1),aa=v(P,"crop-w",B,.02,1),ra=v(P,"crop-h",B,.02,1),sa=["crop-x","crop-y","crop-w","crop-h"].some(F=>P[F]!==void 0),$n;if(P.transition!==void 0){let F=P.transition.trim().split(/\s+/),A=F[0];if(!Wo.has(A))o({severity:"error",code:"unknown-transition",line:B,message:`Unknown transition "${F[0]}".`,hint:`Use one of: ${[...Wo].join(", ")}.`,example:'transition="crossfade 0.4s"'});else{let $=.5;if(F[1]!==void 0){let tt=Qe(F[1],f.frameRate);tt===null||tt<=0?o({severity:"error",code:"bad-transition-duration",line:B,message:`transition duration "${F[1]}" is not a positive time.`,example:'transition="crossfade 0.4s"'}):$=tt}$n={kind:A,duration:$}}}let Nn;if(P["audio-transition"]!==void 0){let F=P["audio-transition"].trim().split(/\s+/),A=F[0];if(!zo.has(A))o({severity:"error",code:"unknown-audio-transition",line:B,message:`Unknown audio transition "${F[0]}".`,hint:`Use one of: ${[...zo].join(", ")}.`,example:'audio-transition="crossfade 0.5s"'});else{let $=.5;if(F[1]!==void 0){let tt=Qe(F[1],f.frameRate);tt===null||tt<=0?o({severity:"error",code:"bad-audio-transition-duration",line:B,message:`audio-transition duration "${F[1]}" is not a positive time.`,example:'audio-transition="crossfade 0.5s"'}):$=tt}Nn={kind:A,duration:$}}}let _n=[];for(let F of O.takes){let A=(F.attrs.src??"").trim();A&&_n.push(g(A))}let sn=[];for(let F of O.markers){let A=F.attrs,$=F.line;if(A.at===void 0)continue;let tt=T(A.at,$,"at");if(tt===null)continue;if(tt<0){o({severity:"error",code:"out-of-range",line:$,message:"<clip-marker> at cannot be negative."});continue}let ot=A.for!==void 0?T(A.for,$,"for"):void 0;if(ot===null)continue;if(ot!==void 0&&ot<=0){o({severity:"error",code:"out-of-range",line:$,message:"<clip-marker> for must be greater than 0."});continue}if(A.color!==void 0&&!kn(A.color))continue;let xt=A.name?.trim()||void 0,st=A.comment?.trim()||void 0,kt=A.id?.trim();kt&&!at(kt,$)||sn.push({id:kt||`cm-${Ut}-${sn.length+1}`,time:tt,...ot!==void 0?{duration:ot}:{},...xt?{name:xt}:{},...st?{comment:st}:{},...A.color!==void 0?{color:A.color}:{}})}let cn;if(O.generation){let F=O.generation.attrs,A=O.generation.line,$=F.prompt?.trim()||void 0,tt=F.model?.trim()||void 0,ot;if(F.params!==void 0)try{let st=JSON.parse(F.params);st&&typeof st=="object"&&!Array.isArray(st)?ot=st:o({severity:"error",code:"bad-generation-params",line:A,message:"generation params must be a JSON object.",example:`params='{"seed":42}'`})}catch{o({severity:"error",code:"bad-generation-params",line:A,message:"generation params is not valid JSON.",example:`params='{"seed":42}'`})}let xt;if(F.references!==void 0)try{let st=JSON.parse(F.references);Array.isArray(st)&&st.every(kt=>typeof kt=="string")?xt=st.map(kt=>g(kt.trim())).filter(Boolean):o({severity:"error",code:"bad-generation-references",line:A,message:"generation references must be a JSON string array.",example:`references='["assets/ref.png"]'`})}catch{o({severity:"error",code:"bad-generation-references",line:A,message:"generation references is not valid JSON.",example:`references='["assets/ref.png"]'`})}cn={...$?{prompt:$}:{},...tt?{model:tt}:{},...ot?{params:ot}:{},...xt&&xt.length>0?{references:xt}:{}}}let Bn=[];for(let F of O.keyframes){let A=F.attrs,$=F.line;if(A.at===void 0)continue;let tt=r,ot,xt=/^(-?\d+(?:\.\d+)?)%$/.exec(A.at.trim());if(xt?ot=Number(xt[1])/100*$t:ot=Qe(A.at,f.frameRate),ot===null){o({severity:"error",code:"bad-time",line:$,message:`keyframe at="${A.at}" is not a time or percentage.`,hint:"Use 0s, 0.5s, 30f or 100%.",example:'<keyframe at="100%" scale="1"/>'});continue}let st;A.easing!==void 0&&(Ke(A.easing)?st=A.easing:o({severity:"error",code:"unknown-easing",line:$,message:`Unknown easing "${A.easing}".`,hint:"Use linear, ease-in, ease-out or ease-in-out.",example:'easing="ease-out"'}));let kt=v(A,"x",$,-1,1),re=v(A,"y",$,-1,1),he=b(A,"scale",$,.05,4),vt=M(A,"rotate",$,-360,360),_t=v(A,"border-radius",$,0,.5),pe=b(A,"opacity",$,0,1),Ee=R(A,"flip-x",$);if(r>tt)continue;let Ae={x:kt??0,y:re??0,scale:he??1,rotation:vt??0,radius:_t??0,...Ee===!0?{flipX:!0}:{}};Bn.push({time:ot,transform:Ae,...pe!==void 0?{opacity:pe}:{},...st!==void 0?{easing:st}:{}})}let Ln=[];for(let F of O.automation){let A=F.attrs,$=F.line;if(A.at===void 0||A.value===void 0)continue;let tt=T(A.at,$,"at");if(tt===null)continue;if(tt<0){o({severity:"error",code:"out-of-range",line:$,message:"<gain> at cannot be negative."});continue}let ot=b(A,"value",$,0,1);ot!==void 0&&Ln.push({time:tt,value:ot})}let Gn;if(O.ducking){let F=O.ducking.attrs,A=O.ducking.line,$=(F["source-track"]??"").trim();if(!$)o({severity:"error",code:"ducking-source-required",line:A,message:'<ducking> needs source-track="\u2026" (the track whose sound triggers the duck).',example:'<ducking source-track="video-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>'});else{let tt=b(F,"threshold",A,-60,0),ot=b(F,"reduction",A,0,1),xt=b(F,"attack",A,.01),st=b(F,"release",A,.01),kt=b(F,"hold-time",A,0);Gn={sourceTrackId:$,threshold:tt??-30,reduction:ot??.6,attack:xt??.1,release:st??.3,holdTime:kt??.2}}}let jn;if(O.effect){let F=O.effect.attrs,A=O.effect.line,$={};F.preset!==void 0&&(Do.has(F.preset)?$.preset=F.preset:o({severity:"error",code:"unknown-effect-preset",line:A,message:`Unknown effect preset "${F.preset}".`,hint:`Use one of: ${[...Do].join(", ")}.`,example:'preset="cinema"'}));let tt=b(F,"brightness",A,0,2);tt!==void 0&&($.brightness=tt);let ot=b(F,"contrast",A,0,2);ot!==void 0&&($.contrast=ot);let xt=b(F,"saturation",A,0,2);xt!==void 0&&($.saturation=xt);let st=b(F,"hue",A,-180,180);st!==void 0&&($.hue=st);let kt=b(F,"blur",A,0,20);if(kt!==void 0&&($.blur=kt),O.effect.regions.length>0){let re=[];for(let he of O.effect.regions){let vt=he.attrs,_t=he.line,pe=r,Ee=v(vt,"x",_t,0,1),Ae=v(vt,"y",_t,0,1),ca=v(vt,"w",_t,.01,1),la=v(vt,"h",_t,.01,1),Kn="blur";vt.mode!==void 0&&(vt.mode==="blur"||vt.mode==="mosaic"?Kn=vt.mode:o({severity:"error",code:"unknown-region-mode",line:_t,message:`Unknown region mode "${vt.mode}".`,hint:"Use blur or mosaic.",example:'mode="mosaic"'}));let da=b(vt,"strength",_t,1,60);r>pe||re.push({x:Ee??0,y:Ae??0,w:ca??.2,h:la??.2,mode:Kn,strength:da??(Kn==="mosaic"?16:12)})}re.length>0&&($.regions=re)}Object.keys($).length>0&&(jn=$)}let Un;if(O.audioEffect){let F=O.audioEffect.attrs,A=O.audioEffect.line,$={},tt=b(F,"highpass",A,20,500);tt!==void 0&&($.highpass=tt);let ot=b(F,"lowpass",A,500,2e4);ot!==void 0&&($.lowpass=ot);let xt=b(F,"bass",A,-12,12);xt!==void 0&&($.bass=xt);let st=b(F,"mid",A,-12,12);st!==void 0&&($.mid=st);let kt=b(F,"treble",A,-12,12);kt!==void 0&&($.treble=kt);let re=R(F,"compress",A);re!==void 0&&($.compress=re);let he=b(F,"threshold",A,-60,0);he!==void 0&&($.threshold=he);let vt=b(F,"ratio",A,1,20);vt!==void 0&&($.ratio=vt);let _t=b(F,"attack",A,0,1);_t!==void 0&&($.attack=_t);let pe=b(F,"release",A,0,2);pe!==void 0&&($.release=pe);let Ee=R(F,"normalize",A);Ee!==void 0&&($.normalize=Ee);let Ae=R(F,"denoise",A);Ae!==void 0&&($.denoise=Ae),Object.keys($).length>0&&(Un=$)}if(r>dt)continue;let Pi=oe!==void 0||Se!==void 0||Te!==void 0||ae!==void 0||ze!==void 0||$e===!0?{x:oe??0,y:Se??0,scale:Te??1,rotation:ae??0,radius:ze??0,...$e===!0?{flipX:!0}:{}}:void 0,Ii=Kt!==void 0||Zt!==void 0?{fadeIn:Kt??0,fadeOut:Zt??0}:void 0,Fi=sa?{x:fe??0,y:me??0,w:aa??1,h:ra??1}:void 0,Hi=Nt??Y;ut.push({id:Ut,src:g(ne),start:Hi,in:ie,duration:$t,..._n.length>0?{takes:_n}:{},...sn.length>0?{markers:[...sn].sort((F,A)=>F.time-A.time)}:{},...ue?{blendMode:ue}:{},...cn&&Object.keys(cn).length>0?{generation:cn}:{},...rt!==void 0?{speed:rt}:{},...Ne!==void 0?{volume:Ne}:{},...Ce!==void 0?{muted:Ce}:{},...Ii?{fade:Ii}:{},...Ln.length>0?{automation:Ln}:{},...Gn?{ducking:Gn}:{},...Pi?{transform:Pi}:{},...Fi?{crop:Fi}:{},...Ot===!0?{freeze:!0}:{},...De!==void 0?{opacity:De}:{},...jn?{effect:jn}:{},...Un?{audioEffect:Un}:{},...$n?{transition:$n}:{},...Nn?{audioTransition:Nn}:{},...Bn.length>0?{keyframes:Bn}:{}}),Y=Math.max(Y,Hi+$t);continue}let N=O.attrs,H=O.line;if(N.at===void 0||N.for===void 0)continue;let ct=T(N.at,H,"at"),jt=T(N.for,H,"for");if(ct===null||jt===null)continue;if(jt<=0||ct<0){o({severity:"error",code:"item-time",line:H,message:`<${O.type}> needs a non-negative start and a positive duration.`,example:`<${O.type} at="0s" for="2s">\u2026</${O.type}>`});continue}(O.type==="cue"||O.type==="title")&&O.text.length===0&&o({severity:"warning",code:"empty-text",line:H,message:`<${O.type}> has no text.`});let At=N.id;if(At!==void 0&&At!==""&&!at(At,H))continue;let Ht;if(At!==void 0&&At!=="")Ht=At;else{do mt+=1,Ht=`ov-${mt}`;while(X.has(Ht));X.add(Ht)}let Mt=O.type==="cue"?"caption":O.type==="media"?"media":O.type==="shape"?"shape":"text",Rt;if(["x","y","w","h"].some(P=>N[P]!==void 0)){let P=v(N,"x",H,0,1,'x="50%"'),B=v(N,"y",H,0,1,'y="50%"'),ne=v(N,"w",H,.01,1,'w="80%"'),$t=v(N,"h",H,.01,1,'h="20%"');Rt={x:P??.1,y:B??.75,w:ne??.8,h:$t??.15}}let Vt=z(N,H),Wt;N.preset!==void 0&&(Li(N.preset)?Wt=N.preset:o({severity:"error",code:"unknown-preset",line:H,message:`Unknown preset "${N.preset}".`,hint:`Use one of: ${Object.keys(Le).join(", ")}.`,example:'preset="title"'}));let zt=b(N,"opacity",H,0,1),Jt=w(N,H),He=b(N,"volume",H,0,1),rn=R(N,"muted",H),we=E(N,"in",H);we!==void 0&&we<0&&o({severity:"error",code:"out-of-range",line:H,message:"in cannot be negative."});let Me=d(N,H),ve=u(N,H),C;if(Mt==="media"&&N["frame-width"]!==void 0){let P=b(N,"frame-width",H,.5,40);if(P!==void 0){let B=b(N,"frame-radius",H,0,.5);C={width:P,color:N["frame-color"]??"#ffffff",...B!==void 0?{radius:B}:{}}}}let W="rect",U,L,nt,te,ee;if(Mt==="shape"&&((N.shape==="ellipse"||N.shape==="line"||N.shape==="arrow")&&(W=N.shape),U=N.fill?.trim()||void 0,N.gradient!==void 0&&(L=gn(N.gradient),L||o({severity:"error",code:"bad-gradient",line:H,message:`gradient="${N.gradient}" is not a linear gradient.`})),N.stroke!==void 0&&(nt=ti(N.stroke),nt||o({severity:"error",code:"bad-shape-stroke",line:H,message:`stroke="${N.stroke}" must be "<width>px <colour>".`,example:'stroke="6px #ffffff"'})),te=b(N,"radius",H,0,.5),ee=M(N,"rotate",H,-360,360)),r>dt)continue;let We=Mt==="media"&&N.src?g(N.src):void 0;Mt==="media"&&!We||(Mt==="shape"?bt.push({id:Ht,kind:"shape",shape:W,start:ct,duration:jt,...Rt?{box:Rt}:{},...U?{fill:U}:{},...L?{gradient:L}:{},...nt?{stroke:nt}:{},...te!==void 0?{radius:te}:{},...ee!==void 0?{rotate:ee}:{},...zt!==void 0?{opacity:zt}:{},...Jt?{blendMode:Jt}:{},...Me?{animation:Me}:{},...ve?{keyframes:ve}:{}}):bt.push({id:Ht,kind:Mt,...Mt==="media"?{src:We}:{text:O.text},start:ct,duration:jt,...we!==void 0?{in:we}:{},...Rt?{box:Rt}:{},...C?{frame:C}:{},...Wt?{preset:Wt}:{},...Vt?{style:Vt}:{},...zt!==void 0?{opacity:zt}:{},...Jt?{blendMode:Jt}:{},...He!==void 0?{volume:He}:{},...rn!==void 0?{muted:rn}:{},...Me?{animation:Me}:{},...ve?{keyframes:ve}:{}}))}ht.push({id:G,kind:k,clips:ut,items:bt,...S.lang!==void 0&&S.lang.trim()?{language:S.lang}:{},...Q?{style:Q}:{},...q===!0?{muted:!0}:{},...D===!0?{solo:!0}:{},...lt!==void 0&&!Yt(k)?{volume:lt}:{},...!Yt(k)&&(V||0)+(J||0)>0?{fade:{fadeIn:V??0,fadeOut:J??0}}:{},...Z===!0?{locked:!0}:{},...it===!0?{hidden:!0}:{}})}let Ct=[];for(let y of a.markers){let k=y.attrs;if(k.at===void 0)continue;let S=T(k.at,y.line,"at");if(S!==null){if(S<0){o({severity:"error",code:"marker-time",line:y.line,message:"<marker> at cannot be negative."});continue}Ct.push({...k.id?{id:k.id}:{},time:S,...k.name&&k.name.trim()?{name:k.name}:{}})}}let yt=[];for(let y of a.masks){let k=y.attrs,S=y.line,I=r,G=k.clip;if(!G)continue;let q,D=k.shape??"rectangle";if(D==="rectangle"||D==="ellipse"||D==="polygon")q=D;else{o({severity:"error",code:"unknown-mask-shape",line:S,message:`Unknown mask shape "${D}".`,hint:"Use rectangle, ellipse or polygon.",example:'shape="ellipse"'});continue}let Z=v(k,"x",S,0,1),it=v(k,"y",S,0,1),lt=v(k,"w",S,.02,1),V=v(k,"h",S,.02,1),J=b(k,"feather",S,0,200),Q=b(k,"expansion",S,-200,200),ut;if(k.combine!==void 0)if(ci(k.combine))ut=k.combine;else{o({severity:"error",code:"unknown-mask-combine",line:S,message:`Unknown mask combine "${k.combine}".`,hint:"Use add, subtract or intersect.",example:'combine="intersect"'});continue}let bt=R(k,"inverted",S);!ut&&bt===!0&&(ut="subtract");let Y=b(k,"opacity",S,0,1),O=[];for(let N of y.points){let H=v(N.attrs,"x",N.line,0,1),ct=v(N.attrs,"y",N.line,0,1);H===void 0||ct===void 0||O.push({x:H,y:ct})}let dt=[];for(let N of y.keyframes){let H=N.attrs,ct=N.line;if(H.at===void 0)continue;let jt=r,At=T(H.at,ct,"at");if(At===null)continue;if(At<0){o({severity:"error",code:"out-of-range",line:ct,message:"<mask-keyframe> at cannot be negative."});continue}let Ht=v(H,"x",ct,0,1),Mt=v(H,"y",ct,0,1),Rt=v(H,"w",ct,.02,1),Vt=v(H,"h",ct,.02,1),Wt=b(H,"opacity",ct,0,1),zt;H.easing!==void 0&&(Ke(H.easing)?zt=H.easing:o({severity:"error",code:"unknown-easing",line:ct,message:`Unknown easing "${H.easing}".`,hint:"Use linear, ease-in, ease-out or ease-in-out.",example:'easing="ease-out"'})),!(r>jt)&&dt.push({time:At,x:Ht??0,y:Mt??0,width:Rt??.5,height:Vt??.5,...Wt!==void 0?{opacity:Wt}:{},...zt!==void 0?{easing:zt}:{}})}r>I||yt.push({...k.id?{id:k.id}:{},clipId:G,shape:q,...Z!==void 0?{x:Z}:{},...it!==void 0?{y:it}:{},...lt!==void 0?{width:lt}:{},...V!==void 0?{height:V}:{},...q==="polygon"&&O.length>=3?{points:O}:{},...J!==void 0?{feather:J}:{},...Q!==void 0?{expansion:Q}:{},...ut?{combine:ut}:{},...Y!==void 0?{opacity:Y}:{},...dt.length>0?{keyframes:dt}:{}})}if(r>0)return{ok:!1,issues:i};let Ft={schemaVersion:3,revision:p,name:e.name,settings:f,tracks:ht,...Ct.length>0?{markers:Ct}:{},...yt.length>0?{masks:yt}:{},...m?{cover:m}:{}},gt;try{gt=go(Ft,e.name)}catch(y){return o({severity:"error",code:"internal",message:`The compiled document did not validate: ${y.message}`}),{ok:!1,issues:i}}return{ok:!0,issues:i,doc:gt}}var os={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:.08,y:.2,w:.84,h:.5},contentParams:[{key:"headline",label:"\u4E3B\u6587\u6848",type:"string",default:"\u84DD\u8776"},{key:"subline",label:"\u526F\u6587\u6848",type:"string",default:"\u8F7B\u4E00\u70B9\uFF0C\u5FEB\u4E00\u70B9"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#3b82f6"}],params:[{key:"rise",label:"\u4E0A\u79FB\u5E45\u5EA6",type:"number",min:0,max:120,step:4,default:36}]},as=`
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
`,rs={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:.25,y:.22,w:.5,h:.5},contentParams:[{key:"title",label:"\u5361\u7247\u6807\u9898",type:"string",default:"Glass"},{key:"accent",label:"\u5F3A\u8C03\u8272",type:"color",default:"#38bdf8"}],params:[{key:"spin",label:"\u65CB\u8F6C\u901F\u5EA6",type:"number",min:0,max:2,step:.1,default:.8}]},ss=`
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
`,cs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"name",label:"\u59D3\u540D",type:"string",default:"\u5F20\u660E"},{key:"role",label:"\u804C\u4F4D / \u8BF4\u660E",type:"string",default:"\u4EA7\u54C1\u8BBE\u8BA1\u5E08"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#3b82f6"}],params:[{key:"width",label:"\u5E95\u677F\u5BBD\u5EA6\u5360\u6BD4",type:"number",min:.25,max:.9,step:.05,default:.46},{key:"position",label:"\u4F4D\u7F6E",type:"enum",options:["left","center","right"],default:"left"}]},ls=`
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
`,ds={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u8BF4\u660E",type:"string",default:"\u7D2F\u8BA1\u64AD\u653E"},{key:"value",label:"\u76EE\u6807\u6570\u503C",type:"number",default:26888},{key:"prefix",label:"\u524D\u7F00",type:"string",default:""},{key:"suffix",label:"\u540E\u7F00",type:"string",default:"\u5143"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"duration",label:"\u6EDA\u52A8\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:5,step:.1,default:1.4},{key:"decimals",label:"\u5C0F\u6570\u4F4D",type:"number",min:0,max:2,step:1,default:0}]},us=`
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
`,fs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6307\u6807\u540D\u79F0",type:"string",default:"\u76EE\u6807\u5B8C\u6210\u5EA6"},{key:"value",label:"\u767E\u5206\u6BD4",type:"number",default:72},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u589E\u957F\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:5,step:.1,default:1.2},{key:"showPercent",label:"\u663E\u793A\u767E\u5206\u6BD4",type:"boolean",default:!0}]},ms=`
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
`,hs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4FC3\u9500\u8BED",type:"string",default:"\u9650\u65F6\u7279\u60E0"},{key:"price",label:"\u4EF7\u683C / \u4E3B\u6587\u6848",type:"string",default:"\xA599"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ef4444"}],params:[{key:"pulse",label:"\u547C\u5438\u5149\u73AF",type:"boolean",default:!0},{key:"wobble",label:"\u6446\u52A8\u89D2\u5EA6",type:"number",min:0,max:10,step:1,default:3}]},ps=`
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
`,gs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:10,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6807\u9898",type:"string",default:"\u9650\u65F6\u5012\u8BA1\u65F6"},{key:"seconds",label:"\u5012\u8BA1\u65F6\u79D2\u6570",type:"number",default:10},{key:"unit",label:"\u5355\u4F4D",type:"string",default:"\u79D2"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ef4444"}],params:[]},xs=`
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
`,ys={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u4E3B\u6587\u6848",type:"string",default:"\u606D\u559C"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"count",label:"\u5F69\u7EB8\u6570\u91CF",type:"number",min:20,max:120,step:10,default:60}]},bs=`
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
`,ks={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"text",label:"\u5B57\u5E55\u6587\u672C",type:"multiline",default:"\u8F7B\u4E00\u70B9\uFF0C\u5FEB\u4E00\u70B9\uFF0C\u8BA9\u521B\u4F5C\u66F4\u7B80\u5355"},{key:"accent",label:"\u9AD8\u4EAE\u8272",type:"color",default:"#fde047"},{key:"highlightColor",label:"\u9AD8\u4EAE\u4E0A\u7684\u6587\u5B57\u8272",type:"color",default:"#111827"}],params:[{key:"duration",label:"\u603B\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:60,step:.1,default:4},{key:"mode",label:"\u9AD8\u4EAE\u65B9\u5F0F",type:"enum",options:["box","color","pop"],default:"box"},{key:"maxWidth",label:"\u884C\u5BBD\u5360\u6BD4",type:"number",min:.3,max:.95,step:.05,default:.82}]},ws=`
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
    ctx.clearRect(0, 0, W, H)
    const text = String(p.text ?? '').split('\\n').join(' ').trim()
    if (!text) return
    const accent = String(p.accent ?? '#fde047')
    const activeText = String(p.highlightColor ?? '#111827')
    const duration = Math.max(0.2, Number(p.duration ?? 4))
    const mode = String(p.mode ?? 'box')
    const maxW = W * clamp(Number(p.maxWidth ?? 0.82))
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokens = []
    let i = 0
    while (i < text.length) {
      const code = text.charCodeAt(i)
      if (code === 32 || code === 9) {
        tokens.push({ text: ' ', space: true, weight: 0.35 })
        i += 1
        continue
      }
      if (isWordChar(code)) {
        let j = i + 1
        while (j < text.length && isWordChar(text.charCodeAt(j))) j += 1
        const word = text.slice(i, j)
        tokens.push({ text: word, space: false, weight: Math.max(1, word.length * 0.55) })
        i = j
        continue
      }
      tokens.push({ text: text[i], space: false, weight: code >= 0x2e80 ? 1 : 0.4 })
      i += 1
    }
    let size = Math.max(18, Math.round(H * 0.062))
    let lines = []
    for (let attempt = 0; attempt < 14; attempt++) {
      ctx.font = '700 ' + size + 'px ' + family
      lines = [[]]
      let lineW = 0
      for (const tok of tokens) {
        if (tok.space && lines[lines.length - 1].length === 0) continue
        tok.width = ctx.measureText(tok.text).width
        const isPunct = !tok.space && tok.text.length === 1 && '\uFF0C\u3002\uFF01\uFF1F\u3001\uFF1B\uFF1A,.!?;:\uFF09)]\u3011\u300B\u201D\u2019.'.indexOf(tok.text) >= 0
        if (!tok.space && lineW > 0 && lineW + tok.width > maxW && !isPunct && lines[lines.length - 1].length > 0) {
          lines.push([])
          lineW = 0
        }
        if (tok.space && lineW === 0) continue
        lines[lines.length - 1].push(tok)
        lineW += tok.width
      }
      lines = lines.filter(function (line) { return line.length > 0 })
      if (lines.length <= 2 || size <= Math.max(16, H * 0.036)) break
      size = Math.round(size * 0.92)
    }
    if (lines.length === 0) return
    let totalWeight = 0
    for (const tok of tokens) totalWeight += tok.weight
    const totalDur = duration * 0.94
    let cursor = 0
    for (const tok of tokens) {
      tok.t0 = totalWeight > 0 ? cursor / totalWeight * totalDur : 0
      cursor += tok.weight
      tok.t1 = totalWeight > 0 ? cursor / totalWeight * totalDur : totalDur
    }
    const lineH = size * 1.38
    const blockH = lines.length * lineH
    const top = H * 0.9 - blockH
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      let lineW = 0
      for (const tok of line) lineW += tok.width
      let x = (W - lineW) / 2
      const cy = top + li * lineH + lineH / 2
      for (const tok of line) {
        const w = tok.width
        if (tok.space) {
          x += w
          continue
        }
        const past = time >= tok.t1
        const active = time >= tok.t0 && time < tok.t1
        const boxed = active && mode === 'box'
        const pop = active && mode === 'pop'
        const span = Math.max(0.01, tok.t1 - tok.t0)
        const local = clamp((time - tok.t0) / span)
        const alpha = active || past ? 1 : 0.42
        const color = boxed ? activeText : active ? accent : past ? '#ffffff' : 'rgba(255,255,255,0.82)'
        ctx.save()
        ctx.globalAlpha = alpha
        if (boxed) {
          const padX = size * 0.16
          const padY = size * 0.12
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(x - padX, cy - size * 0.56 - padY, w + padX * 2, size * 1.12 + padY * 2, size * 0.24)
          ctx.fill()
        }
        ctx.fillStyle = color
        ctx.font = '700 ' + size + 'px ' + family
        if (!boxed) {
          ctx.shadowColor = 'rgba(0,0,0,0.6)'
          ctx.shadowBlur = size * 0.22
          ctx.shadowOffsetY = size * 0.05
        }
        if (pop) {
          const sc = 1 + 0.16 * Math.sin(local * Math.PI)
          ctx.translate(x + w / 2, cy)
          ctx.scale(sc, sc)
          ctx.fillText(tok.text, -w / 2, 0)
        } else {
          ctx.fillText(tok.text, x, cy)
        }
        ctx.restore()
        x += w
      }
    }
  },
  dispose() {},
})
`,Ms={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u5B63\u5EA6\u9500\u91CF"},{key:"data",label:"\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`\u4E00\u5B63\u5EA6|128
\u4E8C\u5B63\u5EA6|186
\u4E09\u5B63\u5EA6|242
\u56DB\u5B63\u5EA6|310`},{key:"unit",label:"\u5355\u4F4D",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"duration",label:"\u589E\u957F\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:10,step:.1,default:1.6},{key:"showValues",label:"\u663E\u793A\u6570\u503C",type:"boolean",default:!0}]},vs=`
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
    const accent = String(p.accent ?? '#38bdf8')
    const unit = String(p.unit ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.6))
    const showValues = p.showValues !== false
    const toNum = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? n : 0
    }
    const rows = []
    const lines = String(p.data ?? '').split('\\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sep = trimmed.indexOf('|')
      const label = sep >= 0 ? trimmed.slice(0, sep).trim() : ''
      const value = Math.max(0, sep >= 0 ? toNum(trimmed.slice(sep + 1)) : toNum(trimmed))
      rows.push({ label: label, value: value })
      if (rows.length >= 10) break
    }
    if (rows.length === 0) return
    let maxVal = 0
    for (const r of rows) maxVal = Math.max(maxVal, r.value)
    if (maxVal <= 0) maxVal = 1
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.058))
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.135, Math.max(4, titleSize * 0.16), titleSize * 0.86)
      ctx.font = '700 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1 + titleSize * 0.45, H * 0.18)
    }
    const x0 = W * 0.11
    const x1 = W * 0.89
    const yTop = H * 0.31
    const yBot = H * 0.79
    const chartW = x1 - x0
    const chartH = yBot - yTop
    ctx.lineWidth = Math.max(1, H * 0.0018)
    for (let g = 0; g <= 4; g++) {
      const gy = yTop + chartH * g / 4
      ctx.strokeStyle = g === 4 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.moveTo(x0, gy)
      ctx.lineTo(x1, gy)
      ctx.stroke()
    }
    const n = rows.length
    const slot = chartW / n
    const barW = Math.min(slot * 0.56, chartW * 0.16)
    const labelSize = Math.max(11, Math.round(H * 0.034))
    const valueSize = Math.max(12, Math.round(H * 0.04))
    ctx.textAlign = 'center'
    for (let i = 0; i < n; i++) {
      const row = rows[i]
      const delay = i * 0.07
      const prog = easeOut(clamp((time - delay) / duration))
      const cx = x0 + slot * (i + 0.5)
      const fullH = chartH * 0.92 * (row.value / maxVal)
      const barH = Math.max(0, fullH * prog)
      const bx = cx - barW / 2
      const by = yBot - barH
      if (barH > 1) {
        const grad = ctx.createLinearGradient(0, by, 0, yBot)
        grad.addColorStop(0, accent)
        grad.addColorStop(1, 'rgba(255,255,255,0.18)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.roundRect(bx, by, barW, barH, Math.min(barW * 0.18, 10))
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.28)'
        ctx.beginPath()
        ctx.roundRect(bx, by, barW, Math.min(barH, barW * 0.12), Math.min(barW * 0.06, 6))
        ctx.fill()
      }
      if (showValues) {
        ctx.font = '700 ' + valueSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        ctx.textBaseline = 'bottom'
        ctx.globalAlpha = alphaIn * clamp(prog * 1.5)
        const shown = Math.round(row.value * prog)
        ctx.fillText(String(shown) + unit, cx, by - valueSize * 0.25)
        ctx.globalAlpha = alphaIn
      }
      if (row.label) {
        let ls = labelSize
        ctx.font = '500 ' + ls + 'px ' + family
        while (ls > 9 && ctx.measureText(row.label).width > slot * 0.92) {
          ls = Math.round(ls * 0.92)
          ctx.font = '500 ' + ls + 'px ' + family
        }
        ctx.fillStyle = 'rgba(255,255,255,0.75)'
        ctx.textBaseline = 'top'
        ctx.fillText(row.label, cx, yBot + H * 0.018)
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`,Ss={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"TOP \u699C\u5355"},{key:"items",label:"\u6761\u76EE\uFF08\u6BCF\u884C \u540D\u79F0|\u6570\u503C \u6216 \u56FE\u7247|\u540D\u79F0|\u6570\u503C\uFF09",type:"multiline",default:`\u661F\u9645\u6F2B\u6E38|9.6
\u957F\u591C\u5C06\u660E|9.2
\u6D77\u5CB8\u7EBF|8.9
\u98CE\u8D77\u65F6|8.5`},{key:"unit",label:"\u6570\u503C\u540E\u7F00",type:"string",default:"\u5206"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.4},{key:"showBars",label:"\u663E\u793A\u6570\u503C\u6761",type:"boolean",default:!0}]},Ts=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const toNum0 = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? n : 0
    }
    const rows = []
    const lines = String(params.items ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      let label = trimmed
      let valueRaw = trimmed
      let imageRef = ''
      if (parts.length >= 3) {
        imageRef = parts[0].trim()
        label = parts[1].trim()
        valueRaw = parts.slice(2).join('|')
      } else if (parts.length === 2) {
        label = parts[0].trim()
        valueRaw = parts[1]
      }
      rows.push({ label: label, value: toNum0(valueRaw), imageRef: imageRef })
      if (rows.length >= 8) break
    }
    this.rows = rows
    this.thumbs = []
    for (let i = 0; i < rows.length; i++) {
      let img = null
      const ref = rows[i].imageRef
      if (ref && typeof host.loadImage === 'function') {
        try { img = await host.loadImage(ref) } catch (_) { img = null }
      }
      this.thumbs.push(img)
    }
  },
  dispose() {
    for (const img of this.thumbs ?? []) {
      if (img && typeof img.close === 'function') img.close()
    }
    this.thumbs = []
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
    const unit = String(p.unit ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.4))
    const showBars = p.showBars !== false
    const rows = this.rows || []
    if (rows.length === 0) return
    let maxVal = 0
    for (const r of rows) maxVal = Math.max(maxVal, r.value)
    if (maxVal <= 0) maxVal = 1
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.3))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.06))
      ctx.font = '800 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1, H * 0.15)
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.15 + titleSize * 0.62, titleSize * 2.2, Math.max(3, titleSize * 0.12))
    }
    const listTop = H * 0.25
    const listBottom = H * 0.88
    const n = rows.length
    const rowSlot = Math.min(H * 0.125, (listBottom - listTop) / n)
    const rowH = rowSlot * 0.8
    const listW = W * 0.8
    const left = (W - listW) / 2
    const badge = rowH * 0.56
    const nameSize = Math.max(12, Math.round(Math.min(H * 0.046, rowH * 0.36)))
    const valueSize = Math.max(12, Math.round(Math.min(H * 0.05, rowH * 0.4)))
    for (let i = 0; i < n; i++) {
      const row = rows[i]
      const delay = i * 0.11
      const prog = easeOut(clamp((time - delay) / 0.55))
      if (prog <= 0) continue
      const y = listTop + i * rowSlot + (rowSlot - rowH) / 2
      const offsetX = (1 - prog) * W * 0.1
      ctx.save()
      ctx.globalAlpha = alphaIn * prog
      ctx.translate(offsetX, 0)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.beginPath()
      ctx.roundRect(left, y, listW, rowH, rowH * 0.22)
      ctx.fill()
      ctx.lineWidth = Math.max(1, rowH * 0.015)
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.stroke()
      const bx = left + rowH * 0.22
      const by = y + (rowH - badge) / 2
      ctx.fillStyle = i < 3 ? accent : 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(bx, by, badge, badge, badge * 0.28)
      ctx.fill()
      const badgeSize = Math.round(badge * 0.56)
      ctx.font = '800 ' + badgeSize + 'px ' + family
      ctx.fillStyle = i < 3 ? '#111827' : 'rgba(255,255,255,0.85)'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), bx + badge / 2, by + badge / 2)
      const thumb = this.thumbs ? this.thumbs[i] : null
      const thumbSize = rowH * 0.62
      let nextX = bx + badge + rowH * 0.22
      if (row.imageRef || thumb) {
        const tx = bx + badge + rowH * 0.16
        const ty = y + (rowH - thumbSize) / 2
        ctx.save()
        ctx.beginPath()
        ctx.roundRect(tx, ty, thumbSize, thumbSize, thumbSize * 0.18)
        ctx.clip()
        if (thumb) {
          const tfit = Math.max(thumbSize / thumb.width, thumbSize / thumb.height)
          const tdw = thumb.width * tfit
          const tdh = thumb.height * tfit
          ctx.drawImage(thumb, tx + (thumbSize - tdw) / 2, ty + (thumbSize - tdh) / 2, tdw, tdh)
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.14)'
          ctx.fillRect(tx, ty, thumbSize, thumbSize)
        }
        ctx.restore()
        ctx.lineWidth = Math.max(1, rowH * 0.02)
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'
        ctx.beginPath()
        ctx.roundRect(tx, ty, thumbSize, thumbSize, thumbSize * 0.18)
        ctx.stroke()
        nextX = tx + thumbSize + rowH * 0.2
      }
      const textX = nextX
      const rightX = left + listW - rowH * 0.22
      const valueText = Number.isInteger(row.value) ? String(row.value) + unit : row.value.toFixed(1) + unit
      ctx.font = '700 ' + valueSize + 'px ' + family
      ctx.textAlign = 'right'
      ctx.fillStyle = accent
      const valueW = ctx.measureText(valueText).width
      ctx.fillText(valueText, rightX, y + rowH * 0.36)
      const nameMaxW = Math.max(40, rightX - valueW - textX - rowH * 0.12)
      let ns = nameSize
      ctx.font = '700 ' + ns + 'px ' + family
      while (ns > 10 && ctx.measureText(row.label).width > nameMaxW) {
        ns = Math.round(ns * 0.93)
        ctx.font = '700 ' + ns + 'px ' + family
      }
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffffff'
      ctx.fillText(row.label, textX, y + rowH * 0.36)
      if (showBars) {
        const barX = textX
        const barY = y + rowH * 0.72
        const barW = rightX - textX
        const barH = Math.max(4, rowH * 0.09)
        ctx.fillStyle = 'rgba(255,255,255,0.12)'
        ctx.beginPath()
        ctx.roundRect(barX, barY, barW, barH, barH / 2)
        ctx.fill()
        const fillW = barW * (row.value / maxVal) * prog
        if (fillW > 1) {
          const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0)
          grad.addColorStop(0, accent)
          grad.addColorStop(1, 'rgba(255,255,255,0.9)')
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.roundRect(barX, barY, Math.max(fillW, barH), barH, barH / 2)
          ctx.fill()
        }
      }
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`,Cs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u589E\u957F\u8D8B\u52BF"},{key:"data",label:"\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`1\u6708|120
2\u6708|168
3\u6708|210
4\u6708|255
5\u6708|310
6\u6708|362`},{key:"unit",label:"\u5355\u4F4D",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u7ED8\u5236\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:10,step:.1,default:1.8},{key:"area",label:"\u586B\u5145\u533A\u57DF",type:"boolean",default:!0}]},Es=`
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
    const unit = String(p.unit ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.8))
    const showArea = p.area !== false
    const toNum = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? n : 0
    }
    const rows = []
    const lines = String(p.data ?? '').split('\\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sep = trimmed.indexOf('|')
      const label = sep >= 0 ? trimmed.slice(0, sep).trim() : ''
      const value = sep >= 0 ? toNum(trimmed.slice(sep + 1)) : toNum(trimmed)
      rows.push({ label: label, value: value })
      if (rows.length >= 12) break
    }
    if (rows.length === 0) return
    if (rows.length === 1) rows.push({ label: '', value: rows[0].value })
    let maxVal = 0
    for (const r of rows) maxVal = Math.max(maxVal, r.value)
    if (maxVal <= 0) maxVal = 1
    maxVal = maxVal * 1.12
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.058))
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.135, Math.max(4, titleSize * 0.16), titleSize * 0.86)
      ctx.font = '700 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1 + titleSize * 0.45, H * 0.18)
    }
    const x0 = W * 0.11
    const x1 = W * 0.89
    const yTop = H * 0.31
    const yBot = H * 0.79
    ctx.lineWidth = Math.max(1, H * 0.0018)
    for (let g = 0; g <= 4; g++) {
      const gy = yTop + (yBot - yTop) * g / 4
      ctx.strokeStyle = g === 4 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.moveTo(x0, gy)
      ctx.lineTo(x1, gy)
      ctx.stroke()
    }
    const n = rows.length
    const pts = []
    for (let i = 0; i < n; i++) {
      pts.push({
        x: x0 + (x1 - x0) * (i / (n - 1)),
        y: yBot - (yBot - yTop) * (rows[i].value / maxVal)
      })
    }
    const prog = easeOut(clamp(time / duration))
    const drawn = prog * (n - 1)
    const segIndex = Math.min(n - 2, Math.floor(drawn))
    const segFrac = Math.min(1, drawn - segIndex)
    const partial = []
    for (let i = 0; i <= segIndex; i++) partial.push(pts[i])
    const a = pts[segIndex]
    const b = pts[Math.min(n - 1, segIndex + 1)]
    const tip = { x: a.x + (b.x - a.x) * segFrac, y: a.y + (b.y - a.y) * segFrac }
    if (prog > 0 && (partial.length === 0 || partial[partial.length - 1].x < tip.x || partial[partial.length - 1].y !== tip.y)) partial.push(tip)
    if (showArea && prog > 0.002) {
      ctx.beginPath()
      ctx.moveTo(partial[0].x, yBot)
      for (const pt of partial) ctx.lineTo(pt.x, pt.y)
      ctx.lineTo(tip.x, yBot)
      ctx.closePath()
      const grad = ctx.createLinearGradient(0, yTop, 0, yBot)
      grad.addColorStop(0, accent)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalAlpha = alphaIn * 0.35
      ctx.fillStyle = grad
      ctx.fill()
      ctx.restore()
    }
    if (prog > 0.002) {
      ctx.save()
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(3, H * 0.007)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.shadowColor = accent
      ctx.shadowBlur = H * 0.018
      ctx.beginPath()
      ctx.moveTo(partial[0].x, partial[0].y)
      for (let i = 1; i < partial.length; i++) ctx.lineTo(partial[i].x, partial[i].y)
      ctx.stroke()
      ctx.restore()
    }
    const labelSize = Math.max(11, Math.round(H * 0.032))
    const valueSize = Math.max(12, Math.round(H * 0.038))
    for (let i = 0; i < n; i++) {
      const pt = pts[i]
      const reached = drawn >= i - 0.001
      if (reached) {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(2, H * 0.004)
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, Math.max(4, H * 0.013), 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        const pTarget = i / (n - 1)
        const tReach = duration * (1 - Math.pow(1 - pTarget, 1 / 3))
        const vAlpha = easeOut(clamp((time - tReach) / 0.3))
        ctx.save()
        ctx.globalAlpha = alphaIn * vAlpha
        ctx.font = '700 ' + valueSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        const valText = (Number.isInteger(rows[i].value) ? String(rows[i].value) : rows[i].value.toFixed(1)) + unit
        ctx.fillText(valText, pt.x, pt.y - valueSize * 0.55)
        ctx.restore()
      }
      if (rows[i].label) {
        let ls = labelSize
        ctx.font = '500 ' + ls + 'px ' + family
        const slotW = (x1 - x0) / Math.max(1, n - 1)
        while (ls > 9 && ctx.measureText(rows[i].label).width > slotW * 0.92) {
          ls = Math.round(ls * 0.92)
          ctx.font = '500 ' + ls + 'px ' + family
        }
        ctx.fillStyle = 'rgba(255,255,255,0.72)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillText(rows[i].label, pt.x, yBot + H * 0.02)
      }
    }
    if (prog > 0.02 && prog < 1) {
      const pulse = 1 + 0.5 * Math.sin(time * 10)
      ctx.fillStyle = accent
      ctx.globalAlpha = alphaIn * 0.35 * (1 - prog * 0.5)
      ctx.beginPath()
      ctx.arc(tip.x, tip.y, Math.max(5, H * 0.016) * (1 + 0.25 * pulse), 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = alphaIn
    }
    ctx.restore()
  },
  dispose() {},
})
`,As={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"prompt",label:"\u7528\u6237\u6D88\u606F",type:"multiline",default:"\u5E2E\u6211\u628A\u8FD9\u6BB5\u53E3\u64AD\u526A\u6210 30 \u79D2\u77ED\u89C6\u9891"},{key:"answer",label:"AI \u56DE\u590D",type:"multiline",default:"\u597D\u7684\uFF0C\u5DF2\u6309\u8282\u594F\u526A\u6210 3 \u4E2A\u955C\u5934\uFF0C\u5E76\u52A0\u4E0A\u5B57\u5E55\u4E0E\u914D\u4E50\u3002"},{key:"userName",label:"\u7528\u6237\u540D\u79F0",type:"string",default:"\u6211"},{key:"aiName",label:"AI \u540D\u79F0",type:"string",default:"Vivat"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#6366f1"}],params:[{key:"duration",label:"\u603B\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:1,max:30,step:.5,default:4.5},{key:"typing",label:"\u6253\u5B57\u673A\u6548\u679C",type:"boolean",default:!0}]},Rs=`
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
    const accent = String(p.accent ?? '#6366f1')
    const prompt = String(p.prompt ?? '').trim()
    const answer = String(p.answer ?? '').trim()
    const userName = String(p.userName ?? '')
    const aiName = String(p.aiName ?? '')
    const duration = Math.max(1, Number(p.duration ?? 4.5))
    const useTyping = p.typing !== false
    const contentMaxW = W * 0.76
    const leftX = W / 2 - contentMaxW / 2
    const rightX = W / 2 + contentMaxW / 2
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokenize = function (text) {
      const out = []
      let i = 0
      while (i < text.length) {
        const code = text.charCodeAt(i)
        if (text[i] === '\\n') { out.push({ text: '\\n', newline: true }); i += 1; continue }
        if (code === 32 || code === 9) { out.push({ text: ' ' }); i += 1; continue }
        if (isWordChar(code)) {
          let j = i + 1
          while (j < text.length && isWordChar(text.charCodeAt(j))) j += 1
          out.push({ text: text.slice(i, j) })
          i = j
          continue
        }
        out.push({ text: text[i] })
        i += 1
      }
      return out
    }
    let fontSize = Math.max(15, Math.round(H * 0.042))
    let layout = null
    for (let attempt = 0; attempt < 6; attempt++) {
      ctx.font = '500 ' + fontSize + 'px ' + family
      const maxTextW = contentMaxW * 0.82 - fontSize * 1.7
      const lineH = fontSize * 1.45
      const padX = fontSize * 0.85
      const padY = fontSize * 0.62
      const wrap = function (text) {
        const lines = []
        let cur = ''
        for (const tok of tokenize(text)) {
          if (tok.newline) { lines.push(cur); cur = ''; continue }
          const next = cur + tok.text
          if (cur && ctx.measureText(next).width > maxTextW) {
            lines.push(cur)
            cur = tok.text === ' ' ? '' : tok.text
          } else {
            cur = next
          }
        }
        if (cur || lines.length === 0) lines.push(cur)
        let width = 0
        for (const line of lines) width = Math.max(width, ctx.measureText(line).width)
        return { lines: lines, width: width + padX * 2, height: lines.length * lineH + padY * 2, lineH: lineH }
      }
      const user = wrap(prompt)
      const ai = wrap(answer)
      const labelH = fontSize * 1.25
      const gap = fontSize * 0.7
      const totalH = labelH + user.height + gap + labelH + ai.height
      layout = { user: user, ai: ai, labelH: labelH, gap: gap, totalH: totalH, fontSize: fontSize, padX: padX, padY: padY, lineH: lineH }
      if (totalH <= H * 0.78 || fontSize <= 12) break
      fontSize = Math.round(fontSize * 0.9)
    }
    const fs = layout.fontSize
    const top = Math.max(H * 0.1, (H - layout.totalH) / 2 - H * 0.02)
    const userProg = easeOut(clamp(time / 0.5))
    const thinkStart = 0.55
    const aiStart = 0.95
    const aiEnd = Math.max(aiStart + 0.6, duration - 0.5)
    if (userProg > 0) {
      ctx.save()
      ctx.globalAlpha = userProg
      ctx.translate((1 - userProg) * W * 0.05, 0)
      if (userName) {
        ctx.font = '600 ' + Math.round(fs * 0.82) + 'px ' + family
        ctx.fillStyle = accent
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillText(userName, rightX - fs * 0.2, top + layout.labelH / 2)
      }
      const ux = rightX - layout.user.width
      const uy = top + layout.labelH
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(ux, uy, layout.user.width, layout.user.height, fs * 0.85)
      ctx.fill()
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(ux, uy, layout.user.width, layout.user.height, fs * 0.85)
      ctx.clip()
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.fillRect(ux, uy, layout.user.width, layout.user.height * 0.48)
      ctx.restore()
      ctx.font = '500 ' + fs + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < layout.user.lines.length; i++) {
        ctx.fillText(layout.user.lines[i], ux + layout.padX, uy + layout.padY + layout.lineH * (i + 0.5))
      }
      ctx.restore()
    }
    const aiProg = easeOut(clamp((time - thinkStart) / 0.4))
    const aiTop = top + layout.labelH + layout.user.height + layout.gap
    if (aiProg > 0) {
      ctx.save()
      ctx.globalAlpha = aiProg
      ctx.translate(0, (1 - aiProg) * fs * 0.5)
      if (aiName) {
        ctx.font = '600 ' + Math.round(fs * 0.82) + 'px ' + family
        ctx.fillStyle = accent
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(aiName, leftX + fs * 0.2, aiTop + layout.labelH / 2)
      }
      const ax = leftX
      const ay = aiTop + layout.labelH
      const bw = Math.min(contentMaxW, Math.max(layout.ai.width, fs * 5))
      ctx.fillStyle = 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.roundRect(ax, ay, bw, layout.ai.height, fs * 0.85)
      ctx.fill()
      ctx.lineWidth = Math.max(1, fs * 0.055)
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'
      ctx.stroke()
      let totalChars = 0
      for (const line of layout.ai.lines) totalChars += Array.from(line).length
      const typingNow = useTyping && time >= aiStart && time < aiEnd
      let visible = 0
      if (time >= aiStart) {
        visible = useTyping ? Math.floor(clamp((time - aiStart) / Math.max(0.1, aiEnd - aiStart)) * totalChars) : totalChars
      }
      ctx.font = '500 ' + fs + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.94)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      let consumed = 0
      for (let i = 0; i < layout.ai.lines.length; i++) {
        const line = layout.ai.lines[i]
        const chars = Array.from(line)
        const take = Math.max(0, Math.min(chars.length, visible - consumed))
        const shown = chars.slice(0, take).join('')
        const lineY = ay + layout.padY + layout.lineH * (i + 0.5)
        if (shown) ctx.fillText(shown, ax + layout.padX, lineY)
        consumed += chars.length
      }
      let cursorX = ax + layout.padX
      let cursorY = ay + layout.padY + layout.lineH * 0.5
      let cum = 0
      for (let i = 0; i < layout.ai.lines.length; i++) {
        const chars = Array.from(layout.ai.lines[i])
        const lineY = ay + layout.padY + layout.lineH * (i + 0.5)
        if (visible <= cum + chars.length) {
          const part = chars.slice(0, Math.max(0, visible - cum)).join('')
          cursorX = ax + layout.padX + ctx.measureText(part).width + fs * 0.08
          cursorY = lineY
          break
        }
        cum += chars.length
        cursorX = ax + layout.padX + ctx.measureText(layout.ai.lines[i]).width + fs * 0.08
        cursorY = lineY
      }
      if (typingNow && (visible < totalChars || (Math.floor(time * 2) % 2 === 0))) {
        ctx.fillStyle = accent
        ctx.fillRect(cursorX, cursorY - fs * 0.45, Math.max(2, fs * 0.08), fs * 0.9)
      }
      if (time >= thinkStart && time < aiStart) {
        const dots = Math.floor((time - thinkStart) / 0.12) % 3
        const dx = ax + layout.padX + fs * 0.5
        const dy = ay + layout.padY + layout.lineH * 0.5
        for (let d = 0; d < 3; d++) {
          ctx.beginPath()
          ctx.arc(dx + d * fs * 0.42, dy - (d === dots ? fs * 0.14 : 0), fs * 0.11, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255,255,255,0.75)'
          ctx.fill()
        }
      }
      ctx.restore()
    }
  },
  dispose() {},
})
`,Os={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4E3B\u6807\u9898",type:"string",default:"\u8BA9\u521B\u610F\u81EA\u7531\u751F\u957F"},{key:"highlight",label:"\u5F3A\u8C03\u8BCD\uFF08\u4E3B\u6807\u9898\u4E2D\u7684\u7247\u6BB5\uFF09",type:"string",default:"\u81EA\u7531"},{key:"subline",label:"\u526F\u6807\u9898",type:"string",default:""},{key:"accent",label:"\u5F3A\u8C03\u8272",type:"color",default:"#f59e0b"}],params:[{key:"mode",label:"\u5165\u573A\u65B9\u5F0F",type:"enum",options:["mask","slide","stagger"],default:"mask"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:5,step:.1,default:1.2}]},Ps=`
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
    ctx.clearRect(0, 0, W, H)
    const headline = String(p.headline ?? '').trim()
    if (!headline) return
    const highlight = String(p.highlight ?? '').trim()
    const subline = String(p.subline ?? '').trim()
    const accent = String(p.accent ?? '#f59e0b')
    const mode = String(p.mode ?? 'mask')
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const hStart = highlight ? headline.indexOf(highlight) : -1
    const hEnd = hStart >= 0 ? hStart + highlight.length : -1
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokens = []
    let pos = 0
    while (pos < headline.length) {
      const code = headline.charCodeAt(pos)
      if (code === 32 || code === 9) {
        tokens.push({ text: ' ', start: pos, end: pos + 1, space: true })
        pos += 1
        continue
      }
      if (isWordChar(code)) {
        let j = pos + 1
        while (j < headline.length && isWordChar(headline.charCodeAt(j))) j += 1
        tokens.push({ text: headline.slice(pos, j), start: pos, end: j, space: false })
        pos = j
        continue
      }
      tokens.push({ text: headline[pos], start: pos, end: pos + 1, space: false })
      pos += 1
    }
    for (const tok of tokens) {
      tok.accent = hStart >= 0 && tok.start < hEnd && tok.end > hStart
    }
    const maxW = W * 0.84
    let size = Math.max(22, Math.round(H * 0.15))
    let lines = []
    for (let attempt = 0; attempt < 30; attempt++) {
      ctx.font = '800 ' + size + 'px ' + family
      lines = [[]]
      let lineW = 0
      for (const tok of tokens) {
        tok.width = ctx.measureText(tok.text).width
        if (tok.space && lines[lines.length - 1].length === 0) continue
        if (!tok.space && lineW > 0 && lineW + tok.width > maxW) {
          lines.push([])
          lineW = 0
        }
        lines[lines.length - 1].push(tok)
        lineW += tok.width
      }
      lines = lines.filter(function (line) { return line.length > 0 })
      if (lines.length <= 2 && size <= H * 0.16) break
      if (size <= Math.max(20, H * 0.055)) break
      size = Math.round(size * 0.94)
    }
    const lineH = size * 1.15
    const blockH = lines.length * lineH
    const centerY = subline ? H * 0.43 : H * 0.48
    const top = centerY - blockH / 2
    const baseDelay = 0.045
    const tokenDur = Math.max(0.25, duration * 0.55)
    let index = 0
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      let lineW = 0
      for (const tok of line) lineW += tok.width
      let x = (W - lineW) / 2
      const cy = top + li * lineH + lineH / 2
      for (const tok of line) {
        const w = tok.width
        if (tok.space) {
          x += w
          index += 1
          continue
        }
        const delay = index * baseDelay
        const prog = clamp((time - delay) / tokenDur)
        const eased = easeOut(prog)
        ctx.save()
        ctx.font = '800 ' + size + 'px ' + family
        ctx.fillStyle = tok.accent ? accent : '#ffffff'
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = size * 0.16
        ctx.shadowOffsetY = size * 0.05
        if (mode === 'mask') {
          ctx.beginPath()
          ctx.rect(x - size * 0.06, cy - lineH * 0.58, w + size * 0.12, lineH * 1.16)
          ctx.clip()
          const offY = (1 - eased) * size * 1.25
          ctx.globalAlpha = clamp(prog * 2.5)
          ctx.fillText(tok.text, x, cy + offY)
        } else if (mode === 'slide') {
          const dir = index % 2 === 0 ? -1 : 1
          ctx.globalAlpha = eased
          ctx.fillText(tok.text, x + (1 - eased) * dir * size * 0.9, cy + (1 - eased) * size * 0.25)
        } else {
          const sc = 0.55 + 0.45 * back(prog)
          ctx.globalAlpha = clamp(prog * 2.2)
          ctx.translate(x + w / 2, cy)
          ctx.scale(sc, sc)
          ctx.fillText(tok.text, -w / 2, 0)
        }
        ctx.restore()
        x += w
        index += 1
      }
    }
    const underlineProg = easeOut(clamp((time - duration * 0.55) / Math.max(0.2, duration * 0.45)))
    const barY = top + blockH + size * 0.22
    const barH = Math.max(4, size * 0.075)
    const barW = Math.min(W * 0.24, size * 2.6) * underlineProg
    if (barW > 0.5) {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(W / 2 - barW / 2, barY, barW, barH, barH / 2)
      ctx.fill()
    }
    if (subline) {
      const subProg = easeOut(clamp((time - duration * 0.7) / Math.max(0.25, duration * 0.5)))
      if (subProg > 0) {
        const subSize = Math.max(14, Math.round(H * 0.042))
        ctx.save()
        ctx.globalAlpha = subProg
        ctx.font = '500 ' + subSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.82)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(subline, W / 2, barY + barH + subSize * 1.4 + (1 - subProg) * subSize * 0.5)
        ctx.restore()
      }
    }
  },
  dispose() {},
})
`,Is={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u4ECA\u65E5\u8981\u70B9"},{key:"items",label:"\u8981\u70B9\uFF08\u6BCF\u884C\u4E00\u6761\uFF09",type:"multiline",default:`\u660E\u786E\u76EE\u6807\uFF0C\u5148\u5B8C\u6210\u6700\u5C0F\u95ED\u73AF
\u628A\u590D\u6742\u95EE\u9898\u62C6\u6210\u53EF\u9A8C\u8BC1\u7684\u5C0F\u6B65\u9AA4
\u6BCF\u5929\u590D\u76D8\u4E00\u6B21\uFF0C\u8BB0\u5F55\u504F\u5DEE\u4E0E\u6539\u8FDB`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.4},{key:"marker",label:"\u6807\u8BB0\u6837\u5F0F",type:"enum",options:["check","number","dot"],default:"check"}]},Fs=`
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
    const duration = Math.max(0.2, Number(p.duration ?? 1.4))
    const marker = String(p.marker ?? 'check')
    const items = []
    const lines = String(p.items ?? '').split('\\n')
    for (const line of lines) {
      const t = line.trim()
      if (!t) continue
      items.push(t)
      if (items.length >= 7) break
    }
    if (items.length === 0) return
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.3))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.06))
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.135, Math.max(4, titleSize * 0.16), titleSize * 0.86)
      ctx.font = '800 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1 + titleSize * 0.45, H * 0.18)
    }
    const listTop = H * 0.26
    const listBottom = H * 0.88
    const n = items.length
    const slot = Math.min(H * 0.14, (listBottom - listTop) / n)
    const rowH = slot * 0.82
    const left = W * 0.1
    const listW = W * 0.8
    const circleR = rowH * 0.24
    const textSize0 = Math.max(13, Math.round(Math.min(H * 0.05, rowH * 0.42)))
    for (let i = 0; i < n; i++) {
      const delay = i * 0.12
      const prog = easeOut(clamp((time - delay) / 0.55))
      if (prog <= 0) continue
      const y = listTop + i * slot + (slot - rowH) / 2
      const cx = left + rowH * 0.32
      const cy = y + rowH / 2
      ctx.save()
      ctx.globalAlpha = alphaIn * prog
      ctx.translate(-(1 - prog) * W * 0.04, 0)
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.roundRect(left, y, listW, rowH, rowH * 0.24)
      ctx.fill()
      ctx.lineWidth = Math.max(1, rowH * 0.015)
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.stroke()
      ctx.fillStyle = indicatorColor(marker, accent, i)
      ctx.beginPath()
      ctx.arc(cx, cy, circleR, 0, Math.PI * 2)
      ctx.fill()
      if (marker === 'check') {
        const checkProg = clamp((time - delay - 0.15) / 0.35)
        ctx.save()
        ctx.strokeStyle = '#0b1220'
        ctx.lineWidth = Math.max(2, circleR * 0.22)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        const x1 = cx - circleR * 0.42
        const y1 = cy + circleR * 0.02
        const x2 = cx - circleR * 0.08
        const y2 = cy + circleR * 0.34
        const x3 = cx + circleR * 0.46
        const y3 = cy - circleR * 0.34
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        if (checkProg > 0.35) {
          const t2 = (checkProg - 0.35) / 0.65
          ctx.lineTo(x2 + (x3 - x2) * t2, y2 + (y3 - y2) * t2)
        }
        ctx.stroke()
        ctx.restore()
      } else if (marker === 'number') {
        ctx.font = '800 ' + Math.round(circleR * 1.15) + 'px ' + family
        ctx.fillStyle = '#0b1220'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), cx, cy)
      }
      const textX = left + rowH * 0.72
      const maxTextW = left + listW - rowH * 0.25 - textX
      let ts = textSize0
      ctx.font = '600 ' + ts + 'px ' + family
      while (ts > 11 && ctx.measureText(items[i]).width > maxTextW) {
        ts = Math.round(ts * 0.93)
        ctx.font = '600 ' + ts + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(items[i], textX, cy)
      ctx.restore()
    }
    ctx.restore()
    function indicatorColor(m, color, index) {
      if (m === 'dot') return index % 2 === 0 ? color : 'rgba(255,255,255,0.85)'
      return color
    }
  },
  dispose() {},
})
`,Hs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"quote",label:"\u91D1\u53E5\u5185\u5BB9",type:"multiline",default:`\u771F\u6B63\u9650\u5236\u4F60\u7684\uFF0C
\u4ECE\u6765\u4E0D\u662F\u5DE5\u5177\uFF0C
\u800C\u662F\u60F3\u8C61\u529B\u3002`},{key:"author",label:"\u7F72\u540D",type:"string",default:"\u2014 \u6BCF\u65E5\u4E00\u53E5"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#a78bfa"}],params:[{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.5},{key:"align",label:"\u5BF9\u9F50",type:"enum",options:["left","center"],default:"left"}]},Ws=`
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
    const accent = String(p.accent ?? '#a78bfa')
    const duration = Math.max(0.2, Number(p.duration ?? 1.5))
    const align = String(p.align ?? 'left')
    const quote = String(p.quote ?? '').trim()
    if (!quote) return
    const author = String(p.author ?? '').trim()
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokens = []
    let pos = 0
    while (pos < quote.length) {
      const code = quote.charCodeAt(pos)
      if (code === 10 || code === 13) { tokens.push({ text: '', newline: true }); pos += 1; continue }
      if (code === 32 || code === 9) { tokens.push({ text: ' ', space: true }); pos += 1; continue }
      if (isWordChar(code)) {
        let j = pos + 1
        while (j < quote.length && isWordChar(quote.charCodeAt(j))) j += 1
        tokens.push({ text: quote.slice(pos, j), space: false })
        pos = j
        continue
      }
      tokens.push({ text: quote[pos], space: false })
      pos += 1
    }
    const panelW = W * 0.78
    const maxTextW = panelW - W * 0.16
    let size = Math.max(20, Math.round(Math.min(H * 0.085, W * 0.055)))
    let lines = []
    for (let attempt = 0; attempt < 22; attempt++) {
      ctx.font = '700 ' + size + 'px ' + family
      lines = [[]]
      let lineW = 0
      for (const tok of tokens) {
        if (tok.newline) {
          if (lines[lines.length - 1].length > 0) lines.push([])
          lineW = 0
          continue
        }
        tok.width = ctx.measureText(tok.text).width
        if (tok.space && lines[lines.length - 1].length === 0) continue
        const isPunct = !tok.space && tok.text.length === 1 && '\uFF0C\u3002\uFF01\uFF1F\u3001\uFF1B\uFF1A,.!?;:\u201D\u2019.'.indexOf(tok.text) >= 0
        if (!tok.space && lineW > 0 && lineW + tok.width > maxTextW && !isPunct) {
          lines.push([])
          lineW = 0
        }
        if (tok.space && lineW === 0) continue
        lines[lines.length - 1].push(tok)
        lineW += tok.width
      }
      lines = lines.filter(function (line) { return line.length > 0 })
      for (const line of lines) {
        while (line.length > 0 && line[line.length - 1].space) line.pop()
      }
      if (lines.length <= 4 && size <= H * 0.09) break
      if (size <= Math.max(16, H * 0.04)) break
      size = Math.round(size * 0.93)
    }
    if (lines.length === 0) return
    const lineH = size * 1.35
    const quoteGlyphSize = Math.max(36, Math.round(H * 0.16))
    const authorSize = Math.max(13, Math.round(H * 0.038))
    const padX = W * 0.06
    const padTop = H * 0.1
    const padBottom = H * 0.06
    const blockH = lines.length * lineH
    const authorH = author ? authorSize * 2.2 : 0
    const panelH = padTop + blockH + authorH + padBottom
    const panelX = (W - panelW) / 2
    const panelY = (H - panelH) / 2
    const alphaIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alphaIn
    ctx.translate(0, (1 - alphaIn) * H * 0.02)
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = H * 0.04
    ctx.fillStyle = 'rgba(17,24,39,0.72)'
    ctx.beginPath()
    ctx.roundRect(panelX, panelY, panelW, panelH, H * 0.035)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.lineWidth = Math.max(1.5, H * 0.002)
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.stroke()
    const glow = ctx.createLinearGradient(panelX, panelY, panelX + panelW, panelY + panelH)
    glow.addColorStop(0, accent)
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(panelX, panelY, panelW, panelH, H * 0.035)
    ctx.clip()
    ctx.globalAlpha = alphaIn * 0.22
    ctx.fillStyle = glow
    ctx.fillRect(panelX, panelY, panelW * 0.5, panelH * 0.5)
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = alphaIn * 0.9
    ctx.font = '800 ' + quoteGlyphSize + 'px ' + family
    ctx.fillStyle = accent
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('\u201C', panelX + padX - quoteGlyphSize * 0.08, panelY + padTop - quoteGlyphSize * 0.38)
    ctx.restore()
    ctx.textBaseline = 'middle'
    const textStartY = panelY + padTop + quoteGlyphSize * 0.25
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      const lp = easeOut(clamp((time - 0.18 - li * 0.11) / Math.max(0.25, duration * 0.45)))
      if (lp <= 0) continue
      let lineW = 0
      for (const tok of line) lineW += tok.width
      let x = align === 'center' ? panelX + (panelW - lineW) / 2 : panelX + padX
      const cy = textStartY + li * lineH + lineH / 2 + (1 - lp) * size * 0.45
      ctx.save()
      ctx.globalAlpha = alphaIn * lp
      ctx.font = '700 ' + size + 'px ' + family
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffffff'
      for (const tok of line) {
        ctx.fillText(tok.text, x, cy)
        x += tok.width
      }
      ctx.restore()
    }
    if (author) {
      const ap = easeOut(clamp((time - duration * 0.65) / Math.max(0.25, duration * 0.35)))
      if (ap > 0) {
        const ay = panelY + padTop + quoteGlyphSize * 0.25 + blockH + authorSize * 1.15
        ctx.save()
        ctx.globalAlpha = alphaIn * ap
        const lineW2 = Math.min(panelW * 0.14, W * 0.06) * ap
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.roundRect(panelX + padX, ay - authorSize * 0.58, lineW2, Math.max(2, H * 0.004), 2)
        ctx.fill()
        ctx.font = '500 ' + authorSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.78)'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(author, panelX + padX + lineW2 + authorSize * 0.6, ay - authorSize * 0.5)
        ctx.restore()
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`,zs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6807\u6CE8\u6587\u5B57",type:"string",default:"\u770B\u8FD9\u91CC"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"targetX",label:"\u76EE\u6807 X\uFF080-1\uFF09",type:"number",min:0,max:1,step:.01,default:.5},{key:"targetY",label:"\u76EE\u6807 Y\uFF080-1\uFF09",type:"number",min:0,max:1,step:.01,default:.4},{key:"size",label:"\u5708\u7684\u5927\u5C0F",type:"number",min:.5,max:2,step:.1,default:1}]},Ds=`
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
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const label = String(p.label ?? '').trim()
    const tx = W * clamp(Number(p.targetX ?? 0.5))
    const ty = H * clamp(Number(p.targetY ?? 0.4))
    const unit = Math.min(W, H)
    const R = unit * 0.085 * Math.max(0.5, Number(p.size ?? 1))
    const enter = clamp(time / 0.5)
    const ringScale = 0.55 + 0.45 * back(enter)
    ctx.save()
    ctx.globalAlpha = easeOut(clamp(time / 0.25))
    ctx.strokeStyle = accent
    ctx.lineWidth = Math.max(3, unit * 0.009)
    ctx.shadowColor = accent
    ctx.shadowBlur = unit * 0.02
    ctx.beginPath()
    ctx.arc(tx, ty, R * ringScale, 0, Math.PI * 2)
    ctx.stroke()
    ctx.shadowBlur = 0
    if (time > 0.5) {
      const pulse = ((time - 0.5) % 1.3) / 1.3
      ctx.globalAlpha = easeOut(clamp(time / 0.3)) * (1 - pulse) * 0.55
      ctx.lineWidth = Math.max(2, unit * 0.006)
      ctx.beginPath()
      ctx.arc(tx, ty, R * (1 + 0.35 * pulse), 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
    if (label) {
      const labelSize = Math.max(15, Math.round(unit * 0.046))
      ctx.font = '700 ' + labelSize + 'px ' + family
      const padX = labelSize * 0.75
      const padY = labelSize * 0.42
      const pillW = ctx.measureText(label).width + padX * 2
      const pillH = labelSize + padY * 2
      const goRight = tx < W * 0.56
      const goDown = ty < H * 0.55
      let px = goRight ? tx + R * 1.35 : tx - R * 1.35 - pillW
      let py = goDown ? ty + R * 0.9 : ty - R * 0.9 - pillH
      px = Math.max(W * 0.04, Math.min(W * 0.96 - pillW, px))
      py = Math.max(H * 0.06, Math.min(H * 0.94 - pillH, py))
      const pillCx = px + pillW / 2
      const pillCy = py + pillH / 2
      const edgeX = px + (goRight ? 0 : pillW)
      const edgeY = py + (goDown ? 0 : pillH)
      const ang = Math.atan2(ty - edgeY, tx - edgeX)
      const startX = edgeX + Math.cos(ang) * Math.min(10, pillH * 0.18)
      const startY = edgeY + Math.sin(ang) * Math.min(10, pillH * 0.18)
      const endX = tx - Math.cos(ang) * (R + labelSize * 0.25)
      const endY = ty - Math.sin(ang) * (R + labelSize * 0.25)
      const lineProg = easeOut(clamp((time - 0.3) / 0.5))
      if (lineProg > 0) {
        ctx.save()
        ctx.strokeStyle = accent
        ctx.fillStyle = accent
        ctx.lineWidth = Math.max(2.5, labelSize * 0.14)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(startX, startY)
        ctx.lineTo(startX + (endX - startX) * lineProg, startY + (endY - startY) * lineProg)
        ctx.stroke()
        if (lineProg > 0.75) {
          const ah = labelSize * 0.62
          const drawAng = Math.atan2(endY - startY, endX - startX)
          ctx.beginPath()
          ctx.moveTo(endX, endY)
          ctx.lineTo(endX - Math.cos(drawAng - 0.45) * ah, endY - Math.sin(drawAng - 0.45) * ah)
          ctx.lineTo(endX - Math.cos(drawAng + 0.45) * ah, endY - Math.sin(drawAng + 0.45) * ah)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
      const pillProg = easeOut(clamp((time - 0.45) / 0.4))
      if (pillProg > 0) {
        ctx.save()
        ctx.globalAlpha = pillProg
        ctx.translate(0, (1 - pillProg) * labelSize * 0.5)
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.roundRect(px, py, pillW, pillH, pillH * 0.3)
        ctx.fill()
        ctx.font = '700 ' + labelSize + 'px ' + family
        ctx.fillStyle = '#111827'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, pillCx, pillCy + labelSize * 0.04)
        ctx.restore()
      }
    }
  },
  dispose() {},
})
`,$s={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898\uFF08\u53EF\u7A7A\uFF09",type:"string",default:"\u6B63\u5728\u64AD\u653E"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#a78bfa"}],params:[{key:"bars",label:"\u67F1\u6570\u91CF",type:"number",min:16,max:64,step:4,default:36},{key:"style",label:"\u6837\u5F0F",type:"enum",options:["bars","mirror","circle"],default:"bars"}]},Ns=`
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
    const accent = String(p.accent ?? '#a78bfa')
    const style = String(p.style ?? 'bars')
    const count = Math.max(8, Math.min(64, Math.round(Number(p.bars ?? 36))))
    const title = String(p.title ?? '').trim()
    const alphaIn = easeOut(clamp(time / 0.4))
    const hash = function (n) {
      let x = Math.imul((n + 1) >>> 0, 2654435761) >>> 0
      x ^= x >>> 16
      x = Math.imul(x, 2246822519) >>> 0
      x ^= x >>> 13
      x = Math.imul(x, 3266489917) >>> 0
      x ^= x >>> 16
      return (x >>> 0) / 4294967296
    }
    const levelAt = function (i, t) {
      const ph = hash(i) * 6.283
      const a = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 0.42 + ph * 0.3)
      const b = 0.5 + 0.5 * Math.sin(t * 3.7 + i * 0.77 + ph)
      const c = 0.5 + 0.5 * Math.sin(t * 1.1 + ph * 2.1)
      return clamp(0.16 + 0.55 * a * (0.45 + 0.55 * b) + 0.2 * c)
    }
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (style === 'circle') {
      const cx = W / 2
      const cy = H * 0.46
      const R = Math.min(W, H) * 0.22
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2
        const lv = levelAt(i, time)
        const len = R * (0.18 + lv * 0.55)
        const r0 = R
        const r1 = R + len
        const x0 = cx + Math.cos(ang) * r0
        const y0 = cy + Math.sin(ang) * r0
        const x1 = cx + Math.cos(ang) * r1
        const y1 = cy + Math.sin(ang) * r1
        ctx.strokeStyle = accent
        ctx.globalAlpha = alphaIn * (0.35 + 0.65 * lv)
        ctx.lineWidth = Math.max(3, R * 0.035)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
      ctx.globalAlpha = alphaIn
      ctx.lineWidth = Math.max(2, R * 0.022)
      ctx.strokeStyle = accent
      ctx.beginPath()
      ctx.arc(cx, cy, R * 0.84, 0, Math.PI * 2)
      ctx.stroke()
      const pulse = 0.85 + 0.15 * Math.sin(time * 3.1)
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(cx, cy, R * 0.16 * pulse, 0, Math.PI * 2)
      ctx.fill()
      if (title) {
        const ts = Math.max(14, Math.round(H * 0.042))
        ctx.font = '600 ' + ts + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.82)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(title, cx, cy + R * 1.92)
      }
    } else {
      const left = W * 0.1
      const right = W * 0.9
      const areaW = right - left
      const cy = style === 'mirror' ? H * 0.55 : H * 0.52
      const maxH = H * 0.34
      const step = areaW / count
      const barW = Math.max(2, step * 0.58)
      const hs = String(accent).replace('#', '')
      const fullHex = hs.length === 3 ? hs.split('').map(function (c) { return c + c }).join('') : hs
      const cn = parseInt(fullHex, 16)
      const rgb = isFinite(cn) && fullHex.length === 6 ? [(cn >> 16) & 255, (cn >> 8) & 255, cn & 255] : [167, 139, 250]
      const accentSoft = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.32)'
      for (let i = 0; i < count; i++) {
        const lv = levelAt(i, time)
        const h = Math.max(4, maxH * lv)
        const x = left + i * step + (step - barW) / 2
        const grad = ctx.createLinearGradient(0, cy - h, 0, cy + (style === 'mirror' ? h : 0))
        grad.addColorStop(0, accent)
        grad.addColorStop(1, accentSoft)
        ctx.fillStyle = grad
        ctx.globalAlpha = alphaIn * (0.55 + 0.45 * lv)
        ctx.beginPath()
        if (style === 'mirror') {
          ctx.roundRect(x, cy - h, barW, h * 2, barW / 2)
        } else {
          ctx.roundRect(x, cy - h, barW, h, barW / 2)
        }
        ctx.fill()
      }
      if (title) {
        const ts = Math.max(14, Math.round(H * 0.042))
        ctx.globalAlpha = alphaIn
        ctx.font = '600 ' + ts + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.78)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(title, W / 2, H * 0.86)
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`,_s={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u6E20\u9053\u5360\u6BD4"},{key:"data",label:"\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`\u81EA\u7136\u6D41\u91CF|45
\u641C\u7D22|30
\u793E\u4EA4\u5A92\u4F53|25`},{key:"unit",label:"\u5355\u4F4D",type:"string",default:"%"},{key:"centerLabel",label:"\u4E2D\u5FC3\u8BF4\u660E",type:"string",default:"\u603B\u8BA1"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"duration",label:"\u7ED8\u5236\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.4},{key:"thickness",label:"\u73AF\u539A\u5EA6",type:"number",min:.15,max:.45,step:.05,default:.28}]},Bs=`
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
    const accent = String(p.accent ?? '#38bdf8')
    const unit = String(p.unit ?? '')
    const centerLabel = String(p.centerLabel ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.4))
    const thickness = clamp(Number(p.thickness ?? 0.28))
    const toNum = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? Math.max(0, n) : 0
    }
    const rows = []
    const lines = String(p.data ?? '').split('\\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sep = trimmed.indexOf('|')
      const label = sep >= 0 ? trimmed.slice(0, sep).trim() : trimmed
      const value = sep >= 0 ? toNum(trimmed.slice(sep + 1)) : toNum(trimmed)
      rows.push({ label: label, value: value })
      if (rows.length >= 8) break
    }
    if (rows.length === 0) return
    let total = 0
    for (const r of rows) total += r.value
    if (total <= 0) total = 1
    const palette = [accent, '#f59e0b', '#a78bfa', '#34d399', '#fb7185', '#fde047', '#60a5fa', '#f472b6']
    const alphaIn = easeOut(clamp(time / 0.35))
    const prog = easeOut(clamp(time / duration))
    const title = String(p.title ?? '')
    const portrait = H > W * 1.15
    ctx.save()
    ctx.globalAlpha = alphaIn
    const titleSize = Math.max(18, Math.round(H * 0.055))
    ctx.font = '800 ' + titleSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.textAlign = portrait ? 'center' : 'left'
    if (title) ctx.fillText(title, portrait ? W / 2 : W * 0.1, H * 0.15)
    const cx = portrait ? W / 2 : W * 0.33
    const cy = portrait ? H * 0.39 : H * 0.52
    const R = Math.min(W * (portrait ? 0.2 : 0.16), H * 0.25)
    const ringW = R * thickness
    const ringR = R - ringW / 2
    const holeR = ringR - ringW / 2
    ctx.lineWidth = ringW
    ctx.lineCap = 'butt'
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2)
    ctx.stroke()
    const gap = rows.length > 1 ? 0.018 : 0
    let start = -Math.PI / 2
    const totalSweep = Math.PI * 2 * prog
    let remaining = totalSweep
    for (let i = 0; i < rows.length; i++) {
      const frac = rows[i].value / total
      const full = frac * Math.PI * 2
      const draw = Math.max(0, Math.min(remaining, full))
      if (draw <= 0.0001) break
      const a0 = start + gap / 2
      const a1 = start + Math.max(0.001, draw - gap / 2)
      ctx.strokeStyle = palette[i % palette.length]
      ctx.beginPath()
      ctx.arc(cx, cy, ringR, a0, a1)
      ctx.stroke()
      remaining -= full
      start += full
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const centerBig = Math.round(total * prog) + unit
    const maxCenterW = holeR * 1.55
    let bigSize = Math.max(14, Math.round(holeR * 0.62))
    ctx.font = '800 ' + bigSize + 'px ' + family
    while (bigSize > 10 && ctx.measureText(centerBig).width > maxCenterW) {
      bigSize = Math.round(bigSize * 0.92)
      ctx.font = '800 ' + bigSize + 'px ' + family
    }
    const labSize = centerLabel ? Math.max(10, Math.round(holeR * 0.24)) : 0
    const blockH = bigSize + (centerLabel ? labSize * 1.3 : 0)
    const bigY = cy - blockH / 2 + bigSize * 0.5
    ctx.fillStyle = '#ffffff'
    ctx.fillText(centerBig, cx, bigY)
    if (centerLabel) {
      ctx.font = '500 ' + labSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.65)'
      ctx.fillText(centerLabel, cx, bigY + bigSize * 0.5 + labSize * 0.6)
    }
    const legendTop = portrait ? H * 0.58 : cy - (rows.length * Math.min(H * 0.085, 56)) / 2
    const legendX = portrait ? W * 0.16 : W * 0.58
    const legendW = portrait ? W * 0.68 : W * 0.34
    const legendRow = Math.min(H * 0.085, 56)
    const legendText = Math.max(12, Math.round(Math.min(H * 0.042, legendRow * 0.52)))
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const rp = easeOut(clamp((time - 0.15 - i * 0.06) / 0.5))
      if (rp <= 0) continue
      const ly = legendTop + i * legendRow + legendRow / 2
      const share = Math.round((row.value / total) * 100 * rp)
      ctx.save()
      ctx.globalAlpha = alphaIn * rp
      ctx.fillStyle = palette[i % palette.length]
      ctx.beginPath()
      ctx.roundRect(legendX, ly - legendRow * 0.16, legendText * 0.55, legendRow * 0.32, legendText * 0.12)
      ctx.fill()
      ctx.font = '500 ' + legendText + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(row.label, legendX + legendText * 0.95, ly)
      ctx.textAlign = 'right'
      ctx.font = '700 ' + legendText + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.fillText(share + unit, legendX + legendW, ly)
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`,Ls={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"date",label:"\u65E5\u671F",type:"string",default:"2026.12.23"},{key:"time",label:"\u65F6\u95F4",type:"string",default:"18:30"},{key:"location",label:"\u5730\u70B9",type:"string",default:"\u4E0A\u6D77 \xB7 \u5916\u6EE9"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f43f5e"}],params:[{key:"rec",label:"\u5F55\u5236\u7EA2\u70B9",type:"boolean",default:!0},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:3,step:.1,default:.8}]},Gs=`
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
    const accent = String(p.accent ?? '#f43f5e')
    const date = String(p.date ?? '').trim()
    const timeText = String(p.time ?? '').trim()
    const location = String(p.location ?? '').trim()
    const duration = Math.max(0.15, Number(p.duration ?? 0.8))
    if (!date && !timeText && !location) return
    const x0 = W * 0.06
    const y0 = H * 0.1
    const timeSize = Math.max(20, Math.round(H * 0.062))
    const dateSize = Math.max(11, Math.round(H * 0.032))
    const locSize = Math.max(13, Math.round(H * 0.038))
    const dotR = Math.max(4, H * 0.009)
    const measureW = function (text, size, weight) {
      ctx.font = weight + ' ' + size + 'px ' + family
      return ctx.measureText(text).width
    }
    const timeW = timeText ? measureW(timeText, timeSize, '700') : 0
    const dateW = date ? measureW(date, dateSize, '500') : 0
    const locW = location ? measureW(location, locSize, '500') : 0
    const dotBlock = p.rec !== false ? dotR * 3.2 : 0
    const row1W = dotBlock + timeW + (date ? dateSize * 0.9 + dateW : 0)
    const padX = timeSize * 0.55
    const padY = timeSize * 0.35
    const panelW = Math.min(W * 0.88, Math.max(row1W, locW + locSize) + padX * 2)
    const row1H = timeSize * 1.05
    const row2H = location ? locSize * 1.6 : 0
    const panelH = padY * 2 + row1H + row2H
    const enter = easeOut(clamp(time / duration))
    ctx.save()
    ctx.globalAlpha = enter
    ctx.translate(-(1 - enter) * W * 0.06, 0)
    ctx.fillStyle = 'rgba(0,0,0,0.42)'
    ctx.beginPath()
    ctx.roundRect(x0, y0, panelW, panelH, H * 0.02)
    ctx.fill()
    ctx.lineWidth = Math.max(1, H * 0.0018)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(x0, y0 + H * 0.012, Math.max(3, W * 0.004), panelH - H * 0.024, W * 0.002)
    ctx.fill()
    let cx = x0 + padX
    const row1Y = y0 + padY + row1H / 2
    if (p.rec !== false) {
      const pulse = 0.75 + 0.25 * Math.abs(Math.sin(time * 4.5))
      ctx.fillStyle = accent
      ctx.shadowColor = accent
      ctx.shadowBlur = dotR * 2.2
      ctx.beginPath()
      ctx.arc(cx + dotR, row1Y, dotR * pulse, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.shadowColor = 'transparent'
      cx += dotBlock
    }
    if (timeText) {
      ctx.font = '700 ' + timeSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(timeText, cx, row1Y)
      cx += timeW + dateSize * 0.9
    }
    if (date) {
      ctx.font = '500 ' + dateSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(date, cx, row1Y + timeSize * 0.12)
    }
    if (location) {
      const lp = easeOut(clamp((time - duration * 0.35) / Math.max(0.2, duration * 0.65)))
      if (lp > 0) {
        ctx.save()
        ctx.globalAlpha = enter * lp
        ctx.font = '500 ' + locSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(location, x0 + padX, y0 + padY + row1H + row2H * 0.42)
        ctx.restore()
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`,js={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4E3B\u6807\u9898",type:"string",default:"OPEN MIC"},{key:"subline",label:"\u526F\u6807\u9898",type:"string",default:"\u4ECA\u665A 20:00"},{key:"accent",label:"\u9713\u8679\u8272",type:"color",default:"#22d3ee"}],params:[{key:"flicker",label:"\u95EA\u70C1",type:"boolean",default:!0},{key:"glitch",label:"\u6545\u969C\u9519\u4F4D",type:"boolean",default:!0}]},Us=`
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
    const accent = String(p.accent ?? '#22d3ee')
    const headline = String(p.headline ?? '').trim()
    if (!headline) return
    const subline = String(p.subline ?? '').trim()
    const useFlicker = p.flicker !== false
    const useGlitch = p.glitch !== false
    const enter = easeOut(clamp(time / 0.5))
    let alpha = enter
    if (useFlicker && time > 0.5) {
      const dip = Math.sin(time * 27.3) * Math.sin(time * 11.7)
      if (dip > 0.86) alpha *= 0.55
      else alpha *= 0.9 + 0.1 * Math.sin(time * 39.1)
    }
    let size = Math.max(26, Math.round(H * 0.14))
    ctx.font = '900 ' + size + 'px ' + family
    while (size > 20 && ctx.measureText(headline).width > W * 0.86) {
      size = Math.round(size * 0.94)
      ctx.font = '900 ' + size + 'px ' + family
    }
    const cy = subline ? H * 0.44 : H * 0.5
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const scale = 0.92 + 0.08 * enter
    ctx.translate(W / 2, cy)
    ctx.scale(scale, scale)
    const glitchOn = useGlitch && Math.sin(time * 19.7) * Math.sin(time * 7.3) > 0.72
    const jitter = glitchOn ? size * 0.035 : size * 0.008
    ctx.save()
    ctx.globalAlpha = alpha * 0.55
    ctx.fillStyle = '#f0abfc'
    ctx.fillText(headline, -jitter, size * 0.02)
    ctx.fillStyle = '#67e8f9'
    ctx.fillText(headline, jitter, -size * 0.02)
    ctx.restore()
    ctx.shadowColor = accent
    ctx.shadowBlur = size * 0.38
    ctx.fillStyle = accent
    ctx.fillText(headline, 0, 0)
    ctx.shadowBlur = size * 0.16
    ctx.fillStyle = '#ffffff'
    ctx.fillText(headline, 0, 0)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    const barProg = easeOut(clamp((time - 0.45) / 0.6))
    const barW = Math.min(W * 0.32, size * 4.5) * barProg
    const barH = Math.max(3, size * 0.055)
    if (barW > 1) {
      ctx.shadowColor = accent
      ctx.shadowBlur = barH * 3
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(-barW / 2, size * 0.78, barW, barH, barH / 2)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    ctx.restore()
    if (subline) {
      const sp = easeOut(clamp((time - 0.7) / 0.6))
      if (sp > 0) {
        ctx.save()
        ctx.globalAlpha = alpha * sp
        const ss = Math.max(14, Math.round(H * 0.045))
        ctx.font = '600 ' + ss + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(subline, W / 2, cy + size * 1.15)
        ctx.restore()
      }
    }
  },
  dispose() {},
})
`,Ks={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u7EFC\u5408\u8BC4\u5206"},{key:"score",label:"\u5206\u6570",type:"number",default:4.6},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#fbbf24"}],params:[{key:"max",label:"\u6EE1\u5206",type:"number",min:1,max:10,step:1,default:5},{key:"duration",label:"\u52A8\u753B\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:6,step:.1,default:1.2}]},Xs=`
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
    const accent = String(p.accent ?? '#fbbf24')
    const title = String(p.title ?? '').trim()
    const max = Math.max(1, Math.min(10, Math.round(Number(p.max ?? 5))))
    const target = clamp(Number(p.score ?? 0) / max) * max
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const prog = easeOut(clamp(time / duration))
    const current = target * prog
    const alphaIn = easeOut(clamp(time / 0.3))
    const cx = W / 2
    const cy = H * 0.48
    ctx.save()
    ctx.globalAlpha = alphaIn
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (title) {
      const titleSize = Math.max(14, Math.round(H * 0.042))
      ctx.font = '600 ' + titleSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillText(title, cx, cy - H * 0.15)
    }
    const scoreSize = Math.max(34, Math.round(H * 0.15))
    const scoreText = (Math.round(current * 10) / 10).toFixed(1)
    ctx.font = '800 ' + scoreSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = accent
    ctx.shadowBlur = scoreSize * 0.2
    const scoreW = ctx.measureText(scoreText).width
    const maxSize = Math.max(14, Math.round(scoreSize * 0.34))
    ctx.font = '600 ' + maxSize + 'px ' + family
    const maxText = '/' + max
    const maxW = ctx.measureText(maxText).width
    const totalW = scoreW + maxSize * 0.35 + maxW
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.font = '800 ' + scoreSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.fillText(scoreText, cx - totalW / 2, cy - H * 0.04)
    ctx.font = '600 ' + maxSize + 'px ' + family
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillText(maxText, cx - totalW / 2 + scoreW + maxSize * 0.35, cy - H * 0.04 + scoreSize * 0.22)
    const starCount = max
    const spacing = Math.min(W * 0.11, H * 0.1, (W * 0.82) / Math.max(1, starCount))
    const starR = spacing * 0.42
    const rowW = (starCount - 1) * spacing
    const rowY = cy + H * 0.09
    const drawStar = function (x, y, r) {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + i * Math.PI / 5
        const rad = i % 2 === 0 ? r : r * 0.45
        const px = x + Math.cos(ang) * rad
        const py = y + Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
    }
    for (let i = 0; i < starCount; i++) {
      const sx = cx - rowW / 2 + i * spacing
      const pop = easeOut(clamp((time - i * 0.08) / 0.35))
      ctx.save()
      ctx.translate(sx, rowY)
      ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop)
      ctx.globalAlpha = alphaIn * clamp(pop * 1.4)
      drawStar(0, 0, starR)
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.fill()
      const fillFrac = clamp(current - i)
      if (fillFrac > 0) {
        ctx.save()
        drawStar(0, 0, starR)
        ctx.clip()
        ctx.fillStyle = accent
        ctx.fillRect(-starR, -starR, starR * 2 * fillFrac, starR * 2)
        ctx.restore()
        drawStar(0, 0, starR)
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(1.5, starR * 0.08)
        ctx.stroke()
      }
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`,Ys={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u4E3B\u56FE",type:"asset",default:""},{key:"background",label:"\u80CC\u666F\u5C42\uFF08\u53EF\u9009\uFF09",type:"asset",default:""},{key:"foreground",label:"\u524D\u666F\u5C42\uFF08\u53EF\u9009\uFF0C\u900F\u660E PNG\uFF09",type:"asset",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"move",label:"\u8FD0\u955C",type:"enum",options:["push-in","pull-out","pan-left","pan-right","drift"],default:"push-in"},{key:"strength",label:"\u5E45\u5EA6",type:"number",min:.4,max:2,step:.1,default:1},{key:"duration",label:"\u8FD0\u955C\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:20,step:.1,default:4},{key:"dim",label:"\u538B\u6697\u7A0B\u5EA6",type:"number",min:0,max:.8,step:.05,default:.12}]},qs=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const load = async function (ref) {
      if (!ref || typeof host.loadImage !== 'function') return null
      try { return await host.loadImage(String(ref)) } catch (_) { return null }
    }
    this.layers = {
      bg: await load(params.background),
      main: await load(params.image),
      fg: await load(params.foreground),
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
    const smooth = function (t) { return t * t * (3 - 2 * t) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const move = String(p.move ?? 'push-in')
    const strength = Math.max(0.1, Math.min(3, Number(p.strength ?? 1)))
    const duration = Math.max(0.1, Number(p.duration ?? 4))
    const dim = clamp(Number(p.dim ?? 0.12))
    const k = smooth(clamp(time / duration))
    let zoom = 1
    let panX = 0
    let panY = 0
    if (move === 'push-in') zoom = 1 + 0.26 * strength * k
    else if (move === 'pull-out') zoom = 1 + 0.26 * strength * (1 - k)
    else if (move === 'pan-left') panX = (0.5 - k) * 0.14 * strength
    else if (move === 'pan-right') panX = (k - 0.5) * 0.14 * strength
    else {
      zoom = 1 + 0.12 * strength * k
      panX = Math.sin(time * 0.35) * 0.03 * strength
      panY = (k - 0.5) * 0.05 * strength
    }
    const drawLayer = function (img, depth, contain) {
      if (!img) return
      const sc = 1 + (zoom - 1) * depth
      const ox = panX * depth * W
      const oy = panY * depth * H
      const fit = contain ? Math.min(W / img.width, H / img.height) : Math.max(W / img.width, H / img.height)
      const dw = img.width * fit * sc
      const dh = img.height * fit * sc
      ctx.drawImage(img, (W - dw) / 2 + ox, (H - dh) / 2 + oy, dw, dh)
    }
    const layers = this.layers || {}
    if (layers.bg) {
      drawLayer(layers.bg, 0.55, false)
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, '#0b1220')
      g.addColorStop(0.6, '#111827')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    if (layers.main) {
      drawLayer(layers.main, 1, false)
    } else {
      ctx.save()
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.008)
      ctx.beginPath()
      ctx.arc(W / 2, H * 0.42, Math.min(W, H) * 0.13, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + Math.round(Math.min(W, H) * 0.06) + 'px ' + family
      ctx.fillText('IMAGE PARALLAX', W / 2, H * 0.42)
      ctx.restore()
    }
    if (dim > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + dim.toFixed(3) + ')'
      ctx.fillRect(0, 0, W, H)
    }
    if (layers.fg) drawLayer(layers.fg, 1.55, true)
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.78)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.42)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
  },
  dispose() {
    const layers = this.layers || {}
    for (const key of ['bg', 'main', 'fg']) {
      const img = layers[key]
      if (img && typeof img.close === 'function') img.close()
    }
    this.layers = null
  },
})
`,Vs={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"logo",label:"Logo \u56FE\u7247\uFF08PNG\uFF0C\u53EF\u7A7A\uFF09",type:"asset",default:""},{key:"name",label:"\u54C1\u724C\u540D\uFF08\u65E0 Logo \u65F6\u4F7F\u7528\uFF09",type:"string",default:"VIVAT"},{key:"tagline",label:"\u526F\u6807\u9898",type:"string",default:"AI VIDEO AGENT"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"duration",label:"\u63ED\u793A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1.2},{key:"spin",label:"\u6446\u52A8\u901F\u5EA6",type:"number",min:0,max:2,step:.1,default:.35}]},Js=`
(function () {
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
  function logoTexture(T, bitmap, name, tagline, accent, family) {
    const cw = 1024
    const ch = 512
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    if (bitmap) {
      const maxW = 840
      const maxH = 320
      const fit = Math.min(maxW / bitmap.width, maxH / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, (cw - dw) / 2, 62 + (maxH - dh) / 2, dw, dh)
    } else {
      let size = 220
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '800 ' + size + 'px ' + family
      while (size > 40 && ctx.measureText(name).width > 860) {
        size = Math.round(size * 0.92)
        ctx.font = '800 ' + size + 'px ' + family
      }
      ctx.shadowColor = accent
      ctx.shadowBlur = size * 0.25
      ctx.fillStyle = '#ffffff'
      ctx.fillText(name, cw / 2, 205)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    const barW = 120
    const barH = 8
    roundRectPath(ctx, cw / 2 - barW / 2, 396, barW, barH, barH / 2)
    ctx.fillStyle = accent
    ctx.fill()
    if (tagline) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '600 40px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.fillText(tagline, cw / 2, 450)
    }
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')
      const name = String(params.name ?? '')
      const tagline = String(params.tagline ?? '').trim()
      let logoBitmap = null
      if (params.logo && typeof host.loadImage === 'function') {
        try { logoBitmap = await host.loadImage(String(params.logo)) } catch (_) { logoBitmap = null }
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const camera = new T.PerspectiveCamera(36, aspect, 0.1, 100)
      camera.position.set(0, 0, Math.max(3.3, 4.4 / Math.max(0.25, aspect)))
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      const plaqueGeo = new T.ExtrudeGeometry(roundedShape(T, 2.62, 1.36, 0.16), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
        curveSegments: 12,
        steps: 1,
      })
      plaqueGeo.translate(0, 0, -0.04)
      const plaqueMat = new T.MeshStandardMaterial({
        color: new T.Color(0x0b1220),
        roughness: 0.2,
        metalness: 0.45,
        transparent: true,
        opacity: 0.72,
      })
      const plaque = new T.Mesh(plaqueGeo, plaqueMat)
      group.add(plaque)
      this.disposables.push(plaqueGeo, plaqueMat)
      this.plaqueMat = plaqueMat
      const texture = logoTexture(T, logoBitmap, name, tagline, accent, family)
      if (logoBitmap && typeof logoBitmap.close === 'function') logoBitmap.close()
      const logoGeo = new T.PlaneGeometry(2.34, 1.17)
      const logoMat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })
      const logo = new T.Mesh(logoGeo, logoMat)
      logo.position.z = 0.08
      logo.renderOrder = 2
      group.add(logo)
      this.disposables.push(texture, logoGeo, logoMat)
      this.logoMat = logoMat
      const ringGeo = new T.TorusGeometry(1.5, 0.018, 12, 96)
      const ringMat = new T.MeshBasicMaterial({ color: new T.Color(accent), transparent: true, opacity: 0.62 })
      const ring = new T.Mesh(ringGeo, ringMat)
      ring.position.z = -0.06
      group.add(ring)
      this.ring = ring
      this.ringMat = ringMat
      this.disposables.push(ringGeo, ringMat)
      const ringGeo2 = new T.TorusGeometry(1.68, 0.01, 10, 96)
      const ringMat2 = new T.MeshBasicMaterial({ color: new T.Color(accent), transparent: true, opacity: 0.25 })
      const ring2 = new T.Mesh(ringGeo2, ringMat2)
      ring2.position.z = -0.07
      group.add(ring2)
      this.ring2 = ring2
      this.ringMat2 = ringMat2
      this.disposables.push(ringGeo2, ringMat2)
      const key = new T.DirectionalLight(0xffffff, 2.2)
      key.position.set(3, 4, 5)
      scene.add(key)
      const rim = new T.PointLight(new T.Color(accent), 14, 14)
      rim.position.set(-3, 2, 4)
      scene.add(rim)
      scene.add(new T.AmbientLight(0xffffff, 0.8))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const dur = Math.max(0.2, Number(p.duration ?? 1.2))
      const speed = Math.max(0, Number(p.spin ?? 0.35))
      const enter = clamp(time / dur)
      const eased = easeOut(enter)
      const scale = 0.72 + 0.28 * back(enter)
      this.group.scale.setScalar(scale)
      this.group.rotation.y = (1 - eased) * -0.7 + Math.sin(time * speed) * 0.22
      this.group.rotation.x = Math.sin(time * speed * 0.8) * 0.08
      this.group.position.y = Math.sin(time * speed * 1.1) * 0.05
      this.ring.rotation.z = time * speed * 0.9
      this.ring2.rotation.z = -time * speed * 0.6
      const a = easeOut(clamp(time / 0.4))
      this.plaqueMat.opacity = 0.72 * a
      this.logoMat.opacity = a
      this.ringMat.opacity = 0.62 * a
      this.ringMat2.opacity = 0.25 * a
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`,Zs={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u7167\u7247",type:"asset",default:""},{key:"caption",label:"\u56FE\u7247\u8BF4\u660E",type:"string",default:"MEMORY \xB7 2026"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"motion",label:"\u52A8\u6548",type:"enum",options:["float","swing","flip"],default:"float"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1}]},Qs=`
(function () {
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
  function photoTexture(T, bitmap, caption, accent, family) {
    const cw = 900
    const ch = 1120
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    roundRectPath(ctx, 0, 0, cw, ch, 52)
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
    const px = 54
    const py = 54
    const pw = 792
    const ph = 792
    ctx.save()
    roundRectPath(ctx, px, py, pw, ph, 28)
    ctx.clip()
    if (bitmap) {
      const fit = Math.max(pw / bitmap.width, ph / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
    } else {
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph)
      g.addColorStop(0, '#1e293b')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(px, py, pw, ph)
      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      ctx.font = '700 64px ' + family
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PHOTO', px + pw / 2, py + ph / 2)
    }
    ctx.restore()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let capSize = 54
    ctx.font = '700 ' + capSize + 'px ' + family
    while (capSize > 24 && ctx.measureText(caption).width > pw - 40) {
      capSize = Math.round(capSize * 0.92)
      ctx.font = '700 ' + capSize + 'px ' + family
    }
    ctx.fillStyle = '#0f172a'
    ctx.fillText(caption, cw / 2, 906)
    roundRectPath(ctx, cw / 2 - 54, 966, 108, 8, 4)
    ctx.fillStyle = accent
    ctx.fill()
    ctx.font = '600 30px ' + family
    ctx.fillStyle = 'rgba(15,23,42,0.5)'
    ctx.fillText('CAPTURED MOMENT', cw / 2, 1030)
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#f59e0b')
      let bitmap = null
      if (params.image && typeof host.loadImage === 'function') {
        try { bitmap = await host.loadImage(String(params.image)) } catch (_) { bitmap = null }
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      camera.position.set(0, 0, Math.max(3.2, 3.8 / Math.max(0.25, aspect)))
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      const W = 1.62
      const H = 2.0
      const bodyGeo = new T.ExtrudeGeometry(roundedShape(T, W, H, 0.14), {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
        curveSegments: 12,
        steps: 1,
      })
      bodyGeo.translate(0, 0, -0.03)
      const bodyMat = new T.MeshStandardMaterial({ color: new T.Color(0xf1f5f9), roughness: 0.35, metalness: 0.05 })
      const body = new T.Mesh(bodyGeo, bodyMat)
      group.add(body)
      this.disposables.push(bodyGeo, bodyMat)
      const texture = photoTexture(T, bitmap, String(params.caption ?? ''), accent, family)
      if (bitmap && typeof bitmap.close === 'function') bitmap.close()
      const faceGeo = new T.PlaneGeometry(W, H)
      const faceMat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })
      const face = new T.Mesh(faceGeo, faceMat)
      face.position.z = 0.055
      face.renderOrder = 2
      group.add(face)
      this.disposables.push(texture, faceGeo, faceMat)
      this.faceMat = faceMat
      const shadowGeo = new T.PlaneGeometry(W * 1.12, H * 1.12)
      const shadowMat = new T.MeshBasicMaterial({ color: new T.Color(0x000000), transparent: true, opacity: 0.32, depthWrite: false })
      const shadow = new T.Mesh(shadowGeo, shadowMat)
      shadow.position.z = -0.09
      group.add(shadow)
      this.disposables.push(shadowGeo, shadowMat)
      const key = new T.DirectionalLight(0xffffff, 2.1)
      key.position.set(3, 4, 5)
      scene.add(key)
      scene.add(new T.AmbientLight(0xffffff, 0.85))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const motion = String(p.motion ?? 'float')
      const dur = Math.max(0.2, Number(p.duration ?? 1))
      const enter = clamp(time / dur)
      let scale = 0.72 + 0.28 * back(enter)
      if (motion === 'float') {
        this.group.rotation.y = Math.sin(time * 0.9) * 0.32
        this.group.rotation.x = Math.sin(time * 0.7) * 0.12
        this.group.position.y = Math.sin(time * 0.8) * 0.06
      } else if (motion === 'swing') {
        this.group.rotation.y = Math.sin(time * 1.1) * 0.82
        this.group.rotation.z = Math.sin(time * 1.1) * 0.06
        this.group.position.y = Math.sin(time * 1.1) * 0.03
      } else {
        const flipEase = easeOut(clamp(time / Math.max(0.3, dur)))
        this.group.rotation.y = (1 - flipEase) * Math.PI * 0.9 + Math.sin(time * 0.9) * 0.16
        this.group.rotation.x = Math.sin(time * 0.7) * 0.06
        this.group.position.y = Math.sin(time * 0.8) * 0.04
        scale = 0.82 + 0.18 * flipEase
      }
      this.group.scale.setScalar(scale)
      this.faceMat.opacity = easeOut(clamp(time / 0.3))
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`,tc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u4EA7\u54C1\u56FE\uFF08\u900F\u660E PNG \u66F4\u4F73\uFF09",type:"asset",default:""},{key:"title",label:"\u6807\u9898",type:"string",default:"\u65B0\u54C1\u9996\u53D1"},{key:"price",label:"\u4EF7\u683C / \u6807\u7B7E",type:"string",default:"\xA5199"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"mode",label:"\u60AC\u6D6E\u65B9\u5F0F",type:"enum",options:["float","pulse","swing"],default:"float"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1}]},ec=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.product = null
    if (params.image && typeof host.loadImage === 'function') {
      try { this.product = await host.loadImage(String(params.image)) } catch (_) { this.product = null }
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
    const accent = String(p.accent ?? '#38bdf8')
    const mode = String(p.mode ?? 'float')
    const dur = Math.max(0.2, Number(p.duration ?? 1))
    const enter = easeOut(clamp(time / 0.4))
    const cx = W / 2
    const floorY = H * 0.74
    const bg = ctx.createRadialGradient(cx, H * 0.5, H * 0.05, cx, H * 0.6, Math.max(W, H) * 0.75)
    bg.addColorStop(0, 'rgba(30,41,59,0.95)')
    bg.addColorStop(0.55, '#0b1220')
    bg.addColorStop(1, '#05070d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)
    const glow = ctx.createRadialGradient(cx, floorY, 10, cx, floorY, Math.min(W, H) * 0.5)
    glow.addColorStop(0, accent)
    glow.addColorStop(0.35, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.globalAlpha = 0.28 * enter
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    // pedestal
    const pedW = Math.min(W * 0.46, H * 0.62)
    const pedH = pedW * 0.2
    ctx.save()
    ctx.globalAlpha = enter
    ctx.fillStyle = 'rgba(15,23,42,0.9)'
    ctx.beginPath()
    ctx.ellipse(cx, floorY + pedH * 0.55, pedW / 2, pedH / 2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = Math.max(2, H * 0.004)
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.stroke()
    const pulse = 0.85 + 0.15 * Math.sin(time * 2.6)
    ctx.strokeStyle = accent
    ctx.shadowColor = accent
    ctx.shadowBlur = H * 0.03
    ctx.globalAlpha = enter * 0.75 * pulse
    ctx.beginPath()
    ctx.ellipse(cx, floorY + pedH * 0.55, pedW / 2 * pulse, pedH / 2 * pulse, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    // product image
    const pop = back(clamp(time / dur))
    const bob = mode === 'float' ? Math.sin(time * 1.7) * H * 0.012 : 0
    const swing = mode === 'swing' ? Math.sin(time * 1.5) * 0.06 : 0
    const scalePulse = mode === 'pulse' ? 1 + 0.03 * Math.sin(time * 2.8) : 1
    const img = this.product
    const maxH = H * 0.44
    const maxW = W * 0.5
    if (img) {
      const fit = Math.min(maxW / img.width, maxH / img.height)
      const dw = img.width * fit * (0.8 + 0.2 * pop) * scalePulse
      const dh = img.height * fit * (0.8 + 0.2 * pop) * scalePulse
      const cyp = floorY - dh / 2 + bob
      ctx.save()
      ctx.globalAlpha = clamp(pop * 1.3)
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.beginPath()
      ctx.ellipse(cx, floorY + pedH * 0.32, dw * 0.36, pedH * 0.2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.translate(cx, cyp)
      ctx.rotate(swing)
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh)
      ctx.restore()
    } else {
      ctx.save()
      ctx.globalAlpha = pop
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.roundRect(cx - maxW * 0.35, floorY - maxH * 0.8, maxW * 0.7, maxH * 0.75, H * 0.03)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + Math.round(H * 0.055) + 'px ' + family
      ctx.fillText('PRODUCT', cx, floorY - maxH * 0.42)
      ctx.restore()
    }
    // title
    const title = String(p.title ?? '').trim()
    if (title) {
      const ts = Math.max(18, Math.round(H * 0.06))
      ctx.save()
      ctx.globalAlpha = enter
      ctx.font = '800 ' + ts + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = ts * 0.3
      ctx.fillText(title, cx, H * 0.16 + (1 - enter) * H * 0.02)
      ctx.restore()
    }
    // price badge
    const price = String(p.price ?? '').trim()
    if (price) {
      const pp = easeOut(clamp((time - dur * 0.35) / 0.5))
      if (pp > 0) {
        const ps = Math.max(16, Math.round(H * 0.052))
        ctx.save()
        ctx.font = '800 ' + ps + 'px ' + family
        const padX = ps * 0.9
        const w = ctx.measureText(price).width + padX * 2
        const h = ps * 1.6
        const bx = cx - w / 2
        const by = H * 0.84 - h / 2
        ctx.globalAlpha = pp
        ctx.translate(cx, H * 0.84)
        const sc = 0.8 + 0.2 * back(pp)
        ctx.scale(sc, sc)
        ctx.translate(-cx, -H * 0.84)
        ctx.fillStyle = accent
        ctx.shadowColor = accent
        ctx.shadowBlur = h * 0.5
        ctx.beginPath()
        ctx.roundRect(bx, by, w, h, h / 2)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.fillStyle = '#0b1220'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(price, cx, H * 0.84 + ps * 0.04)
        ctx.restore()
      }
    }
  },
  dispose() {
    if (this.product && typeof this.product.close === 'function') this.product.close()
    this.product = null
  },
})
`,nc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"cover",label:"\u4E13\u8F91\u5C01\u9762",type:"asset",default:""},{key:"title",label:"\u6B4C\u66F2 / \u8282\u76EE\u540D",type:"string",default:"Night Drive"},{key:"artist",label:"\u6B4C\u624B / \u4F5C\u8005",type:"string",default:"VIVAT Radio"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f472b6"}],params:[{key:"style",label:"\u6837\u5F0F",type:"enum",options:["vinyl","bars","minimal"],default:"vinyl"},{key:"duration",label:"\u5FAA\u73AF\u5468\u671F\uFF08\u79D2\uFF09",type:"number",min:1,max:30,step:.5,default:5}]},ic=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.cover = null
    if (params.cover && typeof host.loadImage === 'function') {
      try { this.cover = await host.loadImage(String(params.cover)) } catch (_) { this.cover = null }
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
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f472b6')
    const style = String(p.style ?? 'vinyl')
    const dur = Math.max(0.5, Number(p.duration ?? 5))
    const loop = (time % dur) / dur
    const title = String(p.title ?? '').trim()
    const artist = String(p.artist ?? '').trim()
    const cover = this.cover
    const alphaIn = easeOut(clamp(time / 0.45))
    const drawCover = function (x, y, w, h, r) {
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = h * 0.08
      ctx.shadowOffsetY = h * 0.03
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.fillStyle = '#111827'
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.clip()
      if (cover) {
        const fit = Math.max(w / cover.width, h / cover.height)
        const dw = cover.width * fit
        const dh = cover.height * fit
        ctx.drawImage(cover, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
      } else {
        const g = ctx.createLinearGradient(x, y, x + w, y + h)
        g.addColorStop(0, '#1e293b')
        g.addColorStop(1, accent)
        ctx.fillStyle = g
        ctx.fillRect(x, y, w, h)
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = '700 ' + Math.round(h * 0.12) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('ALBUM', x + w / 2, y + h / 2)
      }
      ctx.restore()
      ctx.lineWidth = Math.max(1, h * 0.01)
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.stroke()
    }
    const drawVinyl = function (cx, cy, r) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(time * 0.9)
      const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r)
      g.addColorStop(0, '#1f2937')
      g.addColorStop(1, '#030712')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = Math.max(1, r * 0.015)
      for (let i = 1; i <= 5; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, r * (0.45 + i * 0.09), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#0b1220'
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.06, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    const drawBars = function (x, y, w, h, count) {
      for (let i = 0; i < count; i++) {
        const t = (i + 1) * 12.9898
        const ph = t - Math.floor(t)
        const lv = clamp(0.2 + 0.55 * Math.abs(Math.sin(time * 2.4 + i * 0.55 + ph * 1.3)) * (0.5 + 0.5 * Math.abs(Math.sin(time * 1.3 + i * 0.21))))
        const bw = w / count * 0.55
        const bh = Math.max(3, h * lv)
        const bx = x + i * (w / count) + (w / count - bw) / 2
        ctx.fillStyle = i / count <= loop ? accent : 'rgba(255,255,255,0.24)'
        ctx.beginPath()
        ctx.roundRect(bx, y + (h - bh) / 2, bw, bh, bw / 2)
        ctx.fill()
      }
    }
    const fitText = function (text, size, weight, maxW) {
      let s = size
      ctx.font = weight + ' ' + s + 'px ' + family
      while (s > 11 && ctx.measureText(text).width > maxW) {
        s = Math.round(s * 0.93)
        ctx.font = weight + ' ' + s + 'px ' + family
      }
      return s
    }
    ctx.save()
    ctx.globalAlpha = alphaIn
    ctx.translate(0, (1 - alphaIn) * H * 0.04)
    const landscape = W >= H * 1.05
    if (landscape) {
      const size = Math.min(H * 0.6, W * 0.32)
      const leftX = W * 0.08
      const top = H * 0.5 - size / 2
      if (style === 'vinyl') drawVinyl(leftX + size * 0.86 + Math.sin(time * 0.8) * size * 0.012, H * 0.5, size * 0.34)
      drawCover(leftX, top, size, size, size * 0.06)
      const textX = leftX + size + (style === 'vinyl' ? size * 0.34 : W * 0.045)
      const maxTextW = W - textX - W * 0.08
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const titleSize = fitText(title || ' ', Math.max(20, Math.round(H * 0.075)), '800', maxTextW)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(title, textX, H * 0.34)
      const artistSize = fitText(artist || ' ', Math.max(13, Math.round(H * 0.042)), '500', maxTextW)
      ctx.fillStyle = 'rgba(255,255,255,0.66)'
      ctx.fillText(artist, textX, H * 0.34 + titleSize * 0.95)
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(textX, H * 0.34 + titleSize * 0.95 + artistSize * 0.95, Math.min(maxTextW * 0.2, 120), Math.max(3, H * 0.005), 3)
      ctx.fill()
      const waveY = H * 0.62
      drawBars(textX, waveY, Math.min(maxTextW, W * 0.34), H * 0.11, style === 'bars' ? 26 : 18)
      const trackY = H * 0.78
      const trackW = Math.min(maxTextW, W * 0.34)
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(textX, trackY, trackW, Math.max(4, H * 0.007), 4)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(textX, trackY, Math.max(4, trackW * loop), Math.max(4, H * 0.007), 4)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(textX + trackW * loop, trackY + Math.max(2, H * 0.0035), Math.max(5, H * 0.011), 0, Math.PI * 2)
      ctx.fill()
    } else {
      const size = Math.min(W * 0.56, H * 0.3)
      const leftX = W * 0.5 - size / 2 - (style === 'vinyl' ? size * 0.1 : 0)
      const top = H * 0.14
      if (style === 'vinyl') drawVinyl(leftX + size * 0.86, top + size * 0.5, size * 0.33)
      drawCover(leftX, top, size, size, size * 0.06)
      const textY = top + size + H * 0.09
      const maxW = W * 0.78
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const titleSize = fitText(title || ' ', Math.max(20, Math.round(H * 0.042)), '800', maxW)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(title, W / 2, textY)
      ctx.fillStyle = 'rgba(255,255,255,0.66)'
      ctx.font = '500 ' + Math.round(titleSize * 0.56) + 'px ' + family
      ctx.fillText(artist, W / 2, textY + titleSize * 0.95)
      const waveY = textY + titleSize * 1.9
      drawBars(W * 0.12, waveY, W * 0.76, H * 0.09, style === 'bars' ? 24 : 18)
      const trackY = waveY + H * 0.115
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(W * 0.12, trackY, W * 0.76, Math.max(4, H * 0.004), 4)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(W * 0.12, trackY, Math.max(4, W * 0.76 * loop), Math.max(4, H * 0.004), 4)
      ctx.fill()
    }
    ctx.restore()
  },
  dispose() {
    if (this.cover && typeof this.cover.close === 'function') this.cover.close()
    this.cover = null
  },
})
`,oc={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u5C4F\u5E55\u622A\u56FE / \u753B\u9762",type:"asset",default:""},{key:"title",label:"\u5730\u5740\u680F\u6587\u5B57\uFF08\u6D4F\u89C8\u5668\uFF09",type:"string",default:"vivat.ai"},{key:"caption",label:"\u5E95\u90E8\u8BF4\u660E",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"device",label:"\u8BBE\u5907",type:"enum",options:["browser","phone","tablet"],default:"browser"},{key:"motion",label:"\u8FD0\u955C",type:"enum",options:["float","sway","flip"],default:"float"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1}]},ac=`
(function () {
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
  function screenCanvas(T, device, bitmap, title, accent, family) {
    let cw = 1280, ch = 800
    if (device === 'phone') { cw = 720; ch = 1440 }
    else if (device === 'tablet') { cw = 930; ch = 1170 }
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, cw, ch)
    let top = 0
    if (device === 'browser') top = 68
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, top, cw, ch - top)
    ctx.clip()
    if (bitmap) {
      const fit = Math.max(cw / bitmap.width, (ch - top) / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, (cw - dw) / 2, top + (ch - top - dh) / 2, dw, dh)
    } else {
      const g = ctx.createLinearGradient(0, top, cw, ch)
      g.addColorStop(0, '#111827')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(0, top, cw, ch - top)
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.font = '700 ' + Math.round(cw * 0.075) + 'px ' + family
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('SCREENSHOT', cw / 2, top + (ch - top) / 2)
    }
    ctx.restore()
    if (device === 'browser') {
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(0, 0, cw, top)
      const colors = ['#f87171', '#fbbf24', '#34d399']
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = colors[i]
        ctx.beginPath()
        ctx.arc(42 + i * 34, top / 2, 10, 0, Math.PI * 2)
        ctx.fill()
      }
      roundRectPath(ctx, 170, top * 0.2, cw - 230, top * 0.6, top * 0.3)
      ctx.fillStyle = '#0f172a'
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.font = '500 ' + Math.round(top * 0.36) + 'px ' + family
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title || 'vivat.ai', 198, top * 0.52)
    } else if (device === 'phone') {
      roundRectPath(ctx, cw / 2 - 110, 26, 220, 34, 17)
      ctx.fillStyle = '#020617'
      ctx.fill()
    }
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  function captionTexture(T, text, accent, family) {
    const cw = 1024
    const ch = 160
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    let size = 64
    ctx.font = '700 ' + size + 'px ' + family
    while (size > 24 && ctx.measureText(text).width > cw - 80) {
      size = Math.round(size * 0.92)
      ctx.font = '700 ' + size + 'px ' + family
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 16
    ctx.fillText(text, cw / 2, ch * 0.44)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(cw / 2 - 60, ch * 0.78, 120, 8, 4)
    ctx.fill()
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')
      const device = String(params.device ?? 'browser')
      let bitmap = null
      if (params.image && typeof host.loadImage === 'function') {
        try { bitmap = await host.loadImage(String(params.image)) } catch (_) { bitmap = null }
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      let W = 2.4, H = 1.5, radius = 0.1
      if (device === 'phone') { W = 1.0; H = 2.0; radius = 0.14 }
      else if (device === 'tablet') { W = 1.55; H = 1.95; radius = 0.12 }
      const halfH = H * 0.5 + (String(params.caption ?? '').trim() ? 0.55 : 0.18)
      camera.position.set(0, 0, Math.max(3.0, halfH / Math.tan(19 * Math.PI / 180) * 1.08, W * 0.62 / (Math.tan(19 * Math.PI / 180) * Math.max(0.25, aspect))))
      const bodyGeo = new T.ExtrudeGeometry(roundedShape(T, W * 1.04, H * 1.03, radius), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
        curveSegments: 12,
        steps: 1,
      })
      bodyGeo.translate(0, 0, -0.02)
      const bodyMat = new T.MeshStandardMaterial({ color: new T.Color(0x0f172a), roughness: 0.3, metalness: 0.55 })
      const body = new T.Mesh(bodyGeo, bodyMat)
      group.add(body)
      this.disposables.push(bodyGeo, bodyMat)
      const texture = screenCanvas(T, device, bitmap, String(params.title ?? ''), accent, family)
      if (bitmap && typeof bitmap.close === 'function') bitmap.close()
      const screenGeo = new T.PlaneGeometry(W * 0.96, H * 0.96)
      const screenMat = new T.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false })
      const screen = new T.Mesh(screenGeo, screenMat)
      screen.position.z = 0.1
      screen.renderOrder = 2
      group.add(screen)
      this.disposables.push(texture, screenGeo, screenMat)
      this.screenMat = screenMat
      let captionMesh = null
      const caption = String(params.caption ?? '').trim()
      if (caption) {
        const ctex = captionTexture(T, caption, accent, family)
        const cgeo = new T.PlaneGeometry(2.2, 0.344)
        const cmat = new T.MeshBasicMaterial({ map: ctex, transparent: true, depthWrite: false, toneMapped: false })
        captionMesh = new T.Mesh(cgeo, cmat)
        captionMesh.position.set(0, -H / 2 - 0.28, 0.09)
        group.add(captionMesh)
        this.disposables.push(ctex, cgeo, cmat)
        this.captionMat = cmat
      }
      const glowGeo = new T.PlaneGeometry(W * 1.35, H * 1.25)
      const glowMat = new T.MeshBasicMaterial({ color: new T.Color(accent), transparent: true, opacity: 0.16, depthWrite: false })
      const glow = new T.Mesh(glowGeo, glowMat)
      glow.position.z = -0.12
      group.add(glow)
      this.disposables.push(glowGeo, glowMat)
      this.glowMat = glowMat
      const key = new T.DirectionalLight(0xffffff, 2.0)
      key.position.set(3, 4, 5)
      scene.add(key)
      const rim = new T.PointLight(new T.Color(accent), 12, 12)
      rim.position.set(-2.5, 2.5, 3.5)
      scene.add(rim)
      scene.add(new T.AmbientLight(0xffffff, 0.75))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const mode = String(p.motion ?? 'float')
      const dur = Math.max(0.2, Number(p.duration ?? 1))
      const enter = clamp(time / dur)
      const eased = easeOut(enter)
      let scale = 0.78 + 0.22 * back(enter)
      if (mode === 'float') {
        this.group.rotation.y = Math.sin(time * 0.85) * 0.26
        this.group.rotation.x = Math.sin(time * 0.65) * 0.1
        this.group.position.y = Math.sin(time * 0.75) * 0.05
      } else if (mode === 'sway') {
        this.group.rotation.y = Math.sin(time * 1.05) * 0.62
        this.group.rotation.z = Math.sin(time * 1.05) * 0.05
        this.group.position.y = Math.sin(time * 1.05) * 0.03
      } else {
        this.group.rotation.y = (1 - eased) * Math.PI * 0.85 + Math.sin(time * 0.85) * 0.16
        this.group.rotation.x = Math.sin(time * 0.65) * 0.05
        scale = 0.8 + 0.2 * eased
      }
      this.group.scale.setScalar(scale)
      const a = easeOut(clamp(time / 0.35))
      this.screenMat.opacity = a
      this.glowMat.opacity = 0.16 * a
      if (this.captionMat) this.captionMat.opacity = a
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`,rc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"before",label:"Before \u56FE\u7247",type:"asset",default:""},{key:"after",label:"After \u56FE\u7247",type:"asset",default:""},{key:"beforeLabel",label:"Before \u6807\u7B7E",type:"string",default:"BEFORE"},{key:"afterLabel",label:"After \u6807\u7B7E",type:"string",default:"AFTER"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ffffff"}],params:[{key:"mode",label:"\u6A21\u5F0F",type:"enum",options:["wipe","slider"],default:"wipe"},{key:"direction",label:"\u65B9\u5411",type:"enum",options:["left-to-right","right-to-left","top-to-bottom"],default:"left-to-right"},{key:"duration",label:"\u5BF9\u6BD4\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:20,step:.1,default:3},{key:"showLabels",label:"\u663E\u793A\u6807\u7B7E",type:"boolean",default:!0}]},sc=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const load = async function (ref) {
      if (!ref || typeof host.loadImage !== 'function') return null
      try { return await host.loadImage(String(ref)) } catch (_) { return null }
    }
    this.beforeImg = await load(params.before)
    this.afterImg = await load(params.after)
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const smooth = function (t) { return t * t * (3 - 2 * t) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#ffffff')
    const mode = String(p.mode ?? 'wipe')
    const dir = String(p.direction ?? 'left-to-right')
    const dur = Math.max(0.2, Number(p.duration ?? 3))
    const k = smooth(clamp(time / dur))
    const drawCover = function (img, fallbackA, fallbackB, label) {
      if (img) {
        const fit = Math.max(W / img.width, H / img.height)
        const dw = img.width * fit
        const dh = img.height * fit
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
      } else {
        const g = ctx.createLinearGradient(0, 0, W, H)
        g.addColorStop(0, fallbackA)
        g.addColorStop(1, fallbackB)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = '800 ' + Math.round(Math.min(W, H) * 0.09) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, W / 2, H / 2)
      }
    }
    drawCover(this.beforeImg, '#334155', '#0f172a', 'BEFORE')
    ctx.save()
    if (dir === 'left-to-right') {
      ctx.beginPath()
      ctx.rect(0, 0, W * k, H)
    } else if (dir === 'right-to-left') {
      ctx.beginPath()
      ctx.rect(W * (1 - k), 0, W * k, H)
    } else {
      ctx.beginPath()
      ctx.rect(0, 0, W, H * k)
    }
    ctx.clip()
    drawCover(this.afterImg, '#0ea5e9', '#7c3aed', 'AFTER')
    ctx.restore()
    const horizontal = dir !== 'top-to-bottom'
    const edge = dir === 'left-to-right' ? W * k : dir === 'right-to-left' ? W * (1 - k) : H * k
    if (mode === 'slider' || k > 0.02) {
      ctx.save()
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.0035)
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = 8
      ctx.beginPath()
      if (horizontal) {
        ctx.moveTo(edge, 0)
        ctx.lineTo(edge, H)
      } else {
        ctx.moveTo(0, edge)
        ctx.lineTo(W, edge)
      }
      ctx.stroke()
      ctx.restore()
      if (mode === 'slider') {
        const r = Math.max(14, Math.min(W, H) * 0.04)
        const hx = horizontal ? edge : W / 2
        const hy = horizontal ? H / 2 : edge
        ctx.save()
        ctx.fillStyle = accent
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = 12
        ctx.beginPath()
        ctx.arc(hx, hy, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.strokeStyle = '#0f172a'
        ctx.lineWidth = Math.max(2, r * 0.14)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        const s = r * 0.36
        ctx.beginPath()
        ctx.moveTo(hx - s * 0.5, hy - s)
        ctx.lineTo(hx - s * 1.3, hy)
        ctx.lineTo(hx - s * 0.5, hy + s)
        ctx.moveTo(hx + s * 0.5, hy - s)
        ctx.lineTo(hx + s * 1.3, hy)
        ctx.lineTo(hx + s * 0.5, hy + s)
        ctx.stroke()
        ctx.restore()
      }
    }
    if (p.showLabels !== false) {
      const labelSize = Math.max(12, Math.round(Math.min(W, H) * 0.042))
      const padX = labelSize * 0.75
      const padY = labelSize * 0.4
      const drawLabel = function (text, x, y, rightAlign) {
        if (!text) return
        ctx.save()
        ctx.font = '700 ' + labelSize + 'px ' + family
        const tw = ctx.measureText(text).width
        const bw = tw + padX * 2
        const bh = labelSize + padY * 2
        const bx = rightAlign ? x - bw : x
        const by = y
        ctx.fillStyle = 'rgba(15,23,42,0.72)'
        ctx.beginPath()
        ctx.roundRect(bx, by, bw, bh, bh * 0.3)
        ctx.fill()
        ctx.lineWidth = Math.max(1, labelSize * 0.06)
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, bx + padX, by + bh / 2 + labelSize * 0.03)
        ctx.restore()
      }
      const margin = Math.min(W, H) * 0.05
      const beforeLabel = String(p.beforeLabel ?? '').trim()
      const afterLabel = String(p.afterLabel ?? '').trim()
      if (dir === 'right-to-left') {
        drawLabel(beforeLabel, margin, margin, false)
        drawLabel(afterLabel, W - margin, margin, true)
      } else {
        drawLabel(beforeLabel, margin, margin, false)
        drawLabel(afterLabel, W - margin, margin, true)
      }
    }
  },
  dispose() {
    if (this.beforeImg && typeof this.beforeImg.close === 'function') this.beforeImg.close()
    if (this.afterImg && typeof this.afterImg.close === 'function') this.afterImg.close()
    this.beforeImg = null
    this.afterImg = null
  },
})
`,cc={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"images",label:"\u56FE\u7247\u5217\u8868\uFF08\u6BCF\u884C \u56FE\u7247|\u8BF4\u660E\uFF0C\u6700\u591A 6 \u5F20\uFF09",type:"multiline",default:""},{key:"title",label:"\u6807\u9898\uFF08\u53EF\u7A7A\uFF09",type:"string",default:"MEMORIES"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"motion",label:"\u8FD0\u955C",type:"enum",options:["orbit","pan","float"],default:"orbit"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.2},{key:"gap",label:"\u5361\u7247\u95F4\u8DDD",type:"number",min:.9,max:2.4,step:.05,default:1.45}]},lc=`
(function () {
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
  function cardTexture(T, bitmap, caption, accent, family) {
    const cw = 600
    const ch = 750
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    roundRectPath(ctx, 0, 0, cw, ch, 34)
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
    const px = 34, py = 34, pw = cw - 68, ph = 560
    ctx.save()
    roundRectPath(ctx, px, py, pw, ph, 20)
    ctx.clip()
    if (bitmap) {
      const fit = Math.max(pw / bitmap.width, ph / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
    } else {
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph)
      g.addColorStop(0, '#1e293b')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(px, py, pw, ph)
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.font = '700 56px ' + family
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PHOTO', cw / 2, py + ph / 2)
    }
    ctx.restore()
    if (caption) {
      let size = 44
      ctx.font = '700 ' + size + 'px ' + family
      while (size > 22 && ctx.measureText(caption).width > pw) {
        size = Math.round(size * 0.92)
        ctx.font = '700 ' + size + 'px ' + family
      }
      ctx.fillStyle = '#0f172a'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(caption, cw / 2, 650)
    }
    roundRectPath(ctx, cw / 2 - 44, 700, 88, 7, 3)
    ctx.fillStyle = accent
    ctx.fill()
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  function titleTexture(T, text, family) {
    const cw = 1024, ch = 140
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    let size = 76
    ctx.font = '800 ' + size + 'px ' + family
    while (size > 28 && ctx.measureText(text).width > cw - 40) {
      size = Math.round(size * 0.92)
      ctx.font = '800 ' + size + 'px ' + family
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 18
    ctx.fillText(text, cw / 2, ch / 2)
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')
      const entries = []
      const lines = String(params.images ?? '').split(String.fromCharCode(10))
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const sep = trimmed.indexOf('|')
        entries.push({ ref: sep >= 0 ? trimmed.slice(0, sep).trim() : trimmed, caption: sep >= 0 ? trimmed.slice(sep + 1).trim() : '' })
        if (entries.length >= 6) break
      }
      const loaded = []
      for (const entry of entries) {
        let bmp = null
        if (entry.ref && typeof host.loadImage === 'function') {
          try { bmp = await host.loadImage(entry.ref) } catch (_) { bmp = null }
        }
        loaded.push({ bitmap: bmp, caption: entry.caption })
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const n = Math.max(1, loaded.length)
      const gap = Math.max(0.8, Number(params.gap ?? 1.45))
      const cardW = 1.15
      const cardH = 1.44
      const span = Math.max(cardW, (n - 1) * gap + cardW)
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      const needZ = Math.max(3.4, (span * 0.6) / (Math.tan(19 * Math.PI / 180) * Math.max(0.25, aspect)), (cardH * 0.6 + 0.95) / Math.tan(19 * Math.PI / 180))
      camera.position.set(0, 0, needZ)
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      this.cards = []
      if (loaded.length === 0) {
        const tex = cardTexture(T, null, '', accent, family)
        const geo = new T.PlaneGeometry(cardW, cardH)
        const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })
        const mesh = new T.Mesh(geo, mat)
        group.add(mesh)
        this.cards.push({ mesh: mesh, mat: mat, baseY: 0, baseZ: 0, baseRot: 0 })
        this.disposables.push(tex, geo, mat)
      } else {
        for (let i = 0; i < loaded.length; i++) {
          const entry = loaded[i]
          const tex = cardTexture(T, entry.bitmap, entry.caption, accent, family)
          if (entry.bitmap && typeof entry.bitmap.close === 'function') entry.bitmap.close()
          const geo = new T.PlaneGeometry(cardW, cardH)
          const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
          const mesh = new T.Mesh(geo, mat)
          const bx = (i - (loaded.length - 1) / 2) * gap
          const by = (i % 2 === 0 ? 0.12 : -0.1)
          const bz = (i % 2 === 0 ? 0.1 : -0.22)
          mesh.position.set(bx, by, bz)
          mesh.rotation.y = (i - (loaded.length - 1) / 2) * -0.08
          mesh.rotation.z = (i % 2 === 0 ? -0.025 : 0.025)
          group.add(mesh)
          this.cards.push({ mesh: mesh, mat: mat, baseY: by, baseZ: bz, baseRot: mesh.rotation.y, phase: i * 0.9 })
          this.disposables.push(tex, geo, mat)
        }
      }
      const title = String(params.title ?? '').trim()
      if (title) {
        const ttex = titleTexture(T, title, family)
        const tgeo = new T.PlaneGeometry(2.6, 0.355)
        const tmat = new T.MeshBasicMaterial({ map: ttex, transparent: true, depthWrite: false, toneMapped: false })
        const tmesh = new T.Mesh(tgeo, tmat)
        tmesh.position.set(0, cardH * 0.5 + 0.55, 0.1)
        group.add(tmesh)
        this.disposables.push(ttex, tgeo, tmat)
        this.titleMat = tmat
      }
      scene.add(new T.AmbientLight(0xffffff, 1))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const mode = String(p.motion ?? 'orbit')
      const dur = Math.max(0.2, Number(p.duration ?? 1.2))
      const enter = clamp(time / dur)
      const eased = easeOut(enter)
      this.group.scale.setScalar(0.84 + 0.16 * back(enter))
      if (mode === 'orbit') {
        this.group.rotation.y = Math.sin(time * 0.55) * 0.34
        this.group.rotation.x = Math.sin(time * 0.4) * 0.05
        this.group.position.x = Math.sin(time * 0.35) * 0.25
      } else if (mode === 'pan') {
        this.group.rotation.y = Math.sin(time * 0.45) * 0.12
        this.group.position.x = Math.sin(time * 0.7) * 0.55
      } else {
        this.group.rotation.y = Math.sin(time * 0.6) * 0.18
        this.group.rotation.x = Math.sin(time * 0.5) * 0.06
        this.group.position.y = Math.sin(time * 0.8) * 0.06
      }
      const a = easeOut(clamp(time / 0.35))
      for (const c of this.cards) {
        c.mat.opacity = a
        if (mode === 'float') {
          c.mesh.position.y = c.baseY + Math.sin(time * 1.1 + c.phase) * 0.05
          c.mesh.rotation.y = c.baseRot + Math.sin(time * 0.7 + c.phase) * 0.06
        }
      }
      if (this.titleMat) this.titleMat.opacity = a
      this.globalAlpha = eased
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.cards = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`,Bo={"builtin/album-card":{manifest:nc,code:ic},"builtin/annotation-callout":{manifest:zs,code:Ds},"builtin/bar-chart":{manifest:Ms,code:vs},"builtin/before-after":{manifest:rc,code:sc},"builtin/chat-bubble":{manifest:As,code:Rs},"builtin/checklist":{manifest:Is,code:Fs},"builtin/confetti-burst":{manifest:ys,code:bs},"builtin/count-up":{manifest:ds,code:us},"builtin/countdown-ring":{manifest:gs,code:xs},"builtin/donut-chart":{manifest:_s,code:Bs},"builtin/glass-card-three":{manifest:rs,code:ss},"builtin/image-parallax":{manifest:Ys,code:qs},"builtin/karaoke-caption":{manifest:ks,code:ws},"builtin/kinetic-title":{manifest:Os,code:Ps},"builtin/line-chart":{manifest:Cs,code:Es},"builtin/logo-reveal-3d":{manifest:Vs,code:Js},"builtin/lower-third":{manifest:cs,code:ls},"builtin/neon-flicker-title":{manifest:js,code:Us},"builtin/photo-card-3d":{manifest:Zs,code:Qs},"builtin/photo-wall":{manifest:cc,code:lc},"builtin/product-stand":{manifest:tc,code:ec},"builtin/progress-bar":{manifest:fs,code:ms},"builtin/promo-badge":{manifest:hs,code:ps},"builtin/quote-card":{manifest:Hs,code:Ws},"builtin/ranking-list":{manifest:Ss,code:Ts},"builtin/score-stars":{manifest:Ks,code:Xs},"builtin/screen-mockup":{manifest:oc,code:ac},"builtin/title-rise":{manifest:os,code:as},"builtin/vlog-stamp":{manifest:Ls,code:Gs},"builtin/waveform-visualizer":{manifest:$s,code:Ns}},Ol=Object.keys(Bo).sort();function Lo(t){let e=Bo[t];return e?{manifest:e.manifest,code:e.code}:null}function dc(t){return t<32||t>=127&&t<=159?!0:t===173||t===847||t===1564||t>=4447&&t<=4448||t>=6068&&t<=6069||t>=6155&&t<=6158||t>=8203&&t<=8207||t>=8234&&t<=8238||t>=8288&&t<=8303||t===12644||t>=65024&&t<=65039||t===65279||t===65440||t>=65520&&t<=65528||t>=113824&&t<=113827||t>=119155&&t<=119162||t>=917504&&t<=921599}var Et=(t,e)=>{if(e<0||e+2>t.length)throw new Error("font table is truncated");return t[e]<<8|t[e+1]},Qt=(t,e)=>{if(e<0||e+4>t.length)throw new Error("font table is truncated");return(t[e]<<24|t[e+1]<<16|t[e+2]<<8|t[e+3])>>>0},ki=(t,e)=>{if(e<0||e+4>t.length)throw new Error("font table is truncated");return String.fromCharCode(t[e],t[e+1],t[e+2],t[e+3])},tn=(t,e,n)=>{n<e||e>1114111||t.push([Math.max(0,e),Math.min(1114111,n)])},uc=(t,e,n)=>{let i=Et(t,e+6)>>1,a=e+14,r=a+i*2+2,o=r+i*2,s=o+i*2,l=s+i*2;for(let d=0;d<i;d+=1){let u=Et(t,r+d*2),h=Et(t,a+d*2);if(u===65535&&h===65535||h<u)continue;let f=Et(t,o+d*2),p=Et(t,s+d*2),x=-1;for(let g=u;g<=h&&g<=65534;g+=1){let c;if(p===0)c=g+f&65535;else{let m=s+d*2+p+(g-u)*2;c=m+2<=t.length?Et(t,m):0,c!==0&&(c=c+f&65535)}c!==0?x<0&&(x=g):x>=0&&(tn(n,x,g-1),x=-1)}x>=0&&tn(n,x,Math.min(h,65534))}},fc=(t,e,n)=>{let i=Qt(t,e+12);for(let a=0;a<i;a+=1){let r=e+16+a*12,o=Qt(t,r),s=Qt(t,r+4),l=Qt(t,r+8);if(s<o)continue;let d=l===0?o+1:o;tn(n,d,s)}},mc=(t,e,n)=>{let i=Et(t,e+6),a=Et(t,e+8);for(let r=0;r<a;r+=1)Et(t,e+10+r*2)!==0&&tn(n,i+r,i+r)},hc=(t,e,n)=>{for(let i=0;i<256;i+=1)t[e+6+i]!==0&&tn(n,i,i)},pc=t=>{t.sort((n,i)=>n[0]-i[0]||n[1]-i[1]);let e=[];for(let n of t){let i=e[e.length-1];i&&n[0]<=i[1]+1?n[1]>i[1]&&(i[1]=n[1]):e.push([n[0],n[1]])}return e};function Go(t){if(t.length<12)throw new Error("the file is too small to be a font");let e=ki(t,0);if(e==="wOFF"||e==="wOF2")throw new Error("WOFF/WOFF2 fonts cannot be checked; use a .ttf or .otf file");let n=0;if(e==="ttcf"){if(Qt(t,8)<1)throw new Error("the TrueType collection has no fonts");n=Qt(t,12)}else{let d=Qt(t,0),u=ki(t,0);if(d!==65536&&u!=="OTTO"&&u!=="true"&&u!=="typ1")throw new Error("the file is not a TrueType/OpenType font")}let i=Et(t,n+4),a=-1;for(let d=0;d<i;d+=1){let u=n+12+d*16;if(ki(t,u)==="cmap"){a=Qt(t,u+8);break}}if(a<0)throw new Error("the font has no cmap table");let r=Et(t,a+2),o=[],s=0;for(let d=0;d<r;d+=1){let u=a+4+d*8,h=Et(t,u),f=Et(t,u+2),p=a+Qt(t,u+4);if(!(h===0||h===3&&(f===1||f===10)))continue;let x=Et(t,p);x===4?(uc(t,p,o),s+=1):x===12?(fc(t,p,o),s+=1):x===6?(mc(t,p,o),s+=1):x===0&&(hc(t,p,o),s+=1)}if(s===0)throw new Error("the font has no supported Unicode cmap subtable");let l=pc(o);return{ranges:l,covers(d){let u=0,h=l.length-1;for(;u<=h;){let f=u+h>>1,[p,x]=l[f];if(d<p)h=f-1;else if(d>x)u=f+1;else return!0}return!1}}}var gc=t=>{let e=t.codePointAt(0);return e===void 0||dc(e)?!1:!/\s/u.test(t)};function Rn(t,e){let n=[];for(let i of Array.from(e)){if(!gc(i)||n.includes(i))continue;let a=i.codePointAt(0);t.covers(a)||n.push(i)}return n}function On(t){return t.slice(0,12).map(e=>{let n=e.codePointAt(0)??0;return`${e} (U+${n.toString(16).toUpperCase().padStart(4,"0")})`}).join(", ")}var xc=[".ttf",".otf"],Pn=new Map,wi=new Map,yc=(t,e)=>`${t.replace(/[\\/]+$/,"")}/${e}`;function bc(t){let e=Re(t);return e?[...new Set([e.family,...e.aliases,e.label])]:[]}function kc(t){if(typeof document>"u")return;let e=document.createElement("canvas").getContext("2d");if(!e)return;let n="mmmmmmmmmmlliWw\u6C49\u5B57\u6D4B\u8BD50123456789",i=["monospace","serif","sans-serif"],a=i.map(r=>(e.font=`72px ${r}`,e.measureText(n).width));for(let r of bc(t))if(i.some((s,l)=>(e.font=`72px ${ge(r)}, ${s}`,Math.abs(e.measureText(n).width-a[l])>.01)))return r}async function jo(t,e){let n=Pn.get(t);if(n)return n;let i=wi.get(t);if(i)return i;let a=(async()=>{let r=e.fontDirectory?.trim()??"",o=null,s="";if(r)for(let h of xc){let f=yc(r,`${t}${h}`);try{let p=await e.readFile(f);if(p.byteLength>0){o=p,s=f;break}}catch{}}if(!o){let h=kc(t);if(!h){let p=Re(t),x=r?`put ${t}.ttf (or ${t}.otf) in ${r}`:"no font directory was given (expected <workspace>/timelines/fonts)";throw new Error(`Project font "${t}" is missing: ${x}`+(p?`, or install "${p.family}" (${p.label}) on this machine. `:". ")+"Text is not rendered with a fallback font.")}let f={path:h,systemFamily:h};return Pn.set(t,f),f}let l;try{l=Go(o)}catch(h){throw new Error(`Project font "${t}" at ${s} could not be read: ${h instanceof Error?h.message:String(h)}`)}try{if(typeof document<"u"&&typeof FontFace=="function"){let h=o.buffer.slice(o.byteOffset,o.byteOffset+o.byteLength),f=new FontFace(Be(t),h);await f.load(),document.fonts.add(f)}}catch(h){throw new Error(`Project font "${t}" at ${s} could not be loaded in this browser: ${h instanceof Error?h.message:String(h)}`)}let d=new Uint8Array(o.byteLength);d.set(o);let u={coverage:l,path:s,bytes:d};return Pn.set(t,u),u})();wi.set(t,a);try{return await a}finally{wi.delete(t)}}function wc(t){let e=new Map;for(let n of t){if(!mn(n))continue;let i=n.style?.fontFamily,a=ln;if(i&&i.trim()){let s=se(i);if(!s)throw new Error(xe(i));a=s}let r=n.text??"";if(!r.trim())continue;let o=e.get(a)??[];o.push(r),e.set(a,o)}return e}async function Uo(t,e){let n=wc(t);for(let[i,a]of n){let r=await jo(i,e);if(!r.coverage)continue;let o=[];for(let s of a)for(let l of Rn(r.coverage,s))o.includes(l)||o.push(l);if(o.length>0)throw new Error(`Project font "${i}" has no glyph for ${On(o)}. Change the text or the font \u2014 the render is refused rather than falling back to a system font.`)}}async function Ko(t,e){let n=Xn(t),i=await jo(n,e);return{id:n,path:i.path,...i.bytes?{bytes:i.bytes}:{},...i.coverage?{coverage:i.coverage}:{},...i.systemFamily?{systemFamily:i.systemFamily}:{}}}function Xo(t){let e=Xn(t),n=Pn.get(e);if(!n)throw new Error(`Project font "${e}" is not loaded; call ensureTimelineFonts before drawing \u2014 system font fallback is disabled.`);return ge(n.systemFamily??Be(e))}var Gt=class extends Error{constructor(n,i,a,r){super(n);this.kind=i;this.stage=a;this.detail=r;this.name="MotionFailureError"}};function Yo(t){if(t instanceof Gt)return t;let e=t instanceof Error?t.message:String(t);return new Gt(e,"component-error")}var Mc=`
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
  if (String(src).trim().indexOf('asset:') === 0) {
    const assetId = String(src).trim().slice(6).trim();
    if (!assetId || /[^A-Za-z0-9_-]/.test(assetId)) return null;
    try {
      const baseUrl = new URL(__motionAssetBase);
      const marks = ['/templates/', '/motion-files/'];
      let root = baseUrl.origin + '/';
      for (const mark of marks) {
        const idx = baseUrl.pathname.indexOf(mark);
        if (idx >= 0) { root = baseUrl.origin + baseUrl.pathname.slice(0, idx + 1); break; }
      }
      return root + 'vivat-asset/' + encodeURIComponent(assetId);
    } catch (_) { return null; }
  }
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
async function __motionLoadImage(src) {
  const url = __motionResolveAsset(src);
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch (_) { return null; }
}
self.CraftMotion = {
  define: function (definition) {
    __motionDefinition = definition;
  },
};
`,vc=`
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
        loadImage: __motionLoadImage,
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
`;function Sc(t){let e=URL.createObjectURL(new Blob([t],{type:"text/javascript"})),n=new Worker(e),i={onMessage:null,onError:null,postMessage(a,r){r&&r.length>0?n.postMessage(a,r):n.postMessage(a)},terminate(){try{n.terminate()}catch{}try{URL.revokeObjectURL(e)}catch{}}};return n.onmessage=a=>i.onMessage?.(a.data),n.onerror=a=>i.onError?.(a.message||"motion worker failed"),i}function qo(t,e,n,i,a,r,o){let s=Math.max(8,Math.min(i,a)*.08),l=Math.min(12,Math.max(3,Math.min(i,a)*.03));t.save(),t.beginPath(),typeof t.roundRect=="function"?t.roundRect(e,n,i,a,l):t.rect(e,n,i,a),t.fillStyle="rgba(38, 12, 18, 0.82)",t.fill(),t.strokeStyle="rgba(255, 112, 132, 0.9)",t.lineWidth=Math.max(1,Math.min(i,a)*.006),typeof t.setLineDash=="function"&&t.setLineDash([8,5]),t.stroke(),typeof t.setLineDash=="function"&&t.setLineDash([]);let d=Math.max(11,Math.min(22,Math.min(i,a)*.08)),u=Math.max(9,d*.62);t.textAlign="left",t.textBaseline="top",t.fillStyle="rgba(255, 226, 231, 0.96)",t.font=`600 ${d}px system-ui, -apple-system, "Segoe UI", sans-serif`;let h="Motion \u7EC4\u4EF6\u6E32\u67D3\u5931\u8D25";t.measureText(h).width<i-s*2&&t.fillText(h,e+s,n+s),t.fillStyle="rgba(255, 196, 205, 0.92)",t.font=`${u}px system-ui, -apple-system, "Segoe UI", sans-serif`;let p=`${r} \xB7 ${o}`;if(t.measureText(p).width>i-s*2){for(;p.length>4&&t.measureText(`${p}\u2026`).width>i-s*2;)p=p.slice(0,-2);p=`${p}\u2026`}let x=d+s*.35;t.measureText(p).width<=i-s*2&&a>=s*2+x+u&&t.fillText(p,e+s,n+s+x),t.restore()}var In=class{constructor(e){this.options=e;_(this,"entries",new Map);_(this,"missingReported",new Set)}frame(e,n){let i=e.componentId?.trim();if(!i)return Promise.resolve(null);let a=this.options.components[i];if(!a)return this.missingReported.has(i)||(this.missingReported.add(i),console.warn("[motion] component is missing:",i),this.options.onFailure?.({overlayId:e.id,componentId:i,message:`component "${i}" is missing`,kind:"missing-component"})),this.options.failurePlaceholder===!1?Promise.resolve(null):Promise.resolve({width:this.options.width,height:this.options.height,draw:(l,d,u,h,f)=>qo(l,d,u,h,f,i,`component "${i}" is missing`)});let r=JSON.stringify({componentId:i,params:e.params??{},seed:e.seed??0,width:this.options.width,height:this.options.height,assetBase:a.assetBase??null}),o=this.entries.get(e.id);(!o||o.key!==r||o.disposed)&&(this.drop(e.id),o=this.createEntry(e,a,r,i),this.entries.set(e.id,o));let s=o;return new Promise(l=>{let d=async()=>{if(s.disposed){l(null);return}try{await s.ready;let u=await this.renderFrame(s,n);l({width:u.width,height:u.height,draw:(h,f,p,x,g)=>h.drawImage(u,f,p,x,g),release:()=>u.close()})}catch(u){let h=Yo(u);if(h.kind==="disposed"){l(null);return}let f=!s.reported;if(s.reported=!0,f&&(console.warn("[motion] frame failed:",h.message),h.detail&&console.warn("[motion] component error:",h.detail),this.options.onFailure?.({overlayId:e.id,componentId:i,message:h.message,kind:h.kind,...h.stage?{stage:h.stage}:{},...h.detail?{detail:h.detail}:{}})),this.drop(e.id),this.options.failurePlaceholder===!1){l(null);return}l({width:this.options.width,height:this.options.height,draw:(p,x,g,c,m)=>qo(p,x,g,c,m,i,h.message)})}};s.chain=s.chain.then(d,d)})}prune(e){let n=new Set(e),i=0;for(let a of[...this.entries.keys()])n.has(a)||(this.drop(a),i+=1);return i}dispose(){for(let e of[...this.entries.keys()])this.drop(e)}createEntry(e,n,i,a){let r=n.manifest.three===!0&&n.threeCode?`${n.threeCode}
;
`:"",o=[Mc,`
`,r,n.code,`
`,vc].join(""),s=(this.options.createWorker??Sc)(o),l=new Map,d,u,h=new Promise((c,m)=>{d=c,u=m}),f={worker:s,key:i,ready:h,failReady:u,readySettled:!1,chain:Promise.resolve(),seq:0,pending:l,disposed:!1,reported:!1};h.catch(()=>{});let p=c=>{f.readySettled||(f.readySettled=!0,f.failReady(c));for(let[m,w]of l)clearTimeout(w.timer),w.reject(c),l.delete(m)},x;return s.onMessage=c=>{let m=c;if(m.type==="ready"){clearTimeout(x),f.readySettled||(f.readySettled=!0,d());return}if(m.type==="frame"&&typeof m.id=="number"&&m.bitmap){let w=l.get(m.id);if(!w){m.bitmap.close();return}clearTimeout(w.timer),l.delete(m.id),w.resolve(m.bitmap);return}if(m.type==="context-lost"){clearTimeout(x),p(new Gt("webgl context lost","context-lost","renderFrame"));return}if(m.type==="error"){let w=m.stage??"worker",T=new Gt(m.message??"motion component failed","component-error",w,m.stack||void 0);if(typeof m.id=="number"){let E=l.get(m.id);if(E){clearTimeout(E.timer),l.delete(m.id),E.reject(T);return}}clearTimeout(x),p(T)}},s.onError=c=>{clearTimeout(x);let m=c||void 0;p(new Gt(m||"motion worker failed","worker-error","worker",m))},(async()=>{let c=_i(n.manifest,e.params),m=n.manifest.fontFamily??ln,w=null,T=null,E=this.options.fontReader;if(E)try{let b=await Ko(m,E);if(b.systemFamily)T=ge(b.systemFamily);else{if(!b.bytes||!b.coverage)throw new Error(`Project font "${m}" has no readable font file`);let v=[];for(let j of n.manifest.contentParams){let z=c[j.key];if(typeof z=="string")v.push(z);else if(Array.isArray(z))for(let X of z)typeof X=="string"&&v.push(X)}let M=[];for(let j of v)for(let z of Rn(b.coverage,j))M.includes(z)||M.push(z);if(M.length>0)throw new Error(`Project font "${m}" has no glyph for ${On(M)}`);let R=b.bytes.slice();w={family:Be(b.id),bytes:R.buffer}}}catch(b){if(!this.options.allowFontFallback)throw new Gt(b instanceof Error?b.message:String(b),"component-error","mount");let v=b instanceof Error?b.message:String(b);this.options.onFailure?.({overlayId:e.id,componentId:a,message:v,kind:"font-fallback",stage:"mount"}),T=ce(m)}x=setTimeout(()=>{p(new Gt("motion mount timed out","mount-timeout","mount"))},this.options.initTimeoutMs??3e3),s.postMessage({type:"init",width:this.options.width,height:this.options.height,params:c,seed:e.seed??0,assetBase:n.assetBase??null,...w?{font:w}:{},...T?{fontFamily:T}:{}},w?[w.bytes]:[])})().catch(c=>{clearTimeout(x),p(Yo(c))}),f}renderFrame(e,n){return new Promise((i,a)=>{let r=e.seq+=1,o=setTimeout(()=>{e.pending.delete(r),a(new Gt("motion renderFrame timed out","render-timeout","renderFrame"))},this.options.frameTimeoutMs??1e3);e.pending.set(r,{resolve:i,reject:a,timer:o}),e.worker.postMessage({type:"render",id:r,time:n})})}drop(e){let n=this.entries.get(e);if(n){this.entries.delete(e),n.disposed=!0;for(let i of n.pending.values())clearTimeout(i.timer),i.reject(new Gt("motion host disposed","disposed"));n.pending.clear();try{n.worker.terminate()}catch{}}}};function Tc(t){if(!/^file:\/\//i.test(t))return null;let e=t.replace(/^file:\/\//i,"");try{e=decodeURIComponent(e)}catch{}return/^\/[A-Za-z]:/.test(e)&&(e=e.slice(1)),/^[A-Za-z]:/.test(e)?e.replace(/\//g,"\\"):e.startsWith("/")?e:null}function Vo(t){let e=Tc(t);return e||(/^[A-Za-z]:[\\/]/.test(t)||t.startsWith("/")?t:null)}function Jo(t,e,n){let i=null;if(n)try{i=new URL(n).protocol}catch{i=null}if(n&&(i==="http:"||i==="https:")){let a=Vo(t);if(a)return`${n.replace(/\/+$/,"")}/api/media?path=${encodeURIComponent(a)}`}if(n&&i==="craft-local:"){let a=Vo(t);if(a)return`craft-local://media/?path=${encodeURIComponent(a)}`}try{return new URL(t,e).href}catch{return/^[A-Za-z]:[\\/]/.test(t)?`file:///${encodeURI(t.replace(/\\/g,"/"))}`:t}}var en={threshold:0,knee:0,ratio:1,attack:.003,release:.25};function Fn(t,e){let n=t.createBiquadFilter();n.type="highpass",n.Q.value=.707;let i=t.createBiquadFilter();i.type="lowshelf",i.frequency.value=Ue.low;let a=t.createBiquadFilter();a.type="peaking",a.frequency.value=Ue.mid,a.Q.value=Ue.midQ;let r=t.createBiquadFilter();r.type="highshelf",r.frequency.value=Ue.high;let o=t.createBiquadFilter();o.type="lowpass",o.Q.value=.707;let s=t.createDynamicsCompressor();n.connect(i),i.connect(a),a.connect(r),r.connect(o),o.connect(s);let l=d=>{let u=Pe(d),h=t.sampleRate>0?t.sampleRate/2:2e4;n.frequency.value=u.highpass>0?Math.min(u.highpass,h):20,i.gain.value=u.bass,a.gain.value=u.mid,r.gain.value=u.treble,o.frequency.value=u.lowpass>0?Math.min(u.lowpass,h):Math.min(2e4,h),u.compress?(s.threshold.value=u.threshold,s.knee.value=Bt.knee,s.ratio.value=u.ratio,s.attack.value=u.attack,s.release.value=u.release):(s.threshold.value=en.threshold,s.knee.value=en.knee,s.ratio.value=en.ratio,s.attack.value=en.attack,s.release.value=en.release)};return l(e),{input:n,output:s,update:l}}var nn=t=>10**(t/20),Zo=(t,e,n)=>Math.min(n,Math.max(e,t));function Si(t){return t>1e-6?Zo(nn(-18)/t,nn(-12),nn(12)):1}var vi=class{constructor(e=48e3){_(this,"sampleRate");_(this,"block");_(this,"threshold",nn(-45));_(this,"floor",nn(-18));_(this,"gate",1);_(this,"curve",[]);_(this,"blockIndex",-1);_(this,"blockSum",0);_(this,"blockCount",0);_(this,"sumSq",0);_(this,"rmsCount",0);this.sampleRate=Math.max(1,e),this.block=Math.max(1,Math.round(.02*this.sampleRate))}add(e,n=0){let i=e.reduce((a,r)=>Math.max(a,r.length),0);for(let a=0;a<i;a+=1){let r=n+a;if(r<0)continue;if(r%4===0)for(let l of e){let d=l[a]??0;this.sumSq+=d*d,this.rmsCount+=1}let o=Math.floor(r/this.block);if(o!==this.blockIndex){for(this.blockIndex>=0&&this.flushBlock();this.blockIndex<o-1;)this.blockIndex+=1,this.flushBlock();this.blockIndex=o}let s=0;for(let l of e){let d=Math.abs(l[a]??0);d>s&&(s=d)}this.blockSum+=s*s,this.blockCount+=1}}finish(){return this.blockCount>0&&this.flushBlock(),this.curve.length===0&&this.flushBlock(),{rms:this.rmsCount>0?Math.sqrt(this.sumSq/this.rmsCount):0,gate:Float32Array.from(this.curve)}}flushBlock(){let n=(this.blockCount>0?Math.sqrt(this.blockSum/this.blockCount):0)>=this.threshold?1:this.floor;this.gate+=(n-this.gate)*(n>this.gate?.55:.08),this.curve.push(this.gate),this.blockSum=0,this.blockCount=0}};function Hn(t){return[t.src,t.size??"",t.modified??"",t.etag??"",t.sampleRate,t.duration===void 0?"":Math.round(t.duration*1e3),t.channels??""].join("|")}function Wn(t){return{size:t.headers.get("content-length"),modified:t.headers.get("last-modified"),etag:t.headers.get("etag")}}var Cc=32,de=new Map;function on(t){let e=de.get(t);if(e)return de.delete(t),de.set(t,e),e}function Ec(t,e){for(de.delete(t),de.set(t,e);de.size>Cc;){let n=de.keys().next().value;if(n===void 0)break;de.delete(n)}}var Mi=new Map,Ac=.5,Rc=["const GATE_BLOCK_SECONDS = 0.02;","const THRESHOLD = 10 ** (-45 / 20);","const FLOOR = 10 ** (-18 / 20);","const ATTACK = 0.55;","const RELEASE = 0.08;","let meter = null;","function start(sampleRate) {","  const rate = Math.max(1, sampleRate || 48000);","  meter = { block: Math.max(1, Math.round(GATE_BLOCK_SECONDS * rate)), gate: 1, curve: [], blockIndex: -1, blockSum: 0, blockCount: 0, sumSq: 0, rmsCount: 0 };","}","function flush() {","  const m = meter;","  const rms = m.blockCount > 0 ? Math.sqrt(m.blockSum / m.blockCount) : 0;","  const target = rms >= THRESHOLD ? 1 : FLOOR;","  m.gate += (target - m.gate) * (target > m.gate ? ATTACK : RELEASE);","  m.curve.push(m.gate);","  m.blockSum = 0;","  m.blockCount = 0;","}","function add(channels, startFrame) {","  const m = meter;","  let frames = 0;","  for (const channel of channels) frames = Math.max(frames, channel.length);","  for (let index = 0; index < frames; index += 1) {","    const frame = startFrame + index;","    if (frame < 0) continue;","    if (frame % 4 === 0) {","      for (const channel of channels) {","        const value = channel[index] || 0;","        m.sumSq += value * value;","        m.rmsCount += 1;","      }","    }","    const blockIndex = Math.floor(frame / m.block);","    if (blockIndex !== m.blockIndex) {","      if (m.blockIndex >= 0) flush();","      while (m.blockIndex < blockIndex - 1) { m.blockIndex += 1; flush(); }","      m.blockIndex = blockIndex;","    }","    let peak = 0;","    for (const channel of channels) {","      const value = Math.abs(channel[index] || 0);","      if (value > peak) peak = value;","    }","    m.blockSum += peak * peak;","    m.blockCount += 1;","  }","}","self.onmessage = (event) => {","  const message = event.data;",'  if (message.type === "start") { start(message.sampleRate); return; }','  if (message.type === "chunk") { add(message.channels, message.startFrame); return; }','  if (message.type === "finish") {',"    const m = meter;","    if (m.blockCount > 0) flush();","    if (m.curve.length === 0) flush();","    const rms = m.rmsCount > 0 ? Math.sqrt(m.sumSq / m.rmsCount) : 0;","    const gate = Float32Array.from(m.curve);",'    self.postMessage({ type: "result", rms, gate }, [gate.buffer]);',"  }","};"].join(`
`);function Qo(t,e,n){let i=[];for(let a of t){let r=new Float32Array(n-e);for(let o=e;o<n;o+=1)r[o-e]=a[o]??0;i.push(r)}return i}async function ta(){await new Promise(t=>setTimeout(t,0))}async function Oc(t,e,n){if(typeof Worker>"u"||typeof Blob>"u"||typeof URL>"u")return null;let i=URL.createObjectURL;if(typeof i!="function")return null;let a="",r=null;try{a=i.call(URL,new Blob([Rc],{type:"text/javascript"})),r=new Worker(a)}catch{return a&&URL.revokeObjectURL(a),null}try{return await new Promise((o,s)=>{r.onmessage=u=>{let h=u.data;h?.type==="result"&&typeof h.rms=="number"&&h.gate&&o({rms:h.rms,gate:h.gate})},r.onerror=()=>s(new Error("mastering worker failed")),r.postMessage({type:"start",sampleRate:e});let l=t.reduce((u,h)=>Math.max(u,h.length),0);(async()=>{for(let u=0;u<l;u+=n){let h=Math.min(l,u+n),f=Qo(t,u,h);r.postMessage({type:"chunk",channels:f,startFrame:u},f.map(p=>p.buffer)),await ta()}r.postMessage({type:"finish"})})().catch(s)})}catch{return null}finally{r?.terminate(),URL.revokeObjectURL(a)}}async function Pc(t,e,n){let i=new vi(e),a=t.reduce((r,o)=>Math.max(r,o.length),0);for(let r=0;r<a;r+=n){let o=Math.min(a,r+n);i.add(Qo(t,r,o),r),await ta()}return i.finish()}async function zn(t,e,n,i={}){let a=on(t);if(a)return a;let r=Mi.get(t);if(r)return r;let o=Math.max(1,Math.round(Math.max(1,n)*(i.chunkSeconds??Ac))),s=(async()=>{let d=(i.useWorker===!1?null:await Oc(e,n,o))??await Pc(e,n,o),u={gain:Si(d.rms),gate:d.gate};return Ec(t,u),u})();Mi.set(t,s);try{return await s}finally{Mi.delete(t)}}function Ti(t,e){if(t.length===0)return 1;let n=Zo(e/.02,0,t.length-1),i=Math.floor(n),a=Math.min(t.length-1,i+1),r=n-i;return(t[i]??1)+((t[a]??1)-(t[i]??1))*r}function ea(t,e,n,i,a=50){let r=Math.max(2,Math.ceil(Math.max(0,i)*a)+1),o=n-e,s=new Float32Array(r);for(let l=0;l<r;l+=1){let d=l/(r-1);s[l]=Ti(t,e+o*d)}return s}var Dn=class{constructor(e){_(this,"context");_(this,"offset",0);_(this,"startedAt",0);_(this,"running",!1);_(this,"limit",Number.POSITIVE_INFINITY);_(this,"listeners",new Set);_(this,"frame",0);_(this,"tick",()=>{if(this.running){if(this.time>=this.limit-1e-6){this.offset=this.limit,this.running=!1,this.emit();return}this.emit(),this.frame=requestAnimationFrame(this.tick)}});this.context=e??new AudioContext}get time(){if(!this.running)return this.offset;let e=Math.max(0,this.context.currentTime-this.startedAt);return Math.min(this.limit,this.offset+e)}get playing(){return this.running}setLimit(e){this.limit=Math.max(.1,e)}contextTimeOf(e){return this.running?this.startedAt+(e-this.offset):this.context.currentTime}async play(e=0){this.running||(this.context.state==="suspended"&&await this.context.resume(),this.offset>=this.limit-1e-6&&(this.offset=0),this.startedAt=this.context.currentTime+Math.max(0,e),this.running=!0,this.emit(),this.tick())}pause(){this.running&&(this.offset=this.time,this.running=!1,cancelAnimationFrame(this.frame),this.emit())}seek(e){this.offset=Math.min(this.limit,Math.max(0,e)),this.startedAt=this.context.currentTime,this.emit()}subscribe(e){return this.listeners.add(e),e(this.time,this.running),()=>this.listeners.delete(e)}emit(){for(let e of this.listeners)e(this.time,this.running)}};var Ci=/\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i,na=.2,Ic=100,ia=(t,e)=>Math.min(e,Math.max(0,t));function Fc(t,e,n,i){let a=n.duration,r=new Set([0,a]),o=x=>{x>0&&x<a&&r.add(x)},s=Math.max(0,n.fade?.fadeIn??0),l=Math.max(0,n.fade?.fadeOut??0);s>0&&s<a&&r.add(s),l>0&&a-l>0&&r.add(a-l);for(let x of n.automation??[])x.time>0&&x.time<a&&r.add(x.time);let d=fi(e,n);d.fadeIn>0&&o(d.fadeIn),d.fadeOut>0&&o(a-d.fadeOut);let u=ui(e);u&&e.fade&&(e.fade.fadeIn>0&&o(u.start+e.fade.fadeIn-n.start),e.fade.fadeOut>0&&o(u.end-e.fade.fadeOut-n.start)),t.settings.masterFade&&(t.settings.masterFade.fadeIn>0&&o(t.settings.masterFade.fadeIn-n.start),t.settings.masterFade.fadeOut>0&&o(i-t.settings.masterFade.fadeOut-n.start));let h=[...r].sort((x,g)=>x-g),f=[],p=x=>qe(t,e,n,n.start+x);for(let[x,g]of h.entries()){f.push({time:g,value:p(g)});let c=h[x+1];if(c!==void 0){let m=(g+c)/2;f.push({time:m,value:p(m)})}}return f}var Hc=(t,e,n,i)=>`${n.muted?"m":n.volume??1}|${n.fade?.fadeIn??0}|${n.fade?.fadeOut??0}|${JSON.stringify(n.automation??null)}|${JSON.stringify(n.audioTransition??null)}|${e.volume??1}|${JSON.stringify(e.fade??null)}|${JSON.stringify(t.settings.masterFade??null)}|${i}`,Wc=t=>`${t.src}|${t.start}|${t.in}|${t.duration}|${be(t)}|${t.audioEffect?.normalize===!0}|${t.audioEffect?.denoise===!0}`,zc=(t,e)=>t.kind==="audio"||!Ci.test(e.src),an=class{constructor(e){this.clock=e;_(this,"context");_(this,"master");_(this,"trackGains",new Map);_(this,"active",new Map);_(this,"buffers",new Map);_(this,"decoding",new Map);_(this,"mastered",new Map);_(this,"sourceKeys",new Map);_(this,"mastering",new Map);_(this,"wantedMastering",new Set);_(this,"doc",null);_(this,"urlOf",()=>null);_(this,"playing",!1);_(this,"timer",null);_(this,"lastScheduled",0);_(this,"tick",()=>{if(!this.playing||!this.clock.playing||!this.doc)return;let n=this.clock.time+na;if(n<=this.lastScheduled)return;let i=!1;for(let a of this.itemsOf(this.doc).values()){if(this.active.has(a.key)||a.start>n||a.start+a.duration<=this.lastScheduled)continue;let r=this.bufferFor(a.src);if(r){if(a.effect&&(a.effect.normalize===!0||a.effect.denoise===!0)&&!this.mastered.has(a.src)){this.ensureMastering(a.src),i=!0;continue}this.schedule(a,r)}}i||(this.lastScheduled=n)});this.context=e.context,this.master=this.context.createGain(),this.master.connect(this.context.destination)}apply(e,n){this.doc=e,this.urlOf=n;let i=this.itemsOf(e);this.wantedMastering.clear();for(let o of i.values())o.effect&&(o.effect.normalize===!0||o.effect.denoise===!0)&&this.wantedMastering.add(o.src);let a=new Set([...e.tracks.map(o=>o.id),"overlay"]);for(let o of e.tracks){let s=this.trackGain(o.id),l=vn(e,o);Math.abs(s.gain.value-(l?1:0))>1e-6&&this.ramp(s.gain,l?1:0)}for(let[o,s]of this.trackGains)a.has(o)||(s.disconnect(),this.trackGains.delete(o));for(let o of i.values())Ci.test(o.src)||this.ensureBuffer(o.src);for(let o of this.wantedMastering)this.buffers.has(o)&&!this.mastered.has(o)&&this.ensureMastering(o);let r=!1;for(let[o,s]of this.active){let l=i.get(o);if(!l||l.signature!==s.item.signature){this.stop(s),this.active.delete(o),r=!0;continue}s.tone.update(l.effect),l.envelope!==s.item.envelope&&(s.item=l,this.writeEnvelope(s))}r&&this.playing&&(this.lastScheduled=Math.min(this.lastScheduled,this.clock.time))}async prepare(){if(!this.doc)return;let e=this.clock.time,n=e+na,i=[...this.itemsOf(this.doc).values()].filter(o=>o.start<=n&&o.start+o.duration>e),a=[];for(let o of i){if(this.buffers.has(o.src))continue;this.ensureBuffer(o.src);let s=this.decoding.get(o.src);s&&a.push(s)}a.length>0&&await Promise.all(a);let r=[];for(let o of i){if(!o.effect||o.effect.normalize!==!0&&o.effect.denoise!==!0||this.mastered.has(o.src))continue;let s=this.ensureMastering(o.src);s&&r.push(s)}r.length>0&&await Promise.all(r)}play(){this.playing||(this.playing=!0,this.lastScheduled=this.clock.time,this.tick(),this.timer=setInterval(()=>this.tick(),Ic))}pause(){this.playing=!1,this.timer!==null&&(clearInterval(this.timer),this.timer=null),this.stopAll()}seek(e){this.lastScheduled=e,this.playing&&(this.stopAll(),this.tick())}setVolume(e){this.ramp(this.master.gain,Math.min(1,Math.max(0,e)))}dispose(){this.pause();for(let e of this.trackGains.values())e.disconnect();this.trackGains.clear(),this.buffers.clear(),this.decoding.clear(),this.mastered.clear(),this.sourceKeys.clear(),this.mastering.clear(),this.wantedMastering.clear(),this.master.disconnect()}schedule(e,n){let i=this.clock.time,a=ia(i-e.start,e.duration),r=e.duration-a;if(r<=0)return;let o=e.in+a*e.speed;if(o>=n.duration-1e-4)return;let s=this.context.createBufferSource();s.buffer=n,s.playbackRate.value=e.speed;let l=Fn(this.context,e.effect),d=this.context.createGain();s.connect(l.input);let u=this.mastered.get(e.src),h=l.output,f,p;e.effect?.denoise===!0&&u&&(f=this.context.createGain(),h.connect(f),h=f),e.effect?.normalize===!0&&u&&(p=this.context.createGain(),p.gain.value=u.gain,h.connect(p),h=p),h.connect(d),d.connect(this.trackGain(e.trackId));let x=Math.min(r,(n.duration-o)/e.speed),g=this.clock.contextTimeOf(Math.max(i,e.start));s.start(g,o),s.stop(g+x),f&&u&&f.gain.setValueCurveAtTime(ea(u.gate,o,o+x*e.speed,x),g,x);let c={item:e,source:s,tone:l,gain:d,...f?{gate:f}:{},...p?{makeup:p}:{},start:e.start,offset:a};this.writeEnvelope(c),s.onended=()=>{this.active.get(e.key)===c&&(this.active.delete(e.key),this.release(c))},this.active.set(e.key,c)}writeEnvelope(e){let{item:n,gain:i}=e,a=this.clock.time,r=ia(a-n.start,n.duration),o=this.clock.contextTimeOf(Math.max(a,n.start));i.gain.cancelScheduledValues(o),i.gain.setValueAtTime(n.gainAt(r),o);for(let s of n.points)s.time<=r||i.gain.linearRampToValueAtTime(s.value,o+(s.time-r))}itemsOf(e){let n=new Map,i=Xe(e);for(let a of e.tracks)for(let r of a.clips)zc(a,r)&&n.set(r.id,{key:r.id,trackId:a.id,src:r.src,start:r.start,duration:r.duration,in:r.in,speed:be(r),effect:r.audioEffect,signature:Wc(r),envelope:Hc(e,a,r,i),points:Fc(e,a,r,i),gainAt:o=>qe(e,a,r,r.start+o)});for(let a of fo(e)){if(a.kind!=="media"||!a.src||Ci.test(a.src))continue;let r=hn(a),o=a.start,s=a.duration,l=f=>Ye(e.settings,f,i),d=new Set([0,s]);if(e.settings.masterFade?.fadeIn){let f=e.settings.masterFade.fadeIn-o;f>0&&f<s&&d.add(f)}if(e.settings.masterFade?.fadeOut){let f=i-e.settings.masterFade.fadeOut-o;f>0&&f<s&&d.add(f)}let h=[...d].sort((f,p)=>f-p).map(f=>({time:f,value:r*l(o+f)}));n.set(`overlay:${a.id}`,{key:`overlay:${a.id}`,trackId:"overlay",src:a.src,start:o,duration:s,in:a.in??0,speed:1,signature:`${a.src}|${o}|${a.in??0}|${s}|1`,envelope:`${r}|${JSON.stringify(e.settings.masterFade??null)}|${i}`,points:h,gainAt:f=>r*l(o+f)})}return n}trackGain(e){let n=this.trackGains.get(e);if(n)return n;let i=this.context.createGain();return i.connect(this.master),this.trackGains.set(e,i),i}ramp(e,n){let i=this.context.currentTime;e.cancelScheduledValues(i),e.setValueAtTime(e.value,i),e.linearRampToValueAtTime(n,i+.02)}bufferFor(e){return this.buffers.has(e)?this.buffers.get(e)??null:(this.ensureBuffer(e),null)}ensureBuffer(e){if(this.buffers.has(e)||this.decoding.has(e))return;let n=this.urlOf(e);if(!n){this.buffers.set(e,null);return}let i=fetch(n).then(a=>a.arrayBuffer().then(r=>({bytes:r,headers:Wn(a)}))).then(({bytes:a,headers:r})=>this.context.decodeAudioData(a).then(o=>({buffer:o,headers:r}))).then(({buffer:a,headers:r})=>{let o=Hn({src:e,...r,sampleRate:a.sampleRate,duration:a.duration,channels:a.numberOfChannels});this.sourceKeys.set(e,o);let s=on(o);return s&&this.mastered.set(e,s),this.buffers.set(e,a),this.decoding.delete(e),this.wantedMastering.has(e)&&!this.mastered.has(e)&&this.ensureMastering(e),a}).catch(()=>(this.buffers.set(e,null),this.decoding.delete(e),null));this.decoding.set(e,i)}ensureMastering(e){if(this.mastered.has(e))return Promise.resolve(this.mastered.get(e)??null);let n=this.mastering.get(e);if(n)return n;let i=this.sourceKeys.get(e),a=this.buffers.get(e);if(!i||!a)return Promise.resolve(null);let r=Array.from({length:a.numberOfChannels},(s,l)=>a.getChannelData(l)),o=zn(i,r,a.sampleRate).then(s=>(this.mastered.set(e,s),this.mastering.delete(e),s)).catch(()=>(this.mastered.set(e,null),this.mastering.delete(e),null));return this.mastering.set(e,o),o}stop(e){e.source.onended=null;try{e.source.stop()}catch{}this.release(e)}release(e){e.source.disconnect(),e.tone.output.disconnect(),e.gate?.disconnect(),e.makeup?.disconnect(),e.gain.disconnect()}stopAll(){for(let e of this.active.values())this.stop(e);this.active.clear()}};function Ei(t){let e=document.createElement("pre");e.style.cssText="white-space:pre-wrap;font:13px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;padding:16px 20px;color:#ff8a8a;background:#15151b;margin:0";let n=["This timeline source did not compile:"];for(let i of t)n.push(`\xB7 ${i.severity} [${i.code}]${i.line?` line ${i.line}`:""}: ${i.message}`),i.hint&&n.push(`    hint: ${i.hint}`),i.example&&n.push(`    example: ${i.example}`);e.textContent=n.join(`
`),document.body.innerHTML="",document.body.appendChild(e)}var Ai=class{constructor(){_(this,"entries",new Map);_(this,"used",new Set);_(this,"pendingSeeks",new Map);_(this,"seekRaf",null);_(this,"onFrameReady",null)}entry(e,n){let i=this.entries.get(e);if(i)return i;let a=document.createElement("video");a.preload="auto",a.muted=!0,a.playsInline=!0,a.style.cssText="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px",document.body.appendChild(a);let r=new Promise(l=>{let d=!1,u=()=>{d||(d=!0,a.removeEventListener("loadedmetadata",u),a.removeEventListener("error",u),l())};a.addEventListener("loadedmetadata",u),a.addEventListener("error",u),setTimeout(u,4e3)}),o=()=>this.onFrameReady?.();a.addEventListener("loadeddata",o),a.addEventListener("seeked",o),a.src=n;let s={el:a,ready:r,playBlocked:!1};return this.entries.set(e,s),s}beginFrame(){this.used.clear()}endFrame(){for(let[e,{el:n}]of this.entries)!this.used.has(e)&&!n.paused&&n.pause()}pauseAll(){for(let{el:e}of this.entries.values())e.paused||e.pause()}requestSeek(e,n){if(Math.abs(e.currentTime-n)<=5e-4){this.pendingSeeks.delete(e);return}this.pendingSeeks.set(e,n),this.seekRaf===null&&(this.seekRaf=requestAnimationFrame(()=>this.flushSeeks()))}flushSeeks(){this.seekRaf=null;for(let[e,n]of[...this.pendingSeeks])if(!e.seeking&&(this.pendingSeeks.delete(e),!(Math.abs(e.currentTime-n)<=5e-4)))try{e.currentTime=n}catch{}}async waitForFrame(e){e.readyState>=2||await new Promise(n=>{let i=()=>n();e.addEventListener("loadeddata",i,{once:!0}),setTimeout(i,800)})}async frame(e,n,i,a){let r=this.entry(e,n),{el:o,ready:s}=r;await s,this.used.add(e);let l=Math.max(0,(Number.isFinite(o.duration)?o.duration:0)-.001),d=Math.min(Math.max(0,i),l);if(a?.playing&&!r.playBlocked){this.pendingSeeks.delete(o);let u=Math.min(16,Math.max(.1,a.rate??1));if(Math.abs(o.playbackRate-u)>.001&&(o.playbackRate=u),o.paused){if(Math.abs(o.currentTime-d)>.05)try{o.currentTime=d}catch{}o.play().catch(()=>{r.playBlocked=!0})}else if(Math.abs(o.currentTime-d)>.2)try{o.currentTime=d}catch{}await this.waitForFrame(o)}else{o.paused||o.pause();let u=d===0&&o.readyState<2?Math.min(.001,l):d;this.requestSeek(o,u)}return o.videoWidth===0||o.videoHeight===0?null:{width:o.videoWidth,height:o.videoHeight,draw:(u,h,f,p,x)=>u.drawImage(o,h,f,p,x)}}},Ri=class{constructor(e){this.ctx=e;_(this,"entries",new Map);_(this,"mastered",new Map)}context(){return this.ctx}prefetch(e){for(let n of e)this.decode(n)}decode(e){if(this.mastered.has(e))return;let n=this.context();if(!n){this.mastered.set(e,"failed");return}this.mastered.set(e,"pending"),fetch(e).then(i=>{if(!i.ok)throw new Error(`HTTP ${i.status}`);return i.arrayBuffer().then(a=>({bytes:a,headers:Wn(i)}))}).then(({bytes:i,headers:a})=>n.decodeAudioData(i).then(r=>({buffer:r,headers:a}))).then(async({buffer:i,headers:a})=>{let r=Array.from({length:i.numberOfChannels},(l,d)=>i.getChannelData(d)),o=Hn({src:e,...a,sampleRate:i.sampleRate,duration:i.duration,channels:i.numberOfChannels}),s=on(o)??await zn(o,r,i.sampleRate);this.mastered.get(e)==="pending"&&this.mastered.set(e,s)}).catch(()=>{this.mastered.get(e)==="pending"&&this.mastered.set(e,"failed")})}masteredInfo(e){let n=this.mastered.get(e);return n&&typeof n=="object"?n:null}ensureGraph(e,n){if(e.graph)return e.graph;let i=this.context();if(!i)return null;try{let a=Pe(n),r=i.createMediaElementSource(e.el),o=Fn(i,n);r.connect(o.input);let s=o.output,l;a.denoise&&(l=i.createScriptProcessor(1024,2,2),l.onaudioprocess=h=>{let f=h.inputBuffer,p=h.outputBuffer,x=p.numberOfChannels,g=e.gateCurve,c=f.sampleRate;if(g){let b=e.el.currentTime,v=e.el.playbackRate/c;for(let M=0;M<x;M+=1){let R=f.getChannelData(Math.min(M,f.numberOfChannels-1)),j=p.getChannelData(M);for(let z=0;z<j.length;z+=1)j[z]=R[z]*Ti(g,b+z*v)}return}let m=e.gateFallback,w=10**(-45/20),T=10**(-18/20),E=Math.max(1,Math.round(.02*c));for(let b=0;b<f.length;b+=1){let v=0;for(let M=0;M<x;M+=1){let R=Math.abs(f.getChannelData(Math.min(M,f.numberOfChannels-1))[b]??0);R>v&&(v=R)}if(m.sum+=v*v,m.count+=1,m.count>=E){let R=Math.sqrt(m.sum/m.count)>=w?1:T;m.gain+=(R-m.gain)*(R>m.gain?.55:.08),m.sum=0,m.count=0}for(let M=0;M<x;M+=1){let R=f.getChannelData(Math.min(M,f.numberOfChannels-1));p.getChannelData(M)[b]=R[b]*m.gain}}},s.connect(l),s=l);let d;a.normalize&&(d=i.createAnalyser(),d.fftSize=2048,s.connect(d),s=d);let u=i.createGain();return u.gain.value=1,s.connect(u),u.connect(i.destination),e.graph={chain:o,...l?{gate:l}:{},...d?{analyser:d}:{},makeup:u},e.graph}catch{return null}}syncMastering(e,n,i,a){let r=Pe(i),o=this.masteredInfo(a);if(n.gate&&(e.gateCurve=o?o.gate:null),!r.normalize){n.makeup.gain.value=1;return}if(o){e.makeupEstimate=o.gain,n.makeup.gain.value=o.gain;return}let s=n.analyser;if(!s){n.makeup.gain.value=1;return}(!e.rmsBuffer||e.rmsBuffer.length!==s.fftSize)&&(e.rmsBuffer=new Float32Array(s.fftSize)),s.getFloatTimeDomainData(e.rmsBuffer);let l=0;for(let h=0;h<e.rmsBuffer.length;h+=1){let f=e.rmsBuffer[h]??0;l+=f*f}let d=Math.sqrt(l/e.rmsBuffer.length);e.rmsEstimate=e.rmsEstimate>0?e.rmsEstimate+(d-e.rmsEstimate)*.08:d;let u=Si(e.rmsEstimate);e.makeupEstimate+=(u-e.makeupEstimate)*.08,n.makeup.gain.value=e.makeupEstimate}entry(e,n){let i=this.entries.get(e);if(!i){let a=document.createElement("audio");a.preload="auto",i={el:a,gateCurve:null,gateFallback:{gain:1,sum:0,count:0},rmsEstimate:0,makeupEstimate:1},this.entries.set(e,i)}return/^(https?|craft-local):/i.test(n)&&i.el.crossOrigin!=="anonymous"&&(i.el.crossOrigin="anonymous"),i.el.src!==n&&(i.el.src=n),i}sync(e,n){let i=new Set(e.map(r=>r.key));for(let[r,o]of this.entries)i.has(r)||o.el.pause();if(!n){for(let r of this.entries.values())r.el.pause();return}let a=this.context();a&&a.state==="suspended"&&a.resume().catch(()=>{});for(let r of e){let o=this.entry(r.key,r.url),{el:s}=o;s.volume=Math.min(1,Math.max(0,r.volume));let l=Math.min(16,Math.max(.1,r.rate));Math.abs(s.playbackRate-l)>.001&&(s.playbackRate=l);let d=r.tone;if(d){let h=Pe(d);(h.normalize||h.denoise)&&this.decode(r.url);let f=this.ensureGraph(o,d);f&&(f.chain.update(d),this.syncMastering(o,f,d,r.url))}else o.graph&&(o.graph.chain.update(void 0),o.graph.makeup.gain.value=1);let u=Math.abs(s.currentTime-r.sourceTime);if(s.paused||u>.25){try{s.currentTime=r.sourceTime}catch{}r.volume>0&&s.play().catch(()=>{})}}}pauseAll(){for(let e of this.entries.values())e.el.pause()}},Oi=class{constructor(e,n,i,a){this.clock=n;this.sourcesAt=i;this.masteredUrls=a;_(this,"bank");_(this,"stop",null);_(this,"prefetched",!1);this.bank=new Ri(e)}async prepare(){this.prefetched||(this.prefetched=!0,this.masteredUrls.size>0&&this.bank.prefetch([...this.masteredUrls]))}play(){this.stop||(this.bank.sync(this.sourcesAt(this.clock.time),!0),this.stop=this.clock.subscribe((e,n)=>{n&&this.bank.sync(this.sourcesAt(e),!0)}))}pause(){this.stop?.(),this.stop=null,this.bank.pauseAll()}seek(e){this.stop&&this.bank.sync(this.sourcesAt(this.clock.time),!0)}dispose(){this.pause()}};function oa(){let e=document.querySelector(`script[type="${En}"]`)?.textContent??"";if(!e.trim()){Ei([{severity:"error",code:"missing-source",message:`This page has no <script type="${En}"> block holding the timeline.`,hint:"Keep the timeline markup inside that script block, as index.tlml.html does."}]);return}let n=_o(e,{name:document.title||"timeline"});if(!n.ok||!n.doc){Ei(n.issues);return}let i=n.doc,a=Fo(i),r=Ho(i),o=Xe(i),s=i.settings.frameRate,l=Math.max(1,Math.round(o*s));window.__timeline=void 0,document.body.style.margin=document.body.style.margin||"0",document.body.style.background="#0b0b0f";let d=document.createElement("canvas");d.width=i.settings.width,d.height=i.settings.height,d.style.cssText="display:block;max-width:100%;max-height:calc(100vh - 48px);width:auto;height:auto;margin:0 auto;background:#000";let u=d.getContext("2d");if(!u){Ei([{severity:"error",code:"no-canvas",message:"This browser gave no 2d canvas context."}]);return}let h=document.createElement("div");h.style.cssText='display:flex;align-items:center;gap:10px;padding:8px 12px;background:#15151b;color:#d8d8e0;font:12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;user-select:none';let f=document.createElement("button");f.type="button",f.textContent="\u25B6",f.style.cssText="min-width:34px;padding:5px 8px;border:1px solid #2e2e3a;border-radius:6px;background:#20202a;color:#e8e8f0;cursor:pointer;font-size:12px";let p=document.createElement("input");p.type="range",p.min="0",p.max=String(Math.max(.001,o)),p.step=String(1/s),p.value="0",p.style.cssText="flex:1;accent-color:#e5484d;min-width:80px";let x=document.createElement("span");x.style.cssText="font-variant-numeric:tabular-nums;color:#a8a8b4;white-space:nowrap",h.append(f,p,x);let g=document.createElement("div");g.style.cssText="padding:0;background:#000",g.appendChild(d),document.body.innerHTML="",document.body.append(g,h);let c=document.baseURI,m=(()=>{try{return new URL(location.href).origin}catch{return location.origin}})(),w=/^(https?|craft-local):$/i.test(location.protocol)?location.origin&&location.origin!=="null"?location.origin:m:null,T=new URLSearchParams(location.search).get("preview")??"",E=w&&/^https?:$/i.test(location.protocol)&&w!=="null"?w:null,b=C=>{if(!T)return C;try{let W=new URL(C,c);return!E||W.origin!==E?C:(W.searchParams.set("preview",T),W.href)}catch{return C}},v=C=>b(Jo(C,c,w)),M=!1,R=Array.from(document.scripts).find(C=>/\/timeline-runtime\.js(\?|$)/.test(C.src)),j=R?.src?new URL("./",R.src):c,at={fontDirectory:new URL("../fonts/",j).href,readFile:async C=>{let W=await fetch(b(C));if(!W.ok)throw new Error(`font request failed: ${W.status}`);return new Uint8Array(await W.arrayBuffer())}},wt=!1,mt=null,ht=C=>{mt||(mt=document.createElement("div"),mt.style.cssText='padding:8px 12px;background:#f59e0b;color:#111;font:12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:pre-wrap',document.body.insertBefore(mt,document.body.firstChild)),mt.textContent=`Preview is using a fallback font (export is refused): ${C}`},pt=null,Tt=()=>(pt||(pt=Uo(r,at).catch(C=>{wt=!0,ht(C instanceof Error?C.message:String(C))})),pt),Ct=new Map,yt=C=>{let W=Ct.get(C);if(W)return W;let U=new Promise(L=>{let nt=new Image;nt.onload=()=>L(nt),nt.onerror=()=>L(null),nt.src=C});return Ct.set(C,U),U},Ft=async C=>{let W=await yt(C);return W?{width:W.naturalWidth,height:W.naturalHeight,draw:(U,L,nt,te,ee)=>U.drawImage(W,L,nt,te,ee)}:null},gt=new Dn;gt.setLimit(o);let y=C=>{let W=[];for(let U of i.tracks)if(vn(i,U)){for(let L of U.clips){if(C<L.start||C>=L.start+L.duration)continue;let nt=qe(i,U,L,C);nt<=0||W.push({key:`clip:${U.id}:${L.id}`,url:v(L.src),sourceTime:li(L,C-L.start),volume:nt,rate:be(L),...L.audioEffect?{tone:L.audioEffect}:{}})}for(let L of U.items){if(L.kind!=="media"||!L.src||C<L.start||C>=L.start+L.duration)continue;let nt=hn(L)*Ye(i.settings,C,o);nt<=0||W.push({key:`overlay:${L.id}`,url:v(L.src),sourceTime:(L.in??0)+(C-L.start),volume:nt,rate:1})}}return W},k=new Set;for(let C of i.tracks)for(let W of C.clips){let U=W.audioEffect;U&&(U.normalize===!0||U.denoise===!0)&&k.add(v(W.src))}let S=location.protocol==="file:"?new Oi(gt.context,gt,y,k):new an(gt);S instanceof an&&S.apply(i,v);let I=new Ai,G=async(C,W)=>{if(C.kind==="audio"||C.hidden)return null;let U=v(C.path);if(C.kind==="image")return Ft(U);let L=C.freeze?C.in:li(C,W);return I.frame(`clip:${C.track}:${C.start}:${C.path}`,U,L,{playing:Q&&!C.freeze,rate:be(C)})},q=async(C,W)=>{if(C.kind!=="media"||!C.src)return null;let U=v(C.src);return xi(C.src)?Ft(U):I.frame(`overlay:${C.id}`,U,(C.in??0)+W,{playing:Q,rate:1})},D=new Set(i.tracks.flatMap(C=>C.items.flatMap(W=>W.kind==="motion"&&W.componentId?[W.componentId]:[]))),Z=async()=>{let C={};if(await Promise.all([...D].map(async U=>{let L=Lo(U);if(L){C[U]={...L,assetBase:b(new URL("templates/",c).href)};return}let nt=new URL(`${U.split("/").map(encodeURIComponent).join("/")}/`,new URL("templates/",c)).href;try{let[te,ee]=await Promise.all([fetch(b(`${nt}component.json`)),fetch(b(`${nt}component.js`))]);if(!te.ok||!ee.ok)return;let We=$i(await te.json());if(!We.manifest)return;C[U]={manifest:We.manifest,code:await ee.text(),assetBase:b(nt)}}catch{}})),Object.values(C).some(U=>U.manifest.three===!0))try{let U=await fetch(b(new URL("../timeline-three.js",new URL("templates/",c)).href));if(U.ok){let L=await U.text();for(let nt of Object.values(C))nt.manifest.three===!0&&(nt.threeCode=L)}}catch{}return C},it=D.size>0?Z():Promise.resolve({}),lt=null,V=async(C,W)=>{if(!lt){let U=await it;lt=new In({width:i.settings.width,height:i.settings.height,components:U,fontReader:at,allowFontFallback:!0,onFailure:L=>{if(L.kind==="font-fallback"){ht(L.message);return}console.warn(`[motion] ${L.componentId} ${L.kind}: ${L.message}`)}}),lt.prune(i.tracks.flatMap(L=>L.items.flatMap(nt=>nt.kind==="motion"?[nt.id]:[])))}return lt.frame({id:C.id,componentId:C.componentId,params:C.params,seed:C.seed},W)},J=0,Q=!1,ut=0,bt=Promise.resolve(),Y=!1,O=null,dt=!1,N=0,H=!1,ct=C=>Math.min(Math.max(0,C),Math.max(0,o-.001)),jt=(C,W=!1)=>{let U=performance.now();if(!(!W&&U-N<(Q?450:150))){N=U;try{let L=`#t=${C.toFixed(2)}`;location.hash!==L&&history.replaceState(null,"",L)}catch{}}},At=0,Ht=()=>{!Y&&(Q||O===null)&&(p.value=String(J));let C=performance.now();Q&&C-At<100||(At=C,x.textContent=`${J.toFixed(2)}s / ${o.toFixed(2)}s \xB7 f${Math.round(J*s)}`)},Mt=async C=>{let W=ct(C);M||(await Tt(),M=!0),I.beginFrame();try{await Io({ctx:u,canvas:d,clips:a,overlays:r,time:W,pictureOf:G,overlayPictureOf:q,...D.size>0?{motionOf:V}:{},fontFamilyOf:wt?ce:Xo})}finally{I.endFrame()}J=W,Ht();let U=H&&!Q&&!Y&&O===null;jt(W,U),U&&(H=!1)},Rt=C=>(bt=bt.then(C,C),bt),Vt=C=>(O=C,dt?bt:(dt=!0,Rt(async()=>{try{for(;O!==null;){let W=O;O=null,await Mt(W)}}finally{dt=!1}})));I.onFrameReady=()=>{!Q&&O===null&&Vt(J)};let Wt=()=>{ut+=1,Q=!1,O=null,S.pause(),I.pauseAll(),gt.pause(),f.textContent="\u25B6",Ht(),jt(J,!0)},zt=()=>{if(Q||o<=0)return;Y=!1;let C=J>=o-.001?0:J;gt.seek(C),Q=!0;let W=++ut;f.textContent="\u23F8",(async()=>{try{if(await S.prepare(),!Q||W!==ut)return;if(await gt.play(.05),!Q){gt.pause();return}if(W!==ut)return;S.play()}catch{W===ut&&Wt()}})()};gt.subscribe((C,W)=>{if(W){Vt(C);return}Q&&Vt(C).then(()=>Wt())}),f.addEventListener("click",()=>{Q?Wt():zt()});let Jt=()=>{Y&&(Y=!1,Ht(),H=!0,!dt&&O===null&&(jt(J,!0),H=!1))};p.addEventListener("pointerdown",()=>{Y=!0}),window.addEventListener("pointerup",Jt),window.addEventListener("pointercancel",Jt),p.addEventListener("change",Jt),p.addEventListener("blur",Jt),p.addEventListener("input",()=>{Q&&Wt(),Y=!0;let C=Number(p.value);Vt(C),x.textContent=`${C.toFixed(2)}s / ${o.toFixed(2)}s \xB7 f${Math.round(C*s)}`});let He=()=>{let C=/(?:^|[#&])t=(\d+(?:\.\d+)?)/.exec(location.hash);if(!C)return;let W=Number(C[1]);Number.isFinite(W)&&Rt(()=>Mt(W))};window.addEventListener("hashchange",rn);function rn(){He()}let we=/^(1|true|yes)$/i.test(new URLSearchParams(location.search).get("autoplay")??""),Me=Rt(()=>Mt(0)).then(He).then(()=>{we&&zt()}).catch(()=>{}),ve={doc:i,duration:o,fps:s,frameCount:l,get time(){return J},get playing(){return Q},applyFrame:C=>Rt(()=>Mt(C/s)),seek:C=>{let W=ct(C);return Q&&(gt.seek(W),S.seek(W)),Rt(()=>Mt(W))},play:zt,pause:Wt};window.__timeline=ve,document.documentElement.setAttribute("data-timeline-ready","1")}typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",oa,{once:!0}):oa());})();
