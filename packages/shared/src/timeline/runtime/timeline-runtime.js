"use strict";(()=>{var Fo=Object.defineProperty;var No=(t,e,n)=>e in t?Fo(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n;var $=(t,e,n)=>No(t,typeof e!="symbol"?e+"":e,n);var Do="noto-sans-sc",yn=Do;var bn=[{id:"noto-sans-sc",label:"\u601D\u6E90\u9ED1\u4F53",family:"Noto Sans SC",aliases:["\u601D\u6E90\u9ED1\u4F53","Source Han Sans SC","Noto Sans CJK SC"],license:"OFL-1.1",category:"sans"},{id:"alibaba-puhuiti",label:"\u963F\u91CC\u5DF4\u5DF4\u666E\u60E0\u4F53",family:"Alibaba PuHuiTi 3.0",aliases:["\u963F\u91CC\u5DF4\u5DF4\u666E\u60E0\u4F53","Alibaba PuHuiTi","Alibaba PuHuiTi 2.0","Alibaba PuHuiTi 3.0"],license:"Alibaba PuHuiTi License (free commercial use)",category:"sans"},{id:"noto-serif-sc",label:"\u601D\u6E90\u5B8B\u4F53",family:"Noto Serif SC",aliases:["\u601D\u6E90\u5B8B\u4F53","Source Han Serif SC","Noto Serif CJK SC"],license:"OFL-1.1",category:"serif"},{id:"smiley-sans",label:"\u5F97\u610F\u9ED1",family:"Smiley Sans",aliases:["\u5F97\u610F\u9ED1"],license:"OFL-1.1",category:"display"},{id:"lxgw-wenkai",label:"\u971E\u9E5C\u6587\u6977",family:"LXGW WenKai",aliases:["\u971E\u9E5C\u6587\u6977"],license:"OFL-1.1",category:"serif"},{id:"sarasa-gothic",label:"\u66F4\u7EB1\u9ED1\u4F53",family:"Sarasa Gothic SC",aliases:["\u66F4\u7EB1\u9ED1\u4F53","Sarasa Gothic"],license:"OFL-1.1",category:"sans"},{id:"zcool-kuaile",label:"\u7AD9\u9177\u5FEB\u4E50\u4F53",family:"ZCOOL KuaiLe",aliases:["\u7AD9\u9177\u5FEB\u4E50\u4F53"],license:"OFL-1.1",category:"display"},{id:"zcool-qingke",label:"\u7AD9\u9177\u5E86\u79D1\u9EC4\u6CB9\u4F53",family:"ZCOOL QingKe HuangYou",aliases:["\u7AD9\u9177\u5E86\u79D1\u9EC4\u6CB9\u4F53"],license:"OFL-1.1",category:"display"},{id:"zcool-xiaowei",label:"\u7AD9\u9177\u5C0F\u8587",family:"ZCOOL XiaoWei",aliases:["\u7AD9\u9177\u5C0F\u8587"],license:"OFL-1.1",category:"serif"},{id:"ma-shan-zheng",label:"\u9A6C\u5584\u653F\u6BDB\u7B14\u6977\u4E66",family:"Ma Shan Zheng",aliases:["\u9A6C\u5584\u653F\u6BDB\u7B14\u6977\u4E66"],license:"OFL-1.1",category:"hand"},{id:"zhi-mang-xing",label:"\u5FD7\u83BD\u884C\u4E66",family:"Zhi Mang Xing",aliases:["\u5FD7\u83BD\u884C\u4E66"],license:"OFL-1.1",category:"hand"},{id:"long-cang",label:"\u9F99\u85CF\u4F53",family:"Long Cang",aliases:["\u9F99\u85CF\u4F53"],license:"OFL-1.1",category:"hand"},{id:"jetbrains-mono",label:"JetBrains Mono",family:"JetBrains Mono",aliases:["JetBrains Mono","JetBrainsMono"],license:"OFL-1.1",category:"mono"},{id:"noto-sans-mono",label:"Noto Sans Mono",family:"Noto Sans Mono",aliases:["Noto Sans Mono"],license:"OFL-1.1",category:"mono"}],Ue=t=>t.toLowerCase().replace(/^['"]|['"]$/g,"").replace(/[^a-z0-9\u3400-\u9fff]+/g,""),_o=new Set(["\u5FAE\u8F6F\u96C5\u9ED1","microsoftyahei","microsoftyaheiui","\u5FAE\u8F6F\u6B63\u9ED1\u4F53","microsoftjhenghei","microsoftjhengheiui","\u82F9\u65B9","\u82F9\u65B9\u7B80\u4F53","\u82F9\u65B9\u7E41\u4F53","pingfang","pingfangsc","pingfangtc","pingfanghk","pingfangui","\u51AC\u9752\u9ED1\u4F53","\u51AC\u9752\u9ED1\u4F53\u7B80\u4F53\u4E2D\u6587","hiraginosansgb","hiraginosans","\u534E\u6587\u9ED1\u4F53","\u534E\u6587\u7EC6\u9ED1","\u534E\u6587\u5B8B\u4F53","\u534E\u6587\u6977\u4F53","\u534E\u6587\u4EFF\u5B8B","\u534E\u6587\u4E2D\u5B8B","\u534E\u6587\u7425\u73C0","\u534E\u6587\u5F69\u4E91","\u534E\u6587\u65B0\u9B4F","\u534E\u6587\u884C\u6977","\u534E\u6587\u96B6\u4E66","stheiti","stxihei","stsong","stkaiti","stfangsong","stzhongsong","sthupo","stcaiyun","stxinwei","stxingkai","stliti","\u5B8B\u4F53","simsun","\u65B0\u5B8B\u4F53","nsimsun","\u9ED1\u4F53","simhei","\u6977\u4F53","simkai","kaiti","\u4EFF\u5B8B","simfang","fangsong","\u7B49\u7EBF","dengxian","\u7EC6\u660E\u4F53","mingliu","\u65B0\u7EC6\u660E\u4F53","pmingliu","\u6807\u6977\u4F53","dfkaisb","\u96B6\u4E66","lisu","\u5E7C\u5706","youyuan","songtisc","songtihk","songtist","kaitisc","kaithk","heitisc","yuanti","yuantisc","sanfrancisco","sfpro","sfprodisplay","sfprotext","helveticaneue"].map(Ue)),Bo=["\u5FAE\u8F6F\u96C5\u9ED1","microsoftyahei","microsoftjhenghei","\u5FAE\u8F6F\u6B63\u9ED1\u4F53","\u82F9\u65B9","pingfang","\u51AC\u9752\u9ED1\u4F53","hiragino","\u65B9\u6B63","fangzheng","\u6C49\u4EEA","hanyi","\u9020\u5B57\u5DE5\u623F","\u534E\u5EB7","huakang","\u6587\u9F0E","arphic","\u8499\u7EB3","monotype","\u5B57\u9B42","\u4E0A\u9996","\u9510\u5B57"].map(Ue),Lo=[/^fz[a-z0-9]/,/^hy[a-z0-9]/,/^df[a-z0-9]/];function Ji(t){if(typeof t!="string"||!t.trim())return!1;for(let e of t.split(",")){let n=Ue(e);if(n&&(_o.has(n)||Bo.some(i=>i.length>0&&n.includes(i))||Lo.some(i=>i.test(n))))return!0}return!1}function Ee(t){if(typeof t!="string"||!t.trim())return;let e=Ue(t.split(",")[0]??"");if(e)return bn.find(n=>[n.id.replace(/-/g,""),n.id,n.family,n.label,...n.aliases].some(i=>Ue(i)===e))}var $o=bn.map(t=>t.id);function Zt(t){return Ee(t)?.id}function we(t){return`fontFamily "${t}" is not a project font id. Use one of: ${$o.join(", ")}. System fonts, CSS family stacks and generic families are refused \u2014 a fallback could pick a commercial system font.`}function Go(t){if(t==null||!t.trim())return bn[0];let e=Ee(t);if(!e)throw new Error(we(t));return e}function oi(t){return Go(t).id}function Ke(t){return`CraftTimelineFont-${t}`}function be(t){return/\s/.test(t)?`"${t}"`:t}function ue(t){if(!t||!t.trim())return be(bn[0].family);let e=Ee(t);return e?be(e.family):t.trim()}var Zi=new Set(["string","multiline","number","boolean","enum","color","asset","list"]),wn=t=>typeof t=="number"&&Number.isFinite(t);function Xo(t,e){let n=[];if(!t||typeof t!="object")return{issues:[{code:"motion-param-invalid",path:e,message:`${e} must be an object.`}]};let i=t,o=typeof i.key=="string"?i.key.trim():"";o||n.push({code:"motion-param-key",path:e,message:`${e}.key must be a non-empty string.`});let r=typeof i.type=="string"?i.type:"";if(Zi.has(r)||n.push({code:"motion-param-type",path:e,message:`${e}.type must be one of ${[...Zi].join(", ")}.`}),n.length>0)return{issues:n};let a={key:o,type:r};if(typeof i.label=="string"&&i.label.trim()&&(a.label=i.label.trim()),typeof i.description=="string"&&i.description.trim()&&(a.description=i.description.trim()),wn(i.min)&&(a.min=i.min),wn(i.max)&&(a.max=i.max),wn(i.step)&&i.step>0&&(a.step=i.step),r==="enum"){let s=Array.isArray(i.options)?i.options.filter(l=>typeof l=="string"&&l.length>0):[];s.length===0&&n.push({code:"motion-param-options",path:e,message:`${e}.options must list enum values.`}),a.options=s}if(r==="number"&&a.min!==void 0&&a.max!==void 0&&a.min>a.max&&n.push({code:"motion-param-range",path:e,message:`${e}.min cannot exceed max.`}),i.default!==void 0&&n.length===0){let s=si(a,i.default);s.error?n.push({code:"motion-param-default",path:e,message:`${e}.default: ${s.error}`}):a.default=s.value}return n.length>0?{issues:n}:{def:a,issues:n}}function Qi(t,e,n){if(!Array.isArray(t))return n.push({code:"motion-params-invalid",path:e,message:`${e} must be an array.`}),[];let i=new Set,o=[];for(let[r,a]of t.entries()){let s=Xo(a,`${e}[${r}]`);if(n.push(...s.issues),!!s.def){if(i.has(s.def.key)){n.push({code:"motion-param-duplicate",path:`${e}[${r}]`,message:`Duplicate parameter key "${s.def.key}".`});continue}i.add(s.def.key),o.push(s.def)}}return o}function ta(t){let e=[];if(!t||typeof t!="object")return{manifest:null,issues:[{code:"motion-manifest-invalid",message:"component.json must be a JSON object."}]};let n=t;Array.isArray(n.contentParams)||e.push({code:"motion-content-params-required",path:"contentParams",message:"component.json must declare a contentParams array.",hint:"Declare headline/copy/points/assets a person may edit, even if the list is empty for pure decoration."});let i=Array.isArray(n.contentParams)?Qi(n.contentParams,"contentParams",e):[],o=n.params===void 0?[]:Qi(n.params,"params",e),r=new Set(i.map(s=>s.key));for(let[s,l]of o.entries())r.has(l.key)&&e.push({code:"motion-param-duplicate",path:`params[${s}]`,message:`Parameter "${l.key}" is declared in both contentParams and params.`});let a={contentParams:i,...o.length>0?{params:o}:{}};if(typeof n.version=="number"&&Number.isInteger(n.version)&&n.version>0?a.version=n.version:n.version!==void 0&&e.push({code:"motion-version-invalid",path:"version",message:"version must be a positive integer."}),n.three!==void 0&&(typeof n.three=="boolean"?a.three=n.three:e.push({code:"motion-three-invalid",path:"three",message:"three must be boolean."})),n.fontFamily!==void 0)if(typeof n.fontFamily=="string"){let s=Zt(n.fontFamily);s?a.fontFamily=s:e.push({code:"motion-font-invalid",path:"fontFamily",message:we(n.fontFamily),hint:"Use a project font id and put its .ttf/.otf in timelines/fonts/."})}else e.push({code:"motion-font-invalid",path:"fontFamily",message:"fontFamily must be a project font id string."});if(n.defaultDuration!==void 0){let s=Number(n.defaultDuration);Number.isFinite(s)&&s>0?a.defaultDuration=s:e.push({code:"motion-duration-invalid",path:"defaultDuration",message:"defaultDuration must be positive."})}if(n.defaultBox!==void 0){let s=n.defaultBox;s&&typeof s=="object"&&["x","y","w","h"].every(l=>wn(s[l]))?a.defaultBox={x:Math.min(1,Math.max(0,s.x)),y:Math.min(1,Math.max(0,s.y)),w:Math.min(1,Math.max(.01,s.w)),h:Math.min(1,Math.max(.01,s.h))}:e.push({code:"motion-box-invalid",path:"defaultBox",message:"defaultBox must have numeric x, y, w and h."})}return e.length>0?{manifest:null,issues:e}:{manifest:a,issues:[]}}function ri(t){return[...t.contentParams,...t.params??[]]}function si(t,e){if(Array.isArray(e))return t.type!=="list"?{error:`expects ${t.type}`}:e.every(n=>typeof n=="string")?{value:[...e]}:{error:"list entries must be strings"};if(t.type==="list"){if(typeof e!="string")return{error:"expects a JSON string array"};try{let n=JSON.parse(e);return!Array.isArray(n)||!n.every(i=>typeof i=="string")?{error:"expects a JSON string array"}:{value:n}}catch{return{error:"expects a JSON string array"}}}if(t.type==="number"){let n=typeof e=="number"?e:typeof e=="string"&&e.trim()!==""?Number(e):NaN;return Number.isFinite(n)?t.min!==void 0&&n<t.min?{error:`must be at least ${t.min}`}:t.max!==void 0&&n>t.max?{error:`must be at most ${t.max}`}:{value:n}:{error:"expects a number"}}if(t.type==="boolean"){if(typeof e=="boolean")return{value:e};if(typeof e=="string"){let n=e.trim().toLowerCase();if(n==="true"||n==="1")return{value:!0};if(n==="false"||n==="0")return{value:!1}}return{error:"expects true or false"}}return typeof e!="string"?{error:"expects a string"}:t.type==="enum"?!t.options||!t.options.includes(e)?{error:`must be one of: ${(t.options??[]).join(", ")}`}:{value:e}:{value:e}}function ea(t){if(!t||typeof t!="object"||Array.isArray(t))return;let e={};for(let[n,i]of Object.entries(t)){let o=n.trim();o&&(typeof i=="string"||typeof i=="number"||typeof i=="boolean"||i===null?e[o]=i:Array.isArray(i)&&i.every(r=>typeof r=="string")&&(e[o]=[...i]))}return Object.keys(e).length>0?e:void 0}function na(t,e){let n={};for(let i of t?ri(t):[])i.default!==void 0&&(n[i.key]=i.default);return e&&Object.assign(n,e),n}var kn={normal:{label:"\u6B63\u5E38"},multiply:{label:"\u6B63\u7247\u53E0\u5E95"},screen:{label:"\u6EE4\u8272"},overlay:{label:"\u53E0\u52A0"},darken:{label:"\u53D8\u6697"},lighten:{label:"\u53D8\u4EAE"},"soft-light":{label:"\u67D4\u5149"},difference:{label:"\u5DEE\u503C"}},jo=new Set(Object.keys(kn)),ke=t=>typeof t=="string"&&jo.has(t),re=t=>!t||t==="normal"?"source-over":t;var li={fade:{label:"\u6DE1\u5165"},"slide-left":{label:"\u5DE6\u6ED1\u5165"},"slide-right":{label:"\u53F3\u6ED1\u5165"},"slide-up":{label:"\u4E0A\u6ED1\u5165"},"slide-down":{label:"\u4E0B\u6ED1\u5165"},scale:{label:"\u7F29\u653E"},typewriter:{label:"\u6253\u5B57\u673A"}},Mn=t=>t.kind==="text"||t.kind==="caption",Ve={subtitle:{label:"\u5B57\u5E55",box:{x:.08,y:.78,w:.84,h:.16},style:{fontSize:46,color:"#ffffff",align:"center",backgroundColor:"rgba(0, 0, 0, 0.45)",lineHeight:1.3}},title:{label:"\u6807\u9898",box:{x:.1,y:.36,w:.8,h:.28},style:{fontSize:96,color:"#ffffff",align:"center",bold:!0,strokeColor:"#000000",strokeWidth:4,lineHeight:1.15}},neon:{label:"\u82B1\u5B57",box:{x:.1,y:.4,w:.8,h:.2},style:{fontSize:84,color:"#7df9ff",align:"center",bold:!0,strokeColor:"#0a2a3a",strokeWidth:3,shadowColor:"#38f6ff",shadowBlur:24,lineHeight:1.15}},label:{label:"\u6807\u7B7E",box:{x:.06,y:.08,w:.4,h:.08},style:{fontSize:36,color:"#111111",align:"center",bold:!0,backgroundColor:"#ffe066",lineHeight:1.2}}},ia=new Set(Object.keys(Ve)),Yo=new Set(Object.keys(li)),aa=t=>typeof t=="string"&&ia.has(t),ft=(t,e,n)=>Math.min(n,Math.max(e,t)),V=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0;function di(t){let e=t.preset?Ve[t.preset]:void 0,n=t.box??e?.box??(t.kind==="media"?{x:.68,y:.06,w:.28,h:.28}:t.kind==="motion"?{x:0,y:0,w:1,h:1}:t.kind==="shape"?{x:.1,y:.3,w:.8,h:.4}:{x:.08,y:.78,w:.84,h:.16});return{x:ft(n.x,0,1),y:ft(n.y,0,1),w:ft(n.w,.01,1),h:ft(n.h,.01,1)}}function oa(t){return{fontSize:48,color:"#ffffff",align:"center",lineHeight:1.3,...(t.preset?Ve[t.preset]:void 0)?.style,...t.style}}function Sn(t){return t.kind!=="media"||t.muted!==!1?0:ft(t.volume??1,0,1)}var ra=t=>1-Math.pow(1-t,3),Re={linear:t=>t,"ease-in":t=>t*t,"ease-out":ra,"ease-in-out":t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,back:t=>{if(t<=0)return 0;if(t>=1)return 1;let e=1.70158;return 1+(e+1)*Math.pow(t-1,3)+e*Math.pow(t-1,2)}},ui={none:{label:"\u65E0"},pulse:{label:"\u8109\u51B2"},float:{label:"\u6F02\u6D6E"},sway:{label:"\u6447\u6446"},spin:{label:"\u65CB\u8F6C"}},Uo=.2;function Ko(t,e){let n={x:0,y:0,scale:1,rotate:0,opacity:1},i=t.keyframes;if(!i||i.length===0)return n;let o=[],r=n;for(let y of i)r={x:y.x??r.x,y:y.y??r.y,scale:y.scale??r.scale,rotate:y.rotate??r.rotate,opacity:y.opacity??r.opacity},o.push({...r,at:y.at,easing:y.easing??"linear"});if(e<=o[0].at)return o[0];let a=o[o.length-1];if(e>=a.at)return a;let s=0;for(let y=0;y<o.length-1;y++)if(e>=o[y].at&&e<o[y+1].at){s=y;break}let l=o[s],u=o[s+1]??l,d=u.at-l.at,h=d>0?ft((e-l.at)/d,0,1):1,g=(Re[l.easing]??Re.linear)(h);return{x:l.x+(u.x-l.x)*g,y:l.y+(u.y-l.y)*g,scale:l.scale+(u.scale-l.scale)*g,rotate:l.rotate+(u.rotate-l.rotate)*g,opacity:l.opacity+(u.opacity-l.opacity)*g}}function vn(t,e){let n=(t.text??"").length,i=Ko(t,e),o={opacity:i.opacity,offsetX:i.x,offsetY:i.y,scale:i.scale,rotate:i.rotate,visible:n},r=t.animation;if(!r)return o;let a=Re[r.easing??"ease-out"]??ra,s=Math.max(0,r.inDuration??.4),l=Math.max(0,r.outDuration??.3),u=Math.max(0,r.delay??0),d=e<u?0:s>0?ft((e-u)/s,0,1):1,h=l>0?ft((e-(t.duration-l))/l,0,1):0,f=a(d),g=ft(f,0,1),y=ft(a(h),0,1),p=g*(1-y),c=ft(r.distance??Uo,0,1),m=0,w=0,k=1,A=0,S=n,C=t.kind==="text"||t.kind==="caption";switch(r.preset){case"fade":break;case"slide-left":m=-c*(1-f)-c*y;break;case"slide-right":m=c*(1-f)+c*y;break;case"slide-up":w=-c*(1-f)-c*y;break;case"slide-down":w=c*(1-f)+c*y;break;case"scale":k=(.6+.4*f)*(1-.2*y);break;case"typewriter":C&&(S=Math.round(g*n));break;default:break}let v=r.loop??"none";if(v!=="none"&&e>=u){let Y=Math.max(.2,r.loopPeriod??2),X=g*(1-y),H=Math.PI*2*Math.max(0,e-u)/Y;v==="pulse"?k*=1+.06*X*Math.sin(H):v==="float"?w+=.025*X*Math.sin(H):v==="sway"?A+=3*X*Math.sin(H):v==="spin"&&(A+=360*((e-u)/Y)*g)}let R=r.preset==="typewriter"&&C?1-y:p;return{opacity:ft(R*i.opacity,0,1),offsetX:m+i.x,offsetY:w+i.y,scale:k*i.scale,rotate:A+i.rotate,visible:S}}function fi(t,e){return t.filter(n=>e>=n.start&&e<n.start+n.duration)}function ci(t){if(!t||typeof t!="object"||Array.isArray(t))return;let e=t;if(!Array.isArray(e.colors))return;let n=e.colors.filter(r=>typeof r=="string"&&r.trim().length>0).map(r=>r.trim()).slice(0,8);if(n.length<2)return;let i=V(e.angle),o;if(Array.isArray(e.stops)&&e.stops.length===n.length){let r=e.stops.map(a=>V(a));r.every(a=>a!==void 0)&&(o=r.map(a=>Math.min(1,Math.max(0,a))))}return{...i!==void 0?{angle:i}:{},colors:n,...o?{stops:o}:{}}}function Vo(t){let e=[],n="",i=0,o=null;for(let r of t){if(o){n+=r,r===o&&(o=null);continue}if(r==='"'||r==="'"){o=r,n+=r;continue}r==="("?i+=1:r===")"&&(i=Math.max(0,i-1)),r===","&&i===0?(e.push(n),n=""):n+=r}return e.push(n),e}function Tn(t){let e=t.trim(),n=/^linear-gradient\((.*)\)$/i.exec(e);if(!n)return;let i=Vo(n[1]??"").map(f=>f.trim()),o,r=0,a=/^(-?\d+(?:\.\d+)?)deg$/i.exec(i[0]??"");a&&(o=Number(a[1]),r=1);let s=[],l=[],u=!1;for(let f of i.slice(r)){if(!f)continue;let g=/^(.*?)\s+(-?\d+(?:\.\d+)?)%$/.exec(f);g&&g[1]?.trim()?(s.push(g[1].trim()),l.push(Math.min(1,Math.max(0,Number(g[2])/100))),u=!0):(s.push(f),l.push(void 0))}if(s.length<2)return;let d=s.slice(0,8),h=u?d.map((f,g)=>l[g]??(d.length>1?g/(d.length-1):0)):void 0;return{...o!==void 0?{angle:o}:{},colors:d,...h?{stops:h}:{}}}function mi(t){let e=/^\s*(\d+(?:\.\d+)?)(?:px)?\s+(.+)$/.exec(t);if(!e)return;let n=Number(e[1]),i=e[2]?.trim();if(!(!(n>0)||!i))return{width:n,color:i}}function qo(t){if(!t||typeof t!="object")return;let e=t,n={};if(typeof e.fontFamily=="string"&&e.fontFamily.trim()){let m=e.fontFamily.trim();n.fontFamily=Zt(m)??m}let i=V(e.fontSize);i!==void 0&&i>0&&(n.fontSize=i);let o=V(e.fontWeight);o!==void 0&&o>=100&&o<=900&&(n.fontWeight=Math.round(o/100)*100);let r=V(e.letterSpacing);r!==void 0&&(n.letterSpacing=Math.min(200,Math.max(-50,r))),typeof e.color=="string"&&e.color.trim()&&(n.color=e.color.trim()),(e.align==="left"||e.align==="center"||e.align==="right")&&(n.align=e.align),typeof e.bold=="boolean"&&(n.bold=e.bold),typeof e.italic=="boolean"&&(n.italic=e.italic),typeof e.strokeColor=="string"&&e.strokeColor.trim()&&(n.strokeColor=e.strokeColor.trim());let a=V(e.strokeWidth);a!==void 0&&a>=0&&(n.strokeWidth=a);let s=ci(e.gradient);s&&(n.gradient=s),typeof e.backgroundColor=="string"&&e.backgroundColor.trim()&&(n.backgroundColor=e.backgroundColor.trim());let l=ci(e.backgroundGradient);l&&(n.backgroundGradient=l);let u=V(e.backgroundRadius);u!==void 0&&u>=0&&(n.backgroundRadius=Math.min(400,u));let d=sa(e.backgroundStroke);d&&(n.backgroundStroke=d),(e.backgroundFit==="text"||e.backgroundFit==="box")&&(n.backgroundFit=e.backgroundFit);let h=V(e.backgroundPadding);h!==void 0&&h>=0&&(n.backgroundPadding=Math.min(200,h)),typeof e.shadowColor=="string"&&e.shadowColor.trim()&&(n.shadowColor=e.shadowColor.trim());let f=V(e.shadowBlur);f!==void 0&&f>=0&&(n.shadowBlur=f);let g=V(e.shadowOffsetX);g!==void 0&&(n.shadowOffsetX=Math.min(300,Math.max(-300,g)));let y=V(e.shadowOffsetY);y!==void 0&&(n.shadowOffsetY=Math.min(300,Math.max(-300,y)));let p=V(e.rotate);if(p!==void 0&&(n.rotate=Math.min(360,Math.max(-360,p))),e.underline&&typeof e.underline=="object"&&!Array.isArray(e.underline)){let m=e.underline,w=typeof m.color=="string"&&m.color.trim()?m.color.trim():void 0,k=V(m.width),A=V(m.offset),S={...w?{color:w}:{},...k!==void 0&&k>0?{width:Math.min(50,k)}:{},...A!==void 0?{offset:Math.min(100,Math.max(-50,A))}:{}};Object.keys(S).length>0&&(n.underline=S)}let c=V(e.lineHeight);return c!==void 0&&c>0&&(n.lineHeight=c),e.typesetting==="vertical"&&(n.typesetting="vertical"),Object.keys(n).length>0?n:void 0}function sa(t){if(!t||typeof t!="object"||Array.isArray(t))return;let e=t,n=V(e.width),i=typeof e.color=="string"?e.color.trim():"";if(!(n===void 0||n<=0||!i))return{width:Math.min(100,n),color:i}}var ca=new Set(Object.keys(Re)),Jo=new Set(Object.keys(ui));function Zo(t){if(!t||typeof t!="object")return;let e=t;if(typeof e.preset!="string"||!Yo.has(e.preset))return;let n=V(e.inDuration),i=V(e.outDuration),o=V(e.delay),r=V(e.distance),a=V(e.loopPeriod),s=typeof e.easing=="string"&&ca.has(e.easing)?e.easing:void 0,l=typeof e.loop=="string"&&Jo.has(e.loop)?e.loop:void 0;return{preset:e.preset,...n!==void 0&&n>=0?{inDuration:Math.min(10,n)}:{},...i!==void 0&&i>=0?{outDuration:Math.min(10,i)}:{},...o!==void 0&&o>0?{delay:Math.min(30,o)}:{},...s?{easing:s}:{},...r!==void 0?{distance:ft(r,0,1)}:{},...l?{loop:l}:{},...a!==void 0?{loopPeriod:ft(a,.2,60)}:{}}}function Qo(t){if(!Array.isArray(t))return;let e=[];for(let n of t.slice(0,200)){if(!n||typeof n!="object"||Array.isArray(n))continue;let i=n,o=V(i.at);if(o===void 0||o<0)continue;let r={at:o},a=V(i.x),s=V(i.y),l=V(i.scale),u=V(i.rotate),d=V(i.opacity);a!==void 0&&(r.x=a),s!==void 0&&(r.y=s),l!==void 0&&(r.scale=ft(l,0,20)),u!==void 0&&(r.rotate=ft(u,-3600,3600)),d!==void 0&&(r.opacity=ft(d,0,1)),typeof i.easing=="string"&&ca.has(i.easing)&&(r.easing=i.easing),e.push(r)}if(e.length!==0)return e.sort((n,i)=>n.at-i.at),e}function tr(t){if(!t||typeof t!="object")return;let e=t,n=V(e.x),i=V(e.y),o=V(e.w),r=V(e.h);if(!(n===void 0||i===void 0||o===void 0||r===void 0))return{x:ft(n,0,1),y:ft(i,0,1),w:ft(o,.01,1),h:ft(r,.01,1)}}function er(t){if(!t||typeof t!="object")return;let e=t,n=V(e.width);if(n===void 0||n<=0)return;let i=typeof e.color=="string"&&e.color.trim()?e.color.trim():"#ffffff",o=V(e.radius);return{width:ft(n,.5,40),color:i,...o!==void 0?{radius:ft(o,0,.5)}:{}}}function la(t,e,n="text"){if(!t||typeof t!="object")return null;let i=t,o=i.kind==="motion"?"motion":i.kind==="media"?"media":i.kind==="shape"?"shape":i.kind==="caption"?"caption":i.kind==="text"?"text":n,r=typeof i.text=="string"?i.text:void 0,a=typeof i.src=="string"&&i.src.trim()?i.src.trim():void 0,s=typeof i.componentId=="string"&&i.componentId.trim()?i.componentId.trim():void 0;if(o==="media"&&!a||o==="motion"&&!s)return null;let l=Math.max(0,V(i.start)??0),u=Math.max(.05,V(i.duration)??2.5),d=typeof i.id=="string"&&i.id.trim()?i.id.trim():`ov-${e+1}`,h=tr(i.box),f=er(i.frame),g=qo(i.style),y=Zo(i.animation),p=Qo(i.keyframes),c=V(i.in),m=V(i.opacity),w=ke(i.blendMode)&&i.blendMode!=="normal"?i.blendMode:void 0,k=V(i.volume);if(o==="motion"){let A=ea(i.params),S=V(i.componentVersion),C=V(i.seed);return{id:d,kind:"motion",componentId:s,...S!==void 0&&Number.isInteger(S)&&S>0?{componentVersion:S}:{},...A?{params:A}:{},...C!==void 0?{seed:C}:{},start:l,duration:u,...c!==void 0?{in:Math.max(0,c)}:{},...h?{box:h}:{},...m!==void 0?{opacity:ft(m,0,1)}:{},...w?{blendMode:w}:{},...y?{animation:y}:{},...p?{keyframes:p}:{}}}if(o==="shape"){let A=i.shape==="ellipse"||i.shape==="line"||i.shape==="arrow"?i.shape:"rect",S=typeof i.fill=="string"&&i.fill.trim()?i.fill.trim():void 0,C=ci(i.gradient),v=sa(i.stroke),R=V(i.radius),Y=V(i.rotate);return{id:d,kind:"shape",shape:A,start:l,duration:u,box:h??{x:.1,y:.3,w:.8,h:.4},...S?{fill:S}:{},...C?{gradient:C}:{},...v?{stroke:v}:{},...R!==void 0?{radius:ft(R,0,.5)}:{},...Y!==void 0?{rotate:Math.min(360,Math.max(-360,Y))}:{},...m!==void 0?{opacity:ft(m,0,1)}:{},...w?{blendMode:w}:{},...y?{animation:y}:{},...p?{keyframes:p}:{}}}return{id:d,kind:o,...o==="media"?{src:a}:{text:r??""},start:l,duration:u,...c!==void 0?{in:Math.max(0,c)}:{},...h?{box:h}:{},...o==="media"&&f?{frame:f}:{},...typeof i.preset=="string"&&ia.has(i.preset)?{preset:i.preset}:{},...g?{style:g}:{},...m!==void 0?{opacity:ft(m,0,1)}:{},...w?{blendMode:w}:{},...k!==void 0?{volume:ft(k,0,1)}:{},...typeof i.muted=="boolean"?{muted:i.muted}:{},...y?{animation:y}:{},...p?{keyframes:p}:{}}}var nr={subtle:{label:"\u8F7B\u5FAE",settings:{threshold:-35,reduction:.4,attack:.15,release:.5,holdTime:.2}},moderate:{label:"\u9002\u4E2D",settings:{threshold:-30,reduction:.6,attack:.1,release:.3,holdTime:.2}},aggressive:{label:"\u5F3A\u529B",settings:{threshold:-25,reduction:.8,attack:.05,release:.2,holdTime:.2}},podcast:{label:"\u64AD\u5BA2",settings:{threshold:-28,reduction:.75,attack:.08,release:.4,holdTime:.3}}},id=nr.moderate.settings;function da(t,e){if(!t||t.length===0)return 1;if(e<=t[0].time)return t[0].value;for(let n=1;n<t.length;n+=1){let i=t[n-1],o=t[n];if(e<=o.time){let r=o.time-i.time;return r<=0?o.value:i.value+(o.value-i.value)*(e-i.time)/r}}return t[t.length-1].value}var Qt={color:"#00ff00",similarity:.25,softness:.1,spill:.5},ir=.45,We=t=>Math.min(1,Math.max(0,t)),He=t=>Math.min(255,Math.max(0,t)),Pe=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0;function Cn(t){if(typeof t!="string")return null;let e=/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t.trim());if(!e)return null;let n=e[1],i=n.length===3?[...n].map(o=>o+o).join(""):n;return{r:parseInt(i.slice(0,2),16),g:parseInt(i.slice(2,4),16),b:parseInt(i.slice(4,6),16)}}function Oe(t){let e=Cn(t);return e?`#${[e.r,e.g,e.b].map(n=>n.toString(16).padStart(2,"0")).join("")}`:null}function ua(t){if(!t||typeof t!="object")return;let e=t,n=Oe(e.color);if(n)return{color:n,similarity:We(Pe(e.similarity)??Qt.similarity),softness:We(Pe(e.softness)??Qt.softness),spill:We(Pe(e.spill)??Qt.spill)}}function fa(t){if(!t)return null;let e=Cn(t.color);if(!e)return null;let n=We(Pe(t.similarity)??Qt.similarity),i=We(Pe(t.softness)??Qt.softness),o=We(Pe(t.spill)??Qt.spill),r=-43*e.r-85*e.g+128*e.b+128>>8,a=128*e.r-107*e.g-21*e.b+128>>8;return{keyR:e.r,keyG:e.g,keyB:e.b,keyCb:r,keyCr:a,keyLen:Math.sqrt(r*r+a*a)||1,similarity:n,outer:Math.min(2,n+i),spill:o}}function ma(t,e,n,i){let{keyR:o,keyG:r,keyB:a,keyCb:s,keyCr:l,keyLen:u,similarity:d,outer:h,spill:f}=e,g=h-d,y=h+ir,p=s/u,c=l/u,m=o+r+a,w=m>0?d*.12:0,k=w*w,A=m>0?o/m:0,S=m>0?r/m:0,C=m>0?a/m:0,v=n!==void 0&&i!==void 0&&n>0&&i>0&&n*i*4===t.length,R=v?n:t.length/4,Y=v?i:1,X=(d*128)**2,H=(h*128)**2,F=(y*128)**2,K=(u*1.15)**2,pt=0,st=0,it=R-1,dt=Y-1;if(v){let at=R,ot=Y,kt=-1,Q=-1;for(let b=0;b<Y;b+=1){let M=b*R;for(let T=0;T<R;T+=1)t[(M+T)*4+3]!==0&&(T<at&&(at=T),T>kt&&(kt=T),b<ot&&(ot=b),b>Q&&(Q=b))}if(kt<0)return;pt=at,st=ot,it=kt,dt=Q}for(let at=st;at<=dt;at+=1){let ot=(at*R+pt)*4,kt=(at*R+it)*4+3;for(let Q=ot;Q<=kt;Q+=4){let b=t[Q+3];if(b===0)continue;let M=t[Q],T=t[Q+1],I=t[Q+2],_=-43*M-85*T+128*I+128>>8,J=128*M-107*T-21*I+128>>8,B=_-s,tt=J-l,nt=B*B+tt*tt;if(nt<=X){t[Q]=0,t[Q+1]=0,t[Q+2]=0,t[Q+3]=0;continue}if(k>0){let U=M+T+I;if(U>0){let P=M/U-A,lt=T/U-S,D=I/U-C;if(P*P+lt*lt+D*D<=k){t[Q]=0,t[Q+1]=0,t[Q+2]=0,t[Q+3]=0;continue}}}let et;nt>=H?et=1:et=(Math.sqrt(nt)/128-d)/g;let q=_*p+J*c,ct=nt<=F;if(et>0&&ct&&q>0&&_*_+J*J<=K){let P=1-Math.min(1,q/u);P<et&&(et=P)}if(et<=.02){t[Q]=0,t[Q+1]=0,t[Q+2]=0,t[Q+3]=0;continue}let Mt=M,bt=T,gt=I;if(et<.999){let U=1-et;Mt=He((M-U*o)/et),bt=He((T-U*r)/et),gt=He((I-U*a)/et)}if(f>0&&(et<.999||ct&&q>0)){let U=.299*Mt+.587*bt+.114*gt,P=(gt-U)*.564,lt=(Mt-U)*.713,D=P*p+lt*c;if(D>0){let O=Math.sqrt(P*P+lt*lt),Z=O>0?D/O:0,Pt=D*f*Z,At=P-p*Pt,St=lt-c*Pt;Mt=He(U+1.402*St),bt=He(U-.344136*At-.714136*St),gt=He(U+1.772*At)}}t[Q]=Mt,t[Q+1]=bt,t[Q+2]=gt,t[Q+3]=et*b}}}var Ie={color:"#ffffff",width:4},hi=200,pa=t=>Math.min(hi,Math.max(0,t)),xa=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0;function ga(t){if(!t||typeof t!="object")return;let e=t,n;if(e.color===void 0?n=Ie.color:n=Oe(e.color),!n)return;let i=pa(xa(e.width)??Ie.width);if(!(i<=0))return{color:n,width:i}}function ya(t){if(!t)return null;let e=Cn(t.color);if(!e)return null;let n=pa(xa(t.width)??Ie.width);return n>0?{r:e.r,g:e.g,b:e.b,width:n}:null}function ha(t,e,n,i,o){let r=0;n[0]=0,i[0]=-1/0,i[1]=1/0;for(let a=1;a<o;a+=1){let s=0;for(;;){let l=n[r];if(s=(t[a]+a*a-t[l]-l*l)/(2*(a-l)),s<=i[r])r-=1;else break}r+=1,n[r]=a,i[r]=s,i[r+1]=1/0}r=0;for(let a=0;a<o;a+=1){for(;i[r+1]<a;)r+=1;let s=n[r];e[a]=(a-s)*(a-s)+t[s]}}function ba(t,e,n,i){let o=i.width;if(!(o>0)||e<=0||n<=0)return;let r=128,a=e,s=n,l=-1,u=-1;for(let H=0;H<n;H+=1){let F=H*e;for(let K=0;K<e;K+=1)t[(F+K)*4+3]<r||(K<a&&(a=K),K>l&&(l=K),H<s&&(s=H),H>u&&(u=H))}if(l<0)return;let d=Math.ceil(o+1),h=Math.max(0,a-d),f=Math.max(0,s-d),g=Math.min(e-1,l+d),y=Math.min(n-1,u+d),p=g-h+1,c=y-f+1,m=1e12,w=Math.max(p,c),k=new Float64Array(w),A=new Float64Array(w),S=new Int32Array(w),C=new Float64Array(w+1),v=new Float64Array(p*c);for(let H=0;H<c;H+=1){let F=(f+H)*e+h;for(let K=0;K<p;K+=1)k[K]=t[(F+K)*4+3]>=r?0:m;ha(k,A,S,C,p);for(let K=0;K<p;K+=1)v[H*p+K]=A[K]}for(let H=0;H<p;H+=1){for(let F=0;F<c;F+=1)k[F]=v[F*p+H];ha(k,A,S,C,c);for(let F=0;F<c;F+=1)v[F*p+H]=A[F]}let{r:R,g:Y,b:X}=i;for(let H=0;H<c;H+=1){let F=(f+H)*e+h;for(let K=0;K<p;K+=1){let pt=Math.sqrt(v[H*p+K]),st=o+.5-pt;if(st<=0)continue;st>1&&(st=1);let it=(F+K)*4,dt=t[it+3]/255;if(dt>=1)continue;let at=dt+st*(1-dt);if(at<=0)continue;let ot=st*(1-dt);t[it]=Math.round((t[it]*dt+R*ot)/at),t[it+1]=Math.round((t[it+1]*dt+Y*ot)/at),t[it+2]=Math.round((t[it+2]*dt+X*ot)/at),t[it+3]=Math.round(at*255)}}}var wa={brightness:1,contrast:1,saturation:1,hue:0,blur:0},An={none:{label:"\u539F\u7247",effect:wa},cinema:{label:"\u7535\u5F71",effect:{brightness:.97,contrast:1.14,saturation:.88,hue:-4,blur:0}},warm:{label:"\u6696\u9633",effect:{brightness:1.04,contrast:1.02,saturation:1.08,hue:-10,blur:0}},cool:{label:"\u51B7\u8C03",effect:{brightness:.98,contrast:1.04,saturation:1.02,hue:12,blur:0}},vivid:{label:"\u9C9C\u8273",effect:{brightness:1.02,contrast:1.08,saturation:1.35,hue:0,blur:0}},mono:{label:"\u9ED1\u767D",effect:{brightness:1,contrast:1.06,saturation:0,hue:0,blur:0}},fade:{label:"\u892A\u8272",effect:{brightness:1.06,contrast:.9,saturation:.72,hue:0,blur:0}}},ar=new Set(Object.keys(An)),It=(t,e,n)=>Math.min(n,Math.max(e,t)),te=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0;function pi(t){if(!t)return wa;let e=t.preset&&t.preset!=="none"?An[t.preset]?.effect:void 0;return{brightness:It(t.brightness??e?.brightness??1,0,2),contrast:It(t.contrast??e?.contrast??1,0,2),saturation:It(t.saturation??e?.saturation??1,0,2),hue:It(t.hue??e?.hue??0,-180,180),blur:It(t.blur??e?.blur??0,0,20)}}var qe=t=>Math.round(t*1e3)/1e3;function xi(t){let e=[];return t.brightness!==1&&e.push(`brightness(${qe(t.brightness)})`),t.contrast!==1&&e.push(`contrast(${qe(t.contrast)})`),t.saturation!==1&&e.push(`saturate(${qe(t.saturation)})`),t.hue!==0&&e.push(`hue-rotate(${qe(t.hue)}deg)`),t.blur>0&&e.push(`blur(${qe(t.blur)}px)`),e.length>0?e.join(" "):"none"}function gi(t){if(!t||typeof t!="object")return;let e=t,n={},i=te(e.brightness);i!==void 0&&i!==1&&(n.brightness=It(i,0,2));let o=te(e.contrast);o!==void 0&&o!==1&&(n.contrast=It(o,0,2));let r=te(e.saturation);r!==void 0&&r!==1&&(n.saturation=It(r,0,2));let a=te(e.hue);a!==void 0&&a!==0&&(n.hue=It(a,-180,180));let s=te(e.blur);if(s!==void 0&&s>0&&(n.blur=It(s,0,20)),typeof e.preset=="string"&&e.preset!=="none"&&ar.has(e.preset)&&(n.preset=e.preset),Array.isArray(e.regions)){let d=[];for(let h of e.regions){if(!h||typeof h!="object")continue;let f=h,g=f.mode==="mosaic"?"mosaic":"blur",y=It(te(f.w)??.2,.01,1),p=It(te(f.h)??.2,.01,1),c=It(te(f.x)??0,0,1-y),m=It(te(f.y)??0,0,1-p),w=It(te(f.strength)??(g==="mosaic"?16:12),1,60);d.push({x:c,y:m,w:y,h:p,mode:g,strength:w})}d.length>0&&(n.regions=d)}let l=ua(e.key);l&&(n.key=l);let u=ga(e.outline);return u&&(n.outline=u),Object.keys(n).length>0?n:void 0}var jt={threshold:-24,knee:30,ratio:4,attack:.003,release:.25},or={highpass:0,lowpass:0,bass:0,mid:0,treble:0,compress:!1,threshold:jt.threshold,ratio:jt.ratio,attack:jt.attack,release:jt.release,normalize:!1,denoise:!1},Ze={low:180,mid:1200,high:6e3,midQ:1},Nt=(t,e,n)=>Math.min(n,Math.max(e,t)),En=t=>typeof t=="number"&&Number.isFinite(t)?t:void 0,ka=["threshold","ratio","attack","release"],Je={threshold:[-60,0],ratio:[1,20],attack:[0,1],release:[0,2]};function ze(t){if(!t)return or;let e=ka.some(n=>t[n]!==void 0);return{highpass:t.highpass?Nt(t.highpass,20,500):0,lowpass:t.lowpass?Nt(t.lowpass,500,2e4):0,bass:Nt(t.bass??0,-12,12),mid:Nt(t.mid??0,-12,12),treble:Nt(t.treble??0,-12,12),compress:t.compress===!0||t.compress!==!1&&e,threshold:Nt(t.threshold??jt.threshold,...Je.threshold),ratio:Nt(t.ratio??jt.ratio,...Je.ratio),attack:Nt(t.attack??jt.attack,...Je.attack),release:Nt(t.release??jt.release,...Je.release),normalize:t.normalize===!0,denoise:t.denoise===!0}}var rr={voice:{highpass:80,bass:-2,mid:2,treble:2,compress:!0,normalize:!0},music:{bass:2,treble:1,normalize:!0},sfx:{highpass:60,treble:2,normalize:!0}},ud=Object.keys(rr);function yi(t){if(!t||typeof t!="object")return;let e=t,n={},i=En(e.highpass);i!==void 0&&i>0&&(n.highpass=Nt(i,20,500));let o=En(e.lowpass);o!==void 0&&o>0&&(n.lowpass=Nt(o,500,2e4));for(let s of["bass","mid","treble"]){let l=En(e[s]);l!==void 0&&l!==0&&(n[s]=Nt(l,-12,12))}let r={};for(let s of ka){let l=En(e[s]);if(l===void 0)continue;let[u,d]=Je[s],h=Nt(l,u,d);h!==jt[s]&&(r[s]=h)}let a=Object.keys(r).length>0;return e.compress===!0?n.compress=!0:e.compress===!1&&a&&(n.compress=!1),Object.assign(n,r),e.normalize===!0&&(n.normalize=!0),e.denoise===!0&&(n.denoise=!0),Object.keys(n).length>0?n:void 0}var ee=t=>t==="caption"||t==="text"||t==="graphics",ki=["red","orange","yellow","green","cyan","blue","purple","pink","magenta","black","white"],sr=new Set(ki),Hn=t=>typeof t=="string"&&sr.has(t),cr={linear:{label:"\u5300\u901F"},"ease-in":{label:"\u7F13\u5165"},"ease-out":{label:"\u7F13\u51FA"},"ease-in-out":{label:"\u7F13\u5165\u7F13\u51FA"}},lr=new Set(Object.keys(cr)),Qe=t=>typeof t=="string"&&lr.has(t);function Ra(t,e){let n=Math.min(1,Math.max(0,e));switch(t){case"ease-in":return n*n;case"ease-out":return 1-(1-n)*(1-n);case"ease-in-out":return n<.5?2*n*n:1-(-2*n+2)**2/2;default:return n}}var Ha={x:0,y:0,scale:1,rotation:0,radius:0};var Mi={crossfade:{label:"\u4EA4\u53C9\u6DE1\u5316"},"dip-black":{label:"\u6DE1\u5165\u9ED1\u573A"},"dip-white":{label:"\u6DE1\u5165\u767D\u573A"},"wipe-left":{label:"\u64E6\u9664"},"slide-left":{label:"\u6ED1\u52A8"},zoom:{label:"\u7F29\u653E"}},dr=new Set(["crossfade","wipe-left","slide-left","zoom"]),Wa=t=>dr.has(t);function Pa(t,e){let n=Math.min(1,Math.max(0,e));switch(t){case"crossfade":return{opacity:n,scale:1,wipe:1,slide:0};case"wipe-left":return{opacity:1,scale:1,wipe:n,slide:0};case"slide-left":return{opacity:1,scale:1,wipe:1,slide:1-n};case"zoom":return{opacity:n,scale:.85+.15*n,wipe:1,slide:0};default:return{opacity:1,scale:1,wipe:1,slide:0}}}var ur=new Set(Object.keys(Mi)),Si={crossfade:{label:"\u4EA4\u53C9\u6DE1\u5316"}},fr=new Set(Object.keys(Si));var vi=t=>t==="add"||t==="subtract"||t==="intersect",Fe={width:1920,height:1080,frameRate:30},Wn=1,Pn=240;function mr(t,e=Fe.frameRate){let n=Number(t);return!Number.isFinite(n)||n<=0?e:Math.min(Pn,Math.max(Wn,n))}var hr=.05,bi=.1,wi=100,Me=t=>Math.min(wi,Math.max(bi,t.speed??1));function Ti(t,e){if(t.freeze)return Math.max(0,t.in);let n=Me(t),i=t.duration*n,o=Math.min(t.duration,Math.max(0,e)),r=t.in+o*n;return Math.min(t.in+i-.001,Math.max(t.in,r))}var pr=t=>`${t}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;var xr=(t,e=Fe)=>({schemaVersion:3,revision:0,name:t,settings:e,tracks:[{id:"video-1",kind:"video",clips:[],items:[]}]});var gr=t=>t.clips.reduce((e,n)=>Math.max(e,n.start+n.duration),t.items.reduce((e,n)=>Math.max(e,n.start+n.duration),0)),tn=t=>t.tracks.reduce((e,n)=>Math.max(e,gr(n)),0);var Oa=t=>t.tracks.flatMap(e=>e.items);function en(t,e){return e.muted||e.kind==="audio"&&e.hidden?!1:!t.tracks.some(n=>n.solo)||e.solo===!0}var Dt=(t,e=0,n=1)=>Math.min(n,Math.max(e,Number.isFinite(t)?t:0)),Ci=[{x:.5,y:0},{x:1,y:.38},{x:.82,y:1},{x:.18,y:1},{x:0,y:.38}];function yr(t){if(!Array.isArray(t))return;let e=[];for(let n of t){if(!n||typeof n!="object")continue;let i=n,o=Number(i.x),r=Number(i.y);!Number.isFinite(o)||!Number.isFinite(r)||e.push({x:Dt(o),y:Dt(r)})}return e.length>=3?e:void 0}function br(t,e){if(!Array.isArray(t))return;let n=new Map;for(let i of t){if(!i||typeof i!="object")continue;let o=i,r=Number(o.time);if(!Number.isFinite(r)||r<0)continue;let a=Dt(Number(o.width)||.5,.02,1),s=Dt(Number(o.height)||.5,.02,1),l=Dt(Number(o.x)||0,0,1-a),u=Dt(Number(o.y)||0,0,1-s),d=Number(o.opacity),h=Math.min(e,r),f={time:h,x:l,y:u,width:a,height:s,...Number.isFinite(d)?{opacity:Dt(d)}:{},...Qe(o.easing)?{easing:o.easing}:{}};n.set(Number(h.toFixed(6)),f)}return n.size>0?[...n.values()].sort((i,o)=>i.time-o.time):void 0}function wr(t,e,n=Number.POSITIVE_INFINITY){let i=typeof t.clipId=="string"?t.clipId:"";if(!i)return null;let o=t.shape==="ellipse"||t.shape==="polygon"?t.shape:"rectangle",r=Dt(Number(t.width)||.5,.02,1),a=Dt(Number(t.height)||.5,.02,1),s=o==="polygon"?yr(t.points)??[...Ci]:void 0,l=Number(t.x),u=Number(t.y),d=br(t.keyframes,n),h=vi(t.combine)?t.combine:t.inverted===!0?"subtract":"add";return{id:typeof t.id=="string"&&t.id?t.id:`mask-${e+1}`,clipId:i,shape:o,x:Dt(Number.isFinite(l)?l:(1-r)/2,0,1-r),y:Dt(Number.isFinite(u)?u:(1-a)/2,0,1-a),width:r,height:a,...s?{points:s}:{},feather:Dt(Number(t.feather)||0,0,200),expansion:Math.min(200,Math.max(-200,Number(t.expansion)||0)),combine:h,inverted:h==="subtract",opacity:Dt(Number(t.opacity??1)),...d?{keyframes:d}:{}}}var kr=t=>t.masks??[],Ia=(t,e)=>kr(t).filter(n=>n.clipId===e);function za(t,e){let n=t.keyframes;if(!n||n.length===0)return t;let{keyframes:i,...o}=t,r=Math.max(0,e),a=n[0],s=n[n.length-1];if(r<=a.time)return{...o,x:a.x,y:a.y,width:a.width,height:a.height,opacity:a.opacity??1};if(r>=s.time)return{...o,x:s.x,y:s.y,width:s.width,height:s.height,opacity:s.opacity??1};let l=a,u=s;for(let g=1;g<n.length;g+=1)if(n[g].time>=r){l=n[g-1],u=n[g];break}let d=u.time-l.time,h=Ra(u.easing,d>0?(r-l.time)/d:0),f=(g,y)=>g+(y-g)*h;return{...o,x:f(l.x,u.x),y:f(l.y,u.y),width:f(l.width,u.width),height:f(l.height,u.height),opacity:f(l.opacity??1,u.opacity??1)}}var Rn=t=>{if(!t||typeof t!="object")return;let e=t,n=Math.max(0,Number(e.fadeIn)||0),i=Math.max(0,Number(e.fadeOut)||0);return n>0||i>0?{fadeIn:n,fadeOut:i}:void 0},Ma=t=>{if(!Array.isArray(t))return;let e=[];for(let n of t){if(!n||typeof n!="object")continue;let i=n,o=Number(i.time),r=Number(i.value);!Number.isFinite(o)||!Number.isFinite(r)||o<0||e.push({time:o,value:Math.min(1,Math.max(0,r))})}return e.sort((n,i)=>n.time-i.time),e.length>0?e:void 0},Fa=t=>{let e=t&&typeof t=="object"?t:{},n=i=>{let o=Number(e[i]);return Number.isFinite(o)?o:Ha[i]};return{x:Math.min(1,Math.max(-1,n("x"))),y:Math.min(1,Math.max(-1,n("y"))),scale:Math.min(4,Math.max(.05,n("scale"))),rotation:Math.min(360,Math.max(-360,n("rotation"))),radius:Math.min(.5,Math.max(0,n("radius"))),...e.flipX===!0?{flipX:!0}:{}}},Mr=t=>t.x===0&&t.y===0&&t.scale===1&&t.rotation===0&&t.radius===0&&t.flipX!==!0,Sa=t=>{if(!t||typeof t!="object")return;let e=Fa(t);return Mr(e)?void 0:e},va=t=>{if(!t||typeof t!="object")return;let e=t,n=(s,l)=>{let u=Number(e[s]);return Number.isFinite(u)?u:l},i=Math.min(1,Math.max(.02,n("w",1))),o=Math.min(1,Math.max(.02,n("h",1))),r=Math.min(1-i,Math.max(0,n("x",0))),a=Math.min(1-o,Math.max(0,n("y",0)));if(!(r===0&&a===0&&i===1&&o===1))return{x:r,y:a,w:i,h:o}},Sr=(t,e)=>{if(!Array.isArray(t))return;let n=new Map;for(let o of t){if(!o||typeof o!="object")continue;let r=o,a=Number(r.time);if(!Number.isFinite(a))continue;let s=Math.min(Math.max(0,a),Math.max(0,e));n.set(s,{time:s,transform:Fa(r.transform),...Number.isFinite(Number(r.opacity))&&r.opacity!==void 0?{opacity:Math.min(1,Math.max(0,Number(r.opacity)))}:{},...Qe(r.easing)&&r.easing!=="linear"?{easing:r.easing}:{}})}let i=[...n.values()].sort((o,r)=>o.time-r.time);return i.length?i:void 0},Ta=t=>{if(!t||typeof t!="object")return;let e=t;if(typeof e.kind!="string"||!ur.has(e.kind))return;let n=Number(e.duration);if(!(!Number.isFinite(n)||n<=0))return{kind:e.kind,duration:Math.min(5,Math.max(.05,n))}},Ca=t=>{if(!t||typeof t!="object")return;let e=t;if(typeof e.kind!="string"||!fr.has(e.kind))return;let n=Number(e.duration);if(!(!Number.isFinite(n)||n<=0))return{kind:e.kind,duration:Math.max(.05,n)}},Aa=t=>{if(!t||typeof t!="object")return;let e=t;if(typeof e.sourceTrackId!="string"||!e.sourceTrackId.trim())return;let n=(i,o)=>{let r=Number(e[i]);return Number.isFinite(r)?r:o};return{sourceTrackId:e.sourceTrackId.trim(),threshold:Math.min(0,Math.max(-60,n("threshold",-30))),reduction:Math.min(1,Math.max(0,n("reduction",.6))),attack:Math.max(.01,n("attack",.1)),release:Math.max(.01,n("release",.3)),holdTime:Math.max(0,n("holdTime",.2))}},vr=t=>ke(t)&&t!=="normal"?t:void 0,Tr=(t,e)=>{if(!Array.isArray(t))return;let n=new Set,i=[];for(let o of t){if(typeof o!="string")continue;let r=o.trim();!r||r===e||n.has(r)||(n.add(r),i.push(r))}return i.length>0?i:void 0},Cr=t=>{if(!Array.isArray(t))return;let e=new Set,n=[];for(let i of t){if(!i||typeof i!="object")continue;let o=i,r=Number(o.time);if(!Number.isFinite(r)||r<0)continue;let a=Number(o.duration),s=typeof o.name=="string"&&o.name.trim()?o.name.trim():void 0,l=typeof o.comment=="string"&&o.comment.trim()?o.comment.trim():void 0,u=Hn(o.color)?o.color:void 0,d=typeof o.id=="string"&&o.id.trim()?o.id.trim():`cm-${n.length+1}`;for(;e.has(d);)d=`${d}-${n.length+1}`;e.add(d),n.push({id:d,time:r,...Number.isFinite(a)&&a>0?{duration:a}:{},...s?{name:s}:{},...l?{comment:l}:{},...u?{color:u}:{}})}return n.length>0?n.sort((i,o)=>i.time-o.time):void 0},Ar=t=>{if(!t||typeof t!="object"||Array.isArray(t))return;let e=t,n=typeof e.prompt=="string"&&e.prompt.trim()?e.prompt.trim():void 0,i=typeof e.model=="string"&&e.model.trim()?e.model.trim():void 0,o;if(e.params&&typeof e.params=="object"&&!Array.isArray(e.params))try{let s=JSON.parse(JSON.stringify(e.params));if(s&&typeof s=="object"&&!Array.isArray(s)){let l=s;Object.keys(l).length>0&&(o=l)}}catch{}let r=Array.isArray(e.references)?[...new Set(e.references.filter(s=>typeof s=="string").map(s=>s.trim()).filter(s=>s.length>0))]:void 0,a={...n?{prompt:n}:{},...i?{model:i}:{},...o?{params:o}:{},...r&&r.length>0?{references:r}:{}};return Object.keys(a).length>0?a:void 0},Na=(t,e)=>{let n=xr(e);if(!t||typeof t!="object")return n;let i=t,o=typeof i.name=="string"&&i.name.trim()?i.name:e,r=i.settings??{},a=Rn(r.masterFade),s={width:Number(r.width)>0?Number(r.width):Fe.width,height:Number(r.height)>0?Number(r.height):Fe.height,frameRate:mr(r.frameRate),...a?{masterFade:a}:{}},l=[];if(Array.isArray(i.tracks))for(let[p,c]of i.tracks.entries()){let m=c.kind==="audio"?"audio":c.kind==="caption"?"caption":c.kind==="text"?"text":c.kind==="graphics"?"graphics":"video",w=!ee(m)&&Array.isArray(c.clips)?c.clips.map(v=>{let R=Math.max(hr,Number(v.duration)||0),Y=Sr(v.keyframes,R),X=typeof v.src=="string"?v.src:"",H=Tr(v.takes,X),F=Cr(v.markers),K=vr(v.blendMode),pt=Ar(v.generation);return{id:typeof v.id=="string"?v.id:pr("clip"),src:X,start:Math.max(0,Number(v.start)||0),in:Math.max(0,Number(v.in)||0),duration:R,...H?{takes:H}:{},...F?{markers:F}:{},...K?{blendMode:K}:{},...pt?{generation:pt}:{},...Number.isFinite(Number(v.speed))&&Math.min(wi,Math.max(bi,Number(v.speed)))!==1?{speed:Math.min(wi,Math.max(bi,Number(v.speed)))}:{},...Number.isFinite(Number(v.volume))?{volume:Math.min(1,Math.max(0,Number(v.volume)))}:{},...v.muted===!0?{muted:!0}:{},...Rn(v.fade)?{fade:Rn(v.fade)}:{},...Ma(v.automation)?{automation:Ma(v.automation)}:{},...Aa(v.ducking)?{ducking:Aa(v.ducking)}:{},...Sa(v.transform)?{transform:Sa(v.transform)}:{},...va(v.crop)?{crop:va(v.crop)}:{},...v.freeze===!0?{freeze:!0}:{},...Number.isFinite(Number(v.opacity))?{opacity:Math.min(1,Math.max(0,Number(v.opacity)))}:{},...gi(v.effect)?{effect:gi(v.effect)}:{},...yi(v.audioEffect)?{audioEffect:yi(v.audioEffect)}:{},...Ta(v.transition)?{transition:Ta(v.transition)}:{},...Ca(v.audioTransition)?{audioTransition:Ca(v.audioTransition)}:{},...Y?{keyframes:Y}:{}}}).filter(v=>v.src):[],k=m==="caption"?"caption":m==="graphics"?"media":"text",A=ee(m)&&Array.isArray(c.items)?c.items.map((v,R)=>la(v,R,k)).filter(v=>!!v).sort((v,R)=>v.start-R.start):[],S=!ee(m)&&Number.isFinite(Number(c.volume))?Math.min(1,Math.max(0,Number(c.volume))):void 0,C=ee(m)?void 0:Rn(c.fade);l.push({id:typeof c.id=="string"?c.id:`${m}-${p+1}`,kind:m,clips:w,items:A,...typeof c.language=="string"&&c.language.trim()?{language:c.language.trim()}:{},...c.style&&typeof c.style=="object"?{style:c.style}:{},...c.muted===!0?{muted:!0}:{},...c.solo===!0?{solo:!0}:{},...S!==void 0?{volume:S}:{},...C?{fade:C}:{},...c.locked===!0?{locked:!0}:{},...c.hidden===!0?{hidden:!0}:{}})}l.length===0&&l.push({id:"video-1",kind:"video",clips:[],items:[]});let u=new Set,d=Array.isArray(i.markers)?i.markers.map((p,c)=>{let m=Number(p.time);if(!Number.isFinite(m)||m<0)return null;let w=typeof p.name=="string"&&p.name.trim()?p.name.trim():void 0,k=typeof p.id=="string"&&p.id?p.id:`marker-${c+1}`;for(;u.has(k);)k=`${k}-${c+1}`;return u.add(k),{id:k,time:m,...w?{name:w}:{}}}).filter(p=>!!p).sort((p,c)=>p.time-c.time):[],h=new Set(l.flatMap(p=>p.clips.map(c=>c.id))),f=new Map(l.flatMap(p=>p.clips.map(c=>[c.id,c.duration]))),g=Array.isArray(i.masks)?i.masks.map((p,c)=>wr(p,c,f.get(typeof p.clipId=="string"?p.clipId:"")??Number.POSITIVE_INFINITY)).filter(p=>!!p&&h.has(p.clipId)):[],y=typeof i.cover=="string"&&i.cover.trim()?i.cover.trim():void 0;return{schemaVersion:3,revision:Math.max(0,Number(i.revision)||0),name:o,settings:s,tracks:l,...d.length?{markers:d}:{},...g.length?{masks:g}:{},...y?{cover:y}:{}}};var Er=t=>t.muted?0:Math.min(1,Math.max(0,t.volume??1)),Rr=(t,e)=>{let n=Er(t);if(n===0)return 0;let i=Math.max(0,t.fade?.fadeIn??0),o=Math.max(0,t.fade?.fadeOut??0),r=i>0?Math.min(1,Math.max(0,e/i)):1,a=o>0?Math.min(1,Math.max(0,(t.duration-e)/o)):1;return n*Math.min(r,a)*da(t.automation,e)},Ea=1e-4,Hr=t=>Math.min(1,Math.max(0,t.volume??1));function Ai(t){if(t.clips.length===0)return null;let e=Number.POSITIVE_INFINITY,n=Number.NEGATIVE_INFINITY;for(let i of t.clips)e=Math.min(e,i.start),n=Math.max(n,i.start+i.duration);return n>e?{start:e,end:n}:null}function Wr(t,e,n){let i=Hr(t);if(i===0)return 0;let o=Math.max(0,t.fade?.fadeIn??0),r=Math.max(0,t.fade?.fadeOut??0);if(o===0&&r===0)return i;let a=e?.start??0,s=e?.end??a,l=Math.max(0,s-a),u=Math.min(l,Math.max(0,n-a)),d=o>0?Math.min(1,u/o):1,h=r>0?Math.min(1,(l-u)/r):1;return i*Math.min(d,h)}function Ei(t,e){let n=(a,s)=>{let l=a.audioTransition?.duration??0;return l>0?Math.min(l/2,a.duration,s.duration):0},i=0;if(e.audioTransition?.kind==="crossfade"){let a=t.clips.filter(s=>s.id!==e.id&&Math.abs(s.start+s.duration-e.start)<=Ea).sort((s,l)=>s.start-l.start).at(-1);a&&(i=n(e,a))}let o=0,r=t.clips.filter(a=>a.id!==e.id&&a.audioTransition?.kind==="crossfade"&&Math.abs(a.start-(e.start+e.duration))<=Ea).sort((a,s)=>a.start-s.start)[0];return r&&(o=n(r,e)),{fadeIn:i,fadeOut:o}}function Pr(t,e,n){let{fadeIn:i,fadeOut:o}=Ei(t,e),r=1;return i>0&&n<i&&(r*=Math.max(0,n)/i),o>0&&n>e.duration-o&&(r*=Math.max(0,(e.duration-n)/o)),Math.min(1,Math.max(0,r))}function nn(t,e,n){let i=Math.max(0,t.masterFade?.fadeIn??0),o=Math.max(0,t.masterFade?.fadeOut??0);if(i===0&&o===0)return 1;let r=i>0?Math.min(1,Math.max(0,e/i)):1,a=o>0?Math.min(1,Math.max(0,(n-e)/o)):1;return Math.min(r,a)}function an(t,e,n,i){let o=i-n.start;return Rr(n,o)*Pr(e,n,o)*Wr(e,Ai(e),i)*nn(t.settings,i,tn(t))}function Da(t,e){let n=t.keyframes;if(!n||n.length===0)return{transform:t.transform??Ha,...t.opacity!==void 0?{opacity:t.opacity}:{}};let i=Math.min(Math.max(0,e),Math.max(0,t.duration)),o=n[0],r=n[n.length-1];if(i<=o.time)return{transform:o.transform,...o.opacity!==void 0?{opacity:o.opacity}:{}};if(i>=r.time)return{transform:r.transform,...r.opacity!==void 0?{opacity:r.opacity}:{}};let a=o,s=r;for(let g=1;g<n.length;g+=1)if(n[g].time>=i){a=n[g-1],s=n[g];break}let l=s.time-a.time,u=Ra(s.easing,l>0?(i-a.time)/l:0),d=(g,y)=>g+(y-g)*u,h={x:d(a.transform.x,s.transform.x),y:d(a.transform.y,s.transform.y),scale:d(a.transform.scale,s.transform.scale),rotation:d(a.transform.rotation,s.transform.rotation),radius:d(a.transform.radius,s.transform.radius),...(u<.5?a.transform.flipX:s.transform.flipX)===!0?{flipX:!0}:{}},f=a.opacity===void 0&&s.opacity===void 0?void 0:d(a.opacity??1,s.opacity??1);return{transform:h,...f!==void 0?{opacity:f}:{}}}function _a(t,e,n){let i=(t.x+t.width/2)*e,o=(t.y+t.height/2)*n,r=Math.max(2,t.width*e+t.expansion*2),a=Math.max(2,t.height*n+t.expansion*2);return{x:i-r/2,y:o-a/2,width:r,height:a}}function Or(t,e,n){let i=_a(t,e,n);return(t.points?.length&&t.points.length>=3?t.points:Ci).map(r=>({x:i.x+r.x*i.width,y:i.y+r.y*i.height}))}function Ba(t,e,n,i){let o=_a(e,n,i);if(t.beginPath(),e.shape==="ellipse"){t.ellipse(o.x+o.width/2,o.y+o.height/2,o.width/2,o.height/2,0,0,Math.PI*2),t.closePath();return}if(e.shape==="polygon"){Or(e,n,i).forEach((a,s)=>{s===0?t.moveTo(a.x,a.y):t.lineTo(a.x,a.y)}),t.closePath();return}t.rect(o.x,o.y,o.width,o.height),t.closePath()}function Ir(t,e,n,i,o,r,a=1,s=!0,l=!0){let u=n.transform,d=u?.x??0,h=u?.y??0,f=u?.scale??1,g=u?.rotation??0,y=u?.radius??0;t.save(),t.globalAlpha=Math.min(1,Math.max(0,n.opacity??1))*Math.min(1,Math.max(0,a)),t.globalCompositeOperation=s?re(n.blendMode):"source-over";let p=l?xi(pi(n.effect)):"none";p!=="none"&&(t.filter=p),t.translate(e.width/2+d*e.width,e.height/2+h*e.height),t.rotate(g*Math.PI/180),t.scale(f,f),u?.flipX&&t.scale(-1,1);let c=n.crop;if(c){let C=Math.max(1,i*c.w),v=Math.max(1,o*c.h),R=Math.min(e.width/C,e.height/v),Y=C*R,X=v*R,H=i*R,F=o*R,K=-Y/2,pt=-X/2;y>0&&(ne(t,K,pt,Y,X,Math.min(Y,X)*y),t.clip());let st=(c.x+c.w/2-.5)*H,it=(c.y+c.h/2-.5)*F;r(-H/2-st,-F/2-it,H,F),t.restore();return}let m=Math.min(e.width/i,e.height/o),w=i*m,k=o*m,A=-w/2,S=-k/2;y>0&&(ne(t,A,S,w,k,Math.min(w,k)*y),t.clip()),r(A,S,w,k),t.restore()}function ne(t,e,n,i,o,r){let a=Math.max(0,Math.min(r,i/2,o/2));t.beginPath(),t.moveTo(e+a,n),t.lineTo(e+i-a,n),t.quadraticCurveTo(e+i,n,e+i,n+a),t.lineTo(e+i,n+o-a),t.quadraticCurveTo(e+i,n+o,e+i-a,n+o),t.lineTo(e+a,n+o),t.quadraticCurveTo(e,n+o,e,n+o-a),t.lineTo(e,n+a),t.quadraticCurveTo(e,n,e+a,n),t.closePath()}var zr=new Set(Array.from("\u3002\uFF0C\u3001\uFF01\uFF1F\uFF1B\uFF1A,.!?;:)]}\u300D\u300F\u201D\u2019\u300B\u3011\uFF09\u300B\u2026\uFF05%")),Fr=new Set(Array.from("\uFF08\u300C\u300E\u201C\u2018\u300A\u3010([{")),La=/[A-Za-z0-9]/;function Nr(t,e){if(e<=0||e>=t.length)return!0;let n=t[e-1],i=t[e];return!(i===" "||i==="	"||zr.has(i)||Fr.has(n)||La.test(n)&&La.test(i))}function $a(t,e,n){let i=[],o=t.length,r=0;for(;r<o;){for(;r<o&&t[r]===" ";)r+=1;if(r>=o)break;if(n(t.slice(r).trimEnd())<=e){i.push(t.slice(r).trimEnd());break}let a=r,s=r,l=-1;for(;a<o;){let h=t.slice(r,a+1).trimEnd();if(n(h)>e)break;s=a+1;let f=a+1;f<o&&Nr(t,f)&&(l=f),a+=1}if(s>=o){i.push(t.slice(r).trimEnd());break}let u=l>r?l:Math.max(r+1,s),d=t.slice(r,u).trimEnd();d&&i.push(d),r=u}return i.length>0?i:[""]}function Dr(t,e,n){let i=$a(t,e,n),o=i.length;if(o<=1)return i;let r=0,a=e,s=i;for(let l=0;l<12;l+=1){let u=(r+a)/2;if(!(u>0))break;let d=$a(t,u,n);d.length<=o?(a=u,d.length===o&&(s=d)):r=u}return s}function _r(t,e,n){let i=[];for(let o of t.split(`
`)){if(!o.trim()){i.push("");continue}i.push(...Dr(o,e,n))}return i.length>0?i:[""]}var Ga=new WeakMap,Br=1;function Lr(t){let e=t,n=Ga.get(e);return n===void 0&&(n=Br++,Ga.set(e,n)),n}var Se=new Map,$r=256;function Gr(t,e,n,i,o){return JSON.stringify([Lr(t),e,n.fontSize,n.lineHeight,n.fontWeight,n.bold,n.italic,n.fontFamily,n.letterSpacing,!!(n.backgroundColor||n.backgroundGradient),n.backgroundPadding,i.width,i.height,o??null])}function Xa(t,e,n,i,o){let r=Gr(t,e,n,i,o),a=Se.get(r);if(a)return Se.delete(r),Se.set(r,a),a;let s=Xr(t,e,n,i,o);for(Se.set(r,s);Se.size>$r;){let l=Se.keys().next().value;if(l===void 0)break;Se.delete(l)}return s}function Xr(t,e,n,i,o){let r=Math.max(1,n.fontSize??48),a=Math.max(8,Math.round(r*.6)),s=c=>c*(n.lineHeight??1.3),l=n.fontWeight??(n.bold?700:400),u=n.letterSpacing??0,d=c=>`${n.italic?"italic ":""}${l} ${c}px ${n.fontFamily??ue()}`,h=c=>n.backgroundColor||n.backgroundGradient?n.backgroundPadding??Math.max(6,c*.3):0,f=c=>{let m=h(c),w=Math.max(10,i.width-m*2),k=Math.max(1,i.height-m*2);return t.font=d(c),("letterSpacing"in t||u!==0)&&(t.letterSpacing=`${u}px`),{size:c,lines:_r(e,w,S=>t.measureText(S).width),lineHeight:s(c),padding:m,maxWidth:w,usableHeight:k}},g=c=>c.lines.length<=(o??Number.POSITIVE_INFINITY)&&c.lines.length*c.lineHeight<=c.usableHeight+.01,y=f(r),p;if(g(y))p=y;else{let c=f(a);if(a<r&&g(c)){let m=a,w=r,k=c;for(;w-m>1;){let A=Math.floor((m+w)/2),S=f(A);g(S)?(m=A,k=S):w=A}p=k}else{let m=Math.max(1,Math.floor(c.usableHeight/c.lineHeight)),w=c.lines;if(w.length>m){w=w.slice(0,m),t.font=d(a);let k=Array.from(w[w.length-1]??"");for(;k.length>1&&t.measureText(`${k.join("")}\u2026`).width>c.maxWidth;)k.pop();w[w.length-1]=`${k.join("")}\u2026`}p={...c,lines:w}}}return t.font=d(p.size),{fontSize:p.size,lineHeight:p.lineHeight,lines:p.lines,padding:p.padding,maxWidth:p.maxWidth}}function on(t,e,n,i,o,r){if(typeof t.createLinearGradient!="function")return e.colors[0]??"#ffffff";let a=(e.angle??180)*Math.PI/180,s=Math.sin(a),l=-Math.cos(a),u=n+o/2,d=i+r/2,h=(Math.abs(o*s)+Math.abs(r*l))/2,f=t.createLinearGradient(u-s*h,d-l*h,u+s*h,d+l*h),g=e.colors.length;return e.colors.forEach((y,p)=>{let c=e.stops?.[p]??(g>1?p/(g-1):0);f.addColorStop(Math.min(1,Math.max(0,c)),y)}),f}function jr(t,e,n,i,o){let{x:r,y:a,width:s,height:l,padding:u}=o,d=n.fontSize??48,h=(e.text??"").split(`
`).map(st=>Array.from(st)).filter(st=>st.length>0);if(h.length===0)return;let f=Math.max(...h.map(st=>st.length)),g=Math.max(.6,1+(n.letterSpacing??0)/d),y=Math.max(.8,n.lineHeight??1.3),p=Math.max(1,s-u*2),c=Math.max(1,l-u*2),m=Math.min(1,c/(d*f*g),p/(d*h.length*y)),w=Math.max(6,d*m),k=w*g,A=w*y,S=f*k,C=h.length*A,v=a+(l-S)/2,R=n.align==="left"?r+u:n.align==="right"?r+s-u-C:r+(s-C)/2,Y=n.fontWeight??(n.bold?700:400);t.font=`${n.italic?"italic ":""}${Y} ${w}px ${n.fontFamily??ue()}`;let X=t;if(("letterSpacing"in t||X.letterSpacing!==void 0)&&(X.letterSpacing="0px"),t.textAlign="center",t.textBaseline="middle",n.backgroundColor||n.backgroundGradient){let st=n.backgroundFit==="box",it=st?s:Math.min(s,C+u*2),dt=S+u*2,at=st||n.align==="left"?r:n.align==="right"?r+s-it:r+(s-it)/2,ot=a+(l-dt)/2,kt=n.backgroundRadius??Math.min(14,u);t.fillStyle=n.backgroundGradient?on(t,n.backgroundGradient,at,ot,it,dt):n.backgroundColor??"transparent",ne(t,at,ot,it,dt,kt),t.fill(),n.backgroundStroke&&(ne(t,at,ot,it,dt,kt),t.lineWidth=n.backgroundStroke.width,t.strokeStyle=n.backgroundStroke.color,t.stroke())}n.shadowColor&&(t.shadowColor=n.shadowColor,t.shadowBlur=n.shadowBlur??12,t.shadowOffsetX=n.shadowOffsetX??0,t.shadowOffsetY=n.shadowOffsetY??0);let H=n.gradient?on(t,n.gradient,r,a,s,l):n.color??"#ffffff",F=Math.max(0,Math.floor(i.visible)),K=n.underline?.width??Math.max(2,w*.08),pt=n.underline?.offset??0;for(let st=0;st<h.length;st+=1){let it=h[st],dt=Math.max(0,Math.min(it.length,F));if(F-=it.length,dt<=0)continue;let at=R+C-(st+.5)*A;for(let ot=0;ot<dt;ot+=1){let kt=it[ot],Q=v+ot*k+w/2;n.strokeWidth&&(t.lineWidth=n.strokeWidth,t.strokeStyle=n.strokeColor??"#000000",t.strokeText(kt,at,Q)),t.fillStyle=H,t.fillText(kt,at,Q)}if(n.underline){let ot=at+w*.55+pt,kt=v+(k-w)/2,Q=v+dt*k-(k-w)/2;t.save(),t.shadowColor="transparent",t.beginPath(),t.moveTo(ot,kt),t.lineTo(ot,Q),t.lineWidth=K,t.strokeStyle=n.underline.color??n.color??"#ffffff",t.stroke(),t.restore()}}}var Yr=t=>{throw new Error(`Timeline text cannot be drawn without a loaded project font${t?` ("${t}")`:""}; call ensureTimelineFonts and pass fontFamilyOf \u2014 system font fallback is disabled.`)},rn=class{constructor(e,n){this.maxEntries=e;this.maxPixels=n;$(this,"entries",new Map);$(this,"pixels",0)}get(e){let n=this.entries.get(e);if(n)return this.entries.delete(e),this.entries.set(e,n),n}set(e,n){let i=this.entries.get(e);for(i&&(this.pixels-=i.width*i.height,this.entries.delete(e)),this.entries.set(e,n),this.pixels+=n.width*n.height;this.entries.size>this.maxEntries||this.pixels>this.maxPixels;){let o=this.entries.keys().next().value;if(o===void 0)break;let r=this.entries.get(o);this.entries.delete(o),this.pixels-=r.width*r.height}}clear(){this.entries.clear(),this.pixels=0}},ja=new rn(64,24e6),Ya=new rn(64,8e6),Ua=new rn(32,16e6),Ne=null,De=null;function Ur(t,e){if(De&&De.width===t&&De.height===e)return De;let n=zn(t,e);if(!n)return null;let i=n.getContext("2d");return i?(De={width:t,height:e,canvas:n,ctx:i},De):null}function eo(t){let e=t.getTransform;if(typeof e!="function")return 1;try{let n=e.call(t);if(Number.isFinite(n.a)&&n.a===n.d&&n.a>0)return Math.min(3,Math.max(1,n.a))}catch{}return 1}function Wi(t,e){let n=zn(t,e);if(!n)return null;let i=n.getContext("2d");return i?{canvas:n,ctx:i}:null}function In(t,e,n,i,o,r,a){if(r.offsetX!==0||r.offsetY!==0||r.scale!==1||a!==0){let s=e+i/2,l=n+o/2;t.translate(s+r.offsetX*i,l+r.offsetY*o),a!==0&&t.rotate(a*Math.PI/180),r.scale!==1&&t.scale(r.scale,r.scale),t.translate(-s,-l)}}function Kr(t){let e=t.shadowColor?(t.shadowBlur??12)*2+Math.max(Math.abs(t.shadowOffsetX??0),Math.abs(t.shadowOffsetY??0)):0,n=t.underline?(t.underline.width??8)+Math.abs(t.underline.offset??0):0;return Math.ceil(4+(t.strokeWidth??0)/2+(t.backgroundStroke?.width??0)/2+e+n)}function Ka(t,e){let{overlay:n,style:i,animation:o,x:r,y:a,width:s,height:l,padding:u,vertical:d,layout:h}=e;if(d){jr(t,n,i,o,{x:r,y:a,width:s,height:l,padding:u});return}let f=h,g=i.fontWeight??(i.bold?700:400);t.font=`${i.italic?"italic ":""}${g} ${f.fontSize}px ${i.fontFamily??ue()}`,("letterSpacing"in t||i.letterSpacing)&&(t.letterSpacing=`${i.letterSpacing??0}px`),t.textBaseline="top",t.textAlign=i.align;let y=Math.max(0,Math.floor(o.visible)),p=f.lines.map(C=>{if(y<=0)return"";let v=Array.from(C),R=v.slice(0,y).join("");return y-=v.length,R}),c=f.lineHeight,m=Math.max(c,f.lines.length*c),w=Math.min(f.maxWidth,Math.max(0,...p.map(C=>t.measureText(C).width))),k=a+(l-m)/2,A=i.align==="left"?r+u:i.align==="right"?r+s-u:r+s/2;if(i.backgroundColor||i.backgroundGradient){let C=i.backgroundFit==="box",v=C?s:Math.min(s,w+u*2),R=m+u*2,Y=C||i.align==="left"?r:i.align==="right"?r+s-v:r+(s-v)/2,X=a+(l-R)/2,H=i.backgroundRadius??Math.min(14,u);t.fillStyle=i.backgroundGradient?on(t,i.backgroundGradient,Y,X,v,R):i.backgroundColor??"transparent",ne(t,Y,X,v,R,H),t.fill(),i.backgroundStroke&&(ne(t,Y,X,v,R,H),t.lineWidth=i.backgroundStroke.width,t.strokeStyle=i.backgroundStroke.color,t.stroke())}i.shadowColor&&(t.shadowColor=i.shadowColor,t.shadowBlur=i.shadowBlur??12,t.shadowOffsetX=i.shadowOffsetX??0,t.shadowOffsetY=i.shadowOffsetY??0);let S=i.gradient?on(t,i.gradient,r,a,s,l):i.color;p.forEach((C,v)=>{let R=k+v*c;if(i.strokeWidth&&(t.lineWidth=i.strokeWidth,t.strokeStyle=i.strokeColor??"#000000",t.strokeText(C,A,R)),t.fillStyle=S,t.fillText(C,A,R),i.underline&&C){let Y=t.measureText(C).width,X=i.underline.width??Math.max(2,f.fontSize*.08),H=i.align==="left"?A:i.align==="right"?A-Y:A-Y/2,F=R+f.fontSize+(i.underline.offset??0);t.save(),t.shadowColor="transparent",t.beginPath(),t.moveTo(H,F),t.lineTo(H+Y,F),t.lineWidth=X,t.strokeStyle=i.underline.color??i.color,t.stroke(),t.restore()}})}function Vr(t,e,n,i,o=Yr,r=""){let a=di(e),s=oa(e),l={...s,fontFamily:o(s.fontFamily)},u=vn(e,i),d=a.x*n.width,h=a.y*n.height,f=a.w*n.width,g=a.h*n.height,y=l.typesetting==="vertical",p=e.kind==="caption"||e.preset==="subtitle"?2:void 0,c=e.text??"",m=(e.opacity??1)*u.opacity,w=(l.rotate??0)+u.rotate;if(u.visible>=c.length){let S=eo(t),C=Kr(l),v=JSON.stringify([c,l,a.x,a.y,a.w,a.h,n.width,n.height,p??null,S,r]),R=ja.get(v);if(!R){let Y=Math.ceil((f+C*2)*S),X=Math.ceil((g+C*2)*S);if(Y>0&&X>0&&Y<=8192&&X<=8192){let H=Wi(Y,X);if(H){let F=y?null:Xa(t,c,l,{width:f,height:g},p),K=F?F.padding:Math.max(8,Math.min(f,g)*.06);H.ctx.save(),H.ctx.scale(S,S),Ka(H.ctx,{overlay:e,style:l,animation:u,x:C,y:C,width:f,height:g,padding:K,vertical:y,layout:F}),H.ctx.restore(),R={canvas:H.canvas,width:Y,height:X},ja.set(v,R)}}}if(R){t.save(),t.globalAlpha=m,t.globalCompositeOperation=re(e.blendMode),In(t,d,h,f,g,u,w),t.drawImage(R.canvas,d-C,h-C,f+C*2,g+C*2),t.restore();return}}let k=y?null:Xa(t,c,l,{width:f,height:g},p),A=k?k.padding:Math.max(8,Math.min(f,g)*.06);t.save(),t.globalAlpha=m,t.globalCompositeOperation=re(e.blendMode),In(t,d,h,f,g,u,w),Ka(t,{overlay:e,style:l,animation:u,x:d,y:h,width:f,height:g,padding:A,vertical:y,layout:k}),t.restore()}function Va(t,e,n,i,o,r){let a=e.shape??"rect",s=e.stroke,l=!!(e.gradient||e.fill),u=e.gradient?on(t,e.gradient,n,i,o,r):e.fill??"#ffffff";if(a==="rect"||a==="ellipse")a==="ellipse"?(t.beginPath(),t.ellipse(n+o/2,i+r/2,o/2,r/2,0,0,Math.PI*2),t.closePath()):ne(t,n,i,o,r,(e.radius??0)*Math.min(o,r)),(l||!s)&&(t.fillStyle=u,t.fill()),s&&(t.lineWidth=s.width,t.strokeStyle=s.color,t.stroke());else{let d=i+r/2,h=n,f=n+o,g=s?.width??Math.max(2,Math.min(o,r)*.06),y=s?.color??e.fill??"#ffffff";if(t.beginPath(),t.moveTo(h,d),t.lineTo(f,d),a==="arrow"){let p=Math.min(Math.max(6,g*4),r/2,o/2);t.moveTo(f,d),t.lineTo(f-p,d-p*.7),t.moveTo(f,d),t.lineTo(f-p,d+p*.7)}t.lineWidth=g,t.strokeStyle=y,t.stroke()}}function qr(t,e,n,i=0){let o=e.box??{x:.1,y:.3,w:.8,h:.4},r=o.x*n.width,a=o.y*n.height,s=o.w*n.width,l=o.h*n.height,u=vn(e,i),d=(e.opacity??1)*u.opacity;if(!(d>0)||!(s>0)||!(l>0))return;let h=e.shape??"rect",f=(e.rotate??0)+u.rotate,g=eo(t),y=h==="rect"||h==="ellipse"?e.stroke?.width??0:e.stroke?.width??Math.max(2,Math.min(s,l)*.06),p=Math.ceil(2+y/2),c=JSON.stringify([h,o.x,o.y,o.w,o.h,n.width,n.height,e.fill??null,e.gradient??null,e.stroke??null,e.radius??null,g]),m=Ya.get(c);if(!m){let w=Math.ceil((s+p*2)*g),k=Math.ceil((l+p*2)*g);if(w>0&&k>0&&w<=8192&&k<=8192){let A=Wi(w,k);A&&(A.ctx.save(),A.ctx.scale(g,g),Va(A.ctx,e,p,p,s,l),A.ctx.restore(),m={canvas:A.canvas,width:w,height:k},Ya.set(c,m))}}if(m){t.save(),t.globalAlpha=Math.min(1,Math.max(0,d)),t.globalCompositeOperation=re(e.blendMode),In(t,r,a,s,l,u,f),t.drawImage(m.canvas,r-p,a-p,s+p*2,l+p*2),t.restore();return}t.save(),t.globalAlpha=Math.min(1,Math.max(0,d)),t.globalCompositeOperation=re(e.blendMode),In(t,r,a,s,l,u,f),Va(t,e,r,a,s,l),t.restore()}function qa(t,e,n,i,o=0){let r=di(e),a=r.x*n.width,s=r.y*n.height,l=r.w*n.width,u=r.h*n.height,d=vn(e,o),h=Math.min(l/i.width,u/i.height),f=i.width*h,g=i.height*h,y=e.frame,p=y?.radius?Math.min(l,u)*y.radius:0,c=Math.min(1,Math.max(0,(e.opacity??1)*d.opacity));if(!(c>0))return;let m=a+l/2,w=s+u/2,k=()=>{(d.offsetX!==0||d.offsetY!==0||d.scale!==1||d.rotate!==0)&&(t.translate(m+d.offsetX*l,w+d.offsetY*u),d.rotate!==0&&t.rotate(d.rotate*Math.PI/180),d.scale!==1&&t.scale(d.scale,d.scale),t.translate(-m,-w))};if(t.save(),t.globalAlpha=c,t.globalCompositeOperation=re(e.blendMode),k(),y&&(ne(t,a,s,l,u,p),t.fillStyle="#000000",t.fill(),ne(t,a,s,l,u,p),t.clip()),i.draw(t,a+(l-f)/2,s+(u-g)/2,f,g),t.restore(),y&&y.width>0){let A=Math.min(y.width/2,l/2,u/2);t.save(),t.globalAlpha=c,t.globalCompositeOperation=re(e.blendMode),k(),t.strokeStyle=y.color,t.lineWidth=y.width,ne(t,a+A,s+A,Math.max(1,l-A*2),Math.max(1,u-A*2),Math.max(0,p-A)),t.stroke(),t.restore()}}function Jr(t,e){let n=null;for(let i of t)i.kind==="audio"||i.hidden||e<i.start||e>=i.start+i.duration||(!n||i.start>=n.start)&&(n=i);return n}function Zr(t){let e=new Map;for(let n of t){if(n.kind==="audio"||n.hidden)continue;let i=e.get(n.track)??[];i.push(n),e.set(n.track,i)}for(let n of e.values())n.sort((i,o)=>i.start-o.start);return e}var On=(t,e)=>Math.min(Math.max(0,e),Math.max(0,t.duration-.001));function Qr(t,e){let n=t.find(r=>e>=r.start&&e<r.start+r.duration);if(!n)return null;let i=t.find(r=>Math.abs(r.start-(n.start+n.duration))<1e-6),o=t.find(r=>Math.abs(r.start+r.duration-n.start)<1e-6);if(i?.transition){let r=i.transition.duration/2,a=n.start+n.duration;if(e>=a-r)return{kind:i.transition.kind,progress:Math.min(1,Math.max(0,(e-(a-r))/i.transition.duration)),from:{clip:n,local:On(n,e-n.start)},to:{clip:i,local:On(i,e-i.start)}}}if(n.transition&&o){let r=n.transition.duration/2;if(e<n.start+r)return{kind:n.transition.kind,progress:Math.min(1,Math.max(0,(e-(n.start-r))/n.transition.duration)),from:{clip:o,local:On(o,e-o.start)},to:{clip:n,local:On(n,e-n.start)}}}return null}var Ri=t=>typeof t?.then=="function";function zn(t,e){if(typeof OffscreenCanvas<"u")try{return new OffscreenCanvas(t,e)}catch{return null}if(typeof document<"u"){let n=document.createElement("canvas");return n.width=t,n.height=e,n}return null}function Pi(t,e){if(Ne&&Ne.width===t&&Ne.height===e)return Ne;let n=zn(t,e),i=zn(t,e);if(!n||!i)return null;let o=n.getContext("2d",{willReadFrequently:!0}),r=i.getContext("2d");return!o||!r?null:(Ne={width:t,height:e,layer:n,layerCtx:o,mask:i,maskCtx:r},Ne)}function Ja(t,e,n,i){t.save(),t.clearRect(0,0,n,i),t.fillStyle="#ffffff",t.filter="none";let o=!0;for(let r of e){let a=Math.min(1,Math.max(0,Number.isFinite(r.opacity)?r.opacity:1));if(a<=0)continue;let s=r.combine??(r.inverted?"subtract":"add");o&&s!=="add"&&(t.globalAlpha=1,t.globalCompositeOperation="source-over",t.fillRect(0,0,n,i)),o=!1,t.globalAlpha=a,t.globalCompositeOperation=s==="subtract"?"destination-out":s==="intersect"?"destination-in":"source-over",t.filter=r.feather>0?`blur(${r.feather}px)`:"none",Ba(t,r,n,i),t.fill()}t.restore()}function ts(t,e,n,i,o=!0){let r=Pi(n,i);if(!r)return!1;if(o){let a=JSON.stringify([n,i,e]),s=Ua.get(a);if(!s){let l=Wi(n,i);if(!l)return!1;Ja(l.ctx,e,n,i),s={canvas:l.canvas,width:n,height:i},Ua.set(a,s)}return t.save(),t.globalCompositeOperation="destination-in",t.filter="none",t.drawImage(s.canvas,0,0),t.restore(),!0}return Ja(r.maskCtx,e,n,i),t.save(),t.globalCompositeOperation="destination-in",t.filter="none",t.drawImage(r.mask,0,0),t.restore(),!0}function Hi(t,e,n,i,o){if(!e&&!n)return;let r=e?fa(e):null,a=n?ya(n):null;if(!r&&!a)return;let s=t;if(typeof s.getImageData!="function"||typeof s.putImageData!="function")return;let l=s.getImageData(0,0,i,o);r&&ma(l.data,r,i,o),a&&ba(l.data,i,o,a),s.putImageData(l,0,0)}function es(t,e,n,i){if(e==="none")return;let{layerCtx:o,mask:r,maskCtx:a}=t;a.save(),a.globalAlpha=1,a.globalCompositeOperation="source-over",a.clearRect(0,0,n,i),a.filter=e,a.drawImage(o.canvas,0,0),a.restore(),o.save(),o.globalAlpha=1,o.globalCompositeOperation="source-over",o.filter="none",o.clearRect(0,0,n,i),o.drawImage(r,0,0),o.restore()}var Za=!1;function Qa(){Za||(Za=!0,console.warn("[timeline] pixel looks skipped: this host has no scratch canvas for clip layers"))}function ns(t,e,n,i){if(e.length===0)return;let o=Pi(n,i);if(!o)return;let{mask:r,maskCtx:a}=o;for(let s of e){let l=Math.max(0,Math.min(n-1,s.x*n)),u=Math.max(0,Math.min(i-1,s.y*i)),d=Math.max(1,Math.min(n-l,s.w*n)),h=Math.max(1,Math.min(i-u,s.h*i));if(a.save(),a.globalCompositeOperation="source-over",a.globalAlpha=1,a.clearRect(0,0,n,i),s.mode==="mosaic"){let f=Math.max(2,Math.min(64,s.strength)),g=Math.max(1,Math.floor(d/f)),y=Math.max(1,Math.floor(h/f));a.imageSmoothingEnabled=!0,a.drawImage(t.canvas,l,u,d,h,0,0,g,y),t.save(),t.beginPath(),t.rect(l,u,d,h),t.clip(),t.imageSmoothingEnabled=!1,t.drawImage(r,0,0,g,y,l,u,d,h),t.imageSmoothingEnabled=!0,t.restore()}else a.filter=`blur(${Math.max(1,Math.min(60,s.strength))}px)`,a.drawImage(t.canvas,0,0),t.save(),t.beginPath(),t.rect(l,u,d,h),t.clip(),t.filter="none",t.drawImage(r,0,0),t.restore();a.restore()}}async function no(t){let{ctx:e,canvas:n,overlays:i,time:o,motionOf:r}=t,s=t.bufferMotion!==!1&&!!r&&typeof e.drawImage=="function"&&fi(i,o).some(l=>l.kind==="motion")?Ur(n.width,n.height):null;if(!s){await to(e,t);return}s.ctx.clearRect(0,0,n.width,n.height),await to(s.ctx,t),e.save(),e.globalAlpha=1,e.filter="none",e.globalCompositeOperation="source-over",e.drawImage(s.canvas,0,0),e.restore()}async function to(t,e){let{canvas:n,clips:i,overlays:o,time:r,pictureOf:a,overlayPictureOf:s,motionOf:l,fontFamilyOf:u,fontVersion:d}=e;t.save(),t.globalAlpha=1,t.filter="none",e.background==="transparent"?t.clearRect(0,0,n.width,n.height):(t.fillStyle="#000",t.fillRect(0,0,n.width,n.height)),t.restore();let h=Zr(i),f=async(p,c,m)=>{let w=a(p,c),k=Ri(w)?await w:w;if(!k)return;let A=Da(p,c),S={...p,transform:A.transform,opacity:A.opacity},C=(F,K=!0,pt=!0)=>Ir(F,n,S,k.width,k.height,(st,it,dt,at)=>k.draw(F,st,it,dt,at),m,K,pt),v=(p.masks??[]).map(F=>za(F,c)),R=(p.masks??[]).some(F=>(F.keyframes?.length??0)>0),Y=p.effect?.regions??[],X=p.effect?.key,H=p.effect?.outline;if(v.length===0&&Y.length===0&&!X&&!H)C(t);else{let F=Pi(n.width,n.height);if(!F)Qa(),C(t);else{let K=xi(pi(p.effect)),pt=!!X&&K!=="none";F.layerCtx.clearRect(0,0,n.width,n.height),C(F.layerCtx,!1,!pt),pt?(Hi(F.layerCtx,X,void 0,n.width,n.height),es(F,K,n.width,n.height),Hi(F.layerCtx,void 0,H,n.width,n.height)):Hi(F.layerCtx,X,H,n.width,n.height),ns(F.layerCtx,Y,n.width,n.height),v.length===0||ts(F.layerCtx,v,n.width,n.height,!R)?(t.save(),t.globalAlpha=1,t.filter="none",t.globalCompositeOperation=re(p.blendMode),t.drawImage(F.layer,0,0),t.restore()):(Qa(),C(t))}}k.release?.()},g=async p=>{if(Wa(p.kind)){await f(p.from.clip,p.from.local,1);let c=Pa(p.kind,p.progress);t.save(),c.wipe<1&&(t.beginPath(),t.rect(0,0,n.width*c.wipe,n.height),t.clip()),c.slide>0&&t.translate(n.width*c.slide,0),c.scale!==1&&(t.translate(n.width/2,n.height/2),t.scale(c.scale,c.scale),t.translate(-n.width/2,-n.height/2)),await f(p.to.clip,p.to.local,c.opacity),t.restore()}else{let c=p.progress<.5?p.from:p.to;await f(c.clip,c.local,1);let m=1-Math.abs(p.progress*2-1);t.save(),t.globalAlpha=m,t.fillStyle=p.kind==="dip-black"?"#000000":"#ffffff",t.fillRect(0,0,n.width,n.height),t.restore()}},y=[...h.keys()].sort((p,c)=>p-c);for(let p of y){let c=h.get(p),m=Qr(c,r);if(m){await g(m);continue}let w=Jr(c,r);w&&await f(w,r-w.start,1)}for(let p of fi(o,r)){let c=r-p.start;if(Mn(p)){Vr(t,p,n,c,u,d===void 0?"":String(d));continue}if(p.kind==="shape"){qr(t,p,n,c);continue}if(p.kind==="motion"){if(!l)continue;let k=l(p,(p.in??0)+c),A=Ri(k)?await k:k;if(!A)continue;qa(t,p,n,A,c),A.release?.();continue}let m=s(p,c),w=Ri(m)?await m:m;w&&(qa(t,p,n,w,c),w.release?.())}}var is=/\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i,sn=t=>is.test(t);function io(t){return t.tracks.flatMap((e,n)=>e.clips.map(i=>{let o=Ia(t,i.id);return{path:i.src,in:i.in,duration:i.duration,start:i.start,kind:e.kind==="audio"?"audio":sn(i.src)?"image":"video",track:n,transform:i.transform,opacity:i.opacity,blendMode:i.blendMode,keyframes:i.keyframes,crop:i.crop,freeze:i.freeze,effect:i.effect,transition:i.transition,speed:i.speed,hidden:e.hidden,...o.length?{masks:o}:{}}}))}function ao(t){return t.tracks.filter(e=>ee(e.kind)&&!e.hidden).flatMap(e=>e.items.map(n=>e.style?{...n,style:{...e.style,...n.style}}:n))}var Nn="text/tlml";function Oi(t){return t.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,"&")}function as(t,e){let n=null;for(let i=e;i<t.length;i+=1){let o=t[i];if(n)o===n&&(n=null);else if(o==='"'||o==="'")n=o;else if(o===">")return i}return-1}function os(t){let e=[],n=[],i=0,o=1,r=a=>{for(let s of a)s===`
`&&(o+=1)};for(;i<t.length;){let a=t.indexOf("<",i);if(a<0){e.push({kind:"text",text:Oi(t.slice(i)),line:o});break}if(a>i){let k=t.slice(i,a);e.push({kind:"text",text:Oi(k),line:o}),r(k)}if(t.startsWith("<!--",a)){let k=t.indexOf("-->",a+4),A=k<0?t.length:k+3;r(t.slice(a,A)),i=A;continue}if(t.startsWith("<!",a)){let k=t.indexOf(">",a),A=k<0?t.length:k+1;r(t.slice(a,A)),i=A;continue}let s=as(t,a+1);if(s<0){n.push({severity:"error",code:"unterminated-tag",line:o,message:"A `<` never closed with `>`."});break}let l=t.slice(a+1,s);r(t.slice(a,s+1));let u=o;i=s+1;let d=/^(\/?)\s*([a-zA-Z][\w:-]*)([\s\S]*)$/.exec(l);if(!d){n.push({severity:"error",code:"bad-tag",line:u,message:`Could not read the tag <${l.slice(0,24)}>.`});continue}let h=d[1]==="/",f=d[2].toLowerCase(),g=d[3]??"",y=/\/\s*$/.test(g);y&&(g=g.replace(/\/\s*$/,""));let p={},c=/([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g,m;for(;m=c.exec(g);)p[m[1].toLowerCase()]=Oi(m[2]??m[3]??m[4]??"");e.push({kind:"tag",tag:{name:f,attrs:p,selfClose:y,closing:h,line:u}});let w=f==="script"&&(p.type??"").toLowerCase()===Nn;if(!h&&!y&&(f==="script"||f==="style")&&!w){let k=new RegExp(`</${f}\\s*>`,"i"),A=t.slice(i),S=k.exec(A),C=S?i+S.index+S[0].length:t.length;r(t.slice(i,C)),i=C}}return{tokens:e,issues:n}}var rs=new Set(["width","height","fps","fade-in","fade-out","revision","cover"]),lo=["font-family","font-size","font-weight","letter-spacing","color","align","bold","italic","stroke-color","stroke-width","gradient","background-color","background-gradient","background-radius","background-stroke","background-fit","background-padding","shadow-color","shadow-blur","shadow-offset-x","shadow-offset-y","rotate","underline-color","underline-width","underline-offset","line-height","typesetting"],ss=new Set(["kind","id","name","lang","muted","solo","volume","fade-in","fade-out","locked","hidden",...lo]),cs=new Set(["id","src","at","in","for","transition","audio-transition","blend","x","y","scale","rotate","border-radius","opacity","flip-x","volume","muted","fade-in","fade-out","speed","freeze","crop-x","crop-y","crop-w","crop-h"]),ls=new Set(["at","easing","x","y","scale","rotate","border-radius","opacity","flip-x"]),Dn=["animation","animation-in","animation-out","animation-delay","animation-distance","animation-easing","animation-loop","animation-loop-period","keyframes"],Ii=["id","at","for","x","y","w","h","preset","opacity","blend","volume","muted","in",...Dn,"frame-width","frame-color","frame-radius",...lo],ds=new Set(Ii),us=new Set(Ii),fs=new Set([...Ii,"src"]),ms=new Set(["id","at","for","x","y","w","h","shape","fill","gradient","stroke","radius","rotate","opacity","blend",...Dn]),hs=new Set(["id","component","version","at","for","in","x","y","w","h","opacity","blend","seed",...Dn]),ps=new Set(["src"]),xs=new Set(["id","at","for","name","comment","color"]),gs=new Set(["prompt","model","params","references"]),ys=new Set(["name","value"]),bs=new Set([]),ws=new Set(["at","value"]),ks=new Set(["source-track","threshold","reduction","attack","release","hold-time"]),Ms=new Set(["preset","brightness","contrast","saturation","hue","blur"]),Ss=new Set(["x","y","w","h","mode","strength"]),vs=new Set(["color","similarity","softness","spill"]),Ts=new Set(["color","width"]),Cs=new Set(["highpass","lowpass","bass","mid","treble","compress","threshold","ratio","attack","release","normalize","denoise"]),As=new Set(["id","at","name"]),Es=new Set(["id","clip","shape","x","y","w","h","feather","expansion","combine","inverted","opacity"]),Rs=new Set(["x","y"]),Hs=new Set(["at","x","y","w","h","opacity","easing"]),Fn=new Set(["video","audio","caption","text","graphics"]),cn="Inside <timeline>: <track>, <marker>, <mask>. Inside <track>: <clip>, <cue>, <title>, <media>, <motion>, <shape>. Inside <motion>: <param>. Inside <clip>: <take>, <clip-marker>, <generation>, <keyframe>, <automation>, <ducking>, <effect>, <audio-effect>.";function yt(t,e,n,i,o){for(let r of Object.keys(e))n.has(r)||o.push({severity:"error",code:"unknown-attribute",line:i,message:`<${t}> has no attribute "${r}".`,hint:`Allowed: ${[...n].join(", ")}.`,example:`<${t} ${[...n][0]??"id"}="\u2026">`})}function Ws(t){let{tokens:e,issues:n}=os(t),i=e.findIndex(p=>p.kind==="tag"&&!p.tag.closing&&p.tag.name==="timeline");if(i<0)return n.push({severity:"error",code:"missing-timeline",message:"No <timeline> element was found in this source.",hint:"The source is an HTML file whose <timeline>\u2026</timeline> element describes the timeline.",example:'<timeline width="1080" height="1920" fps="30">\u2026</timeline>'}),{ok:!1,issues:n};let o=e[i].tag;yt("timeline",o.attrs,rs,o.line,n);let r={attrs:o.attrs,tracks:[],markers:[],masks:[],line:o.line},a=null,s=null,l=null,u=null,d=!1,h=null,f=null,g=()=>{f&&(f.track.items.push({type:f.type,attrs:f.attrs,text:f.text,line:f.line}),f=null)};for(i+=1;i<e.length;i+=1){let p=e[i];if(p.kind==="text"){f&&(f.text+=p.text);continue}let c=p.tag,m=c.name;if(c.closing){if(m==="timeline"){s&&n.push({severity:"error",code:"unclosed-clip",line:s.line,message:"A <clip> was not closed before </timeline>."}),l&&n.push({severity:"error",code:"unclosed-motion",line:l.line,message:"A <motion> was not closed before </timeline>."});break}if(f){if(m===f.type){g();continue}n.push({severity:"error",code:"unexpected-tag",line:c.line,message:`<${f.type}> only holds text \u2014 found </${m}> inside it.`}),g();continue}if(m==="track"){s&&(n.push({severity:"error",code:"unclosed-clip",line:s.line,message:"A <clip> was not closed before </track>."}),s=null,d=!1,h=null),l&&(n.push({severity:"error",code:"unclosed-motion",line:l.line,message:"A <motion> was not closed before </track>."}),l=null),a=null;continue}if(m==="motion"){l?l=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </motion> has no matching <motion>."});continue}if(m==="param"){l||n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </param> has no matching <param>."});continue}if(m==="clip"){s?(s=null,d=!1,h=null):n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </clip> has no matching <clip>."});continue}if(m==="mask"){u?u=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </mask> has no matching <mask>."});continue}if(m==="automation"){s&&d?d=!1:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </automation> has no matching <automation>."});continue}if(m==="effect"){s&&h?h=null:n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:"A </effect> has no matching <effect>."});continue}if(m==="cue"||m==="title"){n.push({severity:"error",code:"stray-closing-tag",line:c.line,message:`A </${m}> has no matching <${m}>.`});continue}if(m==="media"||m==="shape"||m==="keyframe"||m==="region"||m==="key"||m==="outline"||m==="gain"||m==="point"||m==="mask-keyframe"||m==="ducking"||m==="audio-effect"||m==="marker"||m==="take"||m==="clip-marker"||m==="generation")continue;n.push({severity:"error",code:"unknown-element",line:c.line,message:`Unexpected </${m}>.`,hint:cn});continue}if(f&&(n.push({severity:"error",code:"unexpected-tag",line:c.line,message:`<${f.type}> only holds text \u2014 found <${m}> inside it.`}),g()),l){if(m==="param"){yt("param",c.attrs,ys,c.line,n),c.attrs.name||n.push({severity:"error",code:"param-name-required",line:c.line,message:'<param> needs name="\u2026".',example:'<param name="headline" value="\u84DD\u8776"/>'}),c.attrs.value===void 0&&n.push({severity:"error",code:"param-value-required",line:c.line,message:'<param> needs value="\u2026".',example:'<param name="headline" value="\u84DD\u8776"/>'}),l.params.push({name:c.attrs.name,value:c.attrs.value??"",line:c.line});continue}n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${m}> cannot sit inside <motion> \u2014 only <param> children are allowed.`,hint:cn});continue}if(m==="track"){if(a){n.push({severity:"error",code:"nested-track",line:c.line,message:"A <track> cannot contain another <track>."});continue}yt("track",c.attrs,ss,c.line,n),c.attrs.kind?Fn.has(c.attrs.kind)||n.push({severity:"error",code:"unknown-track-kind",line:c.line,message:`Unknown track kind "${c.attrs.kind}".`,hint:`Use one of: ${[...Fn].join(", ")}.`}):n.push({severity:"error",code:"track-kind-required",line:c.line,message:'<track> needs kind="\u2026".',example:'<track kind="video">\u2026</track>',hint:`One of: ${[...Fn].join(", ")}.`}),a={kind:c.attrs.kind??"video",attrs:c.attrs,items:[],line:c.line},r.tracks.push(a);continue}if(m==="marker"||m==="mask"){if(a||s||u){n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${m}> belongs directly under <timeline>.`,hint:cn});continue}if(m==="marker"){yt("marker",c.attrs,As,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"marker-at-required",line:c.line,message:'<marker> needs at="\u2026" (its time on the timeline).',example:'<marker at="1.5s" name="chorus"/>'}),r.markers.push({attrs:c.attrs,line:c.line});continue}yt("mask",c.attrs,Es,c.line,n),c.attrs.clip||n.push({severity:"error",code:"mask-clip-required",line:c.line,message:'<mask> needs clip="\u2026" (the clip it masks).',example:'<mask clip="clip-id" shape="rectangle" x="0.2" y="0.2" w="0.6" h="0.6"/>'});let w={attrs:c.attrs,points:[],keyframes:[],line:c.line};r.masks.push(w),c.selfClose||(u=w);continue}if(m==="motion"){if(!a){n.push({severity:"error",code:"element-outside-track",line:c.line,message:"<motion> belongs inside a <track>."});continue}a.kind!=="graphics"&&n.push({severity:"error",code:"motion-on-wrong-track",line:c.line,message:"<motion> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),yt("motion",c.attrs,hs,c.line,n),c.attrs.component||n.push({severity:"error",code:"motion-component-required",line:c.line,message:'<motion> needs component="\u2026" (the template id).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'}),c.attrs.for||n.push({severity:"error",code:"item-duration-required",line:c.line,message:'<motion> needs for="\u2026" (how long it stays on screen).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'}),c.attrs.at||n.push({severity:"error",code:"item-start-required",line:c.line,message:'<motion> needs at="\u2026" (when it appears).',example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});let w={type:"motion",attrs:c.attrs,params:[],line:c.line};a.items.push(w),c.selfClose||(l=w);continue}if(m==="param"){n.push({severity:"error",code:"param-outside-motion",line:c.line,message:"<param> belongs inside <motion>\u2026</motion>.",example:'<motion component="blue-butterfly"><param name="headline" value="\u84DD\u8776"/></motion>'});continue}if(m==="clip"||m==="cue"||m==="title"||m==="media"||m==="shape"){if(!a){n.push({severity:"error",code:"element-outside-track",line:c.line,message:`<${m}> belongs inside a <track>.`});continue}if(m==="clip"){if(s){n.push({severity:"error",code:"nested-clip",line:c.line,message:"A <clip> cannot contain another <clip>.",hint:"Put each clip on the track, one after another."});continue}yt("clip",c.attrs,cs,c.line,n),c.attrs.src||n.push({severity:"error",code:"clip-src-required",line:c.line,message:'<clip> needs a src="\u2026" file.',example:'<clip src="assets/a.mp4" at="0s" for="4s"/>'}),c.attrs.for||n.push({severity:"error",code:"clip-duration-required",line:c.line,message:'<clip> needs for="\u2026" (how many seconds it occupies).',example:'<clip src="assets/a.mp4" at="0s" for="4s"/>',hint:"Time units: 4s (seconds) or 120f (frames at the timeline fps)."}),(a.kind==="caption"||a.kind==="text"||a.kind==="graphics")&&n.push({severity:"error",code:"clip-on-item-track",line:c.line,message:`<clip> cannot sit on a ${a.kind} track.`,hint:"Clips belong on video or audio tracks."});let A={type:"clip",attrs:c.attrs,takes:[],markers:[],keyframes:[],automation:[],line:c.line};a.items.push(A),c.selfClose||(s=A);continue}let w=m==="cue"?ds:m==="title"?us:m==="shape"?ms:fs;if(yt(m,c.attrs,w,c.line,n),m==="cue"&&a.kind!=="caption"&&n.push({severity:"error",code:"cue-on-wrong-track",line:c.line,message:"<cue> belongs on a caption track.",hint:'<track kind="caption">\u2026</track>'}),m==="title"&&a.kind!=="text"&&n.push({severity:"error",code:"title-on-wrong-track",line:c.line,message:"<title> belongs on a text track.",hint:'<track kind="text">\u2026</track>'}),m==="media"&&a.kind!=="graphics"&&n.push({severity:"error",code:"media-on-wrong-track",line:c.line,message:"<media> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),m==="shape"&&a.kind!=="graphics"&&n.push({severity:"error",code:"shape-on-wrong-track",line:c.line,message:"<shape> belongs on a graphics track.",hint:'<track kind="graphics">\u2026</track>'}),c.attrs.for||n.push({severity:"error",code:"item-duration-required",line:c.line,message:`<${m}> needs for="\u2026" (how long it stays on screen).`,example:`<${m} at="0s" for="2s">\u2026</${m}>`}),c.attrs.at||n.push({severity:"error",code:"item-start-required",line:c.line,message:`<${m}> needs at="\u2026" (when it appears).`,example:`<${m} at="0s" for="2s">\u2026</${m}>`}),m==="media"){c.attrs.src||n.push({severity:"error",code:"overlay-src-required",line:c.line,message:'<media> needs a src="\u2026" file.',example:'<media src="assets/pip.mp4" at="0s" for="3s" x="0.7" y="0.05" w="0.25" h="0.25"/>'}),a.items.push({type:"media",attrs:c.attrs,text:"",line:c.line});continue}if(m==="shape"){c.attrs.shape!==void 0&&!["rect","ellipse","line","arrow"].includes(c.attrs.shape)&&n.push({severity:"error",code:"bad-shape",line:c.line,message:`shape="${c.attrs.shape}" must be rect, ellipse, line or arrow.`}),a.items.push({type:"shape",attrs:c.attrs,text:"",line:c.line});continue}let k=m==="cue"?"cue":"title";c.selfClose?a.items.push({type:k,attrs:c.attrs,text:"",line:c.line}):f={type:k,attrs:c.attrs,line:c.line,text:"",track:a};continue}if(m==="take"){if(!s||h||d){n.push({severity:"error",code:"take-outside-clip",line:c.line,message:"<take> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><take src="assets/b.mp4"/></clip>'});continue}yt("take",c.attrs,ps,c.line,n),c.attrs.src||n.push({severity:"error",code:"take-src-required",line:c.line,message:'<take> needs src="\u2026" file.',example:'<take src="assets/b.mp4"/>'}),s.takes.push({attrs:c.attrs,line:c.line});continue}if(m==="clip-marker"){if(!s||h||d){n.push({severity:"error",code:"clip-marker-outside-clip",line:c.line,message:"<clip-marker> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><clip-marker at="1.5s" name="\u56DE\u5934" color="red"/></clip>'});continue}yt("clip-marker",c.attrs,xs,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"clip-marker-at-required",line:c.line,message:'<clip-marker> needs at="\u2026" (its time in the source).',example:'<clip-marker at="1.5s" name="\u56DE\u5934"/>'}),c.attrs.color!==void 0&&!Hn(c.attrs.color)&&n.push({severity:"error",code:"bad-clip-marker-color",line:c.line,message:`color="${c.attrs.color}" must be one of: ${ki.join(", ")}.`,example:'color="red"'}),s.markers.push({attrs:c.attrs,line:c.line});continue}if(m==="generation"){if(!s||h||d){n.push({severity:"error",code:"generation-outside-clip",line:c.line,message:"<generation> belongs inside a <clip>\u2026</clip>.",example:'<clip src="assets/a.mp4" for="4s"><generation model="seedream-4.0" prompt="\u4E00\u53EA\u732B"/></clip>'});continue}yt("generation",c.attrs,gs,c.line,n),s.generation={attrs:c.attrs,line:c.line};continue}if(m==="keyframe"){if(!s){n.push({severity:"error",code:"keyframe-outside-clip",line:c.line,message:"<keyframe> belongs inside a <clip>\u2026</clip>."});continue}if(h||d){n.push({severity:"error",code:"element-misplaced",line:c.line,message:`<${m}> does not belong here.`,hint:cn});continue}yt("keyframe",c.attrs,ls,c.line,n),c.attrs.at||n.push({severity:"error",code:"keyframe-at-required",line:c.line,message:'<keyframe> needs at="\u2026".',example:'<keyframe at="0s" scale="1.05"/>',hint:"Clip-local seconds (0.5s, 30f) or a percentage (50%, 100%)."}),s.keyframes.push({attrs:c.attrs,line:c.line});continue}if(m==="automation"){if(!s||h){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<automation> belongs inside a <clip>\u2026</clip>.",hint:'<clip \u2026><automation><gain at="0.5s" value="0.4"/></automation></clip>'});continue}yt("automation",c.attrs,bs,c.line,n),c.selfClose||(d=!0);continue}if(m==="gain"){if(!s||!d){n.push({severity:"error",code:"gain-outside-automation",line:c.line,message:"<gain> belongs inside <automation>\u2026</automation>.",example:'<automation><gain at="0.5s" value="0.4"/></automation>'});continue}yt("gain",c.attrs,ws,c.line,n),c.attrs.at===void 0&&n.push({severity:"error",code:"gain-at-required",line:c.line,message:'<gain> needs at="\u2026" (clip-local seconds).',example:'<gain at="0.5s" value="0.4"/>'}),c.attrs.value===void 0&&n.push({severity:"error",code:"gain-value-required",line:c.line,message:'<gain> needs value="\u2026" (0\u20131).',example:'<gain at="0.5s" value="0.4"/>'}),s.automation.push({attrs:c.attrs,line:c.line});continue}if(m==="ducking"){if(!s||h||d){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<ducking> belongs inside a <clip>\u2026</clip>.",hint:'<ducking source-track="dialogue-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>'});continue}yt("ducking",c.attrs,ks,c.line,n),s.ducking={attrs:c.attrs,line:c.line};continue}if(m==="effect"){if(!s||d){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<effect> belongs inside a <clip>\u2026</clip>.",hint:'<effect brightness="0.95" contrast="1.1"/>'});continue}yt("effect",c.attrs,Ms,c.line,n);let w=s.effect??{attrs:c.attrs,regions:[],line:c.line};s.effect=w,c.selfClose||(h=w);continue}if(m==="region"){if(!s||!h){n.push({severity:"error",code:"region-outside-effect",line:c.line,message:"<region> belongs inside <effect>\u2026</effect>.",example:'<effect><region x="0.1" y="0.1" w="0.3" h="0.2" mode="blur" strength="12"/></effect>'});continue}yt("region",c.attrs,Ss,c.line,n),h.regions.push({attrs:c.attrs,line:c.line});continue}if(m==="key"){if(!s||!h){n.push({severity:"error",code:"key-outside-effect",line:c.line,message:"<key> belongs inside <effect>\u2026</effect>.",example:'<effect><key color="#00ff00" similarity="0.25" softness="0.1" spill="0.5"/></effect>'});continue}yt("key",c.attrs,vs,c.line,n),h.key={attrs:c.attrs,line:c.line};continue}if(m==="outline"){if(!s||!h){n.push({severity:"error",code:"outline-outside-effect",line:c.line,message:"<outline> belongs inside <effect>\u2026</effect>.",example:'<effect><outline color="#ffffff" width="8"/></effect>'});continue}yt("outline",c.attrs,Ts,c.line,n),h.outline={attrs:c.attrs,line:c.line};continue}if(m==="audio-effect"){if(!s||h||d){n.push({severity:"error",code:"element-misplaced",line:c.line,message:"<audio-effect> belongs inside a <clip>\u2026</clip>.",hint:'<audio-effect highpass="120" bass="3" compress="true"/>'});continue}yt("audio-effect",c.attrs,Cs,c.line,n),s.audioEffect={attrs:c.attrs,line:c.line};continue}if(m==="point"||m==="mask-keyframe"){if(!u){n.push({severity:"error",code:m==="point"?"point-outside-mask":"mask-keyframe-outside-mask",line:c.line,message:`<${m}> belongs inside <mask>\u2026</mask>.`});continue}if(m==="point"){yt("point",c.attrs,Rs,c.line,n),u.points.push({attrs:c.attrs,line:c.line});continue}yt("mask-keyframe",c.attrs,Hs,c.line,n),c.attrs.at||n.push({severity:"error",code:"mask-keyframe-at-required",line:c.line,message:'<mask-keyframe> needs at="\u2026".',example:'<mask-keyframe at="0.5s" x="0.1" y="0.1" w="0.4" h="0.4"/>'}),u.keyframes.push({attrs:c.attrs,line:c.line});continue}n.push({severity:"error",code:"unknown-element",line:c.line,message:`<${m}> is not part of the timeline source.`,hint:cn})}return f&&g(),{ok:!n.some(p=>p.severity==="error"),issues:n,ast:r}}function ln(t,e){let n=t.trim();if(n==="0")return 0;let i=/^(-?\d+(?:\.\d+)?)(s|f)$/.exec(n);if(!i)return null;let o=Number(i[1]);return i[2]==="s"?o:o/e}function Yt(t){let e=t.trim();return/^-?\d+(?:\.\d+)?$/.test(e)?Number(e):null}function Ps(t){let e=t.trim(),n=/^(-?\d+(?:\.\d+)?)%$/.exec(e);return n?Number(n[1])/100:Yt(e)}function Os(t){let e=t.trim(),n=/^(-?\d+(?:\.\d+)?)deg$/.exec(e);return n?Number(n[1]):Yt(e)}function Is(t){let e=t.trim().toLowerCase();return e==="true"||e===""||e==="1"?!0:e==="false"||e==="0"?!1:null}var oo=new Set(Object.keys(Mi)),ro=new Set(Object.keys(Si)),so=new Set(Object.keys(An)),co=new Set(Object.keys(li));function uo(t,e){let n=Ws(t),i=[...n.issues];if(!n.ast)return{ok:!1,issues:i};let o=n.ast,r=i.filter(b=>b.severity==="error").length,a=b=>{b.severity==="error"&&(r+=1),i.push(b)},s=new Set(Object.keys(Re)),l=new Set(Object.keys(ui)),u=(b,M)=>{if(!Dn.filter(q=>q!=="keyframes").some(q=>b[q]!==void 0))return;let I="fade";if(b.animation!==void 0&&b.animation!==""){if(!co.has(b.animation)){a({severity:"error",code:"unknown-animation",line:M,message:`Unknown animation "${b.animation}".`,hint:`Use one of: ${[...co].join(", ")}.`,example:'animation="fade"'});return}I=b.animation}let _={preset:I},J=q=>{let ct=A(b,q,M);if(ct!==void 0){if(ct<0){a({severity:"error",code:"out-of-range",line:M,message:`${q} cannot be negative.`});return}if(q==="animation-loop-period"&&(ct<=0||ct>60)){a({severity:"error",code:"out-of-range",line:M,message:"animation-loop-period must be between 0 and 60 seconds."});return}return ct}},B=J("animation-in"),tt=J("animation-out"),nt=J("animation-delay"),et=J("animation-loop-period");if(B!==void 0&&(_.inDuration=B),tt!==void 0&&(_.outDuration=tt),nt!==void 0&&nt>0&&(_.delay=nt),et!==void 0&&(_.loopPeriod=et),b["animation-distance"]!==void 0){let q=Yt(b["animation-distance"]);q===null||q<0||q>1?a({severity:"error",code:"out-of-range",line:M,message:"animation-distance must be a number between 0 and 1.",example:'animation-distance="0.25"'}):_.distance=q}return b["animation-easing"]!==void 0&&(s.has(b["animation-easing"])?_.easing=b["animation-easing"]:a({severity:"error",code:"bad-animation-easing",line:M,message:`Unknown animation easing "${b["animation-easing"]}".`,hint:`Use one of: ${[...s].join(", ")}.`})),b["animation-loop"]!==void 0&&(l.has(b["animation-loop"])?_.loop=b["animation-loop"]:a({severity:"error",code:"bad-animation-loop",line:M,message:`Unknown animation loop "${b["animation-loop"]}".`,hint:`Use one of: ${[...l].join(", ")}.`})),_},d=(b,M)=>{let T=b.keyframes;if(T===void 0||T.trim()==="")return;let I;try{I=JSON.parse(T)}catch(B){a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes is not valid JSON: ${B instanceof Error?B.message:String(B)}.`,example:'keyframes="[{"at":0,"scale":0.8},{"at":0.4,"scale":1,"easing":"back"}]"'});return}if(!Array.isArray(I)){a({severity:"error",code:"bad-overlay-keyframes",line:M,message:"keyframes must be a JSON array of objects."});return}if(I.length>200){a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`Too many keyframes (${I.length} > 200).`});return}let _=[],J=new Set(["at","x","y","scale","rotate","opacity","easing"]);for(let B=0;B<I.length;B++){let tt=I[B];if(!tt||typeof tt!="object"||Array.isArray(tt)){a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}] must be an object.`});continue}let nt=tt;for(let U of Object.keys(nt))J.has(U)||a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}] has unknown field "${U}".`});let et=nt.at;if(typeof et!="number"||!Number.isFinite(et)||et<0){a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}].at must be a number >= 0 (local seconds).`});continue}let q={at:et},ct=U=>{let P=nt[U];if(P!==void 0){if(typeof P!="number"||!Number.isFinite(P)){a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}].${U} must be a finite number.`});return}return P}},Mt=ct("x"),bt=ct("y"),gt=ct("rotate");if(Mt!==void 0&&(q.x=Mt),bt!==void 0&&(q.y=bt),gt!==void 0&&(q.rotate=Math.min(3600,Math.max(-3600,gt))),nt.scale!==void 0){let U=nt.scale;typeof U!="number"||!Number.isFinite(U)||U<0||U>20?a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}].scale must be between 0 and 20.`}):q.scale=U}if(nt.opacity!==void 0){let U=nt.opacity;typeof U!="number"||!Number.isFinite(U)||U<0||U>1?a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}].opacity must be between 0 and 1.`}):q.opacity=U}nt.easing!==void 0&&(typeof nt.easing!="string"||!s.has(nt.easing)?a({severity:"error",code:"bad-overlay-keyframes",line:M,message:`keyframes[${B}].easing must be one of: ${[...s].join(", ")}.`}):q.easing=nt.easing),_.push(q)}return _.sort((B,tt)=>B.at-tt.at),_.length>0?_:void 0},h=o.attrs,f={...Fe},g=0;if(h.revision!==void 0){let b=Yt(h.revision);b===null||b<0||!Number.isInteger(b)?a({severity:"error",code:"bad-revision",line:o.line,message:`revision must be a non-negative integer (got "${h.revision}").`}):g=b}if(h.width!==void 0){let b=Yt(h.width);b===null||b<=0?a({severity:"error",code:"bad-width",line:o.line,message:`width must be a positive number (got "${h.width}").`,example:'width="1080"'}):f.width=b}if(h.height!==void 0){let b=Yt(h.height);b===null||b<=0?a({severity:"error",code:"bad-height",line:o.line,message:`height must be a positive number (got "${h.height}").`,example:'height="1920"'}):f.height=b}if(h.fps!==void 0){let b=Yt(h.fps);b===null||b<Wn||b>Pn?a({severity:"error",code:"bad-fps",line:o.line,message:`fps must be ${Wn}\u2013${Pn} (got "${h.fps}").`,example:'fps="30"'}):f.frameRate=b}let y={fadeIn:0,fadeOut:0};for(let[b,M]of[["fade-in","fadeIn"],["fade-out","fadeOut"]]){let T=h[b];if(T===void 0)continue;let I=ln(T,f.frameRate);I===null||I<0?a({severity:"error",code:"bad-master-fade",line:o.line,message:`${b}="${T}" is not a non-negative time.`,example:`${b}="0.8s"`}):y[M]=I}(y.fadeIn>0||y.fadeOut>0)&&(f.masterFade=y);let p=e.resolveSrc??(b=>b),c=(h.cover??"").trim(),m=c?p(c):void 0,w=(b,M)=>{if(b.blend!==void 0){if(ke(b.blend))return b.blend==="normal"?void 0:b.blend;a({severity:"error",code:"unknown-blend-mode",line:M,message:`Unknown blend mode "${b.blend}".`,hint:`Use one of: ${Object.keys(kn).join(", ")}.`,example:'blend="screen"'})}},k=(b,M,T)=>{let I=ln(b,f.frameRate);return I===null&&a({severity:"error",code:"bad-time",line:M,message:`${T}="${b}" is not a time.`,hint:"Write seconds as 4s (or 1.5s) and frames as 120f.",example:`${T}="2s"`}),I},A=(b,M,T)=>{let I=b[M];if(I!==void 0)return k(I,T,M)??void 0},S=(b,M,T,I,_,J)=>{let B=b[M];if(B===void 0)return;let tt=Yt(B);if(tt===null){a({severity:"error",code:"bad-number",line:T,message:`${M}="${B}" is not a number.`,...J?{example:J}:{}});return}if(I!==void 0&&tt<I){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${B}" must be at least ${I}.`});return}if(_!==void 0&&tt>_){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${B}" must be at most ${_}.`});return}return tt},C=(b,M,T,I,_,J)=>{let B=b[M];if(B===void 0)return;let tt=Ps(B);if(tt===null){a({severity:"error",code:"bad-number",line:T,message:`${M}="${B}" is not a number.`,...J?{example:J}:{}});return}if(I!==void 0&&tt<I){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${B}" must be at least ${I}.`});return}if(_!==void 0&&tt>_){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${B}" must be at most ${_}.`});return}return tt},v=(b,M,T,I,_)=>{let J=b[M];if(J===void 0)return;let B=Os(J);if(B===null){a({severity:"error",code:"bad-number",line:T,message:`${M}="${J}" is not an angle.`,example:`${M}="15deg"`});return}if(I!==void 0&&B<I){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${J}" must be at least ${I}.`});return}if(_!==void 0&&B>_){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${J}" must be at most ${_}.`});return}return B},R=(b,M,T)=>{let I=b[M];if(I===void 0)return;let _=Is(I);if(_===null){a({severity:"error",code:"bad-boolean",line:T,message:`${M}="${I}" must be true or false.`,example:`${M}="true"`});return}return _},Y=(b,M,T,I=1e-4,_)=>{let J=b[M];if(J===void 0)return;let B=Yt(J);if(B===null){a({severity:"error",code:"bad-number",line:T,message:`${M}="${J}" is not a number.`,example:`${M}="48"`});return}if(B<I){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${J}" must be greater than ${I}.`});return}if(_!==void 0&&B>_){a({severity:"error",code:"out-of-range",line:T,message:`${M}="${J}" must be at most ${_}.`});return}return B},X=(b,M)=>{let T={};if(b["font-family"]!==void 0){let O=b["font-family"],Z=Zt(O);Z?T.fontFamily=Z:Ji(O)?T.fontFamily=O:a({severity:"error",code:"bad-font-family",line:M,message:we(O),example:'font-family="noto-sans-sc"'})}let I=Y(b,"font-size",M);I!==void 0&&(T.fontSize=I);let _=S(b,"font-weight",M,100,900);_!==void 0&&(T.fontWeight=Math.round(_/100)*100);let J=S(b,"letter-spacing",M,-50,200);J!==void 0&&(T.letterSpacing=J),b.color!==void 0&&(T.color=b.color),b.align!==void 0&&(b.align==="left"||b.align==="center"||b.align==="right"?T.align=b.align:a({severity:"error",code:"bad-align",line:M,message:`align="${b.align}" must be left, center or right.`}));let B=R(b,"bold",M);B!==void 0&&(T.bold=B);let tt=R(b,"italic",M);tt!==void 0&&(T.italic=tt),b["stroke-color"]!==void 0&&(T.strokeColor=b["stroke-color"]);let nt=S(b,"stroke-width",M,0);if(nt!==void 0&&(T.strokeWidth=nt),b.gradient!==void 0){let O=Tn(b.gradient);O?T.gradient=O:a({severity:"error",code:"bad-gradient",line:M,message:`gradient="${b.gradient}" is not a linear gradient.`,example:'gradient="linear-gradient(180deg, #ffde59, #ff7a00)"'})}if(b["background-color"]!==void 0&&(T.backgroundColor=b["background-color"]),b["background-gradient"]!==void 0){let O=Tn(b["background-gradient"]);O?T.backgroundGradient=O:a({severity:"error",code:"bad-gradient",line:M,message:`background-gradient="${b["background-gradient"]}" is not a linear gradient.`,example:'background-gradient="linear-gradient(180deg, #1f2937, #111827)"'})}let et=S(b,"background-radius",M,0,400);if(et!==void 0&&(T.backgroundRadius=et),b["background-stroke"]!==void 0){let O=mi(b["background-stroke"]);O?T.backgroundStroke=O:a({severity:"error",code:"bad-background-stroke",line:M,message:`background-stroke="${b["background-stroke"]}" must be "<width>px <colour>".`,example:'background-stroke="2px #ffffff"'})}b["background-fit"]!==void 0&&(b["background-fit"]==="text"||b["background-fit"]==="box"?T.backgroundFit=b["background-fit"]:a({severity:"error",code:"bad-background-fit",line:M,message:`background-fit="${b["background-fit"]}" must be text or box.`}));let q=S(b,"background-padding",M,0,200);q!==void 0&&(T.backgroundPadding=q),b["shadow-color"]!==void 0&&(T.shadowColor=b["shadow-color"]);let ct=S(b,"shadow-blur",M,0);ct!==void 0&&(T.shadowBlur=ct);let Mt=S(b,"shadow-offset-x",M,-300,300);Mt!==void 0&&(T.shadowOffsetX=Mt);let bt=S(b,"shadow-offset-y",M,-300,300);bt!==void 0&&(T.shadowOffsetY=bt);let gt=v(b,"rotate",M,-360,360);gt!==void 0&&(T.rotate=gt);let U=b["underline-color"]?.trim(),P=S(b,"underline-width",M,.5,50),lt=S(b,"underline-offset",M,-50,100);(U||P!==void 0||lt!==void 0)&&(T.underline={...U?{color:U}:{},...P!==void 0?{width:P}:{},...lt!==void 0?{offset:lt}:{}});let D=Y(b,"line-height",M);return D!==void 0&&(T.lineHeight=D),b.typesetting!==void 0&&(b.typesetting==="vertical"||b.typesetting==="horizontal"?b.typesetting==="vertical"&&(T.typesetting="vertical"):a({severity:"error",code:"bad-typesetting",line:M,message:`typesetting="${b.typesetting}" must be horizontal or vertical.`})),Object.keys(T).length>0?T:void 0},H=new Set,F=(b,M)=>H.has(b)?(a({severity:"error",code:"duplicate-id",line:M,message:`id "${b}" is used more than once.`,hint:"Clip, item, track and mask ids must be unique in one timeline."}),!1):(H.add(b),!0),K=0,pt=0,st=[],it=new Set,dt=new Map;for(let b of o.tracks){let M=b.kind;if(!Fn.has(M))continue;let T=b.attrs,I=b.line,_;if(T.id!==void 0&&T.id!=="")it.has(T.id)&&a({severity:"error",code:"duplicate-id",line:I,message:`track id "${T.id}" is used more than once.`}),it.add(T.id),_=T.id;else{let P=(dt.get(M)??0)+1,lt=`${M}-${P}`;for(;it.has(lt);)P+=1,lt=`${M}-${P}`;it.add(lt),_=lt}dt.set(M,(dt.get(M)??0)+1);let J=R(T,"muted",I),B=R(T,"solo",I),tt=R(T,"locked",I),nt=R(T,"hidden",I),et=S(T,"volume",I,0,1),q=A(T,"fade-in",I),ct=A(T,"fade-out",I);q!==void 0&&q<0&&a({severity:"error",code:"out-of-range",line:I,message:"track fade-in cannot be negative."}),ct!==void 0&&ct<0&&a({severity:"error",code:"out-of-range",line:I,message:"track fade-out cannot be negative."}),ee(M)&&(T.volume!==void 0||T["fade-in"]!==void 0||T["fade-out"]!==void 0)&&a({severity:"error",code:"track-not-sound",line:I,message:`<track kind="${M}"> cannot carry volume, fade-in or fade-out; those belong to sound tracks.`,hint:"Set them on a video or audio track (or on the clip itself)."});let Mt=X(T,I),bt=[],gt=[],U=0;for(let P of b.items){let lt=r;if(P.type==="motion"){let z=P.attrs,x=P.line;if(z.at===void 0||z.for===void 0)continue;let E=k(z.at,x,"at"),j=k(z.for,x,"for");if(E===null||j===null)continue;if(j<=0||E<0){a({severity:"error",code:"item-time",line:x,message:"<motion> needs a non-negative start and a positive duration.",example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});continue}let G=z.id;if(G!==void 0&&G!==""&&!F(G,x))continue;let rt;if(G!==void 0&&G!=="")rt=G;else{do pt+=1,rt=`ov-${pt}`;while(H.has(rt));H.add(rt)}let Rt=z.component?.trim();if(!Rt)continue;let Ot=e.motionComponents,$t=Ot?.[Rt];if(Ot&&!$t){a({severity:"error",code:"unknown-motion-component",line:x,message:`Unknown motion component "${Rt}".`,hint:`Available: ${Object.keys(Ot).sort().join(", ")||"(none)"}.`,example:'<motion component="blue-butterfly" at="0s" for="12s"/>'});continue}let Te;if(z.version!==void 0){let ht=Yt(z.version);ht===null||!Number.isInteger(ht)||ht<=0?a({severity:"error",code:"bad-motion-version",line:x,message:`version="${z.version}" must be a positive integer.`,example:'version="1"'}):Te=ht}let Ce;if(z.seed!==void 0){let ht=Yt(z.seed);ht===null?a({severity:"error",code:"bad-motion-seed",line:x,message:`seed="${z.seed}" must be a number.`,example:'seed="42"'}):Ce=ht}let le;if(["x","y","w","h"].some(ht=>z[ht]!==void 0)){let ht=C(z,"x",x,0,1,'x="10%"'),Ft=C(z,"y",x,0,1,'y="10%"'),ge=C(z,"w",x,.01,1,'w="80%"'),ye=C(z,"h",x,.01,1,'h="60%"');le={x:ht??0,y:Ft??0,w:ge??1,h:ye??1}}!le&&$t?.defaultBox&&(le={...$t.defaultBox});let Ge=S(z,"opacity",x,0,1),Xe=w(z,x),xe=A(z,"in",x);xe!==void 0&&xe<0&&a({severity:"error",code:"out-of-range",line:x,message:"in cannot be negative."});let je=u(z,x),Ye=d(z,x),Ae=$t?new Map(ri($t).map(ht=>[ht.key,ht])):null,Jt={},oe=!1;for(let ht of P.params){let Ft=ht.name?.trim();if(!Ft)continue;if(Object.prototype.hasOwnProperty.call(Jt,Ft)){a({severity:"error",code:"duplicate-motion-param",line:ht.line,message:`Parameter "${Ft}" appears more than once.`,hint:"Each <param> name may be set once."}),oe=!0;continue}let ge=Ae?.get(Ft);if(Ae&&!ge){a({severity:"error",code:"unknown-motion-param",line:ht.line,message:`Component "${Rt}" has no parameter "${Ft}".`,hint:`Allowed: ${[...Ae.keys()].sort().join(", ")||"(none)"}.`}),oe=!0;continue}if(ge){let ye=si(ge,ht.value??"");if(ye.error){a({severity:"error",code:"bad-motion-param",line:ht.line,message:`${Ft}: ${ye.error}.`,example:`<param name="${Ft}" value="\u2026"/>`}),oe=!0;continue}Jt[Ft]=ye.value??""}else Jt[Ft]=ht.value??""}if(r>lt||oe)continue;gt.push({id:rt,kind:"motion",componentId:Rt,...Te!==void 0?{componentVersion:Te}:{},...Object.keys(Jt).length>0?{params:Jt}:{},...Ce!==void 0?{seed:Ce}:{},start:E,duration:j,...xe!==void 0?{in:xe}:{},...le?{box:le}:{},...Ge!==void 0?{opacity:Ge}:{},...Xe?{blendMode:Xe}:{},...je?{animation:je}:{},...Ye?{keyframes:Ye}:{}});continue}if(P.type==="clip"){let z=P.attrs,x=P.line,E=z.src;if(!E)continue;let j=z.for!==void 0?k(z.for,x,"for"):null;if(j===null)continue;if(j<=0){a({severity:"error",code:"clip-duration",line:x,message:`for="${z.for}" must be greater than 0.`});continue}let G=z.at!==void 0?k(z.at,x,"at"):null;if(z.at!==void 0&&G===null)continue;if(G!==null&&G<0){a({severity:"error",code:"clip-start",line:x,message:`at="${z.at}" cannot be negative.`});continue}let rt=z.in!==void 0?k(z.in,x,"in"):0;if(rt===null)continue;let Rt=z.id;if(Rt!==void 0&&Rt!==""&&!F(Rt,x))continue;let Ot;if(Rt!==void 0&&Rt!=="")Ot=Rt;else{do K+=1,Ot=`clip-${K}`;while(H.has(Ot));H.add(Ot)}let $t=C(z,"x",x,-1,1),Te=C(z,"y",x,-1,1),Ce=S(z,"scale",x,.05,4),le=v(z,"rotate",x,-360,360),Ge=C(z,"border-radius",x,0,.5),Xe=S(z,"opacity",x,0,1),xe=w(z,x),je=R(z,"flip-x",x),Ye=S(z,"volume",x,0,1),Ae=R(z,"muted",x),Jt=A(z,"fade-in",x),oe=A(z,"fade-out",x);Jt!==void 0&&Jt<0&&a({severity:"error",code:"out-of-range",line:x,message:"fade-in cannot be negative."}),oe!==void 0&&oe<0&&a({severity:"error",code:"out-of-range",line:x,message:"fade-out cannot be negative."});let ht=S(z,"speed",x,.1,100),Ft=R(z,"freeze",x),ge=C(z,"crop-x",x,0,1),ye=C(z,"crop-y",x,0,1),Wo=C(z,"crop-w",x,.02,1),Po=C(z,"crop-h",x,.02,1),Oo=["crop-x","crop-y","crop-w","crop-h"].some(N=>z[N]!==void 0),Vn;if(z.transition!==void 0){let N=z.transition.trim().split(/\s+/),W=N[0];if(!oo.has(W))a({severity:"error",code:"unknown-transition",line:x,message:`Unknown transition "${N[0]}".`,hint:`Use one of: ${[...oo].join(", ")}.`,example:'transition="crossfade 0.4s"'});else{let L=.5;if(N[1]!==void 0){let ut=ln(N[1],f.frameRate);ut===null||ut<=0?a({severity:"error",code:"bad-transition-duration",line:x,message:`transition duration "${N[1]}" is not a positive time.`,example:'transition="crossfade 0.4s"'}):L=ut}Vn={kind:W,duration:L}}}let qn;if(z["audio-transition"]!==void 0){let N=z["audio-transition"].trim().split(/\s+/),W=N[0];if(!ro.has(W))a({severity:"error",code:"unknown-audio-transition",line:x,message:`Unknown audio transition "${N[0]}".`,hint:`Use one of: ${[...ro].join(", ")}.`,example:'audio-transition="crossfade 0.5s"'});else{let L=.5;if(N[1]!==void 0){let ut=ln(N[1],f.frameRate);ut===null||ut<=0?a({severity:"error",code:"bad-audio-transition-duration",line:x,message:`audio-transition duration "${N[1]}" is not a positive time.`,example:'audio-transition="crossfade 0.5s"'}):L=ut}qn={kind:W,duration:L}}}let Jn=[];for(let N of P.takes){let W=(N.attrs.src??"").trim();W&&Jn.push(p(W))}let xn=[];for(let N of P.markers){let W=N.attrs,L=N.line;if(W.at===void 0)continue;let ut=k(W.at,L,"at");if(ut===null)continue;if(ut<0){a({severity:"error",code:"out-of-range",line:L,message:"<clip-marker> at cannot be negative."});continue}let mt=W.for!==void 0?k(W.for,L,"for"):void 0;if(mt===null)continue;if(mt!==void 0&&mt<=0){a({severity:"error",code:"out-of-range",line:L,message:"<clip-marker> for must be greater than 0."});continue}if(W.color!==void 0&&!Hn(W.color))continue;let Et=W.name?.trim()||void 0,xt=W.comment?.trim()||void 0,Ht=W.id?.trim();Ht&&!F(Ht,L)||xn.push({id:Ht||`cm-${Ot}-${xn.length+1}`,time:ut,...mt!==void 0?{duration:mt}:{},...Et?{name:Et}:{},...xt?{comment:xt}:{},...W.color!==void 0?{color:W.color}:{}})}let gn;if(P.generation){let N=P.generation.attrs,W=P.generation.line,L=N.prompt?.trim()||void 0,ut=N.model?.trim()||void 0,mt;if(N.params!==void 0)try{let xt=JSON.parse(N.params);xt&&typeof xt=="object"&&!Array.isArray(xt)?mt=xt:a({severity:"error",code:"bad-generation-params",line:W,message:"generation params must be a JSON object.",example:`params='{"seed":42}'`})}catch{a({severity:"error",code:"bad-generation-params",line:W,message:"generation params is not valid JSON.",example:`params='{"seed":42}'`})}let Et;if(N.references!==void 0)try{let xt=JSON.parse(N.references);Array.isArray(xt)&&xt.every(Ht=>typeof Ht=="string")?Et=xt.map(Ht=>p(Ht.trim())).filter(Boolean):a({severity:"error",code:"bad-generation-references",line:W,message:"generation references must be a JSON string array.",example:`references='["assets/ref.png"]'`})}catch{a({severity:"error",code:"bad-generation-references",line:W,message:"generation references is not valid JSON.",example:`references='["assets/ref.png"]'`})}gn={...L?{prompt:L}:{},...ut?{model:ut}:{},...mt?{params:mt}:{},...Et&&Et.length>0?{references:Et}:{}}}let Zn=[];for(let N of P.keyframes){let W=N.attrs,L=N.line;if(W.at===void 0)continue;let ut=r,mt,Et=/^(-?\d+(?:\.\d+)?)%$/.exec(W.at.trim());if(Et?mt=Number(Et[1])/100*j:mt=ln(W.at,f.frameRate),mt===null){a({severity:"error",code:"bad-time",line:L,message:`keyframe at="${W.at}" is not a time or percentage.`,hint:"Use 0s, 0.5s, 30f or 100%.",example:'<keyframe at="100%" scale="1"/>'});continue}let xt;W.easing!==void 0&&(Qe(W.easing)?xt=W.easing:a({severity:"error",code:"unknown-easing",line:L,message:`Unknown easing "${W.easing}".`,hint:"Use linear, ease-in, ease-out or ease-in-out.",example:'easing="ease-out"'}));let Ht=C(W,"x",L,-1,1),wt=C(W,"y",L,-1,1),Wt=S(W,"scale",L,.05,4),Tt=v(W,"rotate",L,-360,360),Ct=C(W,"border-radius",L,0,.5),Gt=S(W,"opacity",L,0,1),Xt=R(W,"flip-x",L);if(r>ut)continue;let de={x:Ht??0,y:wt??0,scale:Wt??1,rotation:Tt??0,radius:Ct??0,...Xt===!0?{flipX:!0}:{}};Zn.push({time:mt,transform:de,...Gt!==void 0?{opacity:Gt}:{},...xt!==void 0?{easing:xt}:{}})}let Qn=[];for(let N of P.automation){let W=N.attrs,L=N.line;if(W.at===void 0||W.value===void 0)continue;let ut=k(W.at,L,"at");if(ut===null)continue;if(ut<0){a({severity:"error",code:"out-of-range",line:L,message:"<gain> at cannot be negative."});continue}let mt=S(W,"value",L,0,1);mt!==void 0&&Qn.push({time:ut,value:mt})}let ti;if(P.ducking){let N=P.ducking.attrs,W=P.ducking.line,L=(N["source-track"]??"").trim();if(!L)a({severity:"error",code:"ducking-source-required",line:W,message:'<ducking> needs source-track="\u2026" (the track whose sound triggers the duck).',example:'<ducking source-track="video-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>'});else{let ut=S(N,"threshold",W,-60,0),mt=S(N,"reduction",W,0,1),Et=S(N,"attack",W,.01),xt=S(N,"release",W,.01),Ht=S(N,"hold-time",W,0);ti={sourceTrackId:L,threshold:ut??-30,reduction:mt??.6,attack:Et??.1,release:xt??.3,holdTime:Ht??.2}}}let ei;if(P.effect){let N=P.effect.attrs,W=P.effect.line,L={};N.preset!==void 0&&(so.has(N.preset)?L.preset=N.preset:a({severity:"error",code:"unknown-effect-preset",line:W,message:`Unknown effect preset "${N.preset}".`,hint:`Use one of: ${[...so].join(", ")}.`,example:'preset="cinema"'}));let ut=S(N,"brightness",W,0,2);ut!==void 0&&(L.brightness=ut);let mt=S(N,"contrast",W,0,2);mt!==void 0&&(L.contrast=mt);let Et=S(N,"saturation",W,0,2);Et!==void 0&&(L.saturation=Et);let xt=S(N,"hue",W,-180,180);xt!==void 0&&(L.hue=xt);let Ht=S(N,"blur",W,0,20);if(Ht!==void 0&&(L.blur=Ht),P.effect.regions.length>0){let wt=[];for(let Wt of P.effect.regions){let Tt=Wt.attrs,Ct=Wt.line,Gt=r,Xt=C(Tt,"x",Ct,0,1),de=C(Tt,"y",Ct,0,1),ii=C(Tt,"w",Ct,.01,1),Io=C(Tt,"h",Ct,.01,1),ai="blur";Tt.mode!==void 0&&(Tt.mode==="blur"||Tt.mode==="mosaic"?ai=Tt.mode:a({severity:"error",code:"unknown-region-mode",line:Ct,message:`Unknown region mode "${Tt.mode}".`,hint:"Use blur or mosaic.",example:'mode="mosaic"'}));let zo=S(Tt,"strength",Ct,1,60);r>Gt||wt.push({x:Xt??0,y:de??0,w:ii??.2,h:Io??.2,mode:ai,strength:zo??(ai==="mosaic"?16:12)})}wt.length>0&&(L.regions=wt)}if(P.effect.key){let wt=P.effect.key.attrs,Wt=P.effect.key.line,Tt=r,Ct=wt.color===void 0?null:Oe(wt.color);wt.color===void 0?a({severity:"error",code:"key-color-required",line:Wt,message:'<key> needs color="\u2026" (the screen colour).',example:'color="#00ff00"'}):Ct||a({severity:"error",code:"bad-key-color",line:Wt,message:`key color "${wt.color}" is not a colour.`,hint:"Use #rrggbb or #rgb.",example:'color="#00ff00"'});let Gt=S(wt,"similarity",Wt,0,1),Xt=S(wt,"softness",Wt,0,1),de=S(wt,"spill",Wt,0,1);if(r===Tt&&Ct){let ii={color:Ct,similarity:Gt??Qt.similarity,softness:Xt??Qt.softness,spill:de??Qt.spill};L.key=ii}}if(P.effect.outline){let wt=P.effect.outline.attrs,Wt=P.effect.outline.line,Tt=r,Ct=wt.color===void 0?Ie.color:Oe(wt.color);Ct||a({severity:"error",code:"bad-outline-color",line:Wt,message:`outline color "${wt.color}" is not a colour.`,hint:"Use #rrggbb or #rgb.",example:'color="#ffffff"'});let Gt=S(wt,"width",Wt,0,hi);if(r===Tt&&Ct){let Xt={color:Ct,width:Gt??Ie.width};Xt.width>0&&(L.outline=Xt)}}Object.keys(L).length>0&&(ei=L)}let ni;if(P.audioEffect){let N=P.audioEffect.attrs,W=P.audioEffect.line,L={},ut=S(N,"highpass",W,20,500);ut!==void 0&&(L.highpass=ut);let mt=S(N,"lowpass",W,500,2e4);mt!==void 0&&(L.lowpass=mt);let Et=S(N,"bass",W,-12,12);Et!==void 0&&(L.bass=Et);let xt=S(N,"mid",W,-12,12);xt!==void 0&&(L.mid=xt);let Ht=S(N,"treble",W,-12,12);Ht!==void 0&&(L.treble=Ht);let wt=R(N,"compress",W);wt!==void 0&&(L.compress=wt);let Wt=S(N,"threshold",W,-60,0);Wt!==void 0&&(L.threshold=Wt);let Tt=S(N,"ratio",W,1,20);Tt!==void 0&&(L.ratio=Tt);let Ct=S(N,"attack",W,0,1);Ct!==void 0&&(L.attack=Ct);let Gt=S(N,"release",W,0,2);Gt!==void 0&&(L.release=Gt);let Xt=R(N,"normalize",W);Xt!==void 0&&(L.normalize=Xt);let de=R(N,"denoise",W);de!==void 0&&(L.denoise=de),Object.keys(L).length>0&&(ni=L)}if(r>lt)continue;let Ui=$t!==void 0||Te!==void 0||Ce!==void 0||le!==void 0||Ge!==void 0||je===!0?{x:$t??0,y:Te??0,scale:Ce??1,rotation:le??0,radius:Ge??0,...je===!0?{flipX:!0}:{}}:void 0,Ki=Jt!==void 0||oe!==void 0?{fadeIn:Jt??0,fadeOut:oe??0}:void 0,Vi=Oo?{x:ge??0,y:ye??0,w:Wo??1,h:Po??1}:void 0,qi=G??U;bt.push({id:Ot,src:p(E),start:qi,in:rt,duration:j,...Jn.length>0?{takes:Jn}:{},...xn.length>0?{markers:[...xn].sort((N,W)=>N.time-W.time)}:{},...xe?{blendMode:xe}:{},...gn&&Object.keys(gn).length>0?{generation:gn}:{},...ht!==void 0?{speed:ht}:{},...Ye!==void 0?{volume:Ye}:{},...Ae!==void 0?{muted:Ae}:{},...Ki?{fade:Ki}:{},...Qn.length>0?{automation:Qn}:{},...ti?{ducking:ti}:{},...Ui?{transform:Ui}:{},...Vi?{crop:Vi}:{},...Ft===!0?{freeze:!0}:{},...Xe!==void 0?{opacity:Xe}:{},...ei?{effect:ei}:{},...ni?{audioEffect:ni}:{},...Vn?{transition:Vn}:{},...qn?{audioTransition:qn}:{},...Zn.length>0?{keyframes:Zn}:{}}),U=Math.max(U,qi+j);continue}let D=P.attrs,O=P.line;if(D.at===void 0||D.for===void 0)continue;let Z=k(D.at,O,"at"),Pt=k(D.for,O,"for");if(Z===null||Pt===null)continue;if(Pt<=0||Z<0){a({severity:"error",code:"item-time",line:O,message:`<${P.type}> needs a non-negative start and a positive duration.`,example:`<${P.type} at="0s" for="2s">\u2026</${P.type}>`});continue}(P.type==="cue"||P.type==="title")&&P.text.length===0&&a({severity:"warning",code:"empty-text",line:O,message:`<${P.type}> has no text.`});let At=D.id;if(At!==void 0&&At!==""&&!F(At,O))continue;let St;if(At!==void 0&&At!=="")St=At;else{do pt+=1,St=`ov-${pt}`;while(H.has(St));H.add(St)}let vt=P.type==="cue"?"caption":P.type==="media"?"media":P.type==="shape"?"shape":"text",_t;if(["x","y","w","h"].some(z=>D[z]!==void 0)){let z=C(D,"x",O,0,1,'x="50%"'),x=C(D,"y",O,0,1,'y="50%"'),E=C(D,"w",O,.01,1,'w="80%"'),j=C(D,"h",O,.01,1,'h="20%"');_t={x:z??.1,y:x??.75,w:E??.8,h:j??.15}}let me=X(D,O),Bt;D.preset!==void 0&&(aa(D.preset)?Bt=D.preset:a({severity:"error",code:"unknown-preset",line:O,message:`Unknown preset "${D.preset}".`,hint:`Use one of: ${Object.keys(Ve).join(", ")}.`,example:'preset="title"'}));let Lt=S(D,"opacity",O,0,1),ce=w(D,O),_e=S(D,"volume",O,0,1),ve=R(D,"muted",O),Kt=A(D,"in",O);Kt!==void 0&&Kt<0&&a({severity:"error",code:"out-of-range",line:O,message:"in cannot be negative."});let Vt=u(D,O),ie=d(D,O),qt;if(vt==="media"&&D["frame-width"]!==void 0){let z=S(D,"frame-width",O,.5,40);if(z!==void 0){let x=S(D,"frame-radius",O,0,.5);qt={width:z,color:D["frame-color"]??"#ffffff",...x!==void 0?{radius:x}:{}}}}let he="rect",Be,ae,pe,Le,$e;if(vt==="shape"&&((D.shape==="ellipse"||D.shape==="line"||D.shape==="arrow")&&(he=D.shape),Be=D.fill?.trim()||void 0,D.gradient!==void 0&&(ae=Tn(D.gradient),ae||a({severity:"error",code:"bad-gradient",line:O,message:`gradient="${D.gradient}" is not a linear gradient.`})),D.stroke!==void 0&&(pe=mi(D.stroke),pe||a({severity:"error",code:"bad-shape-stroke",line:O,message:`stroke="${D.stroke}" must be "<width>px <colour>".`,example:'stroke="6px #ffffff"'})),Le=S(D,"radius",O,0,.5),$e=v(D,"rotate",O,-360,360)),r>lt)continue;let pn=vt==="media"&&D.src?p(D.src):void 0;vt==="media"&&!pn||(vt==="shape"?gt.push({id:St,kind:"shape",shape:he,start:Z,duration:Pt,..._t?{box:_t}:{},...Be?{fill:Be}:{},...ae?{gradient:ae}:{},...pe?{stroke:pe}:{},...Le!==void 0?{radius:Le}:{},...$e!==void 0?{rotate:$e}:{},...Lt!==void 0?{opacity:Lt}:{},...ce?{blendMode:ce}:{},...Vt?{animation:Vt}:{},...ie?{keyframes:ie}:{}}):gt.push({id:St,kind:vt,...vt==="media"?{src:pn}:{text:P.text},start:Z,duration:Pt,...Kt!==void 0?{in:Kt}:{},..._t?{box:_t}:{},...qt?{frame:qt}:{},...Bt?{preset:Bt}:{},...me?{style:me}:{},...Lt!==void 0?{opacity:Lt}:{},...ce?{blendMode:ce}:{},..._e!==void 0?{volume:_e}:{},...ve!==void 0?{muted:ve}:{},...Vt?{animation:Vt}:{},...ie?{keyframes:ie}:{}}))}st.push({id:_,kind:M,clips:bt,items:gt,...T.lang!==void 0&&T.lang.trim()?{language:T.lang}:{},...Mt?{style:Mt}:{},...J===!0?{muted:!0}:{},...B===!0?{solo:!0}:{},...et!==void 0&&!ee(M)?{volume:et}:{},...!ee(M)&&(q||0)+(ct||0)>0?{fade:{fadeIn:q??0,fadeOut:ct??0}}:{},...tt===!0?{locked:!0}:{},...nt===!0?{hidden:!0}:{}})}let at=[];for(let b of o.markers){let M=b.attrs;if(M.at===void 0)continue;let T=k(M.at,b.line,"at");if(T!==null){if(T<0){a({severity:"error",code:"marker-time",line:b.line,message:"<marker> at cannot be negative."});continue}at.push({...M.id?{id:M.id}:{},time:T,...M.name&&M.name.trim()?{name:M.name}:{}})}}let ot=[];for(let b of o.masks){let M=b.attrs,T=b.line,I=r,_=M.clip;if(!_)continue;let J,B=M.shape??"rectangle";if(B==="rectangle"||B==="ellipse"||B==="polygon")J=B;else{a({severity:"error",code:"unknown-mask-shape",line:T,message:`Unknown mask shape "${B}".`,hint:"Use rectangle, ellipse or polygon.",example:'shape="ellipse"'});continue}let tt=C(M,"x",T,0,1),nt=C(M,"y",T,0,1),et=C(M,"w",T,.02,1),q=C(M,"h",T,.02,1),ct=S(M,"feather",T,0,200),Mt=S(M,"expansion",T,-200,200),bt;if(M.combine!==void 0)if(vi(M.combine))bt=M.combine;else{a({severity:"error",code:"unknown-mask-combine",line:T,message:`Unknown mask combine "${M.combine}".`,hint:"Use add, subtract or intersect.",example:'combine="intersect"'});continue}let gt=R(M,"inverted",T);!bt&&gt===!0&&(bt="subtract");let U=S(M,"opacity",T,0,1),P=[];for(let D of b.points){let O=C(D.attrs,"x",D.line,0,1),Z=C(D.attrs,"y",D.line,0,1);O===void 0||Z===void 0||P.push({x:O,y:Z})}let lt=[];for(let D of b.keyframes){let O=D.attrs,Z=D.line;if(O.at===void 0)continue;let Pt=r,At=k(O.at,Z,"at");if(At===null)continue;if(At<0){a({severity:"error",code:"out-of-range",line:Z,message:"<mask-keyframe> at cannot be negative."});continue}let St=C(O,"x",Z,0,1),vt=C(O,"y",Z,0,1),_t=C(O,"w",Z,.02,1),me=C(O,"h",Z,.02,1),Bt=S(O,"opacity",Z,0,1),Lt;O.easing!==void 0&&(Qe(O.easing)?Lt=O.easing:a({severity:"error",code:"unknown-easing",line:Z,message:`Unknown easing "${O.easing}".`,hint:"Use linear, ease-in, ease-out or ease-in-out.",example:'easing="ease-out"'})),!(r>Pt)&&lt.push({time:At,x:St??0,y:vt??0,width:_t??.5,height:me??.5,...Bt!==void 0?{opacity:Bt}:{},...Lt!==void 0?{easing:Lt}:{}})}r>I||ot.push({...M.id?{id:M.id}:{},clipId:_,shape:J,...tt!==void 0?{x:tt}:{},...nt!==void 0?{y:nt}:{},...et!==void 0?{width:et}:{},...q!==void 0?{height:q}:{},...J==="polygon"&&P.length>=3?{points:P}:{},...ct!==void 0?{feather:ct}:{},...Mt!==void 0?{expansion:Mt}:{},...bt?{combine:bt}:{},...U!==void 0?{opacity:U}:{},...lt.length>0?{keyframes:lt}:{}})}if(r>0)return{ok:!1,issues:i};let kt={schemaVersion:3,revision:g,name:e.name,settings:f,tracks:st,...at.length>0?{markers:at}:{},...ot.length>0?{masks:ot}:{},...m?{cover:m}:{}},Q;try{Q=Na(kt,e.name)}catch(b){return a({severity:"error",code:"internal",message:`The compiled document did not validate: ${b.message}`}),{ok:!1,issues:i}}return{ok:!0,issues:i,doc:Q}}var zs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:.08,y:.2,w:.84,h:.5},contentParams:[{key:"headline",label:"\u4E3B\u6587\u6848",type:"string",default:"\u84DD\u8776"},{key:"subline",label:"\u526F\u6587\u6848",type:"string",default:"\u8F7B\u4E00\u70B9\uFF0C\u5FEB\u4E00\u70B9"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#3b82f6"}],params:[{key:"rise",label:"\u4E0A\u79FB\u5E45\u5EA6",type:"number",min:0,max:120,step:4,default:36}]},Fs=`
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
`,Ns={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:.25,y:.22,w:.5,h:.5},contentParams:[{key:"title",label:"\u5361\u7247\u6807\u9898",type:"string",default:"Glass"},{key:"accent",label:"\u5F3A\u8C03\u8272",type:"color",default:"#38bdf8"}],params:[{key:"spin",label:"\u65CB\u8F6C\u901F\u5EA6",type:"number",min:0,max:2,step:.1,default:.8}]},Ds=`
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
`,_s={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"name",label:"\u59D3\u540D",type:"string",default:"\u5F20\u660E"},{key:"role",label:"\u804C\u4F4D / \u8BF4\u660E",type:"string",default:"\u4EA7\u54C1\u8BBE\u8BA1\u5E08"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#3b82f6"}],params:[{key:"width",label:"\u5E95\u677F\u5BBD\u5EA6\u5360\u6BD4",type:"number",min:.25,max:.9,step:.05,default:.46},{key:"position",label:"\u4F4D\u7F6E",type:"enum",options:["left","center","right"],default:"left"}]},Bs=`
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
`,Ls={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u8BF4\u660E",type:"string",default:"\u7D2F\u8BA1\u64AD\u653E"},{key:"value",label:"\u76EE\u6807\u6570\u503C",type:"number",default:26888},{key:"prefix",label:"\u524D\u7F00",type:"string",default:""},{key:"suffix",label:"\u540E\u7F00",type:"string",default:"\u5143"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"duration",label:"\u6EDA\u52A8\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:5,step:.1,default:1.4},{key:"decimals",label:"\u5C0F\u6570\u4F4D",type:"number",min:0,max:2,step:1,default:0}]},$s=`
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
`,Gs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6307\u6807\u540D\u79F0",type:"string",default:"\u76EE\u6807\u5B8C\u6210\u5EA6"},{key:"value",label:"\u767E\u5206\u6BD4",type:"number",default:72},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u589E\u957F\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:5,step:.1,default:1.2},{key:"showPercent",label:"\u663E\u793A\u767E\u5206\u6BD4",type:"boolean",default:!0}]},Xs=`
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
`,js={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4FC3\u9500\u8BED",type:"string",default:"\u9650\u65F6\u7279\u60E0"},{key:"price",label:"\u4EF7\u683C / \u4E3B\u6587\u6848",type:"string",default:"\xA599"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ef4444"}],params:[{key:"pulse",label:"\u547C\u5438\u5149\u73AF",type:"boolean",default:!0},{key:"wobble",label:"\u6446\u52A8\u89D2\u5EA6",type:"number",min:0,max:10,step:1,default:3}]},Ys=`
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
`,Us={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:10,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6807\u9898",type:"string",default:"\u9650\u65F6\u5012\u8BA1\u65F6"},{key:"seconds",label:"\u5012\u8BA1\u65F6\u79D2\u6570",type:"number",default:10},{key:"unit",label:"\u5355\u4F4D",type:"string",default:"\u79D2"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ef4444"}],params:[]},Ks=`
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
`,Vs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u4E3B\u6587\u6848",type:"string",default:"\u606D\u559C"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"count",label:"\u5F69\u7EB8\u6570\u91CF",type:"number",min:20,max:120,step:10,default:60}]},qs=`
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
`,Js={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"text",label:"\u5B57\u5E55\u6587\u672C",type:"multiline",default:"\u8F7B\u4E00\u70B9\uFF0C\u5FEB\u4E00\u70B9\uFF0C\u8BA9\u521B\u4F5C\u66F4\u7B80\u5355"},{key:"accent",label:"\u9AD8\u4EAE\u8272",type:"color",default:"#fde047"},{key:"highlightColor",label:"\u9AD8\u4EAE\u4E0A\u7684\u6587\u5B57\u8272",type:"color",default:"#111827"}],params:[{key:"duration",label:"\u603B\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:60,step:.1,default:4},{key:"mode",label:"\u9AD8\u4EAE\u65B9\u5F0F",type:"enum",options:["box","color","pop"],default:"box"},{key:"maxWidth",label:"\u884C\u5BBD\u5360\u6BD4",type:"number",min:.3,max:.95,step:.05,default:.82}]},Zs=`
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
`,Qs={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u5B63\u5EA6\u9500\u91CF"},{key:"data",label:"\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`\u4E00\u5B63\u5EA6|128
\u4E8C\u5B63\u5EA6|186
\u4E09\u5B63\u5EA6|242
\u56DB\u5B63\u5EA6|310`},{key:"unit",label:"\u5355\u4F4D",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"duration",label:"\u589E\u957F\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:10,step:.1,default:1.6},{key:"showValues",label:"\u663E\u793A\u6570\u503C",type:"boolean",default:!0}]},tc=`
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
`,ec={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"TOP \u699C\u5355"},{key:"items",label:"\u6761\u76EE\uFF08\u6BCF\u884C \u540D\u79F0|\u6570\u503C \u6216 \u56FE\u7247|\u540D\u79F0|\u6570\u503C\uFF09",type:"multiline",default:`\u661F\u9645\u6F2B\u6E38|9.6
\u957F\u591C\u5C06\u660E|9.2
\u6D77\u5CB8\u7EBF|8.9
\u98CE\u8D77\u65F6|8.5`},{key:"unit",label:"\u6570\u503C\u540E\u7F00",type:"string",default:"\u5206"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.4},{key:"showBars",label:"\u663E\u793A\u6570\u503C\u6761",type:"boolean",default:!0}]},nc=`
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
`,ic={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u589E\u957F\u8D8B\u52BF"},{key:"data",label:"\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`1\u6708|120
2\u6708|168
3\u6708|210
4\u6708|255
5\u6708|310
6\u6708|362`},{key:"unit",label:"\u5355\u4F4D",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u7ED8\u5236\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:10,step:.1,default:1.8},{key:"area",label:"\u586B\u5145\u533A\u57DF",type:"boolean",default:!0}]},ac=`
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
`,oc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"prompt",label:"\u7528\u6237\u6D88\u606F",type:"multiline",default:"\u5E2E\u6211\u628A\u8FD9\u6BB5\u53E3\u64AD\u526A\u6210 30 \u79D2\u77ED\u89C6\u9891"},{key:"answer",label:"AI \u56DE\u590D",type:"multiline",default:"\u597D\u7684\uFF0C\u5DF2\u6309\u8282\u594F\u526A\u6210 3 \u4E2A\u955C\u5934\uFF0C\u5E76\u52A0\u4E0A\u5B57\u5E55\u4E0E\u914D\u4E50\u3002"},{key:"userName",label:"\u7528\u6237\u540D\u79F0",type:"string",default:"\u6211"},{key:"aiName",label:"AI \u540D\u79F0",type:"string",default:"Vivat"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#6366f1"}],params:[{key:"duration",label:"\u603B\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:1,max:30,step:.5,default:4.5},{key:"typing",label:"\u6253\u5B57\u673A\u6548\u679C",type:"boolean",default:!0}]},rc=`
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
`,sc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4E3B\u6807\u9898",type:"string",default:"\u8BA9\u521B\u610F\u81EA\u7531\u751F\u957F"},{key:"highlight",label:"\u5F3A\u8C03\u8BCD\uFF08\u4E3B\u6807\u9898\u4E2D\u7684\u7247\u6BB5\uFF09",type:"string",default:"\u81EA\u7531"},{key:"subline",label:"\u526F\u6807\u9898",type:"string",default:""},{key:"accent",label:"\u5F3A\u8C03\u8272",type:"color",default:"#f59e0b"}],params:[{key:"mode",label:"\u5165\u573A\u65B9\u5F0F",type:"enum",options:["mask","slide","stagger"],default:"mask"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:5,step:.1,default:1.2}]},cc=`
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
`,lc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u4ECA\u65E5\u8981\u70B9"},{key:"items",label:"\u8981\u70B9\uFF08\u6BCF\u884C\u4E00\u6761\uFF09",type:"multiline",default:`\u660E\u786E\u76EE\u6807\uFF0C\u5148\u5B8C\u6210\u6700\u5C0F\u95ED\u73AF
\u628A\u590D\u6742\u95EE\u9898\u62C6\u6210\u53EF\u9A8C\u8BC1\u7684\u5C0F\u6B65\u9AA4
\u6BCF\u5929\u590D\u76D8\u4E00\u6B21\uFF0C\u8BB0\u5F55\u504F\u5DEE\u4E0E\u6539\u8FDB`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22c55e"}],params:[{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.4},{key:"marker",label:"\u6807\u8BB0\u6837\u5F0F",type:"enum",options:["check","number","dot"],default:"check"}]},dc=`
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
`,uc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"quote",label:"\u91D1\u53E5\u5185\u5BB9",type:"multiline",default:`\u771F\u6B63\u9650\u5236\u4F60\u7684\uFF0C
\u4ECE\u6765\u4E0D\u662F\u5DE5\u5177\uFF0C
\u800C\u662F\u60F3\u8C61\u529B\u3002`},{key:"author",label:"\u7F72\u540D",type:"string",default:"\u2014 \u6BCF\u65E5\u4E00\u53E5"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#a78bfa"}],params:[{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.5},{key:"align",label:"\u5BF9\u9F50",type:"enum",options:["left","center"],default:"left"}]},fc=`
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
    ctx.fillRect(panelX, panelY, panelW, panelH)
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
`,mc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"label",label:"\u6807\u6CE8\u6587\u5B57",type:"string",default:"\u770B\u8FD9\u91CC"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"targetX",label:"\u76EE\u6807 X\uFF080-1\uFF09",type:"number",min:0,max:1,step:.01,default:.5},{key:"targetY",label:"\u76EE\u6807 Y\uFF080-1\uFF09",type:"number",min:0,max:1,step:.01,default:.4},{key:"size",label:"\u5708\u7684\u5927\u5C0F",type:"number",min:.5,max:2,step:.1,default:1}]},hc=`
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
`,pc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898\uFF08\u53EF\u7A7A\uFF09",type:"string",default:"\u6B63\u5728\u64AD\u653E"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#a78bfa"}],params:[{key:"bars",label:"\u67F1\u6570\u91CF",type:"number",min:16,max:64,step:4,default:36},{key:"style",label:"\u6837\u5F0F",type:"enum",options:["bars","mirror","circle"],default:"bars"}]},xc=`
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
`,gc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u6E20\u9053\u5360\u6BD4"},{key:"data",label:"\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`\u81EA\u7136\u6D41\u91CF|45
\u641C\u7D22|30
\u793E\u4EA4\u5A92\u4F53|25`},{key:"unit",label:"\u5355\u4F4D",type:"string",default:"%"},{key:"centerLabel",label:"\u4E2D\u5FC3\u8BF4\u660E",type:"string",default:"\u603B\u8BA1"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"duration",label:"\u7ED8\u5236\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.4},{key:"thickness",label:"\u73AF\u539A\u5EA6",type:"number",min:.15,max:.45,step:.05,default:.28}]},yc=`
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
`,bc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"date",label:"\u65E5\u671F",type:"string",default:"2026.12.23"},{key:"time",label:"\u65F6\u95F4",type:"string",default:"18:30"},{key:"location",label:"\u5730\u70B9",type:"string",default:"\u4E0A\u6D77 \xB7 \u5916\u6EE9"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f43f5e"}],params:[{key:"rec",label:"\u5F55\u5236\u7EA2\u70B9",type:"boolean",default:!0},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.2,max:3,step:.1,default:.8}]},wc=`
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
`,kc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"headline",label:"\u4E3B\u6807\u9898",type:"string",default:"OPEN MIC"},{key:"subline",label:"\u526F\u6807\u9898",type:"string",default:"\u4ECA\u665A 20:00"},{key:"accent",label:"\u9713\u8679\u8272",type:"color",default:"#22d3ee"}],params:[{key:"flicker",label:"\u95EA\u70C1",type:"boolean",default:!0},{key:"glitch",label:"\u6545\u969C\u9519\u4F4D",type:"boolean",default:!0}]},Mc=`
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
`,Sc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u7EFC\u5408\u8BC4\u5206"},{key:"score",label:"\u5206\u6570",type:"number",default:4.6},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#fbbf24"}],params:[{key:"max",label:"\u6EE1\u5206",type:"number",min:1,max:10,step:1,default:5},{key:"duration",label:"\u52A8\u753B\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:6,step:.1,default:1.2}]},vc=`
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
`,Tc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u4E3B\u56FE",type:"asset",default:""},{key:"video",label:"\u4E3B\u89C6\u9891\uFF08\u4F18\u5148\u4E8E\u4E3B\u56FE\uFF09",type:"asset",default:""},{key:"background",label:"\u80CC\u666F\u5C42\uFF08\u53EF\u9009\uFF09",type:"asset",default:""},{key:"foreground",label:"\u524D\u666F\u5C42\uFF08\u53EF\u9009\uFF0C\u900F\u660E PNG\uFF09",type:"asset",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"move",label:"\u8FD0\u955C",type:"enum",options:["push-in","pull-out","pan-left","pan-right","drift"],default:"push-in"},{key:"strength",label:"\u5E45\u5EA6",type:"number",min:.4,max:2,step:.1,default:1},{key:"duration",label:"\u8FD0\u955C\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:20,step:.1,default:4},{key:"dim",label:"\u538B\u6697\u7A0B\u5EA6",type:"number",min:0,max:.8,step:.05,default:.12}]},Cc=`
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
    this.host = host
    this.videoRef = String(params.video ?? '').trim()
  },
  async renderFrame(time) {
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
    let videoFrame = null
    if (this.videoRef && this.host && typeof this.host.videoFrame === 'function') {
      try { videoFrame = await this.host.videoFrame(this.videoRef, time) } catch (_) { videoFrame = null }
    }
    if (videoFrame) {
      drawLayer(videoFrame, 1, false)
      if (typeof videoFrame.close === 'function') videoFrame.close()
    } else if (layers.main) {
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
`,Ac={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"logo",label:"Logo \u56FE\u7247\uFF08PNG\uFF0C\u53EF\u7A7A\uFF09",type:"asset",default:""},{key:"name",label:"\u54C1\u724C\u540D\uFF08\u65E0 Logo \u65F6\u4F7F\u7528\uFF09",type:"string",default:"VIVAT"},{key:"tagline",label:"\u526F\u6807\u9898",type:"string",default:"AI VIDEO AGENT"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"duration",label:"\u63ED\u793A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1.2},{key:"spin",label:"\u6446\u52A8\u901F\u5EA6",type:"number",min:0,max:2,step:.1,default:.35}]},Ec=`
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
`,Rc={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u7167\u7247",type:"asset",default:""},{key:"caption",label:"\u56FE\u7247\u8BF4\u660E",type:"string",default:"MEMORY \xB7 2026"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f59e0b"}],params:[{key:"motion",label:"\u52A8\u6548",type:"enum",options:["float","swing","flip"],default:"float"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1}]},Hc=`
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
      this.host = host
      this.videoRef = String(params.video ?? '').trim()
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
`,Wc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u4EA7\u54C1\u56FE\uFF08\u900F\u660E PNG \u66F4\u4F73\uFF09",type:"asset",default:""},{key:"title",label:"\u6807\u9898",type:"string",default:"\u65B0\u54C1\u9996\u53D1"},{key:"price",label:"\u4EF7\u683C / \u6807\u7B7E",type:"string",default:"\xA5199"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"mode",label:"\u60AC\u6D6E\u65B9\u5F0F",type:"enum",options:["float","pulse","swing"],default:"float"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1}]},Pc=`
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
`,Oc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"cover",label:"\u4E13\u8F91\u5C01\u9762",type:"asset",default:""},{key:"title",label:"\u6B4C\u66F2 / \u8282\u76EE\u540D",type:"string",default:"Night Drive"},{key:"artist",label:"\u6B4C\u624B / \u4F5C\u8005",type:"string",default:"VIVAT Radio"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#f472b6"}],params:[{key:"style",label:"\u6837\u5F0F",type:"enum",options:["vinyl","bars","minimal"],default:"vinyl"},{key:"duration",label:"\u5FAA\u73AF\u5468\u671F\uFF08\u79D2\uFF09",type:"number",min:1,max:30,step:.5,default:5}]},Ic=`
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
`,zc={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"image",label:"\u5C4F\u5E55\u622A\u56FE / \u753B\u9762",type:"asset",default:""},{key:"video",label:"\u89C6\u9891\u753B\u9762\uFF08\u4F18\u5148\u4E8E\u622A\u56FE\uFF09",type:"asset",default:""},{key:"title",label:"\u5730\u5740\u680F\u6587\u5B57\uFF08\u6D4F\u89C8\u5668\uFF09",type:"string",default:"vivat.ai"},{key:"caption",label:"\u5E95\u90E8\u8BF4\u660E",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"device",label:"\u8BBE\u5907",type:"enum",options:["browser","phone","tablet"],default:"browser"},{key:"motion",label:"\u8FD0\u955C",type:"enum",options:["float","sway","flip"],default:"float"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1}]},Fc=`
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
  function createScreen(T, device, title, accent, family) {
    let cw = 1280, ch = 800
    if (device === 'phone') { cw = 720; ch = 1440 }
    else if (device === 'tablet') { cw = 930; ch = 1170 }
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    const draw = function (bitmap) {
      ctx.clearRect(0, 0, cw, ch)
      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, cw, ch)
      let top = 0
      if (device === 'browser') top = 68
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, top, cw, ch - top)
      ctx.clip()
      if (bitmap && bitmap.width && bitmap.height) {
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
      texture.needsUpdate = true
    }
    draw(null)
    return { texture: texture, draw: draw }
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
      this.host = host
      this.videoRef = String(params.video ?? '').trim()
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
      const screenApi = createScreen(T, device, String(params.title ?? ''), accent, family)
      screenApi.draw(bitmap)
      if (bitmap && typeof bitmap.close === 'function') bitmap.close()
      const texture = screenApi.texture
      this.screenDraw = screenApi.draw
      this.screenTexture = texture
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
    async renderFrame(time) {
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
      if (this.videoRef && this.host && typeof this.host.videoFrame === 'function') {
        let frame = null
        try { frame = await this.host.videoFrame(this.videoRef, time) } catch (_) { frame = null }
        if (frame) {
          this.screenDraw(frame)
          if (typeof frame.close === 'function') frame.close()
        }
      }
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
`,Nc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"before",label:"Before \u56FE\u7247",type:"asset",default:""},{key:"after",label:"After \u56FE\u7247",type:"asset",default:""},{key:"beforeLabel",label:"Before \u6807\u7B7E",type:"string",default:"BEFORE"},{key:"afterLabel",label:"After \u6807\u7B7E",type:"string",default:"AFTER"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#ffffff"}],params:[{key:"mode",label:"\u6A21\u5F0F",type:"enum",options:["wipe","slider"],default:"wipe"},{key:"direction",label:"\u65B9\u5411",type:"enum",options:["left-to-right","right-to-left","top-to-bottom"],default:"left-to-right"},{key:"duration",label:"\u5BF9\u6BD4\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:20,step:.1,default:3},{key:"showLabels",label:"\u663E\u793A\u6807\u7B7E",type:"boolean",default:!0}]},Dc=`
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
`,_c={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"images",label:"\u56FE\u7247\u5217\u8868\uFF08\u6BCF\u884C \u56FE\u7247|\u8BF4\u660E\uFF0C\u6700\u591A 6 \u5F20\uFF09",type:"multiline",default:""},{key:"title",label:"\u6807\u9898\uFF08\u53EF\u7A7A\uFF09",type:"string",default:"MEMORIES"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"motion",label:"\u8FD0\u955C",type:"enum",options:["orbit","pan","float"],default:"orbit"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:8,step:.1,default:1.2},{key:"gap",label:"\u5361\u7247\u95F4\u8DDD",type:"number",min:.9,max:2.4,step:.05,default:1.45}]},Bc=`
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
`,Lc={background:"#05070d",ground:{color:"#0f172a",grid:!0},objects:[{name:"Hero",shape:"actor",color:"#38bdf8",at:[-.9,0,0],size:[.6,1.7,.6],anim:[[0,-.9,0,0],[4,.7,0,.5]]},{name:"Box",shape:"box",color:"#f59e0b",at:[1.7,.5,-.9],size:[1,1,1]}],lights:[{color:"#ffffff",intensity:2,at:[3,5,4]}]},$c=[{t:0,pos:[0,2.3,6.8],look:[0,.9,0],fov:40},{t:4,pos:[1.6,1.9,5.2],look:[0,.9,.2],fov:36}],Gc={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"scene",label:"\u573A\u666F JSON\uFF08objects/lights/ground/background\uFF1Bactor \u53EF\u52A0 action: stand|walk|run|wave|point|talk|sit\uFF09",type:"multiline",default:JSON.stringify(Lc,null,2)},{key:"camera",label:"\u76F8\u673A\u5173\u952E\u5E27 JSON\uFF08t/pos/look/fov\uFF09",type:"multiline",default:JSON.stringify($c,null,2)},{key:"backdrop",label:"\u573A\u666F\u56FE\u80CC\u666F\uFF08\u751F\u56FE\u76F4\u51FA\u7684\u5BBD\u5E45\u56FE\u5373\u53EF\uFF0C\u53EF\u9009\uFF09",type:"asset",default:""},{key:"shot",label:"\u955C\u53F7 / \u955C\u5934\u540D\uFF08HUD\uFF09",type:"string",default:"SHOT 01 \xB7 TRACKING"},{key:"notes",label:"\u955C\u5934\u8BF4\u660E\uFF08HUD\uFF09",type:"string",default:"35mm \xB7 dolly in \xB7 previz"}],params:[{key:"grid",label:"\u5730\u9762\u7F51\u683C",type:"boolean",default:!0},{key:"hud",label:"\u955C\u5934 HUD",type:"boolean",default:!0},{key:"transparent",label:"\u900F\u660E\u80CC\u666F\uFF08\u53E0\u52A0\u5B9E\u62CD/\u5E95\u56FE\uFF09",type:"boolean",default:!1},{key:"backdropMode",label:"\u573A\u666F\u56FE\u65B9\u5F0F",type:"enum",options:["cylinder","screen"],default:"cylinder"},{key:"backdropRotation",label:"\u573A\u666F\u56FE\u65CB\u8F6C\uFF08\u5EA6\uFF09",type:"number",min:-180,max:180,step:5,default:0},{key:"backdropDim",label:"\u573A\u666F\u56FE\u538B\u6697",type:"number",min:0,max:.8,step:.05,default:.2},{key:"duration",label:"\u955C\u5934\u65F6\u957F\uFF08\u79D2\uFF0CHUD \u8FDB\u5EA6\uFF09",type:"number",min:.5,max:120,step:.5,default:4}]},Xc=`
(function () {
  function hexNumber(hex) {
    const s = String(hex || '#94a3b8').replace('#', '')
    const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
    const n = parseInt(full, 16)
    return isFinite(n) && full.length === 6 ? n : 0x94a3b8
  }
  function parseJSON(value, fallback) {
    try {
      if (typeof value === 'string') {
        const trimmed = value.trim()
        if (!trimmed) return fallback
        return JSON.parse(trimmed)
      }
      if (value && typeof value === 'object') return value
    } catch (_) {}
    return fallback
  }
  function sampleAnim(anim, time, fallback) {
    if (!Array.isArray(anim) || anim.length === 0) return fallback
    const pts = anim.filter(function (p) { return Array.isArray(p) && p.length >= 4 })
    if (pts.length === 0) return fallback
    if (time <= Number(pts[0][0])) return [Number(pts[0][1]), Number(pts[0][2]), Number(pts[0][3])]
    const last = pts[pts.length - 1]
    if (time >= Number(last[0])) return [Number(last[1]), Number(last[2]), Number(last[3])]
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      if (time >= Number(a[0]) && time <= Number(b[0])) {
        const span = Number(b[0]) - Number(a[0])
        const k = span > 0 ? (time - Number(a[0])) / span : 1
        return [Number(a[1]) + (Number(b[1]) - Number(a[1])) * k, Number(a[2]) + (Number(b[2]) - Number(a[2])) * k, Number(a[3]) + (Number(b[3]) - Number(a[3])) * k]
      }
    }
    return [Number(last[1]), Number(last[2]), Number(last[3])]
  }
  function sampleCamera(keys, time) {
    const list = (Array.isArray(keys) ? keys : []).filter(function (k) { return k && Array.isArray(k.pos) && k.pos.length >= 3 }).slice().sort(function (a, b) { return Number(a.t || 0) - Number(b.t || 0) })
    if (list.length === 0) return { pos: [0, 2.3, 6.8], look: [0, 0.9, 0], fov: 40 }
    function read(k) {
      const pos = k.pos.map(Number)
      const look = Array.isArray(k.look) && k.look.length >= 3 ? k.look.map(Number) : [0, 0.9, 0]
      const fov = Math.max(12, Math.min(100, Number(k.fov ?? 40)))
      return { pos: pos, look: look, fov: fov }
    }
    const first = read(list[0])
    if (time <= Number(list[0].t || 0)) return first
    const last = read(list[list.length - 1])
    if (time >= Number(list[list.length - 1].t || 0)) return last
    for (let i = 0; i < list.length - 1; i++) {
      const t0 = Number(list[i].t || 0)
      const t1 = Number(list[i + 1].t || 0)
      if (time >= t0 && time <= t1) {
        const a = read(list[i])
        const b = read(list[i + 1])
        const k = t1 > t0 ? (time - t0) / (t1 - t0) : 1
        return {
          pos: [a.pos[0] + (b.pos[0] - a.pos[0]) * k, a.pos[1] + (b.pos[1] - a.pos[1]) * k, a.pos[2] + (b.pos[2] - a.pos[2]) * k],
          look: [a.look[0] + (b.look[0] - a.look[0]) * k, a.look[1] + (b.look[1] - a.look[1]) * k, a.look[2] + (b.look[2] - a.look[2]) * k],
          fov: a.fov + (b.fov - a.fov) * k,
        }
      }
    }
    return last
  }
  function animateActorRig(rig, spec, time) {
    const action = String(spec.action || (Array.isArray(spec.anim) && spec.anim.length >= 2 ? 'walk' : 'stand')).toLowerCase()
    const t = time + (Number(spec.phase ?? 0) || 0)
    const ua = rig.upperArmL, ub = rig.upperArmR, fa = rig.forearmL, fb = rig.forearmR
    const hl = rig.hipL, hr = rig.hipR, sl = rig.shinL, sr = rig.shinR
    const pelvis = rig.pelvis, chest = rig.chest, headG = rig.head
    pelvis.position.y = rig.pelvisY
    pelvis.rotation.set(0, 0, 0)
    chest.rotation.set(0, 0, 0)
    headG.rotation.set(0, 0, 0)
    const limbs = [ua, ub, fa, fb, hl, hr, sl, sr]
    for (let i = 0; i < limbs.length; i++) limbs[i].rotation.set(0, 0, 0)
    ua.rotation.z = -0.08
    ub.rotation.z = 0.08
    if (action === 'walk' || action === 'run') {
      const run = action === 'run'
      const ph = t * (run ? 9.8 : 6.2)
      const s = Math.sin(ph)
      const sw = run ? 0.95 : 0.55
      hl.rotation.x = -sw * s
      hr.rotation.x = sw * s
      sl.rotation.x = Math.max(0, Math.sin(ph + 0.75)) * (run ? 1.35 : 0.85)
      sr.rotation.x = Math.max(0, Math.sin(ph + 0.75 + Math.PI)) * (run ? 1.35 : 0.85)
      const armSw = run ? 0.85 : 0.5
      ua.rotation.x = armSw * s
      ub.rotation.x = -armSw * s
      ua.rotation.z = -0.1
      ub.rotation.z = 0.1
      fa.rotation.x = -(run ? 1.05 : 0.38) - (run ? 0.25 : 0.12) * Math.max(0, s)
      fb.rotation.x = -(run ? 1.05 : 0.38) - (run ? 0.25 : 0.12) * Math.max(0, -s)
      chest.rotation.x = run ? 0.24 : 0.07
      chest.rotation.y = s * (run ? 0.1 : 0.06)
      pelvis.rotation.y = -s * (run ? 0.12 : 0.07)
      pelvis.position.y = rig.pelvisY + Math.abs(Math.sin(ph)) * rig.h * (run ? 0.035 : 0.018) - (run ? rig.h * 0.015 : 0)
    } else if (action === 'wave') {
      const wv = Math.sin(t * 7.5)
      ub.rotation.z = 2.15 + 0.24 * wv
      ub.rotation.x = -0.12
      fb.rotation.z = 0.35 + 0.22 * wv
      fb.rotation.x = -0.18
      headG.rotation.z = 0.06 * Math.sin(t * 2.0)
      chest.rotation.y = -0.08
      pelvis.position.y = rig.pelvisY + Math.sin(t * 2.2) * rig.h * 0.004
    } else if (action === 'point') {
      ub.rotation.x = -1.45
      ub.rotation.z = 0.12
      fb.rotation.x = -0.05
      headG.rotation.x = 0.05
      chest.rotation.y = -0.1
    } else if (action === 'talk') {
      const g = Math.sin(t * 3.4)
      const g2 = Math.sin(t * 4.3 + 1.1)
      ua.rotation.x = -0.35 + g * 0.16
      ub.rotation.x = -0.35 - g2 * 0.16
      ua.rotation.z = -0.22
      ub.rotation.z = 0.22
      fa.rotation.x = -0.95 + g * 0.24
      fb.rotation.x = -0.95 - g2 * 0.24
      headG.rotation.x = 0.04 * Math.sin(t * 2.2)
      chest.rotation.y = 0.05 * Math.sin(t * 1.8)
      pelvis.position.y = rig.pelvisY + 0.004 * rig.h * Math.sin(t * 2.6)
    } else if (action === 'sit') {
      pelvis.position.y = rig.h * 0.26 + Math.sin(t * 1.6) * rig.h * 0.003
      hl.rotation.x = -1.45
      hr.rotation.x = -1.45
      sl.rotation.x = 1.45
      sr.rotation.x = 1.45
      hl.rotation.z = -0.06
      hr.rotation.z = 0.06
      ua.rotation.x = -0.25
      ub.rotation.x = -0.25
      ua.rotation.z = -0.12
      ub.rotation.z = 0.12
      fa.rotation.x = -0.7
      fb.rotation.x = -0.7
      chest.rotation.x = 0.04
    } else if (action === 'idle') {
      pelvis.position.y = rig.pelvisY + Math.sin(t * 1.8) * rig.h * 0.005
      chest.rotation.z = Math.sin(t * 0.9) * 0.025
      headG.rotation.y = Math.sin(t * 0.7) * 0.12
      ua.rotation.x = 0.04 * Math.sin(t * 1.5)
      ub.rotation.x = -0.04 * Math.sin(t * 1.5)
    } else {
      pelvis.position.y = rig.pelvisY + Math.sin(t * 1.6) * rig.h * 0.003
      headG.rotation.y = Math.sin(t * 0.6) * 0.05
    }
  }
  function makeObject(T, spec) {
    const color = new T.Color(spec.color || '#94a3b8')
    const mat = new T.MeshStandardMaterial({ color: color, roughness: 0.55, metalness: 0.05 })
    const size = Array.isArray(spec.size) && spec.size.length >= 3 ? spec.size.map(Number) : [0.6, 1.4, 0.6]
    const w = Math.max(0.05, size[0]), h = Math.max(0.05, size[1]), d = Math.max(0.05, size[2])
    const shape = String(spec.shape || 'box')
    const group = new T.Group()
    const parts = []
    if (shape === 'actor') {
      const widthScale = Math.max(0.6, Math.min(1.6, w / 0.6))
      const thighLen = h * 0.235
      const shinLen = h * 0.225
      const footH = h * 0.035
      const footLen = h * 0.09
      const hipY = thighLen + shinLen + footH
      const torsoLen = h * 0.3
      const torsoR = Math.max(0.06, w * 0.27)
      const limbR = Math.max(0.035, w * 0.085)
      const headR = Math.max(0.09, h * 0.082)
      const neckLen = h * 0.03
      const shoulderHalf = Math.max(limbR * 1.4, h * 0.115 * widthScale)
      const hipHalf = Math.max(limbR, h * 0.062 * widthScale)
      const upperArmLen = h * 0.175
      const forearmLen = h * 0.16
      function addCapsule(parent, radius, length, y) {
        const geo = new T.CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 10)
        parts.push(geo)
        const mesh = new T.Mesh(geo, mat)
        mesh.position.y = y
        parent.add(mesh)
        return mesh
      }
      const pelvis = new T.Group()
      pelvis.position.y = hipY
      group.add(pelvis)
      const torsoGeo = new T.CapsuleGeometry(Math.min(torsoR, torsoLen * 0.45), Math.max(0.01, torsoLen - Math.min(torsoR, torsoLen * 0.45) * 2), 4, 12)
      parts.push(torsoGeo)
      const torsoMesh = new T.Mesh(torsoGeo, mat)
      torsoMesh.position.y = torsoLen * 0.5
      pelvis.add(torsoMesh)
      const chest = new T.Group()
      chest.position.y = torsoLen
      pelvis.add(chest)
      const headG = new T.Group()
      headG.position.y = neckLen
      chest.add(headG)
      const neckGeo = new T.CylinderGeometry(limbR * 0.72, limbR * 0.82, neckLen + torsoR * 0.25, 12)
      parts.push(neckGeo)
      const neckMesh = new T.Mesh(neckGeo, mat)
      neckMesh.position.y = (neckLen + torsoR * 0.25) / 2 - torsoR * 0.1
      chest.add(neckMesh)
      const headGeo = new T.SphereGeometry(headR, 20, 14)
      parts.push(headGeo)
      const headMesh = new T.Mesh(headGeo, mat)
      headMesh.position.y = neckLen + headR * 0.82
      headG.add(headMesh)
      const noseGeo = new T.ConeGeometry(headR * 0.22, headR * 0.68, 10)
      parts.push(noseGeo)
      const noseMesh = new T.Mesh(noseGeo, mat)
      noseMesh.rotation.x = Math.PI / 2
      noseMesh.position.set(0, neckLen + headR * 0.82, headR * 0.92)
      headG.add(noseMesh)
      const rig = { pelvis: pelvis, pelvisY: hipY, chest: chest, head: headG, h: h, upperArmL: null, upperArmR: null, forearmL: null, forearmR: null, hipL: null, hipR: null, shinL: null, shinR: null }
      for (const side of [-1, 1]) {
        const shoulder = new T.Group()
        shoulder.position.set(side * shoulderHalf, -torsoLen * 0.06, 0)
        chest.add(shoulder)
        addCapsule(shoulder, limbR * 0.92, upperArmLen, -upperArmLen / 2)
        const elbow = new T.Group()
        elbow.position.y = -upperArmLen
        shoulder.add(elbow)
        addCapsule(elbow, limbR * 0.82, forearmLen, -forearmLen / 2)
        const handGeo = new T.SphereGeometry(limbR * 1.05, 12, 10)
        parts.push(handGeo)
        const hand = new T.Mesh(handGeo, mat)
        hand.position.y = -forearmLen - limbR * 0.55
        elbow.add(hand)
        if (side < 0) { rig.upperArmL = shoulder; rig.forearmL = elbow } else { rig.upperArmR = shoulder; rig.forearmR = elbow }
      }
      for (const side of [-1, 1]) {
        const hip = new T.Group()
        hip.position.set(side * hipHalf, 0, 0)
        pelvis.add(hip)
        addCapsule(hip, limbR, thighLen, -thighLen / 2)
        const knee = new T.Group()
        knee.position.y = -thighLen
        hip.add(knee)
        addCapsule(knee, limbR * 0.9, shinLen, -shinLen / 2)
        const footGeo = new T.BoxGeometry(limbR * 2.4, footH, footLen)
        parts.push(footGeo)
        const foot = new T.Mesh(footGeo, mat)
        foot.position.set(0, -shinLen - footH / 2, footLen * 0.18)
        knee.add(foot)
        if (side < 0) { rig.hipL = hip; rig.shinL = knee } else { rig.hipR = hip; rig.shinR = knee }
      }
      return { group: group, mat: mat, parts: parts, spec: spec, rig: rig }
    } else if (shape === 'sphere') {
      const geo = new T.SphereGeometry(Math.max(w, h, d) / 2, 20, 14)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = Math.max(w, h, d) / 2
      group.add(mesh)
      parts.push(geo)
    } else if (shape === 'cylinder') {
      const geo = new T.CylinderGeometry(w / 2, w / 2, h, 20)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    } else if (shape === 'cone') {
      const geo = new T.ConeGeometry(w / 2, h, 20)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    } else if (shape === 'capsule') {
      const radius = Math.max(0.05, w / 2)
      const len = Math.max(0.05, h - radius * 2)
      const geo = new T.CapsuleGeometry(radius, len, 4, 10)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    } else {
      const geo = new T.BoxGeometry(w, h, d)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    }
    return { group: group, mat: mat, parts: parts, spec: spec }
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.T = T
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      this.family = family
      const fallbackScene = { background: '#05070d', ground: { color: '#0f172a', grid: true }, objects: [], lights: [] }
      const sceneSpec = parseJSON(params.scene, fallbackScene) || fallbackScene
      const cameraSpec = parseJSON(params.camera, []) || []
      this.sceneSpec = sceneSpec
      this.cameraSpec = cameraSpec
      let backdropBitmap = null
      if (params.backdrop && typeof host.loadImage === 'function') {
        try { backdropBitmap = await host.loadImage(String(params.backdrop)) } catch (_) { backdropBitmap = null }
      }
      const hasBackdrop = !!backdropBitmap
      this.backdropBitmap = backdropBitmap
      const transparent = params.transparent === true || String(sceneSpec.background ?? '').toLowerCase() === 'transparent'
      this.transparent = transparent
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      if (transparent) {
        renderer.setClearColor(0x000000, 0)
      } else {
        renderer.setClearColor(new T.Color(sceneSpec.background || '#05070d'), 1)
      }
      this.renderer = renderer
      const scene = new T.Scene()
      this.scene = scene
      const aspect = host.width / Math.max(1, host.height)
      const camera = new T.PerspectiveCamera(40, aspect, 0.05, 200)
      this.camera = camera
      scene.add(camera)
      this.disposables = []
      const groundSpec = sceneSpec.ground || {}
      const seeThrough = transparent || hasBackdrop
      if (!seeThrough) {
        const groundGeo = new T.PlaneGeometry(60, 60)
        const groundMat = new T.MeshStandardMaterial({ color: new T.Color(groundSpec.color || '#0f172a'), roughness: 0.9, metalness: 0.05 })
        const ground = new T.Mesh(groundGeo, groundMat)
        ground.rotation.x = -Math.PI / 2
        scene.add(ground)
        this.disposables.push(groundGeo, groundMat)
      }
      if (params.grid !== false && groundSpec.grid !== false && T.GridHelper) {
        const grid = new T.GridHelper(30, 30, new T.Color(seeThrough ? '#93c5fd' : '#475569'), new T.Color(seeThrough ? '#38bdf8' : '#1e293b'))
        grid.position.y = 0.003
        if (seeThrough && grid.material) {
          grid.material.transparent = true
          grid.material.opacity = 0.45
          grid.material.depthWrite = false
        }
        scene.add(grid)
        this.disposables.push(grid)
      }
      if (backdropBitmap) {
        const backdropTex = new T.Texture(backdropBitmap)
        backdropTex.needsUpdate = true
        if ('SRGBColorSpace' in T) backdropTex.colorSpace = T.SRGBColorSpace
        this.disposables.push(backdropTex)
        const dim = Math.max(0, Math.min(0.8, Number(params.backdropDim ?? 0.2)))
        const shade = 1 - dim
        const mode = String(params.backdropMode ?? 'cylinder')
        if (mode === 'screen') {
          const cw = 1280
          const ch = Math.max(2, Math.round(cw * host.height / Math.max(1, host.width)))
          const cv = new OffscreenCanvas(cw, ch)
          const cc = cv.getContext('2d')
          if (cc) {
            const fit = Math.max(cw / backdropBitmap.width, ch / backdropBitmap.height)
            const dw = backdropBitmap.width * fit
            const dh = backdropBitmap.height * fit
            cc.drawImage(backdropBitmap, (cw - dw) / 2, (ch - dh) / 2, dw, dh)
            const coverTex = new T.CanvasTexture(cv)
            if ('SRGBColorSpace' in T) coverTex.colorSpace = T.SRGBColorSpace
            this.disposables.push(coverTex)
            const halfH = Math.tan(40 * Math.PI / 360)
            const halfW = halfH * (host.width / Math.max(1, host.height))
            const bgGeo = new T.PlaneGeometry(halfW * 2, halfH * 2)
            const bgMat = new T.MeshBasicMaterial({ map: coverTex, color: new T.Color(shade, shade, shade), depthTest: false, depthWrite: false, toneMapped: false })
            const bgMesh = new T.Mesh(bgGeo, bgMat)
            bgMesh.position.set(0, 0, -1)
            bgMesh.renderOrder = -1000
            camera.add(bgMesh)
            this.disposables.push(bgGeo, bgMat)
          }
        } else {
          const aspect = backdropBitmap.width / Math.max(1, backdropBitmap.height)
          const R = 11
          const H = 16
          const theta = Math.max(0.6, Math.min(3.4, (H * aspect) / R))
          const geo = new T.CylinderGeometry(R, R, H, 64, 1, true, Math.PI - theta / 2, theta)
          const mat = new T.MeshBasicMaterial({ map: backdropTex, color: new T.Color(shade, shade, shade), side: T.BackSide, toneMapped: false })
          const mesh = new T.Mesh(geo, mat)
          mesh.position.y = -1.5
          const holder = new T.Group()
          holder.rotation.y = (Number(params.backdropRotation ?? 0) || 0) * Math.PI / 180
          holder.add(mesh)
          scene.add(holder)
          this.disposables.push(geo, mat)
        }
        this.hasBackdrop = true
      }
      const lights = Array.isArray(sceneSpec.lights) && sceneSpec.lights.length > 0 ? sceneSpec.lights : [{ color: '#ffffff', intensity: 2, at: [3, 5, 4] }]
      for (const lightSpec of lights) {
        const light = new T.DirectionalLight(new T.Color(lightSpec.color || '#ffffff'), Number(lightSpec.intensity ?? 2))
        const at = Array.isArray(lightSpec.at) && lightSpec.at.length >= 3 ? lightSpec.at : [3, 5, 4]
        light.position.set(Number(at[0]), Number(at[1]), Number(at[2]))
        scene.add(light)
      }
      scene.add(new T.HemisphereLight(new T.Color('#93c5fd'), new T.Color('#0f172a'), 0.55))
      this.objects = []
      const objects = Array.isArray(sceneSpec.objects) ? sceneSpec.objects : []
      for (const spec of objects) {
        const made = makeObject(T, spec || {})
        scene.add(made.group)
        this.objects.push(made)
        for (const geo of made.parts) this.disposables.push(geo)
        this.disposables.push(made.mat)
      }
      this.hudCanvas = null
      this.hudTexture = null
      this.hudMesh = null
      if (params.hud !== false) {
        const cw = 1280
        const ch = Math.max(360, Math.round(cw * host.height / Math.max(1, host.width)))
        this.hudW = cw
        this.hudH = ch
        this.hudCanvas = new OffscreenCanvas(cw, ch)
        this.hudCtx = this.hudCanvas.getContext('2d')
        this.hudTexture = new T.CanvasTexture(this.hudCanvas)
        if ('SRGBColorSpace' in T) this.hudTexture.colorSpace = T.SRGBColorSpace
        const hudGeo = new T.PlaneGeometry(1, 1)
        const hudMat = new T.MeshBasicMaterial({ map: this.hudTexture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
        this.hudMesh = new T.Mesh(hudGeo, hudMat)
        this.hudMesh.renderOrder = 999
        camera.add(this.hudMesh)
        this.disposables.push(hudGeo, hudMat, this.hudTexture)
      }
    },
    renderFrame(time) {
      const T = this.T
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const cam = sampleCamera(this.cameraSpec, time)
      this.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2])
      this.camera.lookAt(cam.look[0], cam.look[1], cam.look[2])
      if (Math.abs(this.camera.fov - cam.fov) > 0.01) {
        this.camera.fov = cam.fov
        this.camera.updateProjectionMatrix()
      }
      for (const item of this.objects || []) {
        const spec = item.spec || {}
        const base = Array.isArray(spec.at) && spec.at.length >= 3 ? [Number(spec.at[0]), Number(spec.at[1]), Number(spec.at[2])] : [0, 0, 0]
        const pos = sampleAnim(spec.anim, time, base)
        item.group.position.set(pos[0], pos[1], pos[2])
        if (spec.rot && Array.isArray(spec.rot) && spec.rot.length >= 3) {
          item.group.rotation.set(Number(spec.rot[0]) || 0, Number(spec.rot[1]) || 0, Number(spec.rot[2]) || 0)
        } else if (item.rig && Array.isArray(spec.anim) && spec.anim.length >= 2) {
          const action = String(spec.action || 'walk').toLowerCase()
          if (action === 'walk' || action === 'run') {
            const p0 = sampleAnim(spec.anim, time - 0.08, base)
            const p1 = sampleAnim(spec.anim, time + 0.08, base)
            const dx = p1[0] - p0[0]
            const dz = p1[2] - p0[2]
            if (dx * dx + dz * dz > 0.0001) item.group.rotation.y = Math.atan2(dx, dz)
          }
        }
        if (item.rig) animateActorRig(item.rig, spec, time)
      }
      if (this.hudMesh && this.hudCtx) {
        const h = 2 * Math.tan((this.camera.fov * Math.PI / 180) / 2)
        this.hudMesh.position.set(0, 0, -1)
        this.hudMesh.scale.set(h * this.camera.aspect, h, 1)
        this.drawHud(time, cam.fov)
      }
      this.renderer.render(this.scene, this.camera)
    },
    drawHud(time, fov) {
      const ctx = this.hudCtx
      const W = this.hudW
      const H = this.hudH
      const p = this.params
      const family = this.family
      const u = Math.min(W, H)
      const dur = Math.max(0.2, Number(p.duration ?? 4))
      const prog = Math.min(1, Math.max(0, time / dur))
      ctx.clearRect(0, 0, W, H)
      // safe-frame corner brackets
      const inset = Math.round(u * 0.035)
      const len = Math.round(u * 0.06)
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'
      ctx.lineWidth = Math.max(2, u * 0.0025)
      ctx.beginPath()
      ctx.moveTo(inset, inset + len); ctx.lineTo(inset, inset); ctx.lineTo(inset + len, inset)
      ctx.moveTo(W - inset, inset + len); ctx.lineTo(W - inset, inset); ctx.lineTo(W - inset - len, inset)
      ctx.moveTo(inset, H - inset - len); ctx.lineTo(inset, H - inset); ctx.lineTo(inset + len, H - inset)
      ctx.moveTo(W - inset, H - inset - len); ctx.lineTo(W - inset, H - inset); ctx.lineTo(W - inset - len, H - inset)
      ctx.stroke()
      // shot label
      const shot = String(p.shot ?? '').trim()
      const notes = String(p.notes ?? '').trim()
      const shotSize = Math.max(18, Math.round(u * 0.046))
      const noteSize = Math.max(12, Math.round(u * 0.03))
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      let tx = inset + Math.round(shotSize * 0.9)
      let ty = inset + Math.round(shotSize * 0.9)
      if (shot) {
        ctx.font = '800 ' + shotSize + 'px ' + family
        const tw = ctx.measureText(shot).width
        const padX = shotSize * 0.7
        const bh = shotSize * 1.7
        ctx.fillStyle = 'rgba(2,6,23,0.72)'
        ctx.beginPath()
        ctx.roundRect(tx - padX, ty - bh / 2, tw + padX * 2 + shotSize * 0.5, bh, bh * 0.28)
        ctx.fill()
        ctx.fillStyle = '#38bdf8'
        ctx.beginPath()
        ctx.roundRect(tx - padX + shotSize * 0.24, ty - bh * 0.3, Math.max(4, shotSize * 0.14), bh * 0.6, shotSize * 0.07)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillText(shot, tx + shotSize * 0.15, ty + shotSize * 0.05)
        ty += bh * 0.9
      }
      if (notes) {
        ctx.font = '600 ' + noteSize + 'px ' + family
        ctx.fillStyle = 'rgba(2,6,23,0.6)'
        const nw = ctx.measureText(notes).width
        const nh = noteSize * 1.6
        ctx.beginPath()
        ctx.roundRect(tx - noteSize * 0.6, ty - nh / 2, nw + noteSize * 1.2, nh, nh * 0.3)
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.82)'
        ctx.fillText(notes, tx, ty + noteSize * 0.04)
      }
      // PREVIZ tag top right
      const tag = 'PREVIZ'
      const tagSize = Math.max(12, Math.round(u * 0.028))
      ctx.font = '800 ' + tagSize + 'px ' + family
      const tagW = ctx.measureText(tag).width + tagSize * 2
      const tagH = tagSize * 1.7
      const tagX = W - inset - tagW
      const tagY = inset
      ctx.fillStyle = 'rgba(2,6,23,0.65)'
      ctx.beginPath()
      ctx.roundRect(tagX, tagY, tagW, tagH, tagH * 0.3)
      ctx.fill()
      ctx.strokeStyle = 'rgba(56,189,248,0.75)'
      ctx.lineWidth = Math.max(1.5, u * 0.002)
      ctx.stroke()
      ctx.fillStyle = '#38bdf8'
      ctx.beginPath()
      ctx.arc(tagX + tagSize * 0.7, tagY + tagH / 2, Math.max(3, tagSize * 0.22), 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(tag, tagX + tagSize * 1.15, tagY + tagH / 2 + tagSize * 0.04)
      // bottom HUD
      const barW = Math.round(Math.min(W * 0.34, u * 1.1))
      const barH = Math.max(4, Math.round(u * 0.008))
      const bx = inset
      const by = H - inset - barH
      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      ctx.beginPath()
      ctx.roundRect(bx, by, barW, barH, barH / 2)
      ctx.fill()
      ctx.fillStyle = '#38bdf8'
      ctx.beginPath()
      ctx.roundRect(bx, by, Math.max(1, barW * prog), barH, barH / 2)
      ctx.fill()
      const tc = 'T+' + time.toFixed(2) + 's / ' + dur.toFixed(2) + 's'
      const tcSize = Math.max(12, Math.round(u * 0.032))
      ctx.font = '700 ' + tcSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      ctx.textBaseline = 'bottom'
      ctx.fillText(tc, bx, by - barH * 1.6)
      ctx.textAlign = 'right'
      ctx.fillStyle = 'rgba(255,255,255,0.68)'
      ctx.fillText('FOV ' + Math.round(fov) + '\xB0', W - inset, by + barH)
      this.hudTexture.needsUpdate = true
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.objects = []
      if (this.hudMesh && this.camera) this.camera.remove(this.hudMesh)
      this.hudMesh = null
      if (this.backdropBitmap && typeof this.backdropBitmap.close === 'function') this.backdropBitmap.close()
      this.backdropBitmap = null
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`,jc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"avatar",label:"\u5934\u50CF / Logo\uFF08\u53EF\u9009\uFF09",type:"asset",default:""},{key:"name",label:"\u8D26\u53F7\u540D\u79F0",type:"string",default:"\u84DD\u8776\u5DE5\u4F5C\u5BA4"},{key:"handle",label:"\u8D26\u53F7 ID",type:"string",default:"@vivat_studio"},{key:"headline",label:"\u4E3B\u6587\u6848",type:"string",default:"\u5173\u6CE8\u6211\uFF0C\u4E0B\u671F\u66F4\u7CBE\u5F69"},{key:"cta",label:"\u6309\u94AE\u6587\u6848",type:"string",default:"\u5173\u6CE8"},{key:"counts",label:"\u4E92\u52A8\u6570\u636E\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C\uFF09",type:"multiline",default:`\u70B9\u8D5E|12.8w
\u8BC4\u8BBA|3860
\u5206\u4EAB|2.4w`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#fe2c55"}],params:[{key:"showBackdrop",label:"\u663E\u793A\u6697\u8272\u5E95\u677F",type:"boolean",default:!0},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1.2}]},Yc=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.avatar = null
    if (params.avatar && typeof host.loadImage === 'function') {
      try { this.avatar = await host.loadImage(String(params.avatar)) } catch (_) { this.avatar = null }
    }
    const counts = []
    const lines = String(params.counts ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      counts.push({ label: parts.length > 1 ? parts[0].trim() : '', value: parts.length > 1 ? parts.slice(1).join('|').trim() : trimmed })
      if (counts.length >= 3) break
    }
    this.counts = counts
  },
  dispose() {
    if (this.avatar && typeof this.avatar.close === 'function') this.avatar.close()
    this.avatar = null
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#fe2c55')
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const name = String(p.name ?? '')
    const handle = String(p.handle ?? '')
    const headline = String(p.headline ?? '')
    const cta = String(p.cta ?? '\u5173\u6CE8')
    const counts = this.counts ?? []
    const inAlpha = easeOut(clamp(time / 0.4))
    const r = S * 0.088
    const nameSize = Math.max(16, Math.round(S * 0.044))
    const handleSize = Math.max(11, Math.round(S * 0.027))
    const countSize = Math.max(11, Math.round(S * 0.026))
    const btnH = Math.max(30, Math.round(S * 0.085))
    const btnFont = Math.max(14, Math.round(S * 0.036))
    let headSize = Math.max(20, Math.round(S * 0.06))
    ctx.font = '800 ' + headSize + 'px ' + family
    const maxHeadW = Math.min(W * 0.76, H * 1.1)
    while (headSize > 15 && ctx.measureText(headline).width > maxHeadW) {
      headSize = Math.round(headSize * 0.94)
      ctx.font = '800 ' + headSize + 'px ' + family
    }
    ctx.font = '700 ' + btnFont + 'px ' + family
    const btnW = Math.max(S * 0.3, ctx.measureText(cta).width + btnH * 1.5)
    const countsH = counts.length > 0 ? countSize * 1.8 : 0
    const blockH = r * 2 + S * 0.025 + nameSize * 1.25 + handleSize * 1.5 + S * 0.035 + headSize * 1.2 + S * 0.04 + btnH + (counts.length > 0 ? S * 0.04 + countsH : 0)
    const cardW = Math.min(W * 0.86, H * 1.12)
    const padY = S * 0.075
    const cardH = blockH + padY * 2
    const cardX = (W - cardW) / 2
    const cardY = (H - cardH) / 2
    const pop = back(clamp(time / 0.5))
    ctx.save()
    ctx.globalAlpha = inAlpha
    if (p.showBackdrop !== false) {
      ctx.save()
      ctx.translate(W / 2, H / 2)
      ctx.scale(0.96 + 0.04 * pop, 0.96 + 0.04 * pop)
      ctx.translate(-W / 2, -H / 2)
      const bg = ctx.createLinearGradient(0, cardY, 0, cardY + cardH)
      bg.addColorStop(0, 'rgba(15,22,38,0.94)')
      bg.addColorStop(1, 'rgba(8,12,24,0.96)')
      ctx.fillStyle = bg
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = S * 0.05
      ctx.shadowOffsetY = S * 0.015
      ctx.beginPath()
      ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.05)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'
      ctx.stroke()
      const glow = ctx.createRadialGradient(W / 2, cardY + padY + r, 0, W / 2, cardY + padY + r, r * 3.4)
      glow.addColorStop(0, hexA(accent, 0.28))
      glow.addColorStop(1, hexA(accent, 0))
      ctx.fillStyle = glow
      ctx.fillRect(cardX, cardY, cardW, Math.min(cardH, r * 7))
      ctx.restore()
    }
    let y = cardY + padY
    const cx = W / 2
    const avatarCy = y + r
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, avatarCy, r, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    const grad = ctx.createLinearGradient(cx - r, avatarCy - r, cx + r, avatarCy + r)
    grad.addColorStop(0, accent)
    grad.addColorStop(1, 'rgba(15,23,42,0.9)')
    ctx.fillStyle = grad
    ctx.fillRect(cx - r, avatarCy - r, r * 2, r * 2)
    if (this.avatar) {
      const fit = Math.max((r * 2) / this.avatar.width, (r * 2) / this.avatar.height)
      const dw = this.avatar.width * fit
      const dh = this.avatar.height * fit
      ctx.drawImage(this.avatar, cx - dw / 2, avatarCy - dh / 2, dw, dh)
    } else {
      const initial = (name || 'V').trim().charAt(0) || 'V'
      ctx.font = '800 ' + Math.round(r * 0.95) + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initial, cx, avatarCy + r * 0.04)
    }
    ctx.restore()
    ctx.lineWidth = Math.max(2, S * 0.006)
    ctx.strokeStyle = accent
    ctx.beginPath()
    ctx.arc(cx, avatarCy, r + S * 0.008, 0, Math.PI * 2)
    ctx.stroke()
    y += r * 2 + S * 0.025
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '800 ' + nameSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, cx, y + nameSize * 0.62)
    y += nameSize * 1.25
    ctx.font = '600 ' + handleSize + 'px ' + family
    ctx.fillStyle = 'rgba(255,255,255,0.62)'
    ctx.fillText(handle, cx, y + handleSize * 0.62)
    y += handleSize * 1.5 + S * 0.035
    ctx.font = '800 ' + headSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(headline, cx, y + headSize * 0.62)
    y += headSize * 1.2 + S * 0.04
    const press = clamp((time - 0.85) / 0.26)
    const pressed = press >= 1
    const pressScale = 1 - 0.07 * Math.sin(Math.PI * press)
    const btnPop = back(clamp((time - 0.28) / 0.45))
    const btnCx = cx
    const btnCy = y + btnH / 2
    const label = pressed ? '\u5DF2\u5173\u6CE8' : cta
    ctx.save()
    ctx.translate(btnCx, btnCy)
    ctx.scale(pressScale * btnPop, pressScale * btnPop)
    if (pressed) {
      const ring = clamp((time - 1.08) / 0.55)
      if (ring < 1) {
        ctx.strokeStyle = hexA(accent, (1 - ring) * 0.55)
        ctx.lineWidth = Math.max(2, S * 0.006)
        ctx.beginPath()
        ctx.roundRect(-btnW / 2 - ring * btnH * 0.6, -btnH / 2 - ring * btnH * 0.45, btnW + ring * btnH * 1.2, btnH + ring * btnH * 0.9, btnH * 0.5)
        ctx.stroke()
      }
    }
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(-btnW / 2, -btnH / 2, btnW, btnH, btnH / 2)
    ctx.fill()
    ctx.font = '800 ' + btnFont + 'px ' + family
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const iconSize = btnFont * 0.62
    const labelW = ctx.measureText(label).width
    const contentW = iconSize * 1.5 + labelW
    const startX = -contentW / 2
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, startX + iconSize * 1.5, btnFont * 0.04)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(2, iconSize * 0.24)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (!pressed) {
      ctx.moveTo(startX + iconSize * 0.5, 0)
      ctx.lineTo(startX + iconSize * 1.35, 0)
      ctx.moveTo(startX + iconSize * 0.925, -iconSize * 0.42)
      ctx.lineTo(startX + iconSize * 1.35, 0)
      ctx.lineTo(startX + iconSize * 0.925, iconSize * 0.42)
    } else {
      ctx.moveTo(startX, 0)
      ctx.lineTo(startX + iconSize * 0.38, iconSize * 0.36)
      ctx.lineTo(startX + iconSize * 1.1, -iconSize * 0.36)
    }
    ctx.stroke()
    ctx.restore()
    y += btnH
    if (counts.length > 0) {
      y += S * 0.04
      const slotW = Math.min(cardW * 0.8, S * 1.15) / counts.length
      const startX = cx - (slotW * counts.length) / 2
      for (let i = 0; i < counts.length; i++) {
        const item = counts[i]
        const itemProg = easeOut(clamp((time - 0.5 - i * 0.1) / 0.45))
        if (itemProg <= 0) continue
        const ix = startX + slotW * i + slotW / 2
        const iconR = countSize * 0.62
        ctx.save()
        ctx.globalAlpha = inAlpha * itemProg
        ctx.translate(ix, y + countSize * 0.8 + (1 - itemProg) * S * 0.02)
        drawIcon(ctx, i, -countSize * 1.95, 0, iconR, accent)
        ctx.font = '700 ' + countSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(item.value, -countSize * 0.9, 0)
        if (item.label) {
          ctx.font = '500 ' + Math.round(countSize * 0.78) + 'px ' + family
          ctx.fillStyle = 'rgba(255,255,255,0.52)'
          ctx.textAlign = 'center'
          ctx.fillText(item.label, 0, countSize * 1.25)
        }
        ctx.restore()
      }
    }
    ctx.restore()
    function drawIcon(c, idx, x, y2, rad, color) {
      c.save()
      c.translate(x, y2)
      c.fillStyle = hexA(color, 0.22)
      c.beginPath()
      c.arc(0, 0, rad * 1.35, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = color
      c.strokeStyle = color
      c.lineWidth = Math.max(1.5, rad * 0.18)
      if (idx % 3 === 0) {
        const s = rad * 0.72
        c.beginPath()
        c.moveTo(0, s * 0.85)
        c.bezierCurveTo(-s * 1.35, -s * 0.05, -s * 0.62, -s * 1.18, 0, -s * 0.4)
        c.bezierCurveTo(s * 0.62, -s * 1.18, s * 1.35, -s * 0.05, 0, s * 0.85)
        c.fill()
      } else if (idx % 3 === 1) {
        const s = rad * 0.72
        c.beginPath()
        c.roundRect(-s, -s * 0.82, s * 2, s * 1.45, s * 0.45)
        c.fill()
        c.beginPath()
        c.moveTo(-s * 0.45, s * 0.55)
        c.lineTo(-s * 0.55, s * 1.12)
        c.lineTo(s * 0.12, s * 0.62)
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(0,0,0,0.35)'
        c.beginPath()
        c.arc(-s * 0.42, 0, s * 0.13, 0, Math.PI * 2)
        c.arc(0, 0, s * 0.13, 0, Math.PI * 2)
        c.arc(s * 0.42, 0, s * 0.13, 0, Math.PI * 2)
        c.fill()
      } else {
        const s = rad * 0.74
        c.beginPath()
        c.moveTo(-s * 0.75, -s * 0.75)
        c.lineTo(s * 0.85, 0)
        c.lineTo(-s * 0.75, s * 0.75)
        c.lineTo(-s * 0.28, 0)
        c.closePath()
        c.fill()
      }
      c.restore()
    }
    function hexA(hex, alpha) {
      const s = String(hex || '#fe2c55').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(254,44,85,' + alpha + ')'
      const rr = (n >> 16) & 255
      const gg = (n >> 8) & 255
      const bb = n & 255
      return 'rgba(' + rr + ',' + gg + ',' + bb + ',' + alpha + ')'
    }
  },
  dispose() {},
})
`,Uc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"avatar",label:"\u5934\u50CF\uFF08\u53EF\u9009\uFF09",type:"asset",default:""},{key:"name",label:"\u6635\u79F0",type:"string",default:"@\u5C0F\u84DD\u540C\u5B66"},{key:"text",label:"\u8BC4\u8BBA\u5185\u5BB9",type:"multiline",default:"\u8FD9\u671F\u771F\u7684\u8BB2\u900F\u4E86\uFF0C\u5DF2\u6536\u85CF\uFF01"},{key:"meta",label:"\u65F6\u95F4 / \u6765\u6E90",type:"string",default:"2\u5C0F\u65F6\u524D \xB7 \u56DE\u590D"},{key:"likes",label:"\u70B9\u8D5E\u6570",type:"string",default:"1.2w"},{key:"reply",label:"\u4F5C\u8005\u56DE\u590D\uFF08\u53EF\u9009\uFF09",type:"multiline",default:"\u8C22\u8C22\u652F\u6301\uFF5E\u4E0B\u671F\u89C1"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"style",label:"\u4E3B\u9898",type:"enum",options:["dark","light"],default:"dark"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1},{key:"showLikes",label:"\u663E\u793A\u70B9\u8D5E",type:"boolean",default:!0},{key:"showReply",label:"\u663E\u793A\u4F5C\u8005\u56DE\u590D",type:"boolean",default:!0}]},Kc=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.avatar = null
    if (params.avatar && typeof host.loadImage === 'function') {
      try { this.avatar = await host.loadImage(String(params.avatar)) } catch (_) { this.avatar = null }
    }
  },
  dispose() {
    if (this.avatar && typeof this.avatar.close === 'function') this.avatar.close()
    this.avatar = null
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const light = String(p.style ?? 'dark') === 'light'
    const duration = Math.max(0.2, Number(p.duration ?? 1))
    const cardW = Math.min(W * 0.88, H * 1.12)
    const pad = cardW * 0.045
    const name = String(p.name ?? '')
    const text = String(p.text ?? '')
    const meta = String(p.meta ?? '')
    const likes = String(p.likes ?? '')
    const reply = p.showReply === false ? '' : String(p.reply ?? '').trim()
    const showLikes = p.showLikes !== false
    const avatarSize = Math.max(34, Math.min(cardW * 0.115, S * 0.1))
    const textSize = Math.max(14, Math.round(Math.min(cardW * 0.052, S * 0.034)))
    const nameSize = Math.max(13, Math.round(textSize * 0.95))
    const metaSize = Math.max(10, Math.round(textSize * 0.76))
    const lineH = Math.round(textSize * 1.46)
    const textX = pad + avatarSize + pad * 0.7
    const innerW = cardW - pad * 2
    const textW = cardW - textX - pad
    ctx.font = '500 ' + textSize + 'px ' + family
    const textLines = wrapLines(ctx, text, textW, 5)
    const replySize = Math.max(12, Math.round(textSize * 0.88))
    const replyLineH = Math.round(replySize * 1.42)
    const replyPad = replySize * 0.85
    let replyLines = []
    if (reply) {
      ctx.font = '500 ' + replySize + 'px ' + family
      replyLines = wrapLines(ctx, reply, innerW - replyPad * 2 - replySize * 0.8, 3)
    }
    const headerH = avatarSize
    const textH = textLines.length * lineH
    const likeH = showLikes && likes ? Math.round(metaSize * 2.4) : 0
    const replyH = replyLines.length > 0 ? replyPad * 2 + replyLines.length * replyLineH + metaSize * 1.25 : 0
    const gap1 = S * 0.016
    const gap2 = S * 0.018
    const cardH = pad + headerH + gap1 + textH + gap2 + likeH + (replyLines.length > 0 ? gap2 + replyH : 0) + pad
    const cardX = (W - cardW) / 2
    const cardY = (H - cardH) / 2
    const enter = easeOut(clamp(time / duration))
    const alpha = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(0, (1 - enter) * S * 0.055)
    ctx.shadowColor = light ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S * 0.04
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = light ? 'rgba(255,255,255,0.96)' : 'rgba(17,24,39,0.93)'
    ctx.beginPath()
    ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.035)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.lineWidth = Math.max(1, S * 0.0016)
    ctx.strokeStyle = light ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.12)'
    ctx.stroke()
    const ax = cardX + pad
    const ay = cardY + pad
    ctx.save()
    ctx.beginPath()
    ctx.arc(ax + avatarSize / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2)
    ctx.clip()
    const grad = ctx.createLinearGradient(ax, ay, ax + avatarSize, ay + avatarSize)
    grad.addColorStop(0, accent)
    grad.addColorStop(1, 'rgba(15,23,42,0.8)')
    ctx.fillStyle = grad
    ctx.fillRect(ax, ay, avatarSize, avatarSize)
    if (this.avatar) {
      const fit = Math.max(avatarSize / this.avatar.width, avatarSize / this.avatar.height)
      const dw = this.avatar.width * fit
      const dh = this.avatar.height * fit
      ctx.drawImage(this.avatar, ax + (avatarSize - dw) / 2, ay + (avatarSize - dh) / 2, dw, dh)
    } else {
      const initial = (name.replace('@', '') || 'U').trim().charAt(0) || 'U'
      ctx.font = '800 ' + Math.round(avatarSize * 0.46) + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initial, ax + avatarSize / 2, ay + avatarSize / 2 + avatarSize * 0.02)
    }
    ctx.restore()
    const nx = ax + avatarSize + pad * 0.65
    ctx.font = '700 ' + nameSize + 'px ' + family
    ctx.fillStyle = light ? '#0f172a' : '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, nx, ay + avatarSize * 0.33)
    ctx.font = '500 ' + metaSize + 'px ' + family
    ctx.fillStyle = light ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.55)'
    ctx.fillText(meta, nx, ay + avatarSize * 0.72)
    if (showLikes && likes) {
      const lx = cardX + cardW - pad
      const ly = ay + avatarSize * 0.36
      ctx.font = '600 ' + Math.round(metaSize * 1.05) + 'px ' + family
      ctx.textAlign = 'right'
      ctx.fillStyle = light ? 'rgba(15,23,42,0.62)' : 'rgba(255,255,255,0.72)'
      ctx.fillText(likes, lx, ly)
      const likesW = ctx.measureText(likes).width
      const hx = lx - likesW - metaSize * 0.72
      const beat = 1 + 0.14 * Math.sin(Math.PI * clamp((time - 0.75) / 0.4))
      ctx.save()
      ctx.translate(hx, ly)
      ctx.scale(beat, beat)
      ctx.fillStyle = accent
      const hs = metaSize * 0.62
      ctx.beginPath()
      ctx.moveTo(0, hs * 0.9)
      ctx.bezierCurveTo(-hs * 1.45, -hs * 0.05, -hs * 0.68, -hs * 1.2, 0, -hs * 0.42)
      ctx.bezierCurveTo(hs * 0.68, -hs * 1.2, hs * 1.45, -hs * 0.05, 0, hs * 0.9)
      ctx.fill()
      ctx.restore()
    }
    let y = ay + headerH + gap1
    ctx.font = '500 ' + textSize + 'px ' + family
    ctx.fillStyle = light ? '#0f172a' : '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    const textAlpha = easeOut(clamp((time - 0.12) / 0.45))
    ctx.globalAlpha = alpha * textAlpha
    for (let i = 0; i < textLines.length; i++) {
      ctx.fillText(textLines[i], ax + textX, y + lineH * i + lineH * 0.5)
    }
    y += textH
    ctx.globalAlpha = alpha
    if (showLikes && likes) {
      y += gap2
      const rowY = y + likeH * 0.5
      ctx.font = '500 ' + Math.round(metaSize * 0.95) + 'px ' + family
      ctx.fillStyle = light ? 'rgba(15,23,42,0.45)' : 'rgba(255,255,255,0.45)'
      ctx.textAlign = 'left'
      ctx.fillText('\u2661  ' + likes + ' \u4EBA\u8D5E\u8FC7', ax, rowY)
      ctx.fillStyle = light ? 'rgba(15,23,42,0.35)' : 'rgba(255,255,255,0.35)'
      ctx.textAlign = 'right'
      ctx.fillText('\u56DE\u590D', ax + innerW, rowY)
      ctx.textAlign = 'left'
      y += likeH
    }
    if (replyLines.length > 0) {
      y += gap2
      const rx = ax
      const rw = innerW
      const rh = replyH
      ctx.fillStyle = hexA(accent, light ? 0.1 : 0.14)
      ctx.beginPath()
      ctx.roundRect(rx, y, rw, rh, S * 0.02)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(rx, y + replyPad * 0.6, Math.max(3, S * 0.0035), rh - replyPad * 1.2, S * 0.002)
      ctx.fill()
      ctx.font = '700 ' + Math.round(metaSize * 0.98) + 'px ' + family
      ctx.fillStyle = accent
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText('\u4F5C\u8005\u56DE\u590D', rx + replyPad, y + replyPad * 0.7)
      const rAlpha = easeOut(clamp((time - 0.45) / 0.45))
      ctx.save()
      ctx.globalAlpha = alpha * rAlpha
      ctx.font = '500 ' + replySize + 'px ' + family
      ctx.fillStyle = light ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.88)'
      const ry = y + replyPad * 1.35 + metaSize * 0.9
      for (let i = 0; i < replyLines.length; i++) {
        ctx.fillText(replyLines[i], rx + replyPad + replySize * 0.25, ry + i * replyLineH + replyLineH * 0.3)
      }
      ctx.restore()
    }
    ctx.restore()
    function wrapLines(c, raw, maxW, maxLines) {
      const out = []
      const paragraphs = String(raw ?? '').split(String.fromCharCode(10))
      for (let pi = 0; pi < paragraphs.length; pi++) {
        const para = paragraphs[pi].trim()
        if (!para) continue
        let line = ''
        for (let i = 0; i < para.length; i++) {
          const ch = para[i]
          const test = line + ch
          if (c.measureText(test).width > maxW && line) {
            out.push(line)
            line = ch
            if (out.length >= maxLines) break
          } else {
            line = test
          }
        }
        if (out.length >= maxLines) break
        if (line) out.push(line)
        if (out.length >= maxLines) break
      }
      if (out.length === maxLines) {
        const joined = out.join('')
        const totalLen = stripWs(String(raw ?? '')).length
        if (stripWs(joined).length < totalLen) {
          let last = out[out.length - 1]
          while (last.length > 1 && c.measureText(last + '\u2026').width > maxW) last = last.slice(0, -1)
          out[out.length - 1] = last + '\u2026'
        }
      }
      return out
    }
    function stripWs(str) {
      let o = ''
      for (let i = 0; i < str.length; i++) {
        if (str.charCodeAt(i) > 32) o += str.charAt(i)
      }
      return o
    }
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`,Vc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"background",label:"\u80CC\u666F\u56FE\uFF08\u53EF\u9009\uFF09",type:"asset",default:""},{key:"chapter",label:"\u7AE0\u8282\u6807\u7B7E",type:"string",default:"\u7B2C 01 \u7AE0"},{key:"title",label:"\u7AE0\u8282\u6807\u9898",type:"string",default:"\u4ECE\u96F6\u5F00\u59CB"},{key:"subtitle",label:"\u526F\u6807\u9898",type:"string",default:"\u5148\u770B\u6E05\u95EE\u9898\uFF0C\u518D\u52A8\u624B\u89E3\u51B3"},{key:"points",label:"\u56DE\u987E / \u8981\u70B9\uFF08\u6BCF\u884C\u4E00\u6761\uFF0C\u53EF\u9009\uFF09",type:"multiline",default:`\u4E0A\u4E00\u671F\uFF1A\u4E3A\u4EC0\u4E48\u603B\u662F\u4E09\u5206\u949F\u70ED\u5EA6
\u672C\u671F\u770B\u70B9\uFF1A\u628A\u76EE\u6807\u62C6\u5230\u6BCF\u5929\u80FD\u5B8C\u6210`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"align",label:"\u5BF9\u9F50",type:"enum",options:["left","center"],default:"left"},{key:"dim",label:"\u80CC\u666F\u538B\u6697",type:"number",min:0,max:.85,step:.05,default:.5},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1.2}]},qc=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.bg = null
    if (params.background && typeof host.loadImage === 'function') {
      try { this.bg = await host.loadImage(String(params.background)) } catch (_) { this.bg = null }
    }
    const points = []
    const lines = String(params.points ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      points.push(trimmed)
      if (points.length >= 4) break
    }
    this.points = points
  },
  dispose() {
    if (this.bg && typeof this.bg.close === 'function') this.bg.close()
    this.bg = null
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const center = String(p.align ?? 'left') === 'center'
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const dim = Math.max(0, Math.min(0.85, Number(p.dim ?? 0.5)))
    const chapter = String(p.chapter ?? '')
    const title = String(p.title ?? '')
    const subtitle = String(p.subtitle ?? '')
    const points = this.points ?? []
    const enter = easeOut(clamp(time / duration))
    if (this.bg) {
      const zoom = 1.06 - 0.06 * easeOut(clamp(time / 6))
      const fit = Math.max(W / this.bg.width, H / this.bg.height) * zoom
      const dw = this.bg.width * fit
      const dh = this.bg.height * fit
      ctx.save()
      ctx.drawImage(this.bg, (W - dw) / 2, (H - dh) / 2, dw, dh)
      ctx.fillStyle = 'rgba(3,7,18,' + dim + ')'
      ctx.fillRect(0, 0, W, H)
      const shade = ctx.createLinearGradient(0, 0, W, H)
      shade.addColorStop(0, 'rgba(3,7,18,0.55)')
      shade.addColorStop(0.55, 'rgba(3,7,18,0.12)')
      shade.addColorStop(1, 'rgba(3,7,18,0.65)')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
    const margin = W * 0.09
    const maxW = W - margin * 2
    const eyebrowSize = Math.max(14, Math.round(S * 0.03))
    const subSize = Math.max(13, Math.round(S * 0.036))
    const pointSize = Math.max(12, Math.round(S * 0.031))
    let titleSize = Math.max(28, Math.round(S * 0.12))
    ctx.font = '900 ' + titleSize + 'px ' + family
    const titleLines = []
    const rawTitleLines = title.split(String.fromCharCode(10))
    for (const raw of rawTitleLines) {
      const t = raw.trim()
      if (t) titleLines.push(t)
    }
    if (titleLines.length === 0) titleLines.push('')
    while (titleSize > 18) {
      ctx.font = '900 ' + titleSize + 'px ' + family
      let widest = 0
      for (const line of titleLines) widest = Math.max(widest, ctx.measureText(line).width)
      if (widest <= maxW) break
      titleSize = Math.round(titleSize * 0.94)
    }
    const titleLineH = Math.round(titleSize * 1.16)
    const eyebrowH = eyebrowSize * 1.3
    const subH = subtitle ? subSize * 1.6 : 0
    const barH = Math.max(4, S * 0.006)
    const pointsH = points.length > 0 ? S * 0.035 + points.length * pointSize * 2.1 : 0
    const totalH = barH + S * 0.025 + eyebrowH + S * 0.012 + titleLineH * titleLines.length + S * 0.02 + subH + pointsH
    let y = (H - totalH) / 2
    const anchorX = center ? W / 2 : margin
    ctx.textAlign = center ? 'center' : 'left'
    ctx.textBaseline = 'middle'
    ctx.save()
    ctx.globalAlpha = easeOut(clamp(time / 0.35))
    const barW = (S * 0.1) * easeOut(clamp(time / 0.45))
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(center ? anchorX - barW / 2 : anchorX, y, barW, barH, barH / 2)
    ctx.fill()
    y += barH + S * 0.025
    ctx.font = '700 ' + eyebrowSize + 'px ' + family
    ctx.fillStyle = accent
    ctx.fillText(chapter, anchorX, y + eyebrowH * 0.45)
    y += eyebrowH + S * 0.012
    ctx.save()
    ctx.globalAlpha = easeOut(clamp((time - 0.1) / 0.5))
    ctx.font = '900 ' + titleSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S * 0.03
    ctx.shadowOffsetY = S * 0.01
    for (let i = 0; i < titleLines.length; i++) {
      const lp = easeOut(clamp((time - 0.08 - i * 0.08) / 0.5))
      ctx.save()
      ctx.globalAlpha = ctx.globalAlpha * lp
      ctx.fillText(titleLines[i], anchorX, y + titleLineH * i + titleLineH * 0.5 + (1 - lp) * S * 0.025)
      ctx.restore()
    }
    ctx.restore()
    y += titleLineH * titleLines.length + S * 0.02
    if (subtitle) {
      const sp = easeOut(clamp((time - 0.35) / 0.45))
      ctx.save()
      ctx.globalAlpha = sp
      ctx.font = '500 ' + subSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = S * 0.02
      ctx.fillText(subtitle, anchorX, y + subH * 0.4)
      ctx.restore()
      y += subH
    }
    if (points.length > 0) {
      y += S * 0.035
      const dotR = Math.max(3, pointSize * 0.24)
      const rowH = pointSize * 2.1
      for (let i = 0; i < points.length; i++) {
        const pp = easeOut(clamp((time - 0.5 - i * 0.12) / 0.45))
        if (pp <= 0) continue
        ctx.save()
        ctx.globalAlpha = pp
        const baseY = y + i * rowH + (1 - pp) * S * 0.015
        let tx = anchorX
        if (center) {
          ctx.font = '500 ' + pointSize + 'px ' + family
          const tw = ctx.measureText(points[i]).width
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.arc(anchorX - tw / 2 - dotR * 2.2, baseY, dotR, 0, Math.PI * 2)
          ctx.fill()
          tx = anchorX
        } else {
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.arc(anchorX + dotR * 1.2, baseY, dotR, 0, Math.PI * 2)
          ctx.fill()
          tx = anchorX + dotR * 1.2 + pointSize * 1.1
        }
        ctx.font = '500 ' + pointSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.86)'
        ctx.shadowColor = 'rgba(0,0,0,0.35)'
        ctx.shadowBlur = S * 0.015
        ctx.fillText(points[i], tx, baseY)
        ctx.restore()
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`,Jc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"\u6838\u5FC3\u53C2\u6570"},{key:"columns",label:"\u8868\u5934\uFF08\u5217\u7528 | \u5206\u9694\uFF09",type:"string",default:"\u9879\u76EE|\u6807\u51C6\u7248|Pro"},{key:"rows",label:"\u6570\u636E\uFF08\u6BCF\u884C \u9879\u76EE|\u503C1|\u503C2...\uFF09",type:"multiline",default:`\u5C4F\u5E55|6.1 \u82F1\u5BF8|6.7 \u82F1\u5BF8
\u82AF\u7247|A18|A18 Pro
\u7EED\u822A|22 \u5C0F\u65F6|29 \u5C0F\u65F6
\u8D77\u552E\u4EF7|\xA55999|\xA57999`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"highlightColumn",label:"\u9AD8\u4EAE\u5217\uFF080 \u4E0D\u9AD8\u4EAE\uFF0C\u5217\u53F7\u4ECE 1 \u8D77\uFF09",type:"number",min:0,max:4,step:1,default:3},{key:"zebra",label:"\u6591\u9A6C\u7EB9",type:"boolean",default:!0},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:6,step:.1,default:1.6}]},Zc=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const columns = []
    const heads = String(params.columns ?? '').split('|')
    for (const raw of heads) {
      const t = raw.trim()
      if (t) columns.push(t)
    }
    const rows = []
    const lines = String(params.rows ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const cells = trimmed.split('|')
      for (let i = 0; i < cells.length; i++) cells[i] = cells[i].trim()
      rows.push(cells)
      if (rows.length >= 8) break
    }
    if (columns.length === 0 && rows.length > 0) {
      for (let i = 0; i < rows[0].length; i++) columns.push(i === 0 ? '\u9879\u76EE' : '')
    }
    let nCols = columns.length
    for (const r of rows) nCols = Math.max(nCols, r.length)
    while (columns.length < nCols) columns.push('')
    this.columns = columns
    this.rows = rows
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.2, Number(p.duration ?? 1.6))
    const columns = this.columns || []
    const rows = this.rows || []
    if (columns.length === 0) return
    const nCols = columns.length
    const nRows = rows.length
    const title = String(p.title ?? '').trim()
    const highlight = Math.max(0, Math.min(nCols, Math.round(Number(p.highlightColumn ?? 0))))
    const zebra = p.zebra !== false
    const tableW = Math.min(W * 0.86, H * 1.42)
    const tableX = (W - tableW) / 2
    const titleSize = Math.max(18, Math.round(Math.min(S * 0.06, tableW * 0.075)))
    const padX = tableW * 0.045
    const colW = new Array(nCols)
    const firstW = nCols <= 2 ? tableW * 0.42 : tableW * 0.34
    colW[0] = firstW
    if (nCols > 1) {
      const rest = (tableW - firstW) / (nCols - 1)
      for (let c = 1; c < nCols; c++) colW[c] = rest
    }
    let rowH = S * 0.075
    const available = H * 0.8 - (title ? titleSize * 2 : 0)
    rowH = Math.max(22, Math.min(rowH, available / (nRows + 1.1)))
    const headerH = rowH * 0.92
    const tableH = headerH + nRows * rowH
    const blockH = (title ? titleSize * 2 : 0) + tableH
    let y0 = (H - blockH) / 2
    ctx.save()
    ctx.globalAlpha = easeOut(clamp(time / 0.35))
    if (title) {
      ctx.font = '800 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = S * 0.02
      ctx.fillText(title, tableX, y0 + titleSize * 0.55)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      const under = easeOut(clamp(time / 0.55))
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(tableX, y0 + titleSize * 1.15, titleSize * 1.9 * under, Math.max(3, titleSize * 0.12), titleSize * 0.06)
      ctx.fill()
      y0 += titleSize * 2
    }
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S * 0.045
    ctx.shadowOffsetY = S * 0.015
    ctx.fillStyle = 'rgba(12,17,30,0.9)'
    ctx.beginPath()
    ctx.roundRect(tableX, y0, tableW, tableH, S * 0.03)
    ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(tableX, y0, tableW, tableH, S * 0.03)
    ctx.clip()
    if (highlight > 0) {
      let hx = tableX
      for (let c = 0; c < highlight - 1; c++) hx += colW[c]
      ctx.fillStyle = hexA(accent, 0.11)
      ctx.fillRect(hx, y0, colW[highlight - 1], tableH)
    }
    const headerAlpha = easeOut(clamp((time - 0.1) / 0.4))
    ctx.globalAlpha = headerAlpha
    ctx.fillStyle = 'rgba(255,255,255,0.055)'
    ctx.fillRect(tableX, y0, tableW, headerH)
    for (let c = 0; c < nCols; c++) {
      const cw = colW[c]
      let cx = tableX
      for (let k = 0; k < c; k++) cx += colW[k]
      const isHi = highlight > 0 && c === highlight - 1
      const center = c > 0
      let fs = Math.max(11, Math.round(Math.min(S * 0.029, headerH * 0.42)))
      ctx.font = (isHi ? '800 ' : '700 ') + fs + 'px ' + family
      const maxW0 = cw - padX * 1.4
      while (fs > 9 && ctx.measureText(columns[c]).width > maxW0) {
        fs -= 1
        ctx.font = (isHi ? '800 ' : '700 ') + fs + 'px ' + family
      }
      ctx.fillStyle = isHi ? accent : 'rgba(255,255,255,0.82)'
      ctx.textAlign = center ? 'center' : 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(columns[c], center ? cx + cw / 2 : cx + padX, y0 + headerH / 2)
    }
    if (highlight > 0) {
      let hx = tableX
      for (let c = 0; c < highlight - 1; c++) hx += colW[c]
      ctx.fillStyle = accent
      ctx.fillRect(hx, y0 + headerH - Math.max(2, S * 0.004), colW[highlight - 1], Math.max(2, S * 0.004))
    }
    ctx.globalAlpha = 1
    const baseCell = Math.max(11, Math.round(Math.min(S * 0.032, rowH * 0.4)))
    for (let r = 0; r < nRows; r++) {
      const delay = 0.25 + r * 0.09
      const prog = easeOut(clamp((time - delay) / 0.45))
      if (prog <= 0) continue
      const ry = y0 + headerH + r * rowH
      ctx.save()
      ctx.globalAlpha = prog
      ctx.translate((1 - prog) * S * 0.025, 0)
      if (zebra && r % 2 === 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.035)'
        ctx.fillRect(tableX, ry, tableW, rowH)
      }
      if (r > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)'
        ctx.fillRect(tableX + padX * 0.6, ry, tableW - padX * 1.2, Math.max(1, S * 0.0012))
      }
      for (let c = 0; c < nCols; c++) {
        const cw = colW[c]
        let cx = tableX
        for (let k = 0; k < c; k++) cx += colW[k]
        const raw = rows[r][c] ?? ''
        const isHi = highlight > 0 && c === highlight - 1
        const center = c > 0
        let fs = baseCell
        ctx.font = (isHi ? '800 ' : c === 0 ? '600 ' : '500 ') + fs + 'px ' + family
        const maxW = cw - padX * 1.5
        while (fs > 9 && ctx.measureText(raw).width > maxW) {
          fs -= 1
          ctx.font = (isHi ? '800 ' : c === 0 ? '600 ' : '500 ') + fs + 'px ' + family
        }
        ctx.fillStyle = isHi ? accent : c === 0 ? 'rgba(255,255,255,0.78)' : '#ffffff'
        ctx.textAlign = center ? 'center' : 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(raw, center ? cx + cw / 2 : cx + padX, ry + rowH / 2)
      }
      ctx.restore()
    }
    ctx.restore()
    ctx.restore()
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`,Qc={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"2026 \u5E74\u5EA6\u6210\u7EE9\u5355"},{key:"metrics",label:"\u6307\u6807\uFF08\u6BCF\u884C \u6807\u7B7E|\u6570\u503C|\u5355\u4F4D|\u53D8\u5316\uFF09",type:"multiline",default:`\u7528\u6237\u589E\u957F|120|\u4E07|+38%
\u5185\u5BB9\u64AD\u653E|8.6|\u4EBF|+52%
\u521B\u4F5C\u8005|3.2|\u4E07|+24%
\u6EE1\u610F\u5EA6|98.6|%|+1.2%`},{key:"background",label:"\u80CC\u666F\u56FE\uFF08\u53EF\u9009\uFF09",type:"asset",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"columns",label:"\u6BCF\u884C\u5217\u6570",type:"number",min:1,max:4,step:1,default:2},{key:"duration",label:"\u6570\u5B57\u6EDA\u52A8\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:6,step:.1,default:2.2},{key:"showTrend",label:"\u663E\u793A\u53D8\u5316",type:"boolean",default:!0},{key:"showBackdrop",label:"\u663E\u793A\u6DF1\u8272\u80CC\u666F",type:"boolean",default:!0}]},tl=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.bg = null
    if (params.background && typeof host.loadImage === 'function') {
      try { this.bg = await host.loadImage(String(params.background)) } catch (_) { this.bg = null }
    }
    const metrics = []
    const lines = String(params.metrics ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      const label = (parts[0] ?? '').trim()
      const valueRaw = (parts[1] ?? '').trim()
      const unit = (parts[2] ?? '').trim()
      const delta = (parts[3] ?? '').trim()
      let num = NaN
      let decimals = 0
      const cleaned = valueRaw.replace(/,/g, '')
      if (cleaned !== '' && isFinite(Number(cleaned))) {
        num = Number(cleaned)
        const dot = cleaned.indexOf('.')
        if (dot >= 0) decimals = Math.min(2, cleaned.length - dot - 1)
      }
      metrics.push({ label: label, valueRaw: valueRaw, num: num, decimals: decimals, unit: unit, delta: delta })
      if (metrics.length >= 12) break
    }
    this.metrics = metrics
  },
  dispose() {
    if (this.bg && typeof this.bg.close === 'function') this.bg.close()
    this.bg = null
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.2, Number(p.duration ?? 2.2))
    const cols = Math.max(1, Math.min(4, Math.round(Number(p.columns ?? 2))))
    const showTrend = p.showTrend !== false
    const metrics = this.metrics || []
    const title = String(p.title ?? '').trim()
    const aIn = easeOut(clamp(time / 0.4))
    ctx.save()
    ctx.globalAlpha = aIn
    if (this.bg) {
      const fit = Math.max(W / this.bg.width, H / this.bg.height)
      const dw = this.bg.width * fit
      const dh = this.bg.height * fit
      ctx.drawImage(this.bg, (W - dw) / 2, (H - dh) / 2, dw, dh)
      ctx.fillStyle = 'rgba(4,8,18,0.62)'
      ctx.fillRect(0, 0, W, H)
    } else if (p.showBackdrop !== false) {
      const bg = ctx.createLinearGradient(0, 0, W, H)
      bg.addColorStop(0, 'rgba(7,12,24,0.94)')
      bg.addColorStop(0.55, 'rgba(10,17,34,0.92)')
      bg.addColorStop(1, 'rgba(5,9,20,0.96)')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, W, H)
      const glow = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, S * 0.9)
      glow.addColorStop(0, hexA(accent, 0.18))
      glow.addColorStop(1, hexA(accent, 0))
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(255,255,255,0.035)'
      ctx.lineWidth = 1
      const step = S * 0.12
      for (let gx = -H; gx < W + H; gx += step) {
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx + H, H)
        ctx.stroke()
      }
    }
    const marginX = W * 0.08
    const top = H * 0.08
    const titleSize = Math.max(20, Math.round(Math.min(S * 0.058, W * 0.065)))
    let cursorY = top
    if (title) {
      let ts = titleSize
      ctx.font = '800 ' + ts + 'px ' + family
      while (ts > 14 && ctx.measureText(title).width > W - marginX * 2) {
        ts -= 2
        ctx.font = '800 ' + ts + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, marginX, cursorY + ts * 0.6)
      const lineW = S * 0.09 * easeOut(clamp(time / 0.55))
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(marginX, cursorY + ts * 1.28, lineW, Math.max(3, S * 0.006), S * 0.003)
      ctx.fill()
      cursorY += ts * 1.85
    }
    const gridTop = cursorY + S * 0.02
    const gridBottom = H * 0.91
    const gridH = Math.max(60, gridBottom - gridTop)
    const gridW = W - marginX * 2
    const n = metrics.length
    if (n > 0) {
      const rowsCount = Math.ceil(n / cols)
      const gap = Math.max(8, S * 0.022)
      const cardW = (gridW - gap * (cols - 1)) / cols
      const cardH = (gridH - gap * (rowsCount - 1)) / rowsCount
      const radius = Math.min(cardW, cardH) * 0.1
      for (let i = 0; i < n; i++) {
        const m = metrics[i]
        const col = i % cols
        const row = Math.floor(i / cols)
        const cx = marginX + col * (cardW + gap)
        const cy = gridTop + row * (cardH + gap)
        const delay = 0.15 + i * 0.09
        const cardIn = easeOut(clamp((time - delay) / 0.45))
        if (cardIn <= 0) continue
        const countProg = easeOut(clamp((time - delay - 0.1) / duration))
        ctx.save()
        ctx.globalAlpha = aIn * cardIn
        ctx.translate(0, (1 - cardIn) * S * 0.035)
        const cardBg = ctx.createLinearGradient(cx, cy, cx, cy + cardH)
        cardBg.addColorStop(0, 'rgba(255,255,255,0.095)')
        cardBg.addColorStop(1, 'rgba(255,255,255,0.045)')
        ctx.fillStyle = cardBg
        ctx.beginPath()
        ctx.roundRect(cx, cy, cardW, cardH, radius)
        ctx.fill()
        ctx.lineWidth = Math.max(1, S * 0.0016)
        ctx.strokeStyle = 'rgba(255,255,255,0.13)'
        ctx.stroke()
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.roundRect(cx + radius * 0.55, cy + radius * 0.55, radius * 0.95, Math.max(3, radius * 0.18), radius * 0.09)
        ctx.fill()
        const pad = Math.max(8, Math.min(cardW, cardH) * 0.11)
        const labelSize = Math.max(11, Math.round(Math.min(cardW * 0.095, cardH * 0.14)))
        ctx.font = '600 ' + labelSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.68)'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        let labelText = m.label
        while (labelSize > 9 && ctx.measureText(labelText).width > cardW - pad * 2) {
          labelText = labelText.slice(0, -2)
          if (!labelText) break
        }
        if (labelText && labelText !== m.label) labelText += '\u2026'
        ctx.fillText(labelText, cx + pad, cy + pad + labelSize * 0.75)
        if (showTrend && m.delta) {
          const chipSize = Math.max(9, Math.round(labelSize * 0.78))
          ctx.font = '700 ' + chipSize + 'px ' + family
          const deltaW = ctx.measureText(m.delta).width + chipSize * 2.5
          const chipH = chipSize * 1.75
          const chipX = cx + cardW - pad - deltaW
          const chipY = cy + pad + labelSize * 0.75 - chipH / 2
          const neg = m.delta.trim().charAt(0) === '-'
          const neutral = !neg && m.delta.trim().charAt(0) !== '+'
          const dc = neg ? '#f87171' : neutral ? 'rgba(255,255,255,0.75)' : '#34d399'
          ctx.fillStyle = hexA(neg ? '#f87171' : neutral ? '#ffffff' : '#34d399', 0.14)
          ctx.beginPath()
          ctx.roundRect(chipX, chipY, deltaW, chipH, chipH / 2)
          ctx.fill()
          ctx.fillStyle = dc
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const arrow = neg ? '\u25BC ' : neutral ? '' : '\u25B2 '
          ctx.fillText(arrow + m.delta, chipX + deltaW / 2, chipY + chipH / 2 + chipSize * 0.04)
        }
        const pct = easeOut(clamp((time - delay - 0.1) / duration))
        let displayValue = m.valueRaw
        if (isFinite(m.num)) {
          const cur = m.num * pct
          displayValue = cur.toFixed(m.decimals)
        }
        const unitSize = Math.max(11, Math.round(Math.min(cardW * 0.11, cardH * 0.17)))
        let numSize = Math.max(22, Math.round(Math.min(cardW * 0.3, cardH * 0.36)))
        ctx.font = '800 ' + numSize + 'px ' + family
        const unitText = m.unit || ''
        ctx.font = '700 ' + unitSize + 'px ' + family
        const unitW = unitText ? ctx.measureText(unitText).width + unitSize * 0.2 : 0
        const maxNumW = cardW - pad * 2 - unitW
        ctx.font = '800 ' + numSize + 'px ' + family
        while (numSize > 16 && ctx.measureText(displayValue).width > maxNumW) {
          numSize -= 2
          ctx.font = '800 ' + numSize + 'px ' + family
        }
        const numBaseline = cy + cardH - pad - numSize * 0.42
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(displayValue, cx + pad, numBaseline)
        if (unitText) {
          const numW = ctx.measureText(displayValue).width
          ctx.font = '700 ' + unitSize + 'px ' + family
          ctx.fillStyle = hexA(accent, 0.95)
          ctx.fillText(unitText, cx + pad + numW + unitSize * 0.2, numBaseline)
        }
        const barW = (cardW - pad * 2) * pct
        ctx.fillStyle = hexA(accent, 0.5)
        ctx.beginPath()
        ctx.roundRect(cx + pad, cy + cardH - pad * 0.46, Math.max(2, barW), Math.max(2, S * 0.0035), S * 0.002)
        ctx.fill()
        ctx.restore()
      }
    }
    ctx.restore()
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`,el={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898\uFF08\u53EF\u9009\uFF09",type:"string",default:"\u600E\u4E48\u9009\uFF1F"},{key:"leftImage",label:"\u5DE6\u4FA7\u56FE\u7247",type:"asset",default:""},{key:"rightImage",label:"\u53F3\u4FA7\u56FE\u7247",type:"asset",default:""},{key:"leftName",label:"\u5DE6\u4FA7\u540D\u79F0",type:"string",default:"\u65B9\u6848 A"},{key:"rightName",label:"\u53F3\u4FA7\u540D\u79F0",type:"string",default:"\u65B9\u6848 B"},{key:"features",label:"\u5BF9\u6BD4\u9879\uFF08\u6BCF\u884C \u9879\u76EE|\u5DE6\u503C|\u53F3\u503C\uFF09",type:"multiline",default:`\u4EF7\u683C|\xA5399|\xA5299
\u7EED\u822A|30 \u5929|14 \u5929
\u91CD\u91CF|180g|220g
\u552E\u540E|1 \u5E74|2 \u5E74`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"winner",label:"\u80DC\u51FA\u65B9",type:"enum",options:["none","left","right"],default:"right"},{key:"showVS",label:"\u663E\u793A VS \u5FBD\u7AE0",type:"boolean",default:!0},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:5,step:.1,default:1.5}]},nl=`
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
    this.leftImg = await load(params.leftImage)
    this.rightImg = await load(params.rightImage)
    const rows = []
    const lines = String(params.features ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      rows.push({ label: (parts[0] ?? '').trim(), left: (parts[1] ?? '').trim(), right: (parts[2] ?? '').trim() })
      if (rows.length >= 7) break
    }
    this.rows = rows
  },
  dispose() {
    if (this.leftImg && typeof this.leftImg.close === 'function') this.leftImg.close()
    if (this.rightImg && typeof this.rightImg.close === 'function') this.rightImg.close()
    this.leftImg = null
    this.rightImg = null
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.2, Number(p.duration ?? 1.5))
    const winner = String(p.winner ?? 'right')
    const title = String(p.title ?? '').trim()
    const leftName = String(p.leftName ?? 'A')
    const rightName = String(p.rightName ?? 'B')
    const rows = this.rows || []
    const aIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = aIn
    const marginX = W * 0.08
    let top = H * 0.08
    if (title) {
      const ts = Math.max(20, Math.round(Math.min(S * 0.056, W * 0.06)))
      ctx.font = '800 ' + ts + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = S * 0.02
      ctx.fillText(title, marginX, top + ts * 0.6)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.fillStyle = accent
      const uw = S * 0.085 * easeOut(clamp(time / 0.5))
      ctx.beginPath()
      ctx.roundRect(marginX, top + ts * 1.3, uw, Math.max(3, S * 0.006), S * 0.003)
      ctx.fill()
      top += ts * 1.85
    }
    const bottom = H * 0.9
    const gap = S * 0.05
    const areaW = W - marginX * 2
    const paneW = (areaW - gap) / 2
    const nRows = rows.length
    let rowH = Math.max(26, Math.min(S * 0.075, (bottom - top) * 0.42 / Math.max(1, nRows) / 0.86))
    if (nRows === 0) rowH = 0
    const rowsTotal = rowH * nRows + (nRows > 0 ? S * 0.025 : 0)
    const imgTop = top
    const imgH = Math.max(S * 0.22, bottom - top - rowsTotal)
    const radius = S * 0.035
    const leftX = marginX
    const rightX = marginX + paneW + gap
    const leftIn = easeOut(clamp(time / 0.55))
    const rightIn = easeOut(clamp((time - 0.12) / 0.55))
    drawPane.call(this, leftX, imgTop, paneW, imgH, this.leftImg, leftName, winner === 'left', leftIn, -1)
    drawPane.call(this, rightX, imgTop, paneW, imgH, this.rightImg, rightName, winner === 'right', rightIn, 1)
    if (p.showVS !== false) {
      const vsPop = back(clamp((time - 0.3) / 0.5))
      if (vsPop > 0) {
        const cx = W / 2
        const cy = imgTop + imgH * 0.5
        const r = Math.max(22, S * 0.062) * vsPop
        const pulse = 1 + 0.035 * Math.sin(time * 3.2)
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(pulse, pulse)
        ctx.shadowColor = hexA(accent, 0.55)
        ctx.shadowBlur = S * 0.05
        ctx.fillStyle = '#0b1220'
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.lineWidth = Math.max(2, r * 0.09)
        ctx.strokeStyle = accent
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        ctx.font = '900 ' + Math.round(r * 0.72) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('VS', 0, r * 0.04)
        ctx.restore()
      }
    }
    const rowsTop = imgTop + imgH + S * 0.025
    for (let i = 0; i < nRows; i++) {
      const row = rows[i]
      const prog = easeOut(clamp((time - 0.4 - i * 0.09) / 0.45))
      if (prog <= 0) continue
      const ry = rowsTop + i * rowH
      const rh = rowH * 0.84
      const y = ry + (rowH - rh) / 2
      ctx.save()
      ctx.globalAlpha = aIn * prog
      ctx.translate(0, (1 - prog) * S * 0.02)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.beginPath()
      ctx.roundRect(marginX, y, areaW, rh, rh * 0.22)
      ctx.fill()
      ctx.lineWidth = Math.max(1, S * 0.0012)
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.stroke()
      const labelW = areaW * 0.26
      const cellW = (areaW - labelW) / 2
      let fs = Math.max(11, Math.round(Math.min(S * 0.031, rh * 0.42)))
      ctx.font = '600 ' + fs + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.62)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      while (fs > 9 && ctx.measureText(row.label).width > labelW - S * 0.03) {
        fs -= 1
        ctx.font = '600 ' + fs + 'px ' + family
      }
      ctx.fillText(row.label, marginX + areaW * 0.035, y + rh / 2)
      drawVal(ctx, row.left, marginX + labelW + cellW / 2, y + rh / 2, cellW - S * 0.02, rh, S, winner === 'left')
      drawVal(ctx, row.right, marginX + labelW + cellW * 1.5, y + rh / 2, cellW - S * 0.02, rh, S, winner === 'right')
      ctx.restore()
    }
    ctx.restore()
    function drawPane(px, py, pw, ph, img, name, isWinner, prog, dir) {
      if (prog <= 0) return
      ctx.save()
      ctx.globalAlpha = aIn * prog
      ctx.translate(dir * (1 - prog) * S * 0.06, 0)
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(px, py, pw, ph, radius)
      ctx.clip()
      const grad = ctx.createLinearGradient(px, py, px + pw, py + ph)
      grad.addColorStop(0, 'rgba(30,41,59,0.95)')
      grad.addColorStop(1, 'rgba(15,23,42,0.95)')
      ctx.fillStyle = grad
      ctx.fillRect(px, py, pw, ph)
      if (img) {
        const fit = Math.max(pw / img.width, ph / img.height)
        const dw = img.width * fit
        const dh = img.height * fit
        ctx.drawImage(img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.08)'
        ctx.font = '900 ' + Math.round(Math.min(pw, ph) * 0.34) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText((name || '?').trim().charAt(0) || '?', px + pw / 2, py + ph / 2)
      }
      const shade = ctx.createLinearGradient(0, py + ph * 0.45, 0, py + ph)
      shade.addColorStop(0, 'rgba(3,7,18,0)')
      shade.addColorStop(1, 'rgba(3,7,18,0.82)')
      ctx.fillStyle = shade
      ctx.fillRect(px, py + ph * 0.45, pw, ph * 0.55)
      ctx.restore()
      ctx.lineWidth = isWinner ? Math.max(2.5, S * 0.005) : Math.max(1, S * 0.0016)
      ctx.strokeStyle = isWinner ? accent : 'rgba(255,255,255,0.16)'
      if (isWinner) {
        ctx.shadowColor = hexA(accent, 0.55)
        ctx.shadowBlur = S * 0.035
      }
      ctx.beginPath()
      ctx.roundRect(px, py, pw, ph, radius)
      ctx.stroke()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      const nameSize = Math.max(14, Math.round(Math.min(pw * 0.095, ph * 0.14, S * 0.038)))
      let ns = nameSize
      ctx.font = '800 ' + ns + 'px ' + family
      while (ns > 11 && ctx.measureText(name).width > pw - S * 0.04) {
        ns -= 1
        ctx.font = '800 ' + ns + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(name, px + S * 0.025, py + ph - Math.max(16, S * 0.032))
      if (isWinner) {
        const badgePop = back(clamp((time - 0.65) / 0.45))
        if (badgePop > 0) {
          const bs = Math.max(10, Math.round(S * 0.024))
          ctx.font = '800 ' + bs + 'px ' + family
          const label = '\u63A8\u8350'
          const bw = ctx.measureText(label).width + bs * 2.4
          const bh = bs * 1.85
          const bx = px + pw - bw - S * 0.02
          const by = py + S * 0.02
          ctx.save()
          ctx.translate(bx + bw / 2, by + bh / 2)
          ctx.scale(badgePop, badgePop)
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2)
          ctx.fill()
          ctx.fillStyle = '#071018'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(label, 0, bs * 0.04)
          ctx.restore()
        }
      }
      ctx.restore()
    }
    function drawVal(c, raw, centerX, centerY, maxW, rh, S2, isWinner) {
      let fs = Math.max(11, Math.round(Math.min(S2 * 0.031, rh * 0.42)))
      c.font = (isWinner ? '800 ' : '500 ') + fs + 'px ' + family
      while (fs > 9 && c.measureText(raw).width > maxW) {
        fs -= 1
        c.font = (isWinner ? '800 ' : '500 ') + fs + 'px ' + family
      }
      if (isWinner) {
        const r = fs * 0.34
        const tw = c.measureText(raw).width
        const total = tw + r * 2.9
        const startX = centerX - total / 2
        c.fillStyle = accent
        c.beginPath()
        c.arc(startX + r, centerY, r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = '#071018'
        c.lineWidth = Math.max(1.5, r * 0.32)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(startX + r * 0.55, centerY)
        c.lineTo(startX + r * 0.9, centerY + r * 0.36)
        c.lineTo(startX + r * 1.5, centerY - r * 0.34)
        c.stroke()
        c.fillStyle = accent
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(raw, startX + r * 2.9, centerY)
      } else {
        c.fillStyle = '#ffffff'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(raw, centerX, centerY)
      }
    }
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`,il={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898\uFF08\u53EF\u9009\uFF09",type:"string",default:"\u54C1\u724C\u5386\u7A0B"},{key:"events",label:"\u4E8B\u4EF6\uFF08\u6BCF\u884C \u65F6\u95F4|\u6807\u9898|\u8BF4\u660E\uFF09",type:"multiline",default:`2021|\u5DE5\u4F5C\u5BA4\u6210\u7ACB|\u4ECE\u4E09\u4E2A\u4EBA\u5F00\u59CB\u505A\u7B2C\u4E00\u652F\u7247\u5B50
2023|\u9996\u6B3E\u4EA7\u54C1\u4E0A\u7EBF|\u534A\u5E74\u79EF\u7D2F 10 \u4E07\u7528\u6237
2025|\u51FA\u6D77|\u8FDB\u5165 12 \u4E2A\u56FD\u5BB6\u548C\u5730\u533A
2026|AI \u89C6\u9891 Agent|\u4E00\u53E5\u8BDD\u751F\u6210\u5B8C\u6574\u77ED\u7247`},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"orientation",label:"\u6392\u5E03",type:"enum",options:["auto","horizontal","vertical"],default:"auto"},{key:"showDesc",label:"\u663E\u793A\u8BF4\u660E",type:"boolean",default:!0},{key:"showCards",label:"\u663E\u793A\u5361\u7247\u5E95\u677F",type:"boolean",default:!0},{key:"duration",label:"\u5C55\u5F00\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:10,step:.1,default:2.4}]},al=`
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const events = []
    const lines = String(params.events ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      const when = (parts[0] ?? '').trim()
      const name = (parts[1] ?? '').trim()
      let desc = ''
      if (parts.length > 2) desc = parts.slice(2).join('|').trim()
      if (!when && !name) continue
      if (!name) {
        events.push({ when: '', name: when, desc: desc })
      } else {
        events.push({ when: when, name: name, desc: desc })
      }
      if (events.length >= 6) break
    }
    this.events = events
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
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.3, Number(p.duration ?? 2.4))
    const lineTime = Math.max(0.25, duration * 0.82)
    const fLinear = clamp(time / lineTime)
    const lineP = easeOut(fLinear)
    const events = this.events || []
    if (events.length === 0) return
    const n = events.length
    const title = String(p.title ?? '').trim()
    const showDesc = p.showDesc !== false
    const showCards = p.showCards !== false
    const horizontal = String(p.orientation ?? 'auto') === 'horizontal' || (String(p.orientation ?? 'auto') === 'auto' && W >= H)
    const aIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = aIn
    const marginX = W * 0.07
    const titleSize = Math.max(18, Math.round(Math.min(S * 0.055, H * 0.075)))
    let top = H * 0.08
    if (title) {
      let ts = titleSize
      ctx.font = '800 ' + ts + 'px ' + family
      while (ts > 14 && ctx.measureText(title).width > W - marginX * 2) {
        ts -= 2
        ctx.font = '800 ' + ts + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.42)'
      ctx.shadowBlur = S * 0.025
      ctx.fillText(title, marginX, top + ts * 0.55)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      const uw = S * 0.085 * easeOut(clamp(time / 0.55))
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(marginX, top + ts * 1.28, uw, Math.max(3, S * 0.006), S * 0.003)
      ctx.fill()
      top += ts * 1.9
    } else {
      top = H * 0.1
    }
    const bottom = H * 0.9
    if (horizontal) {
      drawHorizontal()
    } else {
      drawVertical()
    }
    ctx.restore()
    function posOf(i) {
      return n > 1 ? i / (n - 1) : 0.5
    }
    function nodeProg(i, pos) {
      return easeOut(clamp((fLinear - pos * 0.82) / 0.18))
    }
    function wrap(c, raw, maxW, maxLines) {
      const out = []
      const paragraphs = String(raw ?? '').split(String.fromCharCode(10))
      for (const paraRaw of paragraphs) {
        const para = paraRaw.trim()
        if (!para) continue
        let line = ''
        for (let i = 0; i < para.length; i++) {
          const test = line + para[i]
          if (c.measureText(test).width > maxW && line) {
            out.push(line)
            line = para[i]
            if (out.length >= maxLines) break
          } else {
            line = test
          }
        }
        if (out.length >= maxLines) break
        if (line) out.push(line)
        if (out.length >= maxLines) break
      }
      if (out.length >= maxLines) {
        const last = out[out.length - 1] || ''
        const total = raw.length
        let used = 0
        for (const l of out) used += l.length
        if (used < total) {
          let cut = last
          while (cut.length > 1 && c.measureText(cut + '\u2026').width > maxW) cut = cut.slice(0, -1)
          out[out.length - 1] = cut + '\u2026'
        }
      }
      return out
    }
    function drawHorizontal() {
      const axisY = top + (bottom - top) * 0.5
      const startX = marginX + W * 0.055
      const endX = W - marginX - W * 0.055
      const span = endX - startX
      const lineW = Math.max(2, S * 0.0045)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.lineWidth = lineW
      ctx.beginPath()
      ctx.moveTo(startX, axisY)
      ctx.lineTo(endX, axisY)
      ctx.stroke()
      if (lineP > 0) {
        const px = startX + span * lineP
        ctx.strokeStyle = accent
        ctx.shadowColor = accent
        ctx.shadowBlur = S * 0.025
        ctx.beginPath()
        ctx.moveTo(startX, axisY)
        ctx.lineTo(px, axisY)
        ctx.stroke()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
      }
      ctx.restore()
      const connector = Math.max(10, S * 0.045)
      let activeIdx = -1
      for (let i = 0; i < n; i++) {
        if (fLinear >= posOf(i) * 0.82) activeIdx = i
      }
      const slotW = n > 1 ? span / (n - 1) : W * 0.5
      const cardW = n > 1 ? Math.min(W * 0.3, slotW * 0.96) : Math.min(W * 0.36, S * 0.6)
      const pad = Math.max(8, Math.min(cardW * 0.075, S * 0.022))
      const avail = Math.max(40, (bottom - top) * 0.5 - connector - S * 0.02)
      for (let i = 0; i < n; i++) {
        const ev = events[i]
        const pos = posOf(i)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const nodeX = startX + span * pos
        const above = i % 2 === 0
        const cx = Math.max(marginX + cardW / 2, Math.min(W - marginX - cardW / 2, nodeX))
        const cardX = cx - cardW / 2
        const innerW = cardW - pad * 2
        let scale = 1
        let yearSize = Math.max(11, Math.round(Math.min(S * 0.032, 26)))
        let nameSize = Math.max(13, Math.round(Math.min(S * 0.037, 30)))
        let descSize = Math.max(10, Math.round(Math.min(S * 0.026, 20)))
        let descLines = []
        let blockH = 0
        for (let attempt = 0; attempt < 8; attempt++) {
          yearSize = Math.max(10, Math.round(Math.min(S * 0.032, 26) * scale))
          nameSize = Math.max(12, Math.round(Math.min(S * 0.037, 30) * scale))
          descSize = Math.max(9, Math.round(Math.min(S * 0.026, 20) * scale))
          blockH = 0
          if (ev.when) blockH += yearSize * 1.28
          ctx.font = '800 ' + nameSize + 'px ' + family
          const nameLines = wrap(ctx, ev.name, innerW, 2)
          blockH += nameLines.length * nameSize * 1.3
          descLines = []
          if (showDesc && ev.desc) {
            ctx.font = '500 ' + descSize + 'px ' + family
            descLines = wrap(ctx, ev.desc, innerW, 2)
            blockH += descLines.length * descSize * 1.38 + descSize * 0.25
          }
          if (blockH + pad * 2 <= avail || scale <= 0.62) break
          scale *= 0.9
          if (attempt === 7) break
        }
        const cardH = Math.min(avail, blockH + pad * 2)
        let cardY = above ? axisY - connector - cardH : axisY + connector
        if (cardY < top) cardY = top
        if (cardY + cardH > bottom) cardY = bottom - cardH
        const yStart = above ? axisY - connector : axisY + connector
        const yCardEdge = above ? cardY + cardH : cardY
        ctx.save()
        ctx.globalAlpha = aIn * np
        ctx.strokeStyle = hexA(accent, 0.55)
        ctx.lineWidth = Math.max(1.5, S * 0.0025)
        ctx.beginPath()
        ctx.moveTo(nodeX, yStart)
        ctx.lineTo(nodeX, yCardEdge)
        ctx.stroke()
        ctx.translate(0, (1 - np) * (above ? S * 0.018 : -S * 0.018))
        if (showCards) {
          ctx.shadowColor = 'rgba(0,0,0,0.4)'
          ctx.shadowBlur = S * 0.03
          ctx.shadowOffsetY = S * 0.008
          ctx.fillStyle = 'rgba(10,15,28,0.88)'
          ctx.beginPath()
          ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.02)
          ctx.fill()
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
          ctx.shadowOffsetY = 0
          ctx.lineWidth = Math.max(1, S * 0.0014)
          ctx.strokeStyle = 'rgba(255,255,255,0.13)'
          ctx.stroke()
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(cardX, cardY + S * 0.018, Math.max(3, S * 0.004), Math.max(12, cardH - S * 0.036), S * 0.002)
          ctx.fill()
        }
        let ty = cardY + pad
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        if (ev.when) {
          ctx.font = '700 ' + yearSize + 'px ' + family
          ctx.fillStyle = accent
          ctx.fillText(ev.when, cardX + pad, ty + yearSize * 0.62)
          ty += yearSize * 1.28
        }
        ctx.font = '800 ' + nameSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        const nameLines = wrap(ctx, ev.name, innerW, 2)
        for (let li = 0; li < nameLines.length; li++) {
          ctx.fillText(nameLines[li], cardX + pad, ty + nameSize * 0.64)
          ty += nameSize * 1.3
        }
        if (descLines.length > 0) {
          ctx.font = '500 ' + descSize + 'px ' + family
          ctx.fillStyle = 'rgba(255,255,255,0.72)'
          ty += descSize * 0.15
          for (let li = 0; li < descLines.length; li++) {
            ctx.fillText(descLines[li], cardX + pad, ty + descSize * 0.66)
            ty += descSize * 1.38
          }
        }
        ctx.restore()
      }
      const nodeR = Math.max(6, S * 0.016)
      for (let i = 0; i < n; i++) {
        const pos = posOf(i)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const nodeX = startX + span * pos
        const sc = back(np)
        ctx.save()
        ctx.globalAlpha = aIn * np
        if (i === activeIdx) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 3)
          ctx.fillStyle = hexA(accent, 0.16 + 0.08 * pulse)
          ctx.beginPath()
          ctx.arc(nodeX, axisY, nodeR * 2.25, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = np >= 0.99 ? accent : 'rgba(10,16,30,0.96)'
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(2, S * 0.004)
        ctx.beginPath()
        ctx.arc(nodeX, axisY, nodeR * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = np >= 0.99 ? '#071018' : accent
        ctx.beginPath()
        ctx.arc(nodeX, axisY, nodeR * 0.38 * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
    function drawVertical() {
      const axisX = marginX + W * 0.085
      const spanY = bottom - top
      const lineW = Math.max(2, S * 0.0045)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.lineWidth = lineW
      ctx.beginPath()
      ctx.moveTo(axisX, top)
      ctx.lineTo(axisX, bottom)
      ctx.stroke()
      if (lineP > 0) {
        const py = top + spanY * lineP
        ctx.strokeStyle = accent
        ctx.shadowColor = accent
        ctx.shadowBlur = S * 0.025
        ctx.beginPath()
        ctx.moveTo(axisX, top)
        ctx.lineTo(axisX, py)
        ctx.stroke()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
      }
      ctx.restore()
      let activeIdx = -1
      for (let i = 0; i < n; i++) {
        if (fLinear >= posOf(i) * 0.82) activeIdx = i
      }
      const textX = axisX + S * 0.06
      const rightEdge = W - marginX
      const pad = Math.max(8, Math.min(S * 0.026, 26))
      const cardX = textX - pad
      const cardW = rightEdge - cardX
      const innerW = cardW - pad * 2
      const nodeR = Math.max(6, S * 0.016)
      const nodePositions = []
      for (let i = 0; i < n; i++) {
        const pos = posOf(i)
        const nodeY = top + spanY * pos
        nodePositions.push(nodeY)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const ev = events[i]
        let scale = 1
        let yearSize = Math.max(11, Math.round(Math.min(S * 0.03, 50)))
        let nameSize = Math.max(14, Math.round(Math.min(S * 0.042, 72)))
        let descSize = Math.max(10, Math.round(Math.min(S * 0.028, 46)))
        let descLines = []
        let blockH = 0
        const maxCardH = n > 1 ? Math.max(60, (spanY / (n - 1)) - S * 0.025) : spanY * 0.8
        for (let attempt = 0; attempt < 8; attempt++) {
          yearSize = Math.max(10, Math.round(Math.min(S * 0.03, 50) * scale))
          nameSize = Math.max(13, Math.round(Math.min(S * 0.042, 72) * scale))
          descSize = Math.max(9, Math.round(Math.min(S * 0.028, 46) * scale))
          blockH = 0
          if (ev.when) blockH += yearSize * 1.26
          ctx.font = '800 ' + nameSize + 'px ' + family
          const nameLines = wrap(ctx, ev.name, innerW, 2)
          blockH += nameLines.length * nameSize * 1.28
          descLines = []
          if (showDesc && ev.desc) {
            ctx.font = '500 ' + descSize + 'px ' + family
            descLines = wrap(ctx, ev.desc, innerW, 3)
            blockH += descLines.length * descSize * 1.36 + descSize * 0.2
          }
          if (blockH + pad * 2 <= maxCardH || scale <= 0.6) break
          scale *= 0.9
          if (attempt === 7) break
        }
        const cardH = Math.min(maxCardH, blockH + pad * 2)
        let cardY = nodeY - cardH / 2
        if (i === 0) cardY = Math.max(top, nodeY - cardH * 0.35)
        if (i === n - 1) cardY = Math.min(bottom - cardH, nodeY - cardH * 0.65)
        if (cardY < top) cardY = top
        if (cardY + cardH > bottom) cardY = bottom - cardH
        ctx.save()
        ctx.globalAlpha = aIn * np
        ctx.strokeStyle = hexA(accent, 0.55)
        ctx.lineWidth = Math.max(1.5, S * 0.0025)
        ctx.beginPath()
        ctx.moveTo(axisX + nodeR * 1.5, nodeY)
        ctx.lineTo(cardX, nodeY)
        ctx.stroke()
        ctx.translate((1 - np) * S * 0.035, 0)
        if (showCards) {
          ctx.shadowColor = 'rgba(0,0,0,0.4)'
          ctx.shadowBlur = S * 0.03
          ctx.shadowOffsetY = S * 0.008
          ctx.fillStyle = 'rgba(10,15,28,0.88)'
          ctx.beginPath()
          ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.022)
          ctx.fill()
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
          ctx.shadowOffsetY = 0
          ctx.lineWidth = Math.max(1, S * 0.0014)
          ctx.strokeStyle = 'rgba(255,255,255,0.13)'
          ctx.stroke()
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(cardX, cardY + S * 0.02, Math.max(3, S * 0.0045), Math.max(14, cardH - S * 0.04), S * 0.002)
          ctx.fill()
        }
        let ty = cardY + pad
        const tx = textX
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        if (ev.when) {
          ctx.font = '700 ' + yearSize + 'px ' + family
          ctx.fillStyle = accent
          ctx.fillText(ev.when, tx, ty + yearSize * 0.62)
          ty += yearSize * 1.26
        }
        ctx.font = '800 ' + nameSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        const nameLines = wrap(ctx, ev.name, innerW, 2)
        for (let li = 0; li < nameLines.length; li++) {
          ctx.fillText(nameLines[li], tx, ty + nameSize * 0.64)
          ty += nameSize * 1.28
        }
        if (descLines.length > 0) {
          ctx.font = '500 ' + descSize + 'px ' + family
          ctx.fillStyle = 'rgba(255,255,255,0.72)'
          ty += descSize * 0.18
          for (let li = 0; li < descLines.length; li++) {
            ctx.fillText(descLines[li], tx, ty + descSize * 0.64)
            ty += descSize * 1.36
          }
        }
        ctx.restore()
      }
      for (let i = 0; i < n; i++) {
        const pos = posOf(i)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const nodeY = nodePositions[i]
        const sc = back(np)
        ctx.save()
        ctx.globalAlpha = aIn * np
        if (i === activeIdx) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 3)
          ctx.fillStyle = hexA(accent, 0.16 + 0.08 * pulse)
          ctx.beginPath()
          ctx.arc(axisX, nodeY, nodeR * 2.25, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = np >= 0.99 ? accent : 'rgba(10,16,30,0.96)'
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(2, S * 0.004)
        ctx.beginPath()
        ctx.arc(axisX, nodeY, nodeR * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = np >= 0.99 ? '#071018' : accent
        ctx.beginPath()
        ctx.arc(axisX, nodeY, nodeR * 0.38 * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const nn = parseInt(full, 16)
      if (!isFinite(nn) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((nn >> 16) & 255) + ',' + ((nn >> 8) & 255) + ',' + (nn & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`,ol={version:1,three:!1,fontFamily:"noto-sans-sc",defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u8BDD\u9898\u6807\u9898\uFF08\u53EF\u9009\uFF09",type:"string",default:"\u5706\u684C\u5BF9\u8C08"},{key:"leftVideo",label:"\u5DE6\u4FA7\u89C6\u9891",type:"asset",default:""},{key:"rightVideo",label:"\u53F3\u4FA7\u89C6\u9891",type:"asset",default:""},{key:"leftImage",label:"\u5DE6\u4FA7\u515C\u5E95\u56FE",type:"asset",default:""},{key:"rightImage",label:"\u53F3\u4FA7\u515C\u5E95\u56FE",type:"asset",default:""},{key:"leftName",label:"\u5DE6\u4FA7\u59D3\u540D",type:"string",default:"\u6797\u5C0F\u6EE1"},{key:"leftRole",label:"\u5DE6\u4FA7\u8EAB\u4EFD",type:"string",default:"\u4EA7\u54C1\u8D1F\u8D23\u4EBA"},{key:"rightName",label:"\u53F3\u4FA7\u59D3\u540D",type:"string",default:"\u9648\u4E00\u9E23"},{key:"rightRole",label:"\u53F3\u4FA7\u8EAB\u4EFD",type:"string",default:"\u7279\u9080\u4E3B\u6301"},{key:"speakers",label:"\u53D1\u8A00\u65F6\u95F4\u8868\uFF08left:0-2,right:2-4\uFF09",type:"string",default:"left:0-2.2,right:2.2-4.6,left:4.6-8"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#38bdf8"}],params:[{key:"layout",label:"\u5E03\u5C40",type:"enum",options:["auto","horizontal","vertical"],default:"auto"},{key:"highlight",label:"\u9AD8\u4EAE\u65B9\u5F0F",type:"enum",options:["schedule","left","right","none"],default:"schedule"},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:4,step:.1,default:1},{key:"showWave",label:"\u663E\u793A\u58F0\u6CE2",type:"boolean",default:!0},{key:"dimInactive",label:"\u975E\u53D1\u8A00\u65B9\u538B\u6697",type:"number",min:0,max:.8,step:.05,default:.45}]},rl=`
window.CraftMotion.define({
  async mount(host, params) {
    this.host = host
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
    this.leftImage = await load(params.leftImage)
    this.rightImage = await load(params.rightImage)
    const segments = []
    const tokens = String(params.speakers ?? '').split(',')
    for (const tokenRaw of tokens) {
      const token = tokenRaw.trim()
      if (!token) continue
      const colon = token.indexOf(':')
      if (colon < 0) continue
      const sideRaw = token.slice(0, colon).trim().toLowerCase()
      const range = token.slice(colon + 1).trim()
      const dash = range.indexOf('-')
      if (dash <= 0) continue
      const a = Number(range.slice(0, dash).trim())
      const b = Number(range.slice(dash + 1).trim())
      if (!isFinite(a) || !isFinite(b) || b <= a) continue
      const side = sideRaw === 'r' || sideRaw === 'right' || sideRaw === '\u53F3' ? 'right' : 'left'
      segments.push({ side: side, a: a, b: b })
      if (segments.length >= 32) break
    }
    this.segments = segments
  },
  dispose() {
    if (this.leftImage && typeof this.leftImage.close === 'function') this.leftImage.close()
    if (this.rightImage && typeof this.rightImage.close === 'function') this.rightImage.close()
    this.leftImage = null
    this.rightImage = null
  },
  async renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const host = this.host
    const p = this.params
    const self = this
    const fetchFrame = async function (ref) {
      if (!ref || !host || typeof host.videoFrame !== 'function') return null
      try { return await host.videoFrame(String(ref), time) } catch (_) { return null }
    }
    let leftFrame = null
    let rightFrame = null
    try {
      const pair = await Promise.all([fetchFrame(p.leftVideo), fetchFrame(p.rightVideo)])
      leftFrame = pair[0]
      rightFrame = pair[1]
      draw.call(self, ctx, leftFrame, rightFrame)
    } finally {
      if (leftFrame && typeof leftFrame.close === 'function') leftFrame.close()
      if (rightFrame && typeof rightFrame.close === 'function') rightFrame.close()
    }
    function draw(c, lf, rf) {
      const W = self.width
      const H = self.height
      const family = self.family
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      c.clearRect(0, 0, W, H)
      const S = Math.min(W, H)
      const accent = String(p.accent ?? '#38bdf8')
      const duration = Math.max(0.2, Number(p.duration ?? 1))
      const layout = String(p.layout ?? 'auto')
      const horizontal = layout === 'horizontal' || (layout === 'auto' && W >= H)
      const title = String(p.title ?? '').trim()
      const showWave = p.showWave !== false
      const dimInactive = Math.max(0, Math.min(0.8, Number(p.dimInactive ?? 0.45)))
      const leftName = String(p.leftName ?? '')
      const leftRole = String(p.leftRole ?? '')
      const rightName = String(p.rightName ?? '')
      const rightRole = String(p.rightRole ?? '')
      const aIn = easeOut(clamp(time / 0.35))
      const marginX = W * 0.06
      let top = H * 0.07
      if (title) {
        let ts = Math.max(18, Math.round(Math.min(S * 0.055, W * 0.06)))
        c.font = '800 ' + ts + 'px ' + family
        while (ts > 14 && c.measureText(title).width > W - marginX * 2) {
          ts -= 2
          c.font = '800 ' + ts + 'px ' + family
        }
        c.fillStyle = '#ffffff'
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = S * 0.025
        c.fillText(title, marginX, top + ts * 0.55)
        c.shadowColor = 'transparent'
        c.shadowBlur = 0
        const uw = S * 0.09 * easeOut(clamp(time / 0.55))
        c.fillStyle = accent
        c.beginPath()
        c.roundRect(marginX, top + ts * 1.3, uw, Math.max(3, S * 0.006), S * 0.003)
        c.fill()
        top += ts * 1.9
      } else {
        top = H * 0.09
      }
      const bottom = H * 0.9
      let leftRect = null
      let rightRect = null
      const gap = Math.max(12, S * 0.035)
      if (horizontal) {
        const paneW = (W - marginX * 2 - gap) / 2
        const paneH = bottom - top
        leftRect = { x: marginX, y: top, w: paneW, h: paneH }
        rightRect = { x: marginX + paneW + gap, y: top, w: paneW, h: paneH }
      } else {
        const paneW = W - marginX * 2
        const paneH = (bottom - top - gap) / 2
        leftRect = { x: marginX, y: top, w: paneW, h: paneH }
        rightRect = { x: marginX, y: top + paneH + gap, w: paneW, h: paneH }
      }
      const highlight = String(p.highlight ?? 'schedule')
      let active = 'none'
      if (highlight === 'left' || highlight === 'right') {
        active = highlight
      } else if (highlight === 'schedule') {
        const segs = self.segments || []
        for (const seg of segs) {
          if (time >= seg.a && time < seg.b) {
            active = seg.side
            break
          }
        }
      }
      c.save()
      c.globalAlpha = aIn
      if (horizontal) {
        const grad = c.createLinearGradient(0, top + gap, 0, bottom - gap)
        grad.addColorStop(0, hexA(accent, 0))
        grad.addColorStop(0.5, hexA(accent, 0.42))
        grad.addColorStop(1, hexA(accent, 0))
        c.fillStyle = grad
        const midX = W / 2
        c.fillRect(midX - Math.max(1, S * 0.0015), top + gap, Math.max(2, S * 0.003), bottom - top - gap * 2)
        const r = Math.max(8, S * 0.02)
        c.fillStyle = 'rgba(8,12,24,0.92)'
        c.beginPath()
        c.arc(midX, top + (bottom - top) / 2, r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = accent
        c.lineWidth = Math.max(1.5, S * 0.003)
        c.stroke()
        c.fillStyle = accent
        c.beginPath()
        c.arc(midX, top + (bottom - top) / 2, r * 0.32, 0, Math.PI * 2)
        c.fill()
      } else {
        const midY = top + (bottom - top) / 2
        const grad = c.createLinearGradient(marginX, 0, W - marginX, 0)
        grad.addColorStop(0, hexA(accent, 0))
        grad.addColorStop(0.5, hexA(accent, 0.42))
        grad.addColorStop(1, hexA(accent, 0))
        c.fillStyle = grad
        c.fillRect(marginX, midY - Math.max(1, S * 0.0015), W - marginX * 2, Math.max(2, S * 0.003))
        const r = Math.max(8, S * 0.02)
        c.fillStyle = 'rgba(8,12,24,0.92)'
        c.beginPath()
        c.arc(W / 2, midY, r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = accent
        c.lineWidth = Math.max(1.5, S * 0.003)
        c.stroke()
        c.fillStyle = accent
        c.beginPath()
        c.arc(W / 2, midY, r * 0.32, 0, Math.PI * 2)
        c.fill()
      }
      c.restore()
      const enterL = easeOut(clamp(time / duration))
      const enterR = easeOut(clamp((time - 0.1) / duration))
      drawPanel(c, leftRect, lf, self.leftImage, leftName, leftRole, active === 'left', active !== 'none' && active !== 'left', 'left', enterL)
      drawPanel(c, rightRect, rf, self.rightImage, rightName, rightRole, active === 'right', active !== 'none' && active !== 'right', 'right', enterR)
      function roundPath(cc, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2)
        cc.beginPath()
        cc.moveTo(x + rr, y)
        cc.lineTo(x + w - rr, y)
        cc.quadraticCurveTo(x + w, y, x + w, y + rr)
        cc.lineTo(x + w, y + h - rr)
        cc.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
        cc.lineTo(x + rr, y + h)
        cc.quadraticCurveTo(x, y + h, x, y + h - rr)
        cc.lineTo(x, y + rr)
        cc.quadraticCurveTo(x, y, x + rr, y)
        cc.closePath()
      }
      function drawPanel(c, rect, frame, fallback, name, role, isActive, isInactive, side, enter) {
        if (enter <= 0) return
        const px = rect.x
        const py = rect.y
        const pw = rect.w
        const ph = rect.h
        const shift = (1 - enter) * S * 0.055
        const dx = horizontal ? (side === 'left' ? -shift : shift) : 0
        const dy = horizontal ? 0 : (side === 'left' ? -shift : shift)
        const radius = S * 0.035
        const pad = Math.max(10, Math.min(pw, ph) * 0.055)
        c.save()
        c.globalAlpha = aIn * enter
        c.translate(dx, dy)
        c.save()
        roundPath(c, px, py, pw, ph, radius)
        c.clip()
        const bg = c.createLinearGradient(px, py, px + pw, py + ph)
        bg.addColorStop(0, 'rgba(30,41,59,0.96)')
        bg.addColorStop(1, 'rgba(12,18,34,0.96)')
        c.fillStyle = bg
        c.fillRect(px, py, pw, ph)
        const bmp = frame || fallback
        if (bmp) {
          const fit = Math.max(pw / bmp.width, ph / bmp.height)
          const dw = bmp.width * fit
          const dh = bmp.height * fit
          c.drawImage(bmp, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
        } else {
          const initial = (name || '?').trim().charAt(0) || '?'
          c.font = '900 ' + Math.round(Math.min(pw, ph) * 0.3) + 'px ' + family
          c.fillStyle = 'rgba(255,255,255,0.14)'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(initial, px + pw / 2, py + ph / 2)
        }
        const shade = c.createLinearGradient(0, py + ph * 0.48, 0, py + ph)
        shade.addColorStop(0, 'rgba(3,7,18,0)')
        shade.addColorStop(1, 'rgba(3,7,18,0.86)')
        c.fillStyle = shade
        c.fillRect(px, py + ph * 0.48, pw, ph * 0.52)
        c.restore()
        if (isInactive && dimInactive > 0) {
          c.save()
          roundPath(c, px, py, pw, ph, radius)
          c.clip()
          c.fillStyle = 'rgba(2,6,16,' + dimInactive + ')'
          c.fillRect(px, py, pw, ph)
          c.restore()
        }
        if (isActive) {
          c.save()
          c.shadowColor = hexA(accent, 0.6)
          c.shadowBlur = S * 0.05
          c.strokeStyle = accent
          c.lineWidth = Math.max(3, S * 0.006)
          roundPath(c, px, py, pw, ph, radius)
          c.stroke()
          c.restore()
        } else {
          c.lineWidth = Math.max(1, S * 0.0018)
          c.strokeStyle = 'rgba(255,255,255,0.16)'
          roundPath(c, px, py, pw, ph, radius)
          c.stroke()
        }
        const nameSize0 = Math.max(14, Math.round(Math.min(pw * 0.085, ph * 0.1, S * 0.038)))
        const roleSize0 = Math.max(11, Math.round(nameSize0 * 0.62))
        let nameSize = nameSize0
        c.font = '800 ' + nameSize + 'px ' + family
        const maxNameW = pw - pad * 2
        while (nameSize > 11 && c.measureText(name).width > maxNameW) {
          nameSize -= 1
          c.font = '800 ' + nameSize + 'px ' + family
        }
        let roleSize = roleSize0
        c.font = '500 ' + roleSize + 'px ' + family
        while (roleSize > 9 && c.measureText(role).width > maxNameW) {
          roleSize -= 1
          c.font = '500 ' + roleSize + 'px ' + family
        }
        let ny = py + ph - pad
        if (role) {
          c.font = '500 ' + roleSize + 'px ' + family
          c.fillStyle = 'rgba(255,255,255,0.76)'
          c.textAlign = 'left'
          c.textBaseline = 'middle'
          c.fillText(role, px + pad, ny - roleSize * 0.5)
          ny -= roleSize * 1.45
        }
        c.font = '800 ' + nameSize + 'px ' + family
        c.fillStyle = '#ffffff'
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = S * 0.016
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(name, px + pad, ny - nameSize * 0.5)
        c.shadowColor = 'transparent'
        c.shadowBlur = 0
        if (isActive) {
          const pillPop = back(clamp((time - 0.25) / 0.4))
          if (pillPop > 0) {
            const ps = Math.max(10, Math.round(S * 0.024))
            c.font = '800 ' + ps + 'px ' + family
            const label = '\u53D1\u8A00\u4E2D'
            const dotR = ps * 0.22
            const pillH = ps * 1.9
            const pillW = c.measureText(label).width + ps * 1.6 + dotR * 2
            const bx = px + pad
            const by = py + pad
            c.save()
            c.translate(bx + pillW / 2, by + pillH / 2)
            c.scale(pillPop, pillPop)
            c.fillStyle = accent
            c.beginPath()
            c.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2)
            c.fill()
            c.fillStyle = '#071018'
            c.beginPath()
            c.arc(-pillW / 2 + ps * 0.95, 0, dotR * (0.7 + 0.3 * Math.sin(time * 5)), 0, Math.PI * 2)
            c.fill()
            c.fillStyle = '#071018'
            c.textAlign = 'left'
            c.textBaseline = 'middle'
            c.fillText(label, -pillW / 2 + ps * 1.45, ps * 0.04)
            c.restore()
          }
          if (showWave) {
            const bars = 4
            const barW = Math.max(3, S * 0.006)
            const barGap = Math.max(2, barW * 0.55)
            const maxH = Math.max(12, S * 0.04)
            const totalW = bars * barW + (bars - 1) * barGap
            const wx = px + pw - pad - totalW
            const wy = py + pad + maxH
            c.save()
            for (let b = 0; b < bars; b++) {
              const wave = 0.35 + 0.65 * Math.abs(Math.sin(time * 5.2 + b * 1.35))
              const bh = Math.max(barW, maxH * wave)
              c.fillStyle = accent
              c.beginPath()
              c.roundRect(wx + b * (barW + barGap), wy - bh, barW, bh, barW / 2)
              c.fill()
            }
            c.restore()
          }
        }
        c.restore()
      }
      function hexA(hex, a) {
        const s = String(hex || '#38bdf8').replace('#', '')
        const full = s.length === 3 ? s.split('').map(function (ch) { return ch + ch }).join('') : s
        const nn = parseInt(full, 16)
        if (!isFinite(nn) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
        return 'rgba(' + ((nn >> 16) & 255) + ',' + ((nn >> 8) & 255) + ',' + (nn & 255) + ',' + a + ')'
      }
    }
  },
  dispose() {},
})
`,sl={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:6,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"title",label:"\u6807\u9898",type:"string",default:"GALAXY"},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22d3ee"},{key:"accent2",label:"\u8F85\u8272",type:"color",default:"#a855f7"}],params:[{key:"count",label:"\u7C92\u5B50\u6570\u91CF",type:"number",min:4e3,max:6e4,step:1e3,default:24e3},{key:"arms",label:"\u65CB\u81C2\u6570\u91CF",type:"number",min:2,max:8,step:1,default:4},{key:"tilt",label:"\u503E\u89D2\uFF08\u5EA6\uFF09",type:"number",min:0,max:90,step:1,default:58},{key:"duration",label:"\u81EA\u8F6C\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:20,step:.1,default:6}]},cl={version:1,three:!0,defaultDuration:5,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22d3ee"},{key:"accent2",label:"\u8F85\u8272",type:"color",default:"#a855f7"}],params:[{key:"shape",label:"\u51E0\u4F55\u4F53",type:"enum",options:["knot","sphere","heart","helix"],default:"knot"},{key:"count",label:"\u7C92\u5B50\u6570\u91CF",type:"number",min:4e3,max:6e4,step:1e3,default:2e4},{key:"spin",label:"\u65CB\u8F6C\u901F\u5EA6",type:"number",min:0,max:2,step:.1,default:.6},{key:"duration",label:"\u5165\u573A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.3,max:20,step:.1,default:5}]},ll={version:1,three:!0,defaultDuration:2,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22d3ee"},{key:"accent2",label:"\u8F85\u8272",type:"color",default:"#a855f7"}],params:[{key:"count",label:"\u7C92\u5B50\u6570\u91CF",type:"number",min:4e3,max:6e4,step:1e3,default:2e4},{key:"rings",label:"\u6269\u6563\u5149\u73AF",type:"boolean",default:!0},{key:"flare",label:"\u4E2D\u5FC3\u95EA\u5149",type:"boolean",default:!0},{key:"duration",label:"\u7206\u70B8\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:4,step:.1,default:1.6}]},dl={version:1,three:!0,fontFamily:"noto-sans-sc",defaultDuration:4,defaultBox:{x:0,y:0,w:1,h:1},contentParams:[{key:"text",label:"\u4E3B\u6587\u5B57",type:"string",default:"CRAFT"},{key:"subline",label:"\u526F\u6587\u5B57",type:"string",default:""},{key:"accent",label:"\u4E3B\u8272",type:"color",default:"#22d3ee"},{key:"accent2",label:"\u8F85\u8272",type:"color",default:"#a855f7"}],params:[{key:"count",label:"\u7C92\u5B50\u6570\u91CF",type:"number",min:4e3,max:6e4,step:1e3,default:24e3},{key:"fontFamily",label:"\u5B57\u4F53",type:"string",default:"noto-sans-sc"},{key:"duration",label:"\u6C47\u805A\u65F6\u957F\uFF08\u79D2\uFF09",type:"number",min:.5,max:10,step:.1,default:4}]},_n=`
(function () {
  function rngOf(seed) {
    var s = (seed >>> 0) || 0x9e3779b9
    return function () {
      s = (s + 0x6d2b79f5) >>> 0
      var t = s
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  function clampNum(v, lo, hi, fallback) {
    var n = Number(v)
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
  }
  function hexRgb(hex) {
    var s = String(hex || '#22d3ee').replace('#', '')
    var full = s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s
    var n = parseInt(full, 16)
    if (!isFinite(n) || full.length !== 6) return [0.13, 0.83, 0.93]
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
  }
  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  }
  var P_VERT = 'attribute vec3 aColor; attribute float aSize; varying vec3 vColor; uniform float uScale; void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aSize * uScale / max(0.8, -mv.z)); gl_Position = projectionMatrix * mv; }'
  var P_FRAG = 'varying vec3 vColor; uniform float uAlpha; void main(){ vec2 d = gl_PointCoord - vec2(0.5); float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.0, r) * uAlpha; gl_FragColor = vec4(vColor, a); }'
  function makeKit(T, host, count) {
    var geo = new T.BufferGeometry()
    var pos = new Float32Array(count * 3)
    var col = new Float32Array(count * 3)
    var siz = new Float32Array(count)
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('aColor', new T.BufferAttribute(col, 3))
    geo.setAttribute('aSize', new T.BufferAttribute(siz, 1))
    var mat = new T.ShaderMaterial({
      uniforms: { uScale: { value: Math.max(8, host.height * 0.012) }, uAlpha: { value: 1 } },
      vertexShader: P_VERT,
      fragmentShader: P_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
    })
    var points = new T.Points(geo, mat)
    points.frustumCulled = false
    return { geo: geo, mat: mat, points: points, pos: pos, col: col, siz: siz }
  }
  function makeStage(T, host) {
    var renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(1)
    renderer.setSize(host.width, host.height, false)
    renderer.setClearColor(0x000000, 0)
    var scene = new T.Scene()
    var aspect = host.width / Math.max(1, host.height)
    var camera = new T.PerspectiveCamera(40, aspect, 0.1, 120)
    scene.add(camera)
    return { renderer: renderer, scene: scene, camera: camera, aspect: aspect }
  }
  function labelPlane(T, text, family, color, widthWorld, heightWorld) {
    var cw = 1024, ch = 256
    var cv = new OffscreenCanvas(cw, ch)
    var ctx = cv.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.font = '800 150px ' + family
    ctx.fillText(String(text || ''), cw / 2, ch / 2, cw * 0.9)
    var tex = new T.CanvasTexture(cv)
    tex.minFilter = T.LinearFilter
    tex.magFilter = T.LinearFilter
    if ('SRGBColorSpace' in T) tex.colorSpace = T.SRGBColorSpace
    tex.needsUpdate = true
    var geo = new T.PlaneGeometry(widthWorld, heightWorld)
    var mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })
    var mesh = new T.Mesh(geo, mat)
    mesh.frustumCulled = false
    return { mesh: mesh, geo: geo, mat: mat, tex: tex }
  }
`,ul=_n+`
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.params = params
      this.count = Math.round(clampNum(params.count, 4000, 60000, 24000))
      this.arms = Math.round(clampNum(params.arms, 2, 8, 4))
      this.tilt = clampNum(params.tilt, 0, 90, 58) * Math.PI / 180
      this.dur = clampNum(params.duration, 0.3, 20, 6)
      const rng = rngOf((Number(host.seed) || 0) * 2654435761 + 0x51ed)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        const core = rng() < 0.12
        const r = core ? 0.03 + Math.pow(rng(), 1.6) * 0.22 : 0.18 + Math.pow(rng(), 0.62) * 0.82
        const arm = Math.floor(rng() * this.arms)
        const jitter = (rng() + rng() + rng() - 1.5) * (0.38 - 0.18 * r)
        const ang0 = arm / this.arms * Math.PI * 2 + r * 2.9 + jitter
        const y0 = (rng() + rng() + rng() - 1.5) * 0.16 * (1.1 - r) * (core ? 0.5 : 1)
        const speed = (0.4 + 1.55 / (0.35 + r * 1.2)) * 2.2 / this.dur
        const phase = rng() * Math.PI * 2
        const tw = rng()
        let c = mixRgb(ca, cb, clampNum(rng() * 0.6 + r * 0.4 + (core ? 0.15 : 0), 0, 1, 0.4))
        if (core) c = mixRgb(c, [1, 1, 1], 0.35)
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = core ? 1.1 + tw * 1.4 : 0.55 + tw * 1.0
        seeds.push({ r: r, ang0: ang0, y0: y0, speed: speed, phase: phase })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
      const title = String(params.title ?? '').trim()
      if (title) {
        const family = host.fontFamily || 'sans-serif'
        const label = labelPlane(T, title, family, '#ffffff', 2.6, 0.65)
        label.mesh.position.set(0, -1.05, 0.35)
        stage.scene.add(label.mesh)
        this.label = label
      }
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const ct = Math.cos(this.tilt), st = Math.sin(this.tilt)
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const a = s.ang0 + t * s.speed
        const x = Math.cos(a) * s.r
        const z0 = Math.sin(a) * s.r
        const y0 = s.y0 + Math.sin(t * 1.1 + s.phase) * 0.012
        p[i * 3] = x
        p[i * 3 + 1] = y0 * ct - z0 * st
        p[i * 3 + 2] = y0 * st + z0 * ct
      }
      this.kit.geo.attributes.position.needsUpdate = true
      const push = 1 - 0.16 * clampNum(t / Math.max(0.1, this.dur), 0, 1, 0)
      const fit = Math.max(0.45, Math.min(1, this.stage.aspect / 1.1))
      this.stage.camera.position.set(0, 0.05, 5.6 * push / fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.kit.mat.uniforms.uAlpha.value = clampNum(t / 0.35, 0, 1, 1)
      if (this.label) this.label.mat.opacity = clampNum((t - 0.35) / 0.9, 0, 1, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      if (this.label) { this.label.geo.dispose(); this.label.mat.dispose(); this.label.tex.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null; this.label = null
    },
  })
})()
`,fl=_n+`
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.params = params
      const rawShape = String(params.shape ?? 'knot')
      this.shape = ['knot', 'sphere', 'heart', 'helix'].indexOf(rawShape) >= 0 ? rawShape : 'knot'
      this.count = Math.round(clampNum(params.count, 4000, 60000, 20000))
      this.spin = clampNum(params.spin, 0, 2, 0.6)
      this.dur = clampNum(params.duration, 0.3, 20, 5)
      const rng = rngOf((Number(host.seed) || 0) * 2246822519 + 0x3c6e)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        let tx = 0, ty = 0, tz = 0
        if (this.shape === 'sphere') {
          const th = rng() * Math.PI * 2, u = rng() * 2 - 1
          const rad = Math.sqrt(Math.max(0, 1 - u * u))
          const rr = 0.82 + rng() * 0.12
          tx = Math.cos(th) * rad * rr; ty = u * rr; tz = Math.sin(th) * rad * rr
        } else if (this.shape === 'heart') {
          const th = rng() * Math.PI * 2
          const s = Math.sin(th)
          const hx = 16 * s * s * s / 17
          const hy = (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) / 17
          tx = hx * 0.95
          ty = hy * 0.95 + 0.05
          tz = (rng() * 2 - 1) * 0.34 * Math.max(0.18, 1 - Math.abs(hx) * 0.55)
        } else if (this.shape === 'helix') {
          const u = rng() * Math.PI * 4
          const y = (u / (Math.PI * 4) - 0.5) * 2.05
          if (rng() < 0.16) {
            const rr = rng() * 2 - 1
            tx = Math.cos(u) * 0.55 * rr; ty = y; tz = Math.sin(u) * 0.55 * rr
          } else {
            const ph = u + (rng() < 0.5 ? 0 : Math.PI)
            tx = Math.cos(ph) * 0.55; ty = y; tz = Math.sin(ph) * 0.55
          }
        } else {
          const u = rng() * Math.PI * 2
          const p = 2, q = 3
          const rr = 2 + Math.cos(q * u)
          tx = rr * Math.cos(p * u) * 0.34
          ty = rr * Math.sin(p * u) * 0.34
          tz = -Math.sin(q * u) * 0.34
          const jx = rng() + rng() + rng() - 1.5
          const jy = rng() + rng() + rng() - 1.5
          const jz = rng() + rng() + rng() - 1.5
          tx += jx * 0.09; ty += jy * 0.09; tz += jz * 0.09
        }
        const su = rng() * 2 - 1, sth = rng() * Math.PI * 2
        const srad = Math.sqrt(Math.max(0, 1 - su * su))
        const sdist = 2.3 + rng() * 2.4
        const sx = Math.cos(sth) * srad * sdist
        const sy = su * sdist
        const sz = Math.sin(sth) * srad * sdist
        const phase = rng() * Math.PI * 2
        const delay = rng() * 0.5
        const tw = rng()
        const c = mixRgb(ca, cb, clampNum(rng() * 0.7 + 0.15, 0, 1, 0.4))
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = 0.65 + tw * 1.05
        seeds.push({ tx: tx, ty: ty, tz: tz, sx: sx, sy: sy, sz: sz, phase: phase, delay: delay })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const twist = t * this.spin * 0.75 + 0.35
      const cy = Math.cos(twist), sy = Math.sin(twist)
      const enterDur = Math.min(1.6, Math.max(0.6, this.dur * 0.35))
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const k = clampNum((t - s.delay * enterDur * 0.6) / (enterDur * 0.75), 0, 1, 0)
        const e = 1 - Math.pow(1 - k, 3)
        const wobble = Math.sin(t * 1.2 + s.phase) * 0.016
        const tx = s.tx * cy + s.tz * sy
        const ty = s.ty + wobble
        const tz = -s.tx * sy + s.tz * cy
        const drift = 0.04 * (1 - e)
        p[i * 3] = s.sx + (tx - s.sx) * e + Math.sin(t * 1.7 + s.phase) * drift
        p[i * 3 + 1] = s.sy + (ty - s.sy) * e + Math.cos(t * 1.4 + s.phase) * drift
        p[i * 3 + 2] = s.sz + (tz - s.sz) * e
      }
      this.kit.geo.attributes.position.needsUpdate = true
      this.kit.mat.uniforms.uAlpha.value = clampNum(t / 0.2, 0, 1, 1)
      const fit = Math.max(0.45, Math.min(1, this.stage.aspect / 1.1))
      this.stage.camera.position.set(0, 0.55, 5.7 / fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null
    },
  })
})()
`,ml=_n+`
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.params = params
      this.count = Math.round(clampNum(params.count, 4000, 60000, 20000))
      this.dur = clampNum(params.duration, 0.5, 4, 1.6)
      const rng = rngOf((Number(host.seed) || 0) * 3266489917 + 0x7f4a)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        const u = rng() * 2 - 1, th = rng() * Math.PI * 2
        const rad = Math.sqrt(Math.max(0, 1 - u * u))
        const dx = Math.cos(th) * rad, dy = u, dz = Math.sin(th) * rad
        const dist = 0.55 + Math.pow(rng(), 0.7) * 1.85
        const phase = rng() * Math.PI * 2
        const tw = rng()
        const c = mixRgb(ca, cb, clampNum(rng() * 0.7 + 0.15, 0, 1, 0.4))
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = 0.7 + tw * 1.35
        seeds.push({ dx: dx, dy: dy, dz: dz, dist: dist, phase: phase })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
      this.rings = []
      if (params.rings !== false) {
        for (let j = 0; j < 2; j++) {
          const geo = new T.RingGeometry(0.93, 1.0, 96)
          const mat = new T.MeshBasicMaterial({
            color: new T.Color(j === 0 ? String(params.accent || '#22d3ee') : String(params.accent2 || '#a855f7')),
            transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, depthTest: false,
            blending: T.AdditiveBlending, toneMapped: false,
          })
          const mesh = new T.Mesh(geo, mat)
          mesh.frustumCulled = false
          stage.scene.add(mesh)
          this.rings.push({ mesh: mesh, geo: geo, mat: mat, delay: j * 0.14 })
        }
      }
      if (params.flare !== false) {
        const cv = new OffscreenCanvas(256, 256)
        const ctx = cv.getContext('2d')
        const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
        const c0 = hexRgb(params.accent), c1 = hexRgb(params.accent2)
        const rgba = function (c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')' }
        grad.addColorStop(0, rgba([1, 1, 1], 1))
        grad.addColorStop(0.22, rgba(c0, 0.85))
        grad.addColorStop(0.55, rgba(c1, 0.25))
        grad.addColorStop(1, rgba(c1, 0))
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, 256, 256)
        const tex = new T.CanvasTexture(cv)
        if ('SRGBColorSpace' in T) tex.colorSpace = T.SRGBColorSpace
        tex.needsUpdate = true
        const geo = new T.PlaneGeometry(2.4, 2.4)
        const mat = new T.MeshBasicMaterial({
          map: tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
          blending: T.AdditiveBlending, toneMapped: false,
        })
        const mesh = new T.Mesh(geo, mat)
        mesh.frustumCulled = false
        stage.scene.add(mesh)
        this.flare = { mesh: mesh, geo: geo, mat: mat, tex: tex }
      }
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const prog = clampNum(t / this.dur, 0, 1, 0)
      const growth = 1 - Math.exp(-4.6 * prog)
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const r = growth * s.dist * 2.25
        const spark = 1 + Math.sin(t * 8 + s.phase) * 0.03
        p[i * 3] = s.dx * r * spark
        p[i * 3 + 1] = s.dy * r * spark
        p[i * 3 + 2] = s.dz * r * spark
      }
      this.kit.geo.attributes.position.needsUpdate = true
      this.kit.mat.uniforms.uAlpha.value = clampNum(1 - Math.max(0, prog - 0.72) / 0.28, 0, 1, 1)
      for (let j = 0; j < this.rings.length; j++) {
        const ring = this.rings[j]
        const rp = clampNum((t - ring.delay) / (this.dur * 0.85), 0, 1, 0)
        const ease = 1 - Math.pow(1 - rp, 2.4)
        ring.mesh.scale.setScalar(0.18 + 3.5 * ease)
        ring.mesh.rotation.z = j * 0.65 + t * 0.18
        ring.mat.opacity = (1 - rp) * (1 - rp) * 0.85
      }
      if (this.flare) {
        const flash = Math.exp(-t * 5.2 / Math.max(0.4, this.dur * 0.45))
        this.flare.mesh.scale.setScalar(0.75 + (1 - flash) * 0.95)
        this.flare.mat.opacity = flash * 0.95
      }
      const fit = Math.max(0.45, Math.min(1, this.stage.aspect / 1.1))
      this.stage.camera.position.set(0, 0, 5.8 * (1 + 0.08 * growth) / fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      for (const ring of this.rings ?? []) { ring.geo.dispose(); ring.mat.dispose() }
      if (this.flare) { this.flare.geo.dispose(); this.flare.mat.dispose(); this.flare.tex.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null; this.rings = []; this.flare = null
    },
  })
})()
`,hl=_n+`
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      this.params = params
      const text = String(params.text ?? 'CRAFT').trim() || 'CRAFT'
      const subline = String(params.subline ?? '').trim()
      this.count = Math.round(clampNum(params.count, 4000, 60000, 24000))
      this.dur = clampNum(params.duration, 0.5, 10, 4)
      const cw = 1200, ch = 600, maxW = cw * 0.86
      const cv = new OffscreenCanvas(cw, ch)
      const ctx = cv.getContext('2d')
      ctx.clearRect(0, 0, cw, ch)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      let fs = 260
      ctx.font = '800 ' + fs + 'px ' + family
      const mm = ctx.measureText(text)
      if (mm.width > maxW) { fs = Math.max(80, Math.floor(fs * maxW / mm.width)); ctx.font = '800 ' + fs + 'px ' + family }
      ctx.fillText(text, cw / 2, subline ? ch * 0.43 : ch * 0.5, maxW)
      if (subline) {
        let sfs = 92
        ctx.font = '600 ' + sfs + 'px ' + family
        const sm = ctx.measureText(subline)
        if (sm.width > maxW * 0.9) { sfs = Math.max(36, Math.floor(sfs * maxW * 0.9 / sm.width)); ctx.font = '600 ' + sfs + 'px ' + family }
        ctx.globalAlpha = 0.85
        ctx.fillText(subline, cw / 2, ch * 0.72, maxW * 0.9)
      }
      const data = ctx.getImageData(0, 0, cw, ch).data
      const pts = []
      const step = 2
      for (let y = 0; y < ch; y += step) {
        for (let x = 0; x < cw; x += step) {
          if (data[(y * cw + x) * 4 + 3] > 70) pts.push([(x / cw) * 2 - 1, -((y / ch) * 2 - 1)])
        }
      }
      if (pts.length === 0) {
        for (let i = 0; i < 400; i++) {
          const a = i / 400 * Math.PI * 2
          pts.push([Math.cos(a) * 0.8, Math.sin(a) * 0.4])
        }
      }
      const rng = rngOf((Number(host.seed) || 0) * 668265263 + 0x1d3a)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        const pick = pts[Math.floor(rng() * pts.length)]
        const tx = pick[0] * 1.78 + (rng() - 0.5) * 0.028
        const ty = pick[1] * 0.92 + (rng() - 0.5) * 0.028
        const tz = (rng() - 0.5) * 0.2
        const su = rng() * 2 - 1, sth = rng() * Math.PI * 2
        const srad = Math.sqrt(Math.max(0, 1 - su * su))
        const sdist = 2.3 + rng() * 2.5
        const sx = Math.cos(sth) * srad * sdist
        const sy = su * sdist
        const sz = Math.sin(sth) * srad * sdist
        const phase = rng() * Math.PI * 2
        const delay = rng() * 0.55
        const tw = rng()
        const c = mixRgb(ca, cb, clampNum((tx + 1.8) / 3.6 * 0.7 + rng() * 0.3, 0, 1, 0.4))
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = 0.65 + tw * 1.05
        seeds.push({ tx: tx, ty: ty, tz: tz, sx: sx, sy: sy, sz: sz, phase: phase, delay: delay })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
      const tan = Math.tan(20 * Math.PI / 180)
      this.baseZ = Math.max(3.8, 3.6 / (0.78 * 2 * tan * Math.max(0.2, stage.aspect)))
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const enterDur = Math.min(1.4, Math.max(0.5, this.dur * 0.4))
      const exit = clampNum((t - this.dur * 0.84) / Math.max(0.05, this.dur * 0.16), 0, 1, 0)
      const rotY = Math.sin(t * 0.45) * 0.14 + t * 0.06
      const cy = Math.cos(rotY), sy = Math.sin(rotY)
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const k = clampNum((t - s.delay) / (enterDur * 0.82), 0, 1, 0)
        const e = 1 - Math.pow(1 - k, 3)
        const wob = Math.sin(t * 1.25 + s.phase) * 0.03
        const br = 1 + Math.sin(t * 1.8 + s.phase * 0.5) * 0.015
        const tx = (s.tx * cy + s.tz * sy) * br
        const ty = s.ty * br + wob
        const tz = (-s.tx * sy + s.tz * cy) * br
        let x = s.sx + (tx - s.sx) * e + Math.sin(t * 1.1 + s.phase) * 0.025 * (1 - e)
        let y = s.sy + (ty - s.sy) * e + Math.cos(t * 1.3 + s.phase) * 0.025 * (1 - e)
        let z = s.sz + (tz - s.sz) * e
        if (exit > 0) {
          const push = 1 + exit * 1.3
          x *= push; y *= push; z *= push
        }
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z
      }
      this.kit.geo.attributes.position.needsUpdate = true
      this.kit.mat.uniforms.uAlpha.value = clampNum((t - 0.05) / 0.25, 0, 1, 1) * (1 - exit)
      const fit = Math.min(1, 0.95 + 0.05 * clampNum(t / Math.max(0.1, this.dur), 0, 1, 0))
      this.stage.camera.position.set(0, 0, this.baseZ * fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null
    },
  })
})()
`,fo={"builtin/album-card":{manifest:Oc,code:Ic},"builtin/annotation-callout":{manifest:mc,code:hc},"builtin/bar-chart":{manifest:Qs,code:tc},"builtin/before-after":{manifest:Nc,code:Dc},"builtin/chapter-card":{manifest:Vc,code:qc},"builtin/chat-bubble":{manifest:oc,code:rc},"builtin/checklist":{manifest:lc,code:dc},"builtin/comment-card":{manifest:Uc,code:Kc},"builtin/compare-vs":{manifest:el,code:nl},"builtin/confetti-burst":{manifest:Vs,code:qs},"builtin/count-up":{manifest:Ls,code:$s},"builtin/countdown-ring":{manifest:Us,code:Ks},"builtin/cta-endcard":{manifest:jc,code:Yc},"builtin/donut-chart":{manifest:gc,code:yc},"builtin/glass-card-three":{manifest:Ns,code:Ds},"builtin/image-parallax":{manifest:Tc,code:Cc},"builtin/interview-split":{manifest:ol,code:rl},"builtin/karaoke-caption":{manifest:Js,code:Zs},"builtin/kinetic-title":{manifest:sc,code:cc},"builtin/kpi-dashboard":{manifest:Qc,code:tl},"builtin/line-chart":{manifest:ic,code:ac},"builtin/logo-reveal-3d":{manifest:Ac,code:Ec},"builtin/lower-third":{manifest:_s,code:Bs},"builtin/neon-flicker-title":{manifest:kc,code:Mc},"builtin/particle-burst":{manifest:ll,code:ml},"builtin/particle-galaxy":{manifest:sl,code:ul},"builtin/particle-morph":{manifest:cl,code:fl},"builtin/particle-text":{manifest:dl,code:hl},"builtin/photo-card-3d":{manifest:Rc,code:Hc},"builtin/photo-wall":{manifest:_c,code:Bc},"builtin/previz-shot":{manifest:Gc,code:Xc},"builtin/product-stand":{manifest:Wc,code:Pc},"builtin/progress-bar":{manifest:Gs,code:Xs},"builtin/promo-badge":{manifest:js,code:Ys},"builtin/quote-card":{manifest:uc,code:fc},"builtin/ranking-list":{manifest:ec,code:nc},"builtin/score-stars":{manifest:Sc,code:vc},"builtin/screen-mockup":{manifest:zc,code:Fc},"builtin/spec-table":{manifest:Jc,code:Zc},"builtin/timeline-events":{manifest:il,code:al},"builtin/title-rise":{manifest:zs,code:Fs},"builtin/vlog-stamp":{manifest:bc,code:wc},"builtin/waveform-visualizer":{manifest:pc,code:xc}},Yd=Object.keys(fo).sort();function mo(t){let e=fo[t];return e?{manifest:e.manifest,code:e.code}:null}function pl(t){return t<32||t>=127&&t<=159?!0:t===173||t===847||t===1564||t>=4447&&t<=4448||t>=6068&&t<=6069||t>=6155&&t<=6158||t>=8203&&t<=8207||t>=8234&&t<=8238||t>=8288&&t<=8303||t===12644||t>=65024&&t<=65039||t===65279||t===65440||t>=65520&&t<=65528||t>=113824&&t<=113827||t>=119155&&t<=119162||t>=917504&&t<=921599}var zt=(t,e)=>{if(e<0||e+2>t.length)throw new Error("font table is truncated");return t[e]<<8|t[e+1]},se=(t,e)=>{if(e<0||e+4>t.length)throw new Error("font table is truncated");return(t[e]<<24|t[e+1]<<16|t[e+2]<<8|t[e+3])>>>0},zi=(t,e)=>{if(e<0||e+4>t.length)throw new Error("font table is truncated");return String.fromCharCode(t[e],t[e+1],t[e+2],t[e+3])},dn=(t,e,n)=>{n<e||e>1114111||t.push([Math.max(0,e),Math.min(1114111,n)])},xl=(t,e,n)=>{let i=zt(t,e+6)>>1,o=e+14,r=o+i*2+2,a=r+i*2,s=a+i*2,l=s+i*2;for(let u=0;u<i;u+=1){let d=zt(t,r+u*2),h=zt(t,o+u*2);if(d===65535&&h===65535||h<d)continue;let f=zt(t,a+u*2),g=zt(t,s+u*2),y=-1;for(let p=d;p<=h&&p<=65534;p+=1){let c;if(g===0)c=p+f&65535;else{let m=s+u*2+g+(p-d)*2;c=m+2<=t.length?zt(t,m):0,c!==0&&(c=c+f&65535)}c!==0?y<0&&(y=p):y>=0&&(dn(n,y,p-1),y=-1)}y>=0&&dn(n,y,Math.min(h,65534))}},gl=(t,e,n)=>{let i=se(t,e+12);for(let o=0;o<i;o+=1){let r=e+16+o*12,a=se(t,r),s=se(t,r+4),l=se(t,r+8);if(s<a)continue;let u=l===0?a+1:a;dn(n,u,s)}},yl=(t,e,n)=>{let i=zt(t,e+6),o=zt(t,e+8);for(let r=0;r<o;r+=1)zt(t,e+10+r*2)!==0&&dn(n,i+r,i+r)},bl=(t,e,n)=>{for(let i=0;i<256;i+=1)t[e+6+i]!==0&&dn(n,i,i)},wl=t=>{t.sort((n,i)=>n[0]-i[0]||n[1]-i[1]);let e=[];for(let n of t){let i=e[e.length-1];i&&n[0]<=i[1]+1?n[1]>i[1]&&(i[1]=n[1]):e.push([n[0],n[1]])}return e};function ho(t){if(t.length<12)throw new Error("the file is too small to be a font");let e=zi(t,0);if(e==="wOFF"||e==="wOF2")throw new Error("WOFF/WOFF2 fonts cannot be checked; use a .ttf or .otf file");let n=0;if(e==="ttcf"){if(se(t,8)<1)throw new Error("the TrueType collection has no fonts");n=se(t,12)}else{let u=se(t,0),d=zi(t,0);if(u!==65536&&d!=="OTTO"&&d!=="true"&&d!=="typ1")throw new Error("the file is not a TrueType/OpenType font")}let i=zt(t,n+4),o=-1;for(let u=0;u<i;u+=1){let d=n+12+u*16;if(zi(t,d)==="cmap"){o=se(t,d+8);break}}if(o<0)throw new Error("the font has no cmap table");let r=zt(t,o+2),a=[],s=0;for(let u=0;u<r;u+=1){let d=o+4+u*8,h=zt(t,d),f=zt(t,d+2),g=o+se(t,d+4);if(!(h===0||h===3&&(f===1||f===10)))continue;let y=zt(t,g);y===4?(xl(t,g,a),s+=1):y===12?(gl(t,g,a),s+=1):y===6?(yl(t,g,a),s+=1):y===0&&(bl(t,g,a),s+=1)}if(s===0)throw new Error("the font has no supported Unicode cmap subtable");let l=wl(a);return{ranges:l,covers(u){let d=0,h=l.length-1;for(;d<=h;){let f=d+h>>1,[g,y]=l[f];if(u<g)h=f-1;else if(u>y)d=f+1;else return!0}return!1}}}var kl=t=>{let e=t.codePointAt(0);return e===void 0||pl(e)?!1:!/\s/u.test(t)};function Bn(t,e){let n=[];for(let i of Array.from(e)){if(!kl(i)||n.includes(i))continue;let o=i.codePointAt(0);t.covers(o)||n.push(i)}return n}function Ln(t){return t.slice(0,12).map(e=>{let n=e.codePointAt(0)??0;return`${e} (U+${n.toString(16).toUpperCase().padStart(4,"0")})`}).join(", ")}var Ml=[".ttf",".otf"],$n=new Map,Fi=new Map,Sl=(t,e)=>`${t.replace(/[\\/]+$/,"")}/${e}`;function vl(t){let e=Ee(t);return e?[...new Set([e.family,...e.aliases,e.label])]:[]}function Tl(t){if(typeof document>"u")return;let e=document.createElement("canvas").getContext("2d");if(!e)return;let n="mmmmmmmmmmlliWw\u6C49\u5B57\u6D4B\u8BD50123456789",i=["monospace","serif","sans-serif"],o=i.map(r=>(e.font=`72px ${r}`,e.measureText(n).width));for(let r of vl(t))if(i.some((s,l)=>(e.font=`72px ${be(r)}, ${s}`,Math.abs(e.measureText(n).width-o[l])>.01)))return r}async function po(t,e){let n=$n.get(t);if(n)return n;let i=Fi.get(t);if(i)return i;let o=(async()=>{let r=e.fontDirectory?.trim()??"",a=null,s="";if(r)for(let h of Ml){let f=Sl(r,`${t}${h}`);try{let g=await e.readFile(f);if(g.byteLength>0){a=g,s=f;break}}catch{}}if(!a){let h=Tl(t);if(!h){let g=Ee(t),y=r?`put ${t}.ttf (or ${t}.otf) in ${r}`:"no font directory was given (expected <workspace>/timelines/fonts)";throw new Error(`Project font "${t}" is missing: ${y}`+(g?`, or install "${g.family}" (${g.label}) on this machine. `:". ")+"Text is not rendered with a fallback font.")}let f={path:h,systemFamily:h};return $n.set(t,f),f}let l;try{l=ho(a)}catch(h){throw new Error(`Project font "${t}" at ${s} could not be read: ${h instanceof Error?h.message:String(h)}`)}try{if(typeof document<"u"&&typeof FontFace=="function"){let h=a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength),f=new FontFace(Ke(t),h);await f.load(),document.fonts.add(f)}}catch(h){throw new Error(`Project font "${t}" at ${s} could not be loaded in this browser: ${h instanceof Error?h.message:String(h)}`)}let u=new Uint8Array(a.byteLength);u.set(a);let d={coverage:l,path:s,bytes:u};return $n.set(t,d),d})();Fi.set(t,o);try{return await o}finally{Fi.delete(t)}}function Cl(t){let e=new Map;for(let n of t){if(!Mn(n))continue;let i=n.style?.fontFamily,o=yn;if(i&&i.trim()){let s=Zt(i);if(!s)throw new Error(we(i));o=s}let r=n.text??"";if(!r.trim())continue;let a=e.get(o)??[];a.push(r),e.set(o,a)}return e}async function xo(t,e){let n=Cl(t);for(let[i,o]of n){let r=await po(i,e);if(!r.coverage)continue;let a=[];for(let s of o)for(let l of Bn(r.coverage,s))a.includes(l)||a.push(l);if(a.length>0)throw new Error(`Project font "${i}" has no glyph for ${Ln(a)}. Change the text or the font \u2014 the render is refused rather than falling back to a system font.`)}}async function go(t,e){let n=oi(t),i=await po(n,e);return{id:n,path:i.path,...i.bytes?{bytes:i.bytes}:{},...i.coverage?{coverage:i.coverage}:{},...i.systemFamily?{systemFamily:i.systemFamily}:{}}}function yo(t){let e=oi(t),n=$n.get(e);if(!n)throw new Error(`Project font "${e}" is not loaded; call ensureTimelineFonts before drawing \u2014 system font fallback is disabled.`);return be(n.systemFamily??Ke(e))}var Ut=class extends Error{constructor(n,i,o,r){super(n);this.kind=i;this.stage=o;this.detail=r;this.name="MotionFailureError"}};function bo(t){if(t instanceof Ut)return t;let e=t instanceof Error?t.message:String(t);return new Ut(e,"component-error")}var Al=`
let __motionDefinition = null;
let __motionCanvas = null;
let __motionHostTime = 0;
let __motionAssetBase = null;
let __motionFontFamily = null;
try { if (typeof self.window === 'undefined') self.window = self; } catch (_) {}
// Force software 2D canvases inside the worker: GPU-rasterized OffscreenCanvas 2D can differ by a
// rounding step between otherwise identical renders (visible as a nondeterministic check --render).
;(function () {
  const proto = typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype;
  if (!proto || typeof proto.getContext !== 'function') return;
  const original = proto.getContext;
  proto.getContext = function (type, options) {
    if (type === '2d') return original.call(this, type, Object.assign({ willReadFrequently: true }, options || {}));
    return original.call(this, type, options);
  };
})();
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
let __motionVideoSeq = 0;
const __motionVideoPending = new Map();
function __motionVideoFrame(src, time) {
  return new Promise(function (resolve) {
    const url = __motionResolveAsset(src);
    if (!url) { resolve(null); return; }
    const id = ++__motionVideoSeq;
    const timer = setTimeout(function () {
      const pending = __motionVideoPending.get(id);
      if (pending) { __motionVideoPending.delete(id); pending.resolve(null); }
    }, 8000);
    __motionVideoPending.set(id, { resolve: resolve, timer: timer });
    self.postMessage({ type: 'video-frame-request', id: id, url: url, time: Number(time) || 0 });
  });
}
self.CraftMotion = {
  define: function (definition) {
    __motionDefinition = definition;
  },
};
`,El=`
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
  if (message.type === 'video-frame') {
    const pending = __motionVideoPending.get(message.id);
    if (pending) {
      __motionVideoPending.delete(message.id);
      clearTimeout(pending.timer);
      pending.resolve(message.bitmap || null);
    }
    return;
  }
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
        videoFrame: __motionVideoFrame,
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
`;function Rl(t){let e=URL.createObjectURL(new Blob([t],{type:"text/javascript"})),n=new Worker(e),i={onMessage:null,onError:null,postMessage(o,r){r&&r.length>0?n.postMessage(o,r):n.postMessage(o)},terminate(){try{n.terminate()}catch{}try{URL.revokeObjectURL(e)}catch{}}};return n.onmessage=o=>i.onMessage?.(o.data),n.onerror=o=>i.onError?.(o.message||"motion worker failed"),i}function wo(t,e,n,i,o,r,a){let s=Math.max(8,Math.min(i,o)*.08),l=Math.min(12,Math.max(3,Math.min(i,o)*.03));t.save(),t.beginPath(),typeof t.roundRect=="function"?t.roundRect(e,n,i,o,l):t.rect(e,n,i,o),t.fillStyle="rgba(38, 12, 18, 0.82)",t.fill(),t.strokeStyle="rgba(255, 112, 132, 0.9)",t.lineWidth=Math.max(1,Math.min(i,o)*.006),typeof t.setLineDash=="function"&&t.setLineDash([8,5]),t.stroke(),typeof t.setLineDash=="function"&&t.setLineDash([]);let u=Math.max(11,Math.min(22,Math.min(i,o)*.08)),d=Math.max(9,u*.62);t.textAlign="left",t.textBaseline="top",t.fillStyle="rgba(255, 226, 231, 0.96)",t.font=`600 ${u}px system-ui, -apple-system, "Segoe UI", sans-serif`;let h="Motion \u7EC4\u4EF6\u6E32\u67D3\u5931\u8D25";t.measureText(h).width<i-s*2&&t.fillText(h,e+s,n+s),t.fillStyle="rgba(255, 196, 205, 0.92)",t.font=`${d}px system-ui, -apple-system, "Segoe UI", sans-serif`;let g=`${r} \xB7 ${a}`;if(t.measureText(g).width>i-s*2){for(;g.length>4&&t.measureText(`${g}\u2026`).width>i-s*2;)g=g.slice(0,-2);g=`${g}\u2026`}let y=u+s*.35;t.measureText(g).width<=i-s*2&&o>=s*2+y+d&&t.fillText(g,e+s,n+s+y),t.restore()}var Ni=class{constructor(){$(this,"entries",new Map)}async frame(e,n){if(!e||typeof document>"u")return null;let i=this.entries.get(e);if(!i&&(i=this.open(e),this.entries.set(e,i),this.entries.size>8)){let l=this.entries.keys().next().value;l&&l!==e&&this.release(l)}let o=i,r=await o.ready;if(!r)return null;let a=async()=>this.grab(o,r,n),s=o.queue.then(a,a);return o.queue=s.then(()=>{},()=>{}),s}open(e){let n=document.createElement("video");n.muted=!0,n.playsInline=!0,n.preload="auto",n.setAttribute("playsinline","");let i=new Promise(o=>{let r=!1,a,s=d=>{r||(r=!0,a&&clearTimeout(a),n.removeEventListener("loadeddata",l),n.removeEventListener("error",u),o(d?n:null))},l=()=>s(!0),u=()=>s(!1);a=setTimeout(()=>s(!1),8e3),n.addEventListener("loadeddata",l),n.addEventListener("error",u),n.src=e;try{n.load()}catch{}});return{video:n,ready:i,queue:Promise.resolve(),canvas:null}}async grab(e,n,i){if(!n.videoWidth||!n.videoHeight)return null;let o=Number.isFinite(n.duration)?n.duration:0,r=Math.max(0,i);o>0&&(r=Math.min(r,Math.max(0,o-.001))),Math.abs(n.currentTime-r)>5e-4&&await new Promise(u=>{let d=!1,h,f=()=>{d||(d=!0,h&&clearTimeout(h),n.removeEventListener("seeked",f),n.removeEventListener("error",f),u())};h=setTimeout(f,3e3),n.addEventListener("seeked",f),n.addEventListener("error",f);try{n.currentTime=r}catch{f()}});let a=n.videoWidth,s=n.videoHeight;if(!a||!s)return null;(!e.canvas||e.canvas.width!==a||e.canvas.height!==s)&&(e.canvas=new OffscreenCanvas(a,s));let l=e.canvas.getContext("2d");if(!l)return null;l.clearRect(0,0,a,s),l.drawImage(n,0,0,a,s);try{return await createImageBitmap(e.canvas)}catch{return null}}release(e){let n=this.entries.get(e);if(n){this.entries.delete(e);try{n.video.pause(),n.video.removeAttribute("src"),n.video.load()}catch{}}}dispose(){for(let e of[...this.entries.keys()])this.release(e)}},Gn=class{constructor(e){this.options=e;$(this,"entries",new Map);$(this,"missingReported",new Set);$(this,"videoFrames",new Ni)}frame(e,n){let i=e.componentId?.trim();if(!i)return Promise.resolve(null);let o=this.options.components[i];if(!o)return this.missingReported.has(i)||(this.missingReported.add(i),console.warn("[motion] component is missing:",i),this.options.onFailure?.({overlayId:e.id,componentId:i,message:`component "${i}" is missing`,kind:"missing-component"})),this.options.failurePlaceholder===!1?Promise.resolve(null):Promise.resolve({width:this.options.width,height:this.options.height,draw:(l,u,d,h,f)=>wo(l,u,d,h,f,i,`component "${i}" is missing`)});let r=JSON.stringify({componentId:i,params:e.params??{},seed:e.seed??0,width:this.options.width,height:this.options.height,assetBase:o.assetBase??null}),a=this.entries.get(e.id);(!a||a.key!==r||a.disposed)&&(this.drop(e.id),a=this.createEntry(e,o,r,i),this.entries.set(e.id,a));let s=a;return new Promise(l=>{let u=async()=>{if(s.disposed){l(null);return}try{await s.ready;let d=await this.renderFrame(s,n);l({width:d.width,height:d.height,draw:(h,f,g,y,p)=>h.drawImage(d,f,g,y,p),release:()=>d.close()})}catch(d){let h=bo(d);if(h.kind==="disposed"){l(null);return}let f=!s.reported;if(s.reported=!0,f&&(console.warn("[motion] frame failed:",h.message),h.detail&&console.warn("[motion] component error:",h.detail),this.options.onFailure?.({overlayId:e.id,componentId:i,message:h.message,kind:h.kind,...h.stage?{stage:h.stage}:{},...h.detail?{detail:h.detail}:{}})),this.drop(e.id),this.options.failurePlaceholder===!1){l(null);return}l({width:this.options.width,height:this.options.height,draw:(g,y,p,c,m)=>wo(g,y,p,c,m,i,h.message)})}};s.chain=s.chain.then(u,u)})}prune(e){let n=new Set(e),i=0;for(let o of[...this.entries.keys()])n.has(o)||(this.drop(o),i+=1);return i}dispose(){for(let e of[...this.entries.keys()])this.drop(e);this.videoFrames.dispose()}createEntry(e,n,i,o){let r=n.manifest.three===!0&&n.threeCode?`${n.threeCode}
;
`:"",a=[Al,`
`,r,n.code,`
`,El].join(""),s=(this.options.createWorker??Rl)(a),l=new Map,u,d,h=new Promise((c,m)=>{u=c,d=m}),f={worker:s,key:i,ready:h,failReady:d,readySettled:!1,chain:Promise.resolve(),seq:0,pending:l,disposed:!1,reported:!1};h.catch(()=>{});let g=c=>{f.readySettled||(f.readySettled=!0,f.failReady(c));for(let[m,w]of l)clearTimeout(w.timer),w.reject(c),l.delete(m)},y;return s.onMessage=c=>{let m=c;if(m.type==="video-frame-request"&&typeof m.id=="number"){let w=m.id,k=String(m.url??""),A=Number(m.time)||0;this.videoFrames.frame(k,A).then(S=>{try{S?s.postMessage({type:"video-frame",id:w,bitmap:S},[S]):s.postMessage({type:"video-frame",id:w,bitmap:null})}catch{try{S?.close()}catch{}}}).catch(()=>{try{s.postMessage({type:"video-frame",id:w,bitmap:null})}catch{}});return}if(m.type==="ready"){clearTimeout(y),f.readySettled||(f.readySettled=!0,u());return}if(m.type==="frame"&&typeof m.id=="number"&&m.bitmap){let w=l.get(m.id);if(!w){m.bitmap.close();return}clearTimeout(w.timer),l.delete(m.id),w.resolve(m.bitmap);return}if(m.type==="context-lost"){clearTimeout(y),g(new Ut("webgl context lost","context-lost","renderFrame"));return}if(m.type==="error"){let w=m.stage??"worker",k=new Ut(m.message??"motion component failed","component-error",w,m.stack||void 0);if(typeof m.id=="number"){let A=l.get(m.id);if(A){clearTimeout(A.timer),l.delete(m.id),A.reject(k);return}}clearTimeout(y),g(k)}},s.onError=c=>{clearTimeout(y);let m=c||void 0;g(new Ut(m||"motion worker failed","worker-error","worker",m))},(async()=>{let c=na(n.manifest,e.params),w=(typeof c.fontFamily=="string"?Zt(c.fontFamily):void 0)??n.manifest.fontFamily??yn,k=null,A=null,S=this.options.fontReader;if(S)try{let C=await go(w,S);if(C.systemFamily)A=be(C.systemFamily);else{if(!C.bytes||!C.coverage)throw new Error(`Project font "${w}" has no readable font file`);let v=[];for(let X of n.manifest.contentParams){let H=c[X.key];if(typeof H=="string")v.push(H);else if(Array.isArray(H))for(let F of H)typeof F=="string"&&v.push(F)}let R=[];for(let X of v)for(let H of Bn(C.coverage,X))R.includes(H)||R.push(H);if(R.length>0)throw new Error(`Project font "${w}" has no glyph for ${Ln(R)}`);let Y=C.bytes.slice();k={family:Ke(C.id),bytes:Y.buffer}}}catch(C){if(!this.options.allowFontFallback)throw new Ut(C instanceof Error?C.message:String(C),"component-error","mount");let v=C instanceof Error?C.message:String(C);this.options.onFailure?.({overlayId:e.id,componentId:o,message:v,kind:"font-fallback",stage:"mount"}),A=ue(w)}y=setTimeout(()=>{g(new Ut("motion mount timed out","mount-timeout","mount"))},this.options.initTimeoutMs??3e3),s.postMessage({type:"init",width:this.options.width,height:this.options.height,params:c,seed:e.seed??0,assetBase:n.assetBase??null,...k?{font:k}:{},...A?{fontFamily:A}:{}},k?[k.bytes]:[])})().catch(c=>{clearTimeout(y),g(bo(c))}),f}renderFrame(e,n){return new Promise((i,o)=>{let r=e.seq+=1,a=setTimeout(()=>{e.pending.delete(r),o(new Ut("motion renderFrame timed out","render-timeout","renderFrame"))},this.options.frameTimeoutMs??1e3);e.pending.set(r,{resolve:i,reject:o,timer:a}),e.worker.postMessage({type:"render",id:r,time:n})})}drop(e){let n=this.entries.get(e);if(n){this.entries.delete(e),n.disposed=!0;for(let i of n.pending.values())clearTimeout(i.timer),i.reject(new Ut("motion host disposed","disposed"));n.pending.clear();try{n.worker.terminate()}catch{}}}};function Hl(t){if(!/^file:\/\//i.test(t))return null;let e=t.replace(/^file:\/\//i,"");try{e=decodeURIComponent(e)}catch{}return/^\/[A-Za-z]:/.test(e)&&(e=e.slice(1)),/^[A-Za-z]:/.test(e)?e.replace(/\//g,"\\"):e.startsWith("/")?e:null}function ko(t){let e=Hl(t);return e||(/^[A-Za-z]:[\\/]/.test(t)||t.startsWith("/")?t:null)}function Mo(t,e,n){let i=null;if(n)try{i=new URL(n).protocol}catch{i=null}if(n&&(i==="http:"||i==="https:")){let o=ko(t);if(o)return`${n.replace(/\/+$/,"")}/api/media?path=${encodeURIComponent(o)}`}if(n&&i==="craft-local:"){let o=ko(t);if(o)return`craft-local://media/?path=${encodeURIComponent(o)}`}try{return new URL(t,e).href}catch{return/^[A-Za-z]:[\\/]/.test(t)?`file:///${encodeURI(t.replace(/\\/g,"/"))}`:t}}var Wl="timeline:frame-size";function So(t,e){return{type:Wl,width:t,height:e}}var un={threshold:0,knee:0,ratio:1,attack:.003,release:.25};function Xn(t,e){let n=t.createBiquadFilter();n.type="highpass",n.Q.value=.707;let i=t.createBiquadFilter();i.type="lowshelf",i.frequency.value=Ze.low;let o=t.createBiquadFilter();o.type="peaking",o.frequency.value=Ze.mid,o.Q.value=Ze.midQ;let r=t.createBiquadFilter();r.type="highshelf",r.frequency.value=Ze.high;let a=t.createBiquadFilter();a.type="lowpass",a.Q.value=.707;let s=t.createDynamicsCompressor();n.connect(i),i.connect(o),o.connect(r),r.connect(a),a.connect(s);let l=u=>{let d=ze(u),h=t.sampleRate>0?t.sampleRate/2:2e4;n.frequency.value=d.highpass>0?Math.min(d.highpass,h):20,i.gain.value=d.bass,o.gain.value=d.mid,r.gain.value=d.treble,a.frequency.value=d.lowpass>0?Math.min(d.lowpass,h):Math.min(2e4,h),d.compress?(s.threshold.value=d.threshold,s.knee.value=jt.knee,s.ratio.value=d.ratio,s.attack.value=d.attack,s.release.value=d.release):(s.threshold.value=un.threshold,s.knee.value=un.knee,s.ratio.value=un.ratio,s.attack.value=un.attack,s.release.value=un.release)};return l(e),{input:n,output:s,update:l}}var fn=t=>10**(t/20),vo=(t,e,n)=>Math.min(n,Math.max(e,t));function Bi(t){return t>1e-6?vo(fn(-18)/t,fn(-12),fn(12)):1}var _i=class{constructor(e=48e3){$(this,"sampleRate");$(this,"block");$(this,"threshold",fn(-45));$(this,"floor",fn(-18));$(this,"gate",1);$(this,"curve",[]);$(this,"blockIndex",-1);$(this,"blockSum",0);$(this,"blockCount",0);$(this,"sumSq",0);$(this,"rmsCount",0);this.sampleRate=Math.max(1,e),this.block=Math.max(1,Math.round(.02*this.sampleRate))}add(e,n=0){let i=e.reduce((o,r)=>Math.max(o,r.length),0);for(let o=0;o<i;o+=1){let r=n+o;if(r<0)continue;if(r%4===0)for(let l of e){let u=l[o]??0;this.sumSq+=u*u,this.rmsCount+=1}let a=Math.floor(r/this.block);if(a!==this.blockIndex){for(this.blockIndex>=0&&this.flushBlock();this.blockIndex<a-1;)this.blockIndex+=1,this.flushBlock();this.blockIndex=a}let s=0;for(let l of e){let u=Math.abs(l[o]??0);u>s&&(s=u)}this.blockSum+=s*s,this.blockCount+=1}}finish(){return this.blockCount>0&&this.flushBlock(),this.curve.length===0&&this.flushBlock(),{rms:this.rmsCount>0?Math.sqrt(this.sumSq/this.rmsCount):0,gate:Float32Array.from(this.curve)}}flushBlock(){let n=(this.blockCount>0?Math.sqrt(this.blockSum/this.blockCount):0)>=this.threshold?1:this.floor;this.gate+=(n-this.gate)*(n>this.gate?.55:.08),this.curve.push(this.gate),this.blockSum=0,this.blockCount=0}};function jn(t){return[t.src,t.size??"",t.modified??"",t.etag??"",t.sampleRate,t.duration===void 0?"":Math.round(t.duration*1e3),t.channels??""].join("|")}function Yn(t){return{size:t.headers.get("content-length"),modified:t.headers.get("last-modified"),etag:t.headers.get("etag")}}var Pl=32,fe=new Map;function mn(t){let e=fe.get(t);if(e)return fe.delete(t),fe.set(t,e),e}function Ol(t,e){for(fe.delete(t),fe.set(t,e);fe.size>Pl;){let n=fe.keys().next().value;if(n===void 0)break;fe.delete(n)}}var Di=new Map,Il=.5,zl=["const GATE_BLOCK_SECONDS = 0.02;","const THRESHOLD = 10 ** (-45 / 20);","const FLOOR = 10 ** (-18 / 20);","const ATTACK = 0.55;","const RELEASE = 0.08;","let meter = null;","function start(sampleRate) {","  const rate = Math.max(1, sampleRate || 48000);","  meter = { block: Math.max(1, Math.round(GATE_BLOCK_SECONDS * rate)), gate: 1, curve: [], blockIndex: -1, blockSum: 0, blockCount: 0, sumSq: 0, rmsCount: 0 };","}","function flush() {","  const m = meter;","  const rms = m.blockCount > 0 ? Math.sqrt(m.blockSum / m.blockCount) : 0;","  const target = rms >= THRESHOLD ? 1 : FLOOR;","  m.gate += (target - m.gate) * (target > m.gate ? ATTACK : RELEASE);","  m.curve.push(m.gate);","  m.blockSum = 0;","  m.blockCount = 0;","}","function add(channels, startFrame) {","  const m = meter;","  let frames = 0;","  for (const channel of channels) frames = Math.max(frames, channel.length);","  for (let index = 0; index < frames; index += 1) {","    const frame = startFrame + index;","    if (frame < 0) continue;","    if (frame % 4 === 0) {","      for (const channel of channels) {","        const value = channel[index] || 0;","        m.sumSq += value * value;","        m.rmsCount += 1;","      }","    }","    const blockIndex = Math.floor(frame / m.block);","    if (blockIndex !== m.blockIndex) {","      if (m.blockIndex >= 0) flush();","      while (m.blockIndex < blockIndex - 1) { m.blockIndex += 1; flush(); }","      m.blockIndex = blockIndex;","    }","    let peak = 0;","    for (const channel of channels) {","      const value = Math.abs(channel[index] || 0);","      if (value > peak) peak = value;","    }","    m.blockSum += peak * peak;","    m.blockCount += 1;","  }","}","self.onmessage = (event) => {","  const message = event.data;",'  if (message.type === "start") { start(message.sampleRate); return; }','  if (message.type === "chunk") { add(message.channels, message.startFrame); return; }','  if (message.type === "finish") {',"    const m = meter;","    if (m.blockCount > 0) flush();","    if (m.curve.length === 0) flush();","    const rms = m.rmsCount > 0 ? Math.sqrt(m.sumSq / m.rmsCount) : 0;","    const gate = Float32Array.from(m.curve);",'    self.postMessage({ type: "result", rms, gate }, [gate.buffer]);',"  }","};"].join(`
`);function To(t,e,n){let i=[];for(let o of t){let r=new Float32Array(n-e);for(let a=e;a<n;a+=1)r[a-e]=o[a]??0;i.push(r)}return i}async function Co(){await new Promise(t=>setTimeout(t,0))}async function Fl(t,e,n){if(typeof Worker>"u"||typeof Blob>"u"||typeof URL>"u")return null;let i=URL.createObjectURL;if(typeof i!="function")return null;let o="",r=null;try{o=i.call(URL,new Blob([zl],{type:"text/javascript"})),r=new Worker(o)}catch{return o&&URL.revokeObjectURL(o),null}try{return await new Promise((a,s)=>{r.onmessage=d=>{let h=d.data;h?.type==="result"&&typeof h.rms=="number"&&h.gate&&a({rms:h.rms,gate:h.gate})},r.onerror=()=>s(new Error("mastering worker failed")),r.postMessage({type:"start",sampleRate:e});let l=t.reduce((d,h)=>Math.max(d,h.length),0);(async()=>{for(let d=0;d<l;d+=n){let h=Math.min(l,d+n),f=To(t,d,h);r.postMessage({type:"chunk",channels:f,startFrame:d},f.map(g=>g.buffer)),await Co()}r.postMessage({type:"finish"})})().catch(s)})}catch{return null}finally{r?.terminate(),URL.revokeObjectURL(o)}}async function Nl(t,e,n){let i=new _i(e),o=t.reduce((r,a)=>Math.max(r,a.length),0);for(let r=0;r<o;r+=n){let a=Math.min(o,r+n);i.add(To(t,r,a),r),await Co()}return i.finish()}async function Un(t,e,n,i={}){let o=mn(t);if(o)return o;let r=Di.get(t);if(r)return r;let a=Math.max(1,Math.round(Math.max(1,n)*(i.chunkSeconds??Il))),s=(async()=>{let u=(i.useWorker===!1?null:await Fl(e,n,a))??await Nl(e,n,a),d={gain:Bi(u.rms),gate:u.gate};return Ol(t,d),d})();Di.set(t,s);try{return await s}finally{Di.delete(t)}}function Li(t,e){if(t.length===0)return 1;let n=vo(e/.02,0,t.length-1),i=Math.floor(n),o=Math.min(t.length-1,i+1),r=n-i;return(t[i]??1)+((t[o]??1)-(t[i]??1))*r}function Ao(t,e,n,i,o=50){let r=Math.max(2,Math.ceil(Math.max(0,i)*o)+1),a=n-e,s=new Float32Array(r);for(let l=0;l<r;l+=1){let u=l/(r-1);s[l]=Li(t,e+a*u)}return s}var Kn=class{constructor(e){$(this,"context");$(this,"offset",0);$(this,"startedAt",0);$(this,"running",!1);$(this,"limit",Number.POSITIVE_INFINITY);$(this,"listeners",new Set);$(this,"frame",0);$(this,"tick",()=>{if(this.running){if(this.time>=this.limit-1e-6){this.offset=this.limit,this.running=!1,this.emit();return}this.emit(),this.frame=requestAnimationFrame(this.tick)}});this.context=e??new AudioContext}get time(){if(!this.running)return this.offset;let e=Math.max(0,this.context.currentTime-this.startedAt);return Math.min(this.limit,this.offset+e)}get playing(){return this.running}setLimit(e){this.limit=Math.max(.1,e)}contextTimeOf(e){return this.running?this.startedAt+(e-this.offset):this.context.currentTime}async play(e=0){this.running||(this.context.state==="suspended"&&await this.context.resume(),this.offset>=this.limit-1e-6&&(this.offset=0),this.startedAt=this.context.currentTime+Math.max(0,e),this.running=!0,this.emit(),this.tick())}pause(){this.running&&(this.offset=this.time,this.running=!1,cancelAnimationFrame(this.frame),this.emit())}seek(e){this.offset=Math.min(this.limit,Math.max(0,e)),this.startedAt=this.context.currentTime,this.emit()}subscribe(e){return this.listeners.add(e),e(this.time,this.running),()=>this.listeners.delete(e)}emit(){for(let e of this.listeners)e(this.time,this.running)}};var $i=/\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i,Eo=.2,Dl=100,Ro=(t,e)=>Math.min(e,Math.max(0,t));function _l(t,e,n,i){let o=n.duration,r=new Set([0,o]),a=y=>{y>0&&y<o&&r.add(y)},s=Math.max(0,n.fade?.fadeIn??0),l=Math.max(0,n.fade?.fadeOut??0);s>0&&s<o&&r.add(s),l>0&&o-l>0&&r.add(o-l);for(let y of n.automation??[])y.time>0&&y.time<o&&r.add(y.time);let u=Ei(e,n);u.fadeIn>0&&a(u.fadeIn),u.fadeOut>0&&a(o-u.fadeOut);let d=Ai(e);d&&e.fade&&(e.fade.fadeIn>0&&a(d.start+e.fade.fadeIn-n.start),e.fade.fadeOut>0&&a(d.end-e.fade.fadeOut-n.start)),t.settings.masterFade&&(t.settings.masterFade.fadeIn>0&&a(t.settings.masterFade.fadeIn-n.start),t.settings.masterFade.fadeOut>0&&a(i-t.settings.masterFade.fadeOut-n.start));let h=[...r].sort((y,p)=>y-p),f=[],g=y=>an(t,e,n,n.start+y);for(let[y,p]of h.entries()){f.push({time:p,value:g(p)});let c=h[y+1];if(c!==void 0){let m=(p+c)/2;f.push({time:m,value:g(m)})}}return f}var Bl=(t,e,n,i)=>`${n.muted?"m":n.volume??1}|${n.fade?.fadeIn??0}|${n.fade?.fadeOut??0}|${JSON.stringify(n.automation??null)}|${JSON.stringify(n.audioTransition??null)}|${e.volume??1}|${JSON.stringify(e.fade??null)}|${JSON.stringify(t.settings.masterFade??null)}|${i}`,Ll=t=>`${t.src}|${t.start}|${t.in}|${t.duration}|${Me(t)}|${t.audioEffect?.normalize===!0}|${t.audioEffect?.denoise===!0}`,$l=(t,e)=>t.kind==="audio"||!$i.test(e.src),hn=class{constructor(e){this.clock=e;$(this,"context");$(this,"master");$(this,"trackGains",new Map);$(this,"active",new Map);$(this,"buffers",new Map);$(this,"decoding",new Map);$(this,"mastered",new Map);$(this,"sourceKeys",new Map);$(this,"mastering",new Map);$(this,"wantedMastering",new Set);$(this,"doc",null);$(this,"urlOf",()=>null);$(this,"playing",!1);$(this,"timer",null);$(this,"lastScheduled",0);$(this,"tick",()=>{if(!this.playing||!this.clock.playing||!this.doc)return;let n=this.clock.time+Eo;if(n<=this.lastScheduled)return;let i=!1;for(let o of this.itemsOf(this.doc).values()){if(this.active.has(o.key)||o.start>n||o.start+o.duration<=this.lastScheduled)continue;let r=this.bufferFor(o.src);if(r){if(o.effect&&(o.effect.normalize===!0||o.effect.denoise===!0)&&!this.mastered.has(o.src)){this.ensureMastering(o.src),i=!0;continue}this.schedule(o,r)}}i||(this.lastScheduled=n)});this.context=e.context,this.master=this.context.createGain(),this.master.connect(this.context.destination)}apply(e,n){this.doc=e,this.urlOf=n;let i=this.itemsOf(e);this.wantedMastering.clear();for(let a of i.values())a.effect&&(a.effect.normalize===!0||a.effect.denoise===!0)&&this.wantedMastering.add(a.src);let o=new Set([...e.tracks.map(a=>a.id),"overlay"]);for(let a of e.tracks){let s=this.trackGain(a.id),l=en(e,a);Math.abs(s.gain.value-(l?1:0))>1e-6&&this.ramp(s.gain,l?1:0)}for(let[a,s]of this.trackGains)o.has(a)||(s.disconnect(),this.trackGains.delete(a));for(let a of i.values())$i.test(a.src)||this.ensureBuffer(a.src);for(let a of this.wantedMastering)this.buffers.has(a)&&!this.mastered.has(a)&&this.ensureMastering(a);let r=!1;for(let[a,s]of this.active){let l=i.get(a);if(!l||l.signature!==s.item.signature){this.stop(s),this.active.delete(a),r=!0;continue}s.tone.update(l.effect),l.envelope!==s.item.envelope&&(s.item=l,this.writeEnvelope(s))}r&&this.playing&&(this.lastScheduled=Math.min(this.lastScheduled,this.clock.time))}async prepare(){if(!this.doc)return;let e=this.clock.time,n=e+Eo,i=[...this.itemsOf(this.doc).values()].filter(a=>a.start<=n&&a.start+a.duration>e),o=[];for(let a of i){if(this.buffers.has(a.src))continue;this.ensureBuffer(a.src);let s=this.decoding.get(a.src);s&&o.push(s)}o.length>0&&await Promise.all(o);let r=[];for(let a of i){if(!a.effect||a.effect.normalize!==!0&&a.effect.denoise!==!0||this.mastered.has(a.src))continue;let s=this.ensureMastering(a.src);s&&r.push(s)}r.length>0&&await Promise.all(r)}play(){this.playing||(this.playing=!0,this.lastScheduled=this.clock.time,this.tick(),this.timer=setInterval(()=>this.tick(),Dl))}pause(){this.playing=!1,this.timer!==null&&(clearInterval(this.timer),this.timer=null),this.stopAll()}seek(e){this.lastScheduled=e,this.playing&&(this.stopAll(),this.tick())}setVolume(e){this.ramp(this.master.gain,Math.min(1,Math.max(0,e)))}dispose(){this.pause();for(let e of this.trackGains.values())e.disconnect();this.trackGains.clear(),this.buffers.clear(),this.decoding.clear(),this.mastered.clear(),this.sourceKeys.clear(),this.mastering.clear(),this.wantedMastering.clear(),this.master.disconnect()}schedule(e,n){let i=this.clock.time,o=Ro(i-e.start,e.duration),r=e.duration-o;if(r<=0)return;let a=e.in+o*e.speed;if(a>=n.duration-1e-4)return;let s=this.context.createBufferSource();s.buffer=n,s.playbackRate.value=e.speed;let l=Xn(this.context,e.effect),u=this.context.createGain();s.connect(l.input);let d=this.mastered.get(e.src),h=l.output,f,g;e.effect?.denoise===!0&&d&&(f=this.context.createGain(),h.connect(f),h=f),e.effect?.normalize===!0&&d&&(g=this.context.createGain(),g.gain.value=d.gain,h.connect(g),h=g),h.connect(u),u.connect(this.trackGain(e.trackId));let y=Math.min(r,(n.duration-a)/e.speed),p=this.clock.contextTimeOf(Math.max(i,e.start));s.start(p,a),s.stop(p+y),f&&d&&f.gain.setValueCurveAtTime(Ao(d.gate,a,a+y*e.speed,y),p,y);let c={item:e,source:s,tone:l,gain:u,...f?{gate:f}:{},...g?{makeup:g}:{},start:e.start,offset:o};this.writeEnvelope(c),s.onended=()=>{this.active.get(e.key)===c&&(this.active.delete(e.key),this.release(c))},this.active.set(e.key,c)}writeEnvelope(e){let{item:n,gain:i}=e,o=this.clock.time,r=Ro(o-n.start,n.duration),a=this.clock.contextTimeOf(Math.max(o,n.start));i.gain.cancelScheduledValues(a),i.gain.setValueAtTime(n.gainAt(r),a);for(let s of n.points)s.time<=r||i.gain.linearRampToValueAtTime(s.value,a+(s.time-r))}itemsOf(e){let n=new Map,i=tn(e);for(let o of e.tracks)for(let r of o.clips)$l(o,r)&&n.set(r.id,{key:r.id,trackId:o.id,src:r.src,start:r.start,duration:r.duration,in:r.in,speed:Me(r),effect:r.audioEffect,signature:Ll(r),envelope:Bl(e,o,r,i),points:_l(e,o,r,i),gainAt:a=>an(e,o,r,r.start+a)});for(let o of Oa(e)){if(o.kind!=="media"||!o.src||$i.test(o.src))continue;let r=Sn(o),a=o.start,s=o.duration,l=f=>nn(e.settings,f,i),u=new Set([0,s]);if(e.settings.masterFade?.fadeIn){let f=e.settings.masterFade.fadeIn-a;f>0&&f<s&&u.add(f)}if(e.settings.masterFade?.fadeOut){let f=i-e.settings.masterFade.fadeOut-a;f>0&&f<s&&u.add(f)}let h=[...u].sort((f,g)=>f-g).map(f=>({time:f,value:r*l(a+f)}));n.set(`overlay:${o.id}`,{key:`overlay:${o.id}`,trackId:"overlay",src:o.src,start:a,duration:s,in:o.in??0,speed:1,signature:`${o.src}|${a}|${o.in??0}|${s}|1`,envelope:`${r}|${JSON.stringify(e.settings.masterFade??null)}|${i}`,points:h,gainAt:f=>r*l(a+f)})}return n}trackGain(e){let n=this.trackGains.get(e);if(n)return n;let i=this.context.createGain();return i.connect(this.master),this.trackGains.set(e,i),i}ramp(e,n){let i=this.context.currentTime;e.cancelScheduledValues(i),e.setValueAtTime(e.value,i),e.linearRampToValueAtTime(n,i+.02)}bufferFor(e){return this.buffers.has(e)?this.buffers.get(e)??null:(this.ensureBuffer(e),null)}ensureBuffer(e){if(this.buffers.has(e)||this.decoding.has(e))return;let n=this.urlOf(e);if(!n){this.buffers.set(e,null);return}let i=fetch(n).then(o=>o.arrayBuffer().then(r=>({bytes:r,headers:Yn(o)}))).then(({bytes:o,headers:r})=>this.context.decodeAudioData(o).then(a=>({buffer:a,headers:r}))).then(({buffer:o,headers:r})=>{let a=jn({src:e,...r,sampleRate:o.sampleRate,duration:o.duration,channels:o.numberOfChannels});this.sourceKeys.set(e,a);let s=mn(a);return s&&this.mastered.set(e,s),this.buffers.set(e,o),this.decoding.delete(e),this.wantedMastering.has(e)&&!this.mastered.has(e)&&this.ensureMastering(e),o}).catch(()=>(this.buffers.set(e,null),this.decoding.delete(e),null));this.decoding.set(e,i)}ensureMastering(e){if(this.mastered.has(e))return Promise.resolve(this.mastered.get(e)??null);let n=this.mastering.get(e);if(n)return n;let i=this.sourceKeys.get(e),o=this.buffers.get(e);if(!i||!o)return Promise.resolve(null);let r=Array.from({length:o.numberOfChannels},(s,l)=>o.getChannelData(l)),a=Un(i,r,o.sampleRate).then(s=>(this.mastered.set(e,s),this.mastering.delete(e),s)).catch(()=>(this.mastered.set(e,null),this.mastering.delete(e),null));return this.mastering.set(e,a),a}stop(e){e.source.onended=null;try{e.source.stop()}catch{}this.release(e)}release(e){e.source.disconnect(),e.tone.output.disconnect(),e.gate?.disconnect(),e.makeup?.disconnect(),e.gain.disconnect()}stopAll(){for(let e of this.active.values())this.stop(e);this.active.clear()}};function Gi(t){let e=document.createElement("pre");e.style.cssText="white-space:pre-wrap;font:13px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;padding:16px 20px;color:#ff8a8a;background:#15151b;margin:0";let n=["This timeline source did not compile:"];for(let i of t)n.push(`\xB7 ${i.severity} [${i.code}]${i.line?` line ${i.line}`:""}: ${i.message}`),i.hint&&n.push(`    hint: ${i.hint}`),i.example&&n.push(`    example: ${i.example}`);e.textContent=n.join(`
`),document.body.innerHTML="",document.body.appendChild(e)}var Xi=class{constructor(){$(this,"entries",new Map);$(this,"used",new Set);$(this,"pendingSeeks",new Map);$(this,"seekRaf",null);$(this,"onFrameReady",null)}entry(e,n){let i=this.entries.get(e);if(i)return i;let o=document.createElement("video");o.preload="auto",o.muted=!0,o.playsInline=!0,o.style.cssText="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px",document.body.appendChild(o);let r=new Promise(l=>{let u=!1,d=()=>{u||(u=!0,o.removeEventListener("loadedmetadata",d),o.removeEventListener("error",d),l())};o.addEventListener("loadedmetadata",d),o.addEventListener("error",d),setTimeout(d,4e3)}),a=()=>this.onFrameReady?.();o.addEventListener("loadeddata",a),o.addEventListener("seeked",a),o.src=n;let s={el:o,ready:r,playBlocked:!1};return this.entries.set(e,s),s}beginFrame(){this.used.clear()}endFrame(){for(let[e,{el:n}]of this.entries)!this.used.has(e)&&!n.paused&&n.pause()}pauseAll(){for(let{el:e}of this.entries.values())e.paused||e.pause()}requestSeek(e,n){if(Math.abs(e.currentTime-n)<=5e-4){this.pendingSeeks.delete(e);return}this.pendingSeeks.set(e,n),this.seekRaf===null&&(this.seekRaf=requestAnimationFrame(()=>this.flushSeeks()))}flushSeeks(){this.seekRaf=null;for(let[e,n]of[...this.pendingSeeks])if(!e.seeking&&(this.pendingSeeks.delete(e),!(Math.abs(e.currentTime-n)<=5e-4)))try{e.currentTime=n}catch{}}async waitForFrame(e){e.readyState>=2||await new Promise(n=>{let i=()=>n();e.addEventListener("loadeddata",i,{once:!0}),setTimeout(i,800)})}async frame(e,n,i,o){let r=this.entry(e,n),{el:a,ready:s}=r;await s,this.used.add(e);let l=Math.max(0,(Number.isFinite(a.duration)?a.duration:0)-.001),u=Math.min(Math.max(0,i),l);if(o?.playing&&!r.playBlocked){this.pendingSeeks.delete(a);let d=Math.min(16,Math.max(.1,o.rate??1));if(Math.abs(a.playbackRate-d)>.001&&(a.playbackRate=d),a.paused){if(Math.abs(a.currentTime-u)>.05)try{a.currentTime=u}catch{}a.play().catch(()=>{r.playBlocked=!0})}else if(Math.abs(a.currentTime-u)>.2)try{a.currentTime=u}catch{}await this.waitForFrame(a)}else{a.paused||a.pause();let d=u===0&&a.readyState<2?Math.min(.001,l):u;this.requestSeek(a,d)}return a.videoWidth===0||a.videoHeight===0?null:{width:a.videoWidth,height:a.videoHeight,draw:(d,h,f,g,y)=>d.drawImage(a,h,f,g,y)}}},ji=class{constructor(e){this.ctx=e;$(this,"entries",new Map);$(this,"mastered",new Map);$(this,"masterVolume",1)}setVolume(e){this.masterVolume=Math.min(1,Math.max(0,Number.isFinite(e)?e:1));for(let n of this.entries.values())this.applyEntryVolume(n)}applyEntryVolume(e){e.el.volume=Math.min(1,Math.max(0,e.baseVolume*this.masterVolume))}context(){return this.ctx}prefetch(e){for(let n of e)this.decode(n)}decode(e){if(this.mastered.has(e))return;let n=this.context();if(!n){this.mastered.set(e,"failed");return}this.mastered.set(e,"pending"),fetch(e).then(i=>{if(!i.ok)throw new Error(`HTTP ${i.status}`);return i.arrayBuffer().then(o=>({bytes:o,headers:Yn(i)}))}).then(({bytes:i,headers:o})=>n.decodeAudioData(i).then(r=>({buffer:r,headers:o}))).then(async({buffer:i,headers:o})=>{let r=Array.from({length:i.numberOfChannels},(l,u)=>i.getChannelData(u)),a=jn({src:e,...o,sampleRate:i.sampleRate,duration:i.duration,channels:i.numberOfChannels}),s=mn(a)??await Un(a,r,i.sampleRate);this.mastered.get(e)==="pending"&&this.mastered.set(e,s)}).catch(()=>{this.mastered.get(e)==="pending"&&this.mastered.set(e,"failed")})}masteredInfo(e){let n=this.mastered.get(e);return n&&typeof n=="object"?n:null}ensureGraph(e,n){if(e.graph)return e.graph;let i=this.context();if(!i)return null;try{let o=ze(n),r=i.createMediaElementSource(e.el),a=Xn(i,n);r.connect(a.input);let s=a.output,l;o.denoise&&(l=i.createScriptProcessor(1024,2,2),l.onaudioprocess=h=>{let f=h.inputBuffer,g=h.outputBuffer,y=g.numberOfChannels,p=e.gateCurve,c=f.sampleRate;if(p){let S=e.el.currentTime,C=e.el.playbackRate/c;for(let v=0;v<y;v+=1){let R=f.getChannelData(Math.min(v,f.numberOfChannels-1)),Y=g.getChannelData(v);for(let X=0;X<Y.length;X+=1)Y[X]=R[X]*Li(p,S+X*C)}return}let m=e.gateFallback,w=10**(-45/20),k=10**(-18/20),A=Math.max(1,Math.round(.02*c));for(let S=0;S<f.length;S+=1){let C=0;for(let v=0;v<y;v+=1){let R=Math.abs(f.getChannelData(Math.min(v,f.numberOfChannels-1))[S]??0);R>C&&(C=R)}if(m.sum+=C*C,m.count+=1,m.count>=A){let R=Math.sqrt(m.sum/m.count)>=w?1:k;m.gain+=(R-m.gain)*(R>m.gain?.55:.08),m.sum=0,m.count=0}for(let v=0;v<y;v+=1){let R=f.getChannelData(Math.min(v,f.numberOfChannels-1));g.getChannelData(v)[S]=R[S]*m.gain}}},s.connect(l),s=l);let u;o.normalize&&(u=i.createAnalyser(),u.fftSize=2048,s.connect(u),s=u);let d=i.createGain();return d.gain.value=1,s.connect(d),d.connect(i.destination),e.graph={chain:a,...l?{gate:l}:{},...u?{analyser:u}:{},makeup:d},e.graph}catch{return null}}syncMastering(e,n,i,o){let r=ze(i),a=this.masteredInfo(o);if(n.gate&&(e.gateCurve=a?a.gate:null),!r.normalize){n.makeup.gain.value=1;return}if(a){e.makeupEstimate=a.gain,n.makeup.gain.value=a.gain;return}let s=n.analyser;if(!s){n.makeup.gain.value=1;return}(!e.rmsBuffer||e.rmsBuffer.length!==s.fftSize)&&(e.rmsBuffer=new Float32Array(s.fftSize)),s.getFloatTimeDomainData(e.rmsBuffer);let l=0;for(let h=0;h<e.rmsBuffer.length;h+=1){let f=e.rmsBuffer[h]??0;l+=f*f}let u=Math.sqrt(l/e.rmsBuffer.length);e.rmsEstimate=e.rmsEstimate>0?e.rmsEstimate+(u-e.rmsEstimate)*.08:u;let d=Bi(e.rmsEstimate);e.makeupEstimate+=(d-e.makeupEstimate)*.08,n.makeup.gain.value=e.makeupEstimate}entry(e,n){let i=this.entries.get(e);if(!i){let o=document.createElement("audio");o.preload="auto",i={el:o,gateCurve:null,gateFallback:{gain:1,sum:0,count:0},rmsEstimate:0,makeupEstimate:1,baseVolume:1},this.entries.set(e,i)}return/^(https?|craft-local):/i.test(n)&&i.el.crossOrigin!=="anonymous"&&(i.el.crossOrigin="anonymous"),i.el.src!==n&&(i.el.src=n),i}sync(e,n){let i=new Set(e.map(r=>r.key));for(let[r,a]of this.entries)i.has(r)||a.el.pause();if(!n){for(let r of this.entries.values())r.el.pause();return}let o=this.context();o&&o.state==="suspended"&&o.resume().catch(()=>{});for(let r of e){let a=this.entry(r.key,r.url),{el:s}=a;a.baseVolume=Math.min(1,Math.max(0,r.volume)),this.applyEntryVolume(a);let l=Math.min(16,Math.max(.1,r.rate));Math.abs(s.playbackRate-l)>.001&&(s.playbackRate=l);let u=r.tone;if(u){let h=ze(u);(h.normalize||h.denoise)&&this.decode(r.url);let f=this.ensureGraph(a,u);f&&(f.chain.update(u),this.syncMastering(a,f,u,r.url))}else a.graph&&(a.graph.chain.update(void 0),a.graph.makeup.gain.value=1);let d=Math.abs(s.currentTime-r.sourceTime);if(s.paused||d>.25){try{s.currentTime=r.sourceTime}catch{}r.volume>0&&s.play().catch(()=>{})}}}pauseAll(){for(let e of this.entries.values())e.el.pause()}},Yi=class{constructor(e,n,i,o){this.clock=n;this.sourcesAt=i;this.masteredUrls=o;$(this,"bank");$(this,"stop",null);$(this,"prefetched",!1);this.bank=new ji(e)}async prepare(){this.prefetched||(this.prefetched=!0,this.masteredUrls.size>0&&this.bank.prefetch([...this.masteredUrls]))}setVolume(e){this.bank.setVolume(e)}play(){this.stop||(this.bank.sync(this.sourcesAt(this.clock.time),!0),this.stop=this.clock.subscribe((e,n)=>{n&&this.bank.sync(this.sourcesAt(e),!0)}))}pause(){this.stop?.(),this.stop=null,this.bank.pauseAll()}seek(e){this.stop&&this.bank.sync(this.sourcesAt(this.clock.time),!0)}dispose(){this.pause()}};function Ho(){let e=document.querySelector(`script[type="${Nn}"]`)?.textContent??"";if(!e.trim()){Gi([{severity:"error",code:"missing-source",message:`This page has no <script type="${Nn}"> block holding the timeline.`,hint:"Keep the timeline markup inside that script block, as index.tlml.html does."}]);return}let n=uo(e,{name:document.title||"timeline"});if(!n.ok||!n.doc){Gi(n.issues);return}let i=n.doc;window.parent!==window&&window.parent.postMessage(So(i.settings.width,i.settings.height),"*");let o=io(i),r=ao(i),a=tn(i),s=i.settings.frameRate,l=Math.max(1,Math.round(a*s)),u=i.tracks.some(x=>{if(!en(i,x))return!1;for(let E of x.clips)if(!(E.muted||(E.volume??1)<=0||sn(E.src))&&(x.kind==="audio"||x.kind==="video"))return!0;for(let E of x.items)if(E.kind==="media"&&E.src&&E.muted===!1&&(E.volume??1)>0&&!sn(E.src))return!0;return!1});window.__timeline=void 0,document.documentElement.style.height="100%",document.documentElement.style.overflow="hidden",document.body.style.cssText="margin:0;height:100%;overflow:hidden;background:#171717";let d=document.createElement("div");d.id="timeline-player",d.style.cssText="position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#171717";let h=document.createElement("style");h.textContent="#timeline-player button:hover{background:#2a2a36!important}#timeline-player button:active{background:#343442!important}#timeline-player button:focus-visible,#timeline-player input:focus-visible{outline:2px solid #e5484d;outline-offset:2px}#timeline-player input[type=range]{cursor:pointer;height:20px;margin:0;padding:0}#timeline-player input[type=range]::-webkit-slider-thumb{cursor:grab}@media(max-width:540px){#timeline-player .tl-time{display:none!important}}@media(max-width:420px){#timeline-player .tl-volume{width:56px!important}}",document.head.appendChild(h);let f=document.createElement("canvas");f.width=i.settings.width,f.height=i.settings.height,f.style.cssText="display:block;max-width:100%;max-height:100%;width:auto;height:auto;background:#000;border-radius:2px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)";let g=f.getContext("2d");if(!g){Gi([{severity:"error",code:"no-canvas",message:"This browser gave no 2d canvas context."}]);return}let y=document.createElement("div");y.style.cssText='flex:0 0 44px;height:44px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 12px;background:#15151b;border-top:1px solid #262631;color:#d8d8e0;font:12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;user-select:none';let p=document.createElement("button");p.type="button",p.textContent="\u25B6",p.setAttribute("aria-label","Play"),p.title="Play / pause (Space)",p.style.cssText='flex:0 0 auto;width:34px;height:26px;box-sizing:border-box;padding:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;border:1px solid #2e2e3a;border-radius:6px;background:#20202a;color:#e8e8f0;cursor:pointer;font:12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;transition:background .12s';let c=document.createElement("input");c.type="range",c.min="0",c.max=String(Math.max(.001,a)),c.step=String(1/s),c.value="0",c.setAttribute("aria-label","Timeline position"),c.style.cssText="flex:1 1 auto;min-width:60px;accent-color:#e5484d";let m=document.createElement("span");m.className="tl-time",m.style.cssText="flex:0 0 auto;width:18ch;text-align:right;font-variant-numeric:tabular-nums;color:#a8a8b4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis",y.append(p,c,m);let w=null,k=null;if(u){let x=document.createElement("div");x.style.cssText="flex:0 0 auto;display:flex;align-items:center;gap:6px",w=document.createElement("button"),w.type="button",w.textContent="\u{1F50A}",w.setAttribute("aria-label","Mute"),w.title="Mute / unmute",w.style.cssText='flex:0 0 auto;width:30px;height:26px;box-sizing:border-box;padding:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;border:1px solid #2e2e3a;border-radius:6px;background:#20202a;color:#e8e8f0;cursor:pointer;font:13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;transition:background .12s',k=document.createElement("input"),k.type="range",k.className="tl-volume",k.min="0",k.max="1",k.step="0.01",k.value="1",k.setAttribute("aria-label","Volume"),k.style.cssText="flex:0 1 82px;width:82px;min-width:48px;max-width:96px;accent-color:#e5484d",x.append(w,k),y.append(x)}let A=document.createElement("div");A.style.cssText="flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:8px;box-sizing:border-box;background:#171717",A.appendChild(f),d.append(A,y),document.body.innerHTML="",document.body.append(d);let S=document.baseURI,C=(()=>{try{return new URL(location.href).origin}catch{return location.origin}})(),v=/^(https?|craft-local):$/i.test(location.protocol)?location.origin&&location.origin!=="null"?location.origin:C:null,R=new URLSearchParams(location.search).get("preview")??"",Y=v&&/^https?:$/i.test(location.protocol)&&v!=="null"?v:null,X=x=>{if(!R)return x;try{let E=new URL(x,S);return!Y||E.origin!==Y?x:(E.searchParams.set("preview",R),E.href)}catch{return x}},H=x=>X(Mo(x,S,v)),F=!1,K=Array.from(document.scripts).find(x=>/\/timeline-runtime\.js(\?|$)/.test(x.src)),pt=K?.src?new URL("./",K.src):S,dt={fontDirectory:new URL("../fonts/",pt).href,readFile:async x=>{let E=await fetch(X(x));if(!E.ok)throw new Error(`font request failed: ${E.status}`);return new Uint8Array(await E.arrayBuffer())}},at=!1,ot=null,kt=x=>{ot||(ot=document.createElement("div"),ot.style.cssText='position:absolute;left:0;right:0;top:0;z-index:5;padding:8px 12px;background:#f59e0b;color:#111;font:12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:pre-wrap;pointer-events:none',d.appendChild(ot)),ot.textContent=`Preview is using a fallback font (export is refused): ${x}`},Q=null,b=()=>(Q||(Q=xo(r,dt).catch(x=>{at=!0,kt(x instanceof Error?x.message:String(x))})),Q),M=new Map,T=x=>{let E=M.get(x);if(E)return E;let j=new Promise(G=>{let rt=new Image;rt.onload=()=>G(rt),rt.onerror=()=>G(null),rt.src=x});return M.set(x,j),j},I=async x=>{let E=await T(x);return E?{width:E.naturalWidth,height:E.naturalHeight,draw:(j,G,rt,Rt,Ot)=>j.drawImage(E,G,rt,Rt,Ot)}:null},_=new Kn;_.setLimit(a);let J=x=>{let E=[];for(let j of i.tracks)if(en(i,j)){for(let G of j.clips){if(x<G.start||x>=G.start+G.duration)continue;let rt=an(i,j,G,x);rt<=0||E.push({key:`clip:${j.id}:${G.id}`,url:H(G.src),sourceTime:Ti(G,x-G.start),volume:rt,rate:Me(G),...G.audioEffect?{tone:G.audioEffect}:{}})}for(let G of j.items){if(G.kind!=="media"||!G.src||x<G.start||x>=G.start+G.duration)continue;let rt=Sn(G)*nn(i.settings,x,a);rt<=0||E.push({key:`overlay:${G.id}`,url:H(G.src),sourceTime:(G.in??0)+(x-G.start),volume:rt,rate:1})}}return E},B=new Set;for(let x of i.tracks)for(let E of x.clips){let j=E.audioEffect;j&&(j.normalize===!0||j.denoise===!0)&&B.add(H(E.src))}let tt=location.protocol==="file:"?new Yi(_.context,_,J,B):new hn(_);tt instanceof hn&&tt.apply(i,H);let nt=1,et=1,q=x=>{let E=Math.min(1,Math.max(0,Number.isFinite(x)?x:1));nt=E,E>0&&(et=E),tt.setVolume(E),k&&Math.abs(Number(k.value)-E)>1e-4&&(k.value=String(E)),w&&(w.textContent=E===0?"\u{1F507}":E<.5?"\u{1F509}":"\u{1F50A}",w.setAttribute("aria-label",E===0?"Unmute":"Mute"),w.title=E===0?"Unmute":"Mute")};k&&(k.addEventListener("input",()=>q(Number(k.value))),k.addEventListener("change",()=>q(Number(k.value)))),w&&w.addEventListener("click",()=>{q(nt===0?et||1:0)}),q(1);let ct=new Xi,Mt=async(x,E)=>{if(x.kind==="audio"||x.hidden)return null;let j=H(x.path);if(x.kind==="image")return I(j);let G=x.freeze?x.in:Ti(x,E);return ct.frame(`clip:${x.track}:${x.start}:${x.path}`,j,G,{playing:Z&&!x.freeze,rate:Me(x)})},bt=async(x,E)=>{if(x.kind!=="media"||!x.src)return null;let j=H(x.src);return sn(x.src)?I(j):ct.frame(`overlay:${x.id}`,j,(x.in??0)+E,{playing:Z,rate:1})},gt=new Set(i.tracks.flatMap(x=>x.items.flatMap(E=>E.kind==="motion"&&E.componentId?[E.componentId]:[]))),U=async()=>{let x={};if(await Promise.all([...gt].map(async j=>{let G=mo(j);if(G){x[j]={...G,assetBase:X(new URL("./",S).href)};return}let rt=new URL(`${j.split("/").map(encodeURIComponent).join("/")}/`,new URL("templates/",S)).href;try{let[Rt,Ot]=await Promise.all([fetch(X(`${rt}component.json`)),fetch(X(`${rt}component.js`))]);if(!Rt.ok||!Ot.ok)return;let $t=ta(await Rt.json());if(!$t.manifest)return;x[j]={manifest:$t.manifest,code:await Ot.text(),assetBase:X(rt)}}catch{}})),Object.values(x).some(j=>j.manifest.three===!0))try{let j=await fetch(X(new URL("../timeline-three.js",new URL("templates/",S)).href));if(j.ok){let G=await j.text();for(let rt of Object.values(x))rt.manifest.three===!0&&(rt.threeCode=G)}}catch{}return x},P=gt.size>0?U():Promise.resolve({}),lt=null,D=async(x,E)=>{if(!lt){let j=await P;lt=new Gn({width:i.settings.width,height:i.settings.height,components:j,fontReader:dt,allowFontFallback:!0,onFailure:G=>{if(G.kind==="font-fallback"){kt(G.message);return}console.warn(`[motion] ${G.componentId} ${G.kind}: ${G.message}`)}}),lt.prune(i.tracks.flatMap(G=>G.items.flatMap(rt=>rt.kind==="motion"?[rt.id]:[])))}return lt.frame({id:x.id,componentId:x.componentId,params:x.params,seed:x.seed},E)},O=0,Z=!1,Pt=0,At=Promise.resolve(),St=!1,vt=null,_t=!1,me=0,Bt=!1,Lt=x=>Math.min(Math.max(0,x),Math.max(0,a-.001)),ce=(x,E=!1)=>{let j=performance.now();if(!(!E&&j-me<(Z?450:150))){me=j;try{let G=`#t=${x.toFixed(2)}`;location.hash!==G&&history.replaceState(null,"",G)}catch{}}},_e=0,ve=()=>{!St&&(Z||vt===null)&&(c.value=String(O));let x=performance.now();Z&&x-_e<100||(_e=x,m.textContent=`${O.toFixed(2)}s / ${a.toFixed(2)}s \xB7 f${Math.round(O*s)}`)},Kt=async x=>{let E=Lt(x);F||(await b(),F=!0),ct.beginFrame();try{await no({ctx:g,canvas:f,clips:o,overlays:r,time:E,pictureOf:Mt,overlayPictureOf:bt,...gt.size>0?{motionOf:D}:{},fontFamilyOf:at?ue:yo})}finally{ct.endFrame()}O=E,ve();let j=Bt&&!Z&&!St&&vt===null;ce(E,j),j&&(Bt=!1)},Vt=x=>(At=At.then(x,x),At),ie=x=>(vt=x,_t?At:(_t=!0,Vt(async()=>{try{for(;vt!==null;){let E=vt;vt=null,await Kt(E)}}finally{_t=!1}})));ct.onFrameReady=()=>{!Z&&vt===null&&ie(O)};let qt=()=>{Pt+=1,Z=!1,vt=null,tt.pause(),ct.pauseAll(),_.pause(),p.textContent="\u25B6",p.setAttribute("aria-label","Play"),ve(),ce(O,!0)},he=()=>{if(Z||a<=0)return;St=!1;let x=O>=a-.001?0:O;_.seek(x),Z=!0;let E=++Pt;p.textContent="\u23F8",p.setAttribute("aria-label","Pause"),(async()=>{try{if(await tt.prepare(),!Z||E!==Pt)return;if(await _.play(.05),!Z){_.pause();return}if(E!==Pt)return;tt.play()}catch{E===Pt&&qt()}})()};_.subscribe((x,E)=>{if(E){ie(x);return}Z&&ie(x).then(()=>qt())}),p.addEventListener("click",()=>{Z?qt():he()});let Be=x=>{if(!x)return!1;if(x.isContentEditable||x.tagName==="TEXTAREA"||x.tagName==="SELECT")return!0;if(x.tagName!=="INPUT")return!1;let E=x.type;return E!=="range"&&E!=="checkbox"&&E!=="radio"&&E!=="button"};document.addEventListener("keydown",x=>{x.code!=="Space"||x.repeat||x.defaultPrevented||Be(x.target)||(x.preventDefault(),Z?qt():he())});let ae=()=>{St&&(St=!1,ve(),Bt=!0,!_t&&vt===null&&(ce(O,!0),Bt=!1))};c.addEventListener("pointerdown",()=>{St=!0}),window.addEventListener("pointerup",ae),window.addEventListener("pointercancel",ae),c.addEventListener("change",ae),c.addEventListener("blur",ae),c.addEventListener("input",()=>{Z&&qt(),St=!0;let x=Number(c.value);ie(x),m.textContent=`${x.toFixed(2)}s / ${a.toFixed(2)}s \xB7 f${Math.round(x*s)}`});let pe=()=>{let x=/(?:^|[#&])t=(\d+(?:\.\d+)?)/.exec(location.hash);if(!x)return;let E=Number(x[1]);Number.isFinite(E)&&Vt(()=>Kt(E))};window.addEventListener("hashchange",Le);function Le(){pe()}let $e=/^(1|true|yes)$/i.test(new URLSearchParams(location.search).get("autoplay")??""),pn=Vt(()=>Kt(0)).then(pe).then(()=>{$e&&he()}).catch(()=>{}),z={doc:i,duration:a,fps:s,frameCount:l,get time(){return O},get playing(){return Z},get volume(){return nt},setVolume:q,applyFrame:x=>Vt(()=>Kt(x/s)),seek:x=>{let E=Lt(x);return Z&&(_.seek(E),tt.seek(E)),Vt(()=>Kt(E))},play:he,pause:qt};window.__timeline=z,document.documentElement.setAttribute("data-timeline-ready","1")}typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Ho,{once:!0}):Ho());})();
