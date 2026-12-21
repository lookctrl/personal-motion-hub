var ga=Object.defineProperty;var dr=(t,e,n)=>e in t?ga(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n;var Ot=(t,e,n)=>()=>{if(n)throw n[0];try{return t&&(e=t(t=0)),e}catch(o){throw n=[o],o}};var fr=(t,e)=>{for(var n in e)ga(t,n,{get:e[n],enumerable:!0})};var ke=(t,e,n)=>dr(t,typeof e!="symbol"?e+"":e,n);function kt(t,e){let n=[],o=0,r=0;for(let i=0;i<t.length;i++){let d=t[i];d==="("?o++:d===")"?o--:d===e&&o===0&&(n.push(t.slice(r,i)),r=i+1)}return n.push(t.slice(r)),n.map(i=>i.trim()).filter(Boolean)}function Wt(t,e){if(!t)return e/2;let n=/^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(t);return n?e*Number(n[1])/100+(n[2]==="-"?-1:1)*Number(n[3]):/^-?[\d.]/.test(t)?an(t,e):t==="left"||t==="top"?0:t==="right"||t==="bottom"?e:e/2}function Wn(t,e,n){let[o,r,i,d]=kt(t," ");return d?[o==="right"?e-Wt(r,e):Wt(r,e),i==="bottom"?n-Wt(d,n):Wt(d,n)]:((o==="top"||o==="bottom"||r==="left"||r==="right")&&([o,r]=[r,o]),[Wt(o,e),Wt(r,n)])}function Xt(t,e=""){let n=ba.get(t);if(n&&n.key===e)return n.ok;let o=!1;try{let r=document.createElement("canvas");r.width=r.height=1;let i=r.getContext("2d",{willReadFrequently:!0});i&&(i.drawImage(t,0,0,1,1),i.getImageData(0,0,1,1),o=!0)}catch{}return ba.set(t,{key:e,ok:o}),o}function Hn(t,e){if(t.complete)return t.naturalWidth>0;if(!e)return!1;let n=In.get(t);if(!n){let o=n=new Set;In.set(t,o),t.addEventListener("load",()=>{In.delete(t),o.forEach(r=>r())},{once:!0})}return n.add(e),!1}function Ra(t){let e=yn.get(t);return e||(yn.size>200&&yn.clear(),e=new Image,mr(t)||(e.crossOrigin="anonymous"),e.decoding="async",e.src=t,yn.set(t,e)),e}function wa(t,e,n,o,r,i,d){let u=d.objectFit,l=r.w,c=r.h;if(u!=="fill"){let T=Math.min(r.w/n,r.h/o),P=u==="cover"?Math.max(r.w/n,r.h/o):u==="none"?1:u==="scale-down"?Math.min(1,T):T;l=n*P,c=o*P}let[b,f]=Wn(d.objectPosition,r.w-l,r.h-c),y=i>0||l>r.w+.5||c>r.h+.5;y&&(t.save(),t.beginPath(),t.roundRect(r.x,r.y,r.w,r.h,i),t.clip()),t.drawImage(e,r.x+b,r.y+f,l,c),y&&t.restore()}function pr(t,e,n,o,r,i){if(va)return;let d=`${n}|${i}|${Math.round(o.w)}x${Math.round(o.h)}`,u=xa.get(e);if(!u||u.key!==d){let l=e.cloneNode(!0),c=[e,...e.querySelectorAll("*")],b=[l,...l.querySelectorAll("*")];c.forEach((y,T)=>{let P=getComputedStyle(y),L=b[T];L.removeAttribute("class"),L.style.fill=P.fill,L.style.stroke=P.stroke,L.style.animation="none"}),l.setAttribute("xmlns","http://www.w3.org/2000/svg"),l.setAttribute("width",String(o.w)),l.setAttribute("height",String(o.h)),l.style.color=n;let f=new Image;f.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(l))}`,u={key:d,image:f},xa.set(e,u)}Hn(u.image,r)&&(Xt(u.image)?t.drawImage(u.image,o.x,o.y,o.w,o.h):va=!0)}function ya(t,e){let n=[];for(let o of t){let r=kt(o," "),i=[];for(;r.length&&/^-?[\d.]+(%|px)$/.test(r[r.length-1]);)i.unshift(r.pop());if(!r.length)continue;let d=r.join(" ").replace(/currentcolor/gi,e);i.length||n.push({color:d,at:null,px:!1});for(let u of i)n.push({color:d,at:parseFloat(u),px:u.endsWith("px")})}return n.length>1?n:null}function gr(t,e){let n=/^url\((['"]?)(.*)\1\)$/.exec(t);if(n)return{kind:"url",src:n[2]};let o=/^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(t);if(!o)return null;let r=!!o[1],i=kt(o[3],","),d=i[0]??"",u=d.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i,"").trim(),l=u===""&&d!=="";if(o[2]==="linear"){let P=Math.PI,L="",U=l;if(/^to\s/.test(u)){let S=/top/.test(u)?"t":/bottom/.test(u)?"b":"",M=/left/.test(u)?"l":/right/.test(u)?"r":"";S&&M?L=S+M:P={t:0,r:Math.PI/2,b:Math.PI,l:Math.PI*1.5}[S||M]??Math.PI,U=!0}else if(/^-?[\d.]+(deg|grad|rad|turn)$/.test(u)){let S=parseFloat(u);P=u.endsWith("turn")?S*Math.PI*2:u.endsWith("grad")?S*Math.PI/200:u.endsWith("rad")?S:S*Math.PI/180,U=!0}let F=ya(U?i.slice(1):i,e);return F&&{kind:"linear",repeating:r,stops:F,angle:P,corner:L}}let c=l||/^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(u),[b="",f="center"]=c?u.split(/\s*\bat\s+/):[],y=b.match(/-?[\d.]+(px|%)/g)??[],T=ya(c?i.slice(1):i,e);return T&&{kind:"radial",repeating:r,stops:T,circle:/circle/.test(b)||y.length===1,extent:/(closest|farthest)-(side|corner)/.exec(b)?.[0]??"farthest-corner",size:y,at:f}}function br(t){let e=t.backgroundImage,n=/currentcolor/i.test(e)?`${e}|${t.color}`:e,o=Mn.get(n);return o||(Mn.size>300&&Mn.clear(),o=kt(e,",").map(r=>gr(r,t.color)),Mn.set(n,o)),o}function Ma(t){let e=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(t);if(e)return`rgba(${e[1]}, ${e[2]}, ${e[3]}, 0)`;let n=/^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(t);return n?`${n[1]} / 0)`:t}function Sa(t,e,n,o=1){let r=t.map(b=>b.at===null?null:b.px?b.at/Math.max(e,1e-6):b.at/100);r[0]===null&&(r[0]=0),r[r.length-1]===null&&(r[r.length-1]=1);for(let b=1;b<r.length;b++){if(r[b]===null){let f=b;for(;r[f]===null;)f++;let y=r[b-1],T=Math.max(r[f],y);for(let P=b;P<f;P++)r[P]=y+(T-y)*(P-b+1)/(f-b+1)}r[b]=Math.max(r[b],r[b-1])}let i=[];t.forEach((b,f)=>{let y=r[f],T=t[f-1],P=t[f+1],L=!nn(b.color),U=L&&!!T&&nn(T.color),F=L&&!!P&&nn(P.color);U&&i.push([y,Ma(T.color)]),F&&i.push([y,Ma(P.color)]),!U&&!F&&i.push([y,b.color])});let d=i[0][0],u=i[i.length-1][0],l=u-d;if(n&&l>1e-4){let b=Math.floor(-d/l),f=Math.ceil((o-d)/l)-b;if(f>200)return null;let y=i;i=[];for(let T=b;T<b+f;T++)for(let[P,L]of y)i.push([P+T*l,L]);d+=b*l,u=d+f*l}let c=Math.max(u-d,.02/Math.max(e,1e-6));return{from:d,to:d+c,stops:i.map(([b,f])=>[Math.min(1,Math.max(0,(b-d)/c)),f])}}function wr(t,e,n,o){if(e.kind==="linear"){let P=e.angle;if(e.corner){let I=Math.atan2(o,n);P={tr:I,br:Math.PI-I,bl:Math.PI+I,tl:-I}[e.corner]??I}let L=Math.sin(P),U=Math.cos(P),F=Math.abs(n*L)+Math.abs(o*U),S=Sa(e.stops,F,e.repeating);if(!S)return;let M=I=>n/2+L*F*(I-.5),R=I=>o/2-U*F*(I-.5),p=t.createLinearGradient(M(S.from),R(S.from),M(S.to),R(S.to));for(let[I,q]of S.stops)p.addColorStop(I,q);t.fillStyle=p,t.fillRect(0,0,n,o);return}let[r,i]=Wn(e.at,n,o),d=[Math.abs(r),Math.abs(n-r)],u=[Math.abs(i),Math.abs(o-i)],l=e.extent.startsWith("closest")?Math.min:Math.max,c=l(...d),b=l(...u);if(e.size.length?(c=an(e.size[0],n),b=e.size[1]?an(e.size[1],o):c):e.circle?c=b=e.extent.endsWith("corner")?Math.hypot(c,b):l(c,b):e.extent.endsWith("corner")&&(c*=Math.SQRT2,b*=Math.SQRT2),c<.01||b<.01)return;let f=Sa(e.stops,c,e.repeating,Math.hypot(Math.max(...d)/c,Math.max(...u)/b));if(!f)return;let y=Math.max(0,c*f.from),T=t.createRadialGradient(0,0,y,0,0,Math.max(c*f.to,y+.001));for(let[P,L]of f.stops)T.addColorStop(P,L);t.save(),t.translate(r,i),t.scale(1,b/c),t.fillStyle=T,t.fillRect(-r,-i*c/b,n,o*c/b),t.restore()}function xr(t,e,n,o,r){let i=br(e),d=kt(e.backgroundSize,","),u=kt(e.backgroundPosition,","),l=kt(e.backgroundRepeat,",");for(let c=i.length-1;c>=0;c--){let b=i[c];if(!b)continue;let f=null,y=n.w,T=n.h;if(b.kind==="url"){if(f=Ra(b.src),!Hn(f,r)||!Xt(f))continue;y=f.naturalWidth,T=f.naturalHeight}let P=d[c%d.length]??"auto";if(P==="cover"||P==="contain"){let N=(P==="cover"?Math.max:Math.min)(n.w/y,n.h/T);y*=N,T*=N}else{let[N="auto",J="auto"]=kt(P," "),ce=y/T;N!=="auto"&&(y=an(N,n.w)),J!=="auto"&&(T=an(J,n.h)),f&&N!=="auto"&&J==="auto"&&(T=y/ce),f&&N==="auto"&&J!=="auto"&&(y=T*ce)}if(!(y>=.5&&T>=.5))continue;let[L,U]=Wn(u[c%u.length]??"0% 0%",n.w-y,n.h-T),F=l[c%l.length]??"repeat",[S,M=S]=F.split(" "),R=F!=="repeat-y"&&S!=="no-repeat",p=F!=="repeat-x"&&M!=="no-repeat",I=n.x+L,q=n.y+U,H=R?Math.floor((o.x-I)/y):0,j=R?Math.floor((o.x+o.w-I-.01)/y):0,re=p?Math.floor((o.y-q)/T):0,ge=p?Math.floor((o.y+o.h-q-.01)/T):0;if(!((j-H+1)*(ge-re+1)>400))try{for(let N=re;N<=ge;N++)for(let J=H;J<=j;J++)t.save(),t.translate(I+J*y,q+N*T),f?t.drawImage(f,0,0,y,T):wr(t,b,y,T),t.restore()}catch{t.restore()}}}function vr(t,e,n,o,r,i,d,u){let l=e.textContent??"",c=l.replace(/\s+/g," ").trim();if(!c)return;u.selectNodeContents(e);let b=[...u.getClientRects()].filter(M=>M.width>.5);if(!b.some(d))return;let f=n.textTransform;f==="uppercase"?c=c.toLocaleUpperCase(i):f==="lowercase"?c=c.toLocaleLowerCase(i):f==="capitalize"&&(c=c.replace(/(^|\s)(\S)/g,(M,R,p)=>R+p.toUpperCase()));let y=n.direction==="rtl";t.font=`${n.fontStyle} ${n.fontWeight} ${n.fontSize} ${n.fontFamily}`,"letterSpacing"in t&&(t.letterSpacing=n.letterSpacing==="normal"?"0px":n.letterSpacing),t.direction=y?"rtl":"ltr",t.textAlign="left",t.fillStyle=n.color,t.textBaseline="alphabetic";let T=t.measureText("Hg\u0130\u015F"),P=T.fontBoundingBoxAscent,L=T.fontBoundingBoxDescent,U=t.measureText(" ").width,F=c.split(" "),S=0;b.forEach((M,R)=>{let p="";if(R===b.length-1)p=F.slice(S).join(" ");else for(;S<F.length;){let H=p?`${p} ${F[S]}`:F[S];if(p&&t.measureText(H).width>M.width+1)break;p=H,S++}if(!p||!d(M))return;let I=R===0&&!y&&/^\s/.test(l)&&M.width-t.measureText(p).width>U*.5?U:0,q=M.top-r+(M.height-(P+L))/2+P;t.fillText(p,M.left-o+I,q)})}function yr(t,e,n,o){let r=t.getTransform(),i=r.a,d=r.d,u=Math.max(0,Math.floor(e.x*i+r.e)),l=Math.max(0,Math.floor(e.y*d+r.f)),c=Math.min(t.canvas.width,Math.ceil((e.x+e.w)*i+r.e))-u,b=Math.min(t.canvas.height,Math.ceil((e.y+e.h)*d+r.f))-l;if(c<1||b<1)return;let f=Math.ceil(o*i*3);mt??(mt=document.createElement("canvas")),mt.width=c+2*f,mt.height=b+2*f;let y=mt.getContext("2d");y&&(y.imageSmoothingEnabled=!1,y.drawImage(t.canvas,u,l,c,b,f,f,c,b),y.drawImage(mt,f,f,1,b,0,f,f,b),y.drawImage(mt,f+c-1,f,1,b,f+c,f,f,b),y.drawImage(mt,0,f,c+2*f,1,0,0,c+2*f,f),y.drawImage(mt,0,f+b-1,c+2*f,1,0,f+b,c+2*f,f),t.save(),t.beginPath(),t.roundRect(e.x,e.y,e.w,e.h,n),t.clip(),t.setTransform(1,0,0,1,0,0),t.globalAlpha=1,t.clearRect(u,l,c,b),t.filter=`blur(${o*i}px)`,t.drawImage(mt,u-f,l-f),t.restore())}function Mr(t,e){let n=t.position!=="static",o=(n||e)&&t.zIndex!=="auto"&&parseInt(t.zIndex,10)||0;return o?[o<0?0:3,o]:[n||t.opacity!=="1"||t.transform!=="none"||t.filter!=="none"||t.isolation==="isolate"||(t.backdropFilter||"none")!=="none"?2:1,0]}function Sr(t,e){if(!t||t==="none")return null;let n=/^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(t);if(n){let L=new Path2D;return L.addPath(new Path2D(n[1]),new DOMMatrix().translate(e.x,e.y)),L}let o=/^inset\((.*)\)$/s.exec(t);if(!o)return null;let[r,i=""]=o[1].split(/\s+round\s+/),d=(L,U)=>L.endsWith("%")?parseFloat(L)/100*U:parseFloat(L)||0,u=r.trim().split(/\s+/),l=d(u[0],e.h),c=d(u[1]??u[0],e.w),b=d(u[2]??u[0],e.h),f=d(u[3]??u[1]??u[0],e.w),y=Math.max(0,e.w-f-c),T=Math.max(0,e.h-l-b),P=new Path2D;return P.roundRect(e.x+f,e.y+l,y,T,Math.min(i?d(i.trim().split(/\s+/)[0],Math.min(y,T)):0,y/2,T/2)),P}function Rr(t){if(On?.of===t)return On.is;let e;try{e=Intl.getCanonicalLocales(t)[0]}catch{}return On={of:t,is:e},e}function Sn(t,e,n){let{origin:o,region:r,pinnedIn:i,skip:d,onStale:u,cacheKey:l=document.documentElement.className,found:c}=n,b=o.left,f=o.top,y=[],T=S=>!r||S.right>r.left&&S.left<r.right&&S.bottom>r.top&&S.top<r.bottom,P=Rr(document.documentElement.lang),L=document.createRange(),U=(S,M,R=!1,p=getComputedStyle(S),I)=>{if(d?.(S)||p.display==="none"||p.visibility==="hidden")return;let q=M*Number(p.opacity);if(q<.01)return;if(!R&&S!==e&&(p.position==="fixed"||p.position==="sticky")){y.push({element:S,opacity:M}),c?.pinned.push(S);return}let H=()=>{let N=/flex|grid/.test(p.display),J=[];if(p.contentVisibility==="hidden")return;let ce=S instanceof HTMLDetailsElement&&!S.open?S.querySelector(":scope > summary"):void 0;for(let Q of S.childNodes){if(ce!==void 0&&Q!==ce)continue;if(!(Q instanceof Element)){J.push({node:Q,childStyle:null,layer:1,z:0});continue}let O=getComputedStyle(Q),oe;if(O.position!=="fixed"&&O.position!=="sticky"&&O.display!=="contents"&&(oe=Q.getBoundingClientRect(),Ea(oe)||!T(oe)))continue;let[xe,W]=Mr(O,N);J.push({node:Q,childStyle:O,layer:xe,z:W,rect:oe})}J.sort((Q,O)=>Q.layer-O.layer||Q.z-O.z);for(let{node:Q,childStyle:O,rect:oe}of J)O?U(Q,q,!1,O,oe):Q.nodeType===Node.TEXT_NODE&&(t.globalAlpha=q,vr(t,Q,p,b,f,P,T,L))};if(p.display==="contents"){H();return}let j=I??S.getBoundingClientRect();if(Ea(j)||!T(j))return;if(c){if(R)c.touched=!0;else if(!c.loose){let N=S.style;c.loose=p.animationName!=="none"||p.backgroundImage!=="none"&&p.backgroundAttachment.includes("fixed")||!!N&&!!(N.transform||N.translate||N.rotate||N.scale)}}let re={x:j.left-b,y:j.top-f,w:j.width,h:j.height},ge=Sr(p.clipPath,re);ge&&(t.save(),t.clip(ge));try{F(S,p,j,re,q,H)}finally{ge&&t.restore()}},F=(S,M,R,p,I,q)=>{let H=Math.min(parseFloat(M.borderTopLeftRadius)||0,R.width/2,R.height/2),j=/blur\(([\d.]+)px\)/.exec(M.backdropFilter);j&&yr(t,p,H,Number(j[1])),t.globalAlpha=I;let re=M.backgroundClip!=="text";if(re&&nn(M.backgroundColor)&&(t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,H),t.fillStyle=M.backgroundColor,t.fill()),re&&M.backgroundImage!=="none"){let N={...p};r&&(N.x=Math.max(p.x,r.left-b),N.y=Math.max(p.y,r.top-f),N.w=Math.min(p.x+p.w,r.right-b)-N.x,N.h=Math.min(p.y+p.h,r.bottom-f)-N.y);let J=M.backgroundAttachment.includes("fixed")?{x:-b,y:-f,w:innerWidth,h:innerHeight}:p;t.save(),t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,H),t.clip(),xr(t,M,J,N,u),t.restore()}if(M.borderWidth!=="0px"){let N=Er.map(ie=>({width:parseFloat(M[`border${ie}Width`])||0,line:M[`border${ie}Style`],color:M[`border${ie}Color`]})),[J,ce,Q,O]=N.map(ie=>ie.width),oe=N.every(ie=>ie.width===J&&ie.line===N[0].line&&ie.color===N[0].color),xe=[[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]],W=[[p.x+O,p.y+J],[p.x+p.w-ce,p.y+J],[p.x+p.w-ce,p.y+p.h-Q],[p.x+O,p.y+p.h-Q]];N.forEach(({width:ie,line:be,color:Be},D)=>{if(!(!(ie>0)||be==="none"||!nn(Be)||oe&&D>0)){if(t.save(),t.beginPath(),oe)t.roundRect(p.x+ie/2,p.y+ie/2,p.w-ie,p.h-ie,Math.max(0,H-ie/2));else{let[ee,de,x,ne]=[xe[D],xe[(D+1)%4],W[(D+1)%4],W[D]];H>0&&(t.roundRect(p.x,p.y,p.w,p.h,H),t.clip(),t.beginPath());for(let[De,me]of[Ht(ee,ne),Ht(de,x),Ht(x,de),Ht(ne,ee)])t.lineTo(De,me);t.clip(),t.beginPath();let ye=[(ee[0]+ne[0])/2,(ee[1]+ne[1])/2],fe=[(de[0]+x[0])/2,(de[1]+x[1])/2];t.moveTo(...Ht(ye,fe)),t.lineTo(...Ht(fe,ye))}t.lineWidth=ie,t.strokeStyle=Be,t.setLineDash(be==="dashed"?[4,3]:[]),t.stroke(),t.restore()}})}if(S instanceof SVGSVGElement){pr(t,S,M.color,p,u,l);return}if(S instanceof HTMLCanvasElement){S.width&&S.height&&Xt(S)&&t.drawImage(S,p.x,p.y,p.w,p.h);return}if(S instanceof HTMLImageElement){let N=S.currentSrc||S.src;if(!N)return;let J=S.complete&&S.naturalWidth&&Xt(S,N)?S:Ra(N);Hn(J,u)&&Xt(J,N)&&wa(t,J,J.naturalWidth,J.naturalHeight,p,H,M);return}if(S instanceof HTMLVideoElement){S.readyState>=2&&S.videoWidth&&Xt(S,S.currentSrc)&&wa(t,S,S.videoWidth,S.videoHeight,p,H,M);return}let ge=S!==e&&M.overflow!=="visible"&&S!==document.body&&S!==document.documentElement;ge&&(t.save(),t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,H),t.clip()),q(),ge&&t.restore()};U(e,1);for(let S=0;S<y.length;S++){if(i){let M=y[S].element.getBoundingClientRect();if(!(M.right>i.left&&M.left<i.right&&M.bottom>i.top&&M.top<i.bottom))continue}U(y[S].element,y[S].opacity,!0)}t.globalAlpha=1}var nn,an,ba,In,mr,yn,xa,va,Mn,mt,Er,Ht,Ea,On,Xn=Ot(()=>{"use strict";nn=t=>!!t&&t!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(t)&&!/\/\s*0\)$/.test(t);an=(t,e)=>t.endsWith("%")?e*parseFloat(t)/100:parseFloat(t)||0;ba=new WeakMap;In=new WeakMap;mr=t=>{try{let e=new URL(t,location.href);return e.protocol==="data:"||e.protocol==="blob:"||e.origin===location.origin}catch{return!1}},yn=new Map;xa=new WeakMap,va=!1;Mn=new Map;Er=["Top","Right","Bottom","Left"],Ht=(t,e)=>[2*t[0]-e[0],2*t[1]-e[1]],Ea=t=>t.width<=0||t.height<=0||t.width<=1&&t.height<=1});function rn(t,e,{omega:n,zeta:o},r){let i=t.x-e;if(o>.9995){let l=t.v+n*i,c=Math.exp(-n*r);t.x=e+(i+l*r)*c,t.v=(t.v-n*l*r)*c}else{let l=n*Math.sqrt(1-o*o),c=(t.v+o*n*i)/l,b=Math.exp(-o*n*r),f=Math.cos(l*r),y=Math.sin(l*r),T=(i*f+c*y)*b;t.x=e+T,t.v=b*l*(c*f-i*y)-o*n*T}let d=Math.max(1,Math.abs(e)),u=Math.abs(t.x-e)<5e-4*d&&Math.abs(t.v)<.005*d;return u&&(t.x=e,t.v=0),!u}function kr(t){return pt.on?Math.min(Math.max(pt.reach*t,pt.reachMin),Math.max(pt.reachMin,pt.reachMax)):0}function ka(t,e,n=.55){return e>0?Math.sign(t)*e*(1-1/(Math.abs(t)*n/e+1)):0}function Tn(t){for(let e=t;e;e=e.parentElement){let n=getComputedStyle(e).backgroundColor;if(Ar(n))return n}return getComputedStyle(document.documentElement).colorScheme.includes("dark")?"black":"white"}function Fr(){let t=document.createElement("canvas"),e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!e)return null;let n=(a,s)=>{let w=e.createShader(a);return w?(e.shaderSource(w,s),e.compileShader(w),w):null},o=n(e.VERTEX_SHADER,Lr),r=n(e.FRAGMENT_SHADER,Pr),i=e.createProgram();if(!o||!r||!i)return null;if(e.attachShader(i,o),e.attachShader(i,r),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS)){for(let a of[o,r])e.getShaderParameter(a,e.COMPILE_STATUS)||console.warn("[liquid-glass] shader failed to compile",e.getShaderInfoLog(a));return null}e.useProgram(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let d=e.getAttribLocation(i,"a");e.enableVertexAttribArray(d),e.vertexAttribPointer(d,2,e.FLOAT,!1,0,0);let u=()=>{let a=document.createElement("canvas");return{canvas:a,ctx:a.getContext("2d")}},l=a=>{e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,a?e.LINEAR_MIPMAP_LINEAR:e.LINEAR)},c=a=>{let s=e.createTexture();return e.bindTexture(e.TEXTURE_2D,s),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),l(a),a&&e.generateMipmap(e.TEXTURE_2D),s},b=u(),f=(a,s,w,g)=>{let h=s.width,m=s.height;if(!a.tex||a.w!==h||a.h!==m?(a.tex&&e.deleteTexture(a.tex),a.tex=e.createTexture(),e.bindTexture(e.TEXTURE_2D,a.tex),l(w),e.texStorage2D(e.TEXTURE_2D,w?Math.floor(Math.log2(Math.max(h,m)))+1:1,e.RGBA8,h,m),a.w=h,a.h=m,g=null):e.bindTexture(e.TEXTURE_2D,a.tex),g&&b.ctx){let v=Math.min(h,Math.max(b.canvas.width,g.w)),A=Math.min(m,Math.max(b.canvas.height,g.h));(b.canvas.width!==v||b.canvas.height!==A)&&(b.canvas.width=v,b.canvas.height=A),g={x:Math.min(g.x,h-v),y:Math.min(g.y,m-A),w:v,h:A};let k=b.ctx;k.globalCompositeOperation="copy",k.imageSmoothingEnabled=!1,k.drawImage(s,g.x,g.y,g.w,g.h,0,0,g.w,g.h),e.texSubImage2D(e.TEXTURE_2D,0,g.x,m-g.y-g.h,e.RGBA,e.UNSIGNED_BYTE,b.canvas)}else g=null,e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,s);return w&&e.generateMipmap(e.TEXTURE_2D),g??null},y=u(),T=u();if(!y.ctx||!T.ctx)return null;let P=12,L=new Map,U=0,F=(a,s)=>{let w=u();return w.canvas.width=a,w.canvas.height=s,w},S=(a,s,w,g)=>{let h=`${a}x${s}|${w}x${g}`,m=L.get(h);if(!m){if(L.size>=P){let v="",A=1/0;for(let[G,E]of L)E.used<A&&([v,A]=[G,E.used]);let k=L.get(v);for(let G of k?[k.back,k.front]:[])G&&(G.canvas.width=G.canvas.height=0);L.delete(v)}L.set(h,m={back:F(a,s),front:null,used:0})}return w&&!m.front&&(m.front=F(w,g)),m.used=++U,m},M={most:2},R=(a,s)=>{let w=a.refraction;if(!w||a.blob?.material||_(w.blurMix??1)<1)return 0;let g=Math.max(0,w.blur??0)*Math.min(1,Math.max(.05,a.tune?.frostEdge??1))*s;return g>0?_(Math.floor(Math.log2(g*.8)-.5),0,M.most):0},p=new Map,I=u();if(!I.ctx)return null;let q=[],H=new Map,j=.5,re=400,ge=2e3,N=!1,J=!1,ce={back:c(!0),front:c(!1)};e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,ce.front),e.activeTexture(e.TEXTURE0);let Q=120;e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.uniform1i(e.getUniformLocation(i,"uBack"),0),e.uniform1i(e.getUniformLocation(i,"uFront"),1),e.uniform1i(e.getUniformLocation(i,"uAround"),2);let O={area:15e4,sigma:5,texel:2.5,most:3};e.uniform1i(e.getUniformLocation(i,"uFrostPic"),3);let oe=e.getUniformLocation(i,"uFrostPass"),xe=0,W={tex:null,fbo:null,w:0,h:0,broken:!1},ie=(a,s)=>{if(W.broken)return!1;if(W.tex&&W.w>=a&&W.h>=s)return!0;let w=Math.max(W.w,a),g=Math.max(W.h,s);return W.tex&&e.deleteTexture(W.tex),W.tex=e.createTexture(),e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,W.tex),l(!1),e.texStorage2D(e.TEXTURE_2D,1,e.RGBA8,w,g),W.fbo??(W.fbo=e.createFramebuffer()),e.bindFramebuffer(e.FRAMEBUFFER,W.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,W.tex,0),W.broken=e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE,e.bindFramebuffer(e.FRAMEBUFFER,null),W.w=w,W.h=g,!W.broken},be=new Map,Be=a=>(be.has(a)||be.set(a,e.getUniformLocation(i,a)),be.get(a)??null),D=[],ee=[],de=[],x=(a,s,w,g,h)=>{ee.push(a),de.push(w===void 0?1:g===void 0?2:h===void 0?3:4),D.push(s,w??0,g??0,h??0)},ne=new Map,ye=()=>{for(let a=0;a<ee.length;a++){let s=a*4,w=D[s],g=D[s+1],h=D[s+2],m=D[s+3],v=ne.get(ee[a]);if(v&&v[0]===w&&v[1]===g&&v[2]===h&&v[3]===m)continue;v?[v[0],v[1],v[2],v[3]]=[w,g,h,m]:ne.set(ee[a],v=[w,g,h,m]);let A=Be(ee[a]);de[a]===1?e.uniform1f(A,w):de[a]===2?e.uniform2f(A,w,g):de[a]===3?e.uniform3f(A,w,g,h):e.uniform4f(A,w,g,h,m)}},fe=new WeakMap,De=new Set,me=window.matchMedia("(prefers-reduced-motion: reduce)"),He=!1,Je=document.createElement("canvas");Je.width=Je.height=1;let tt=Je.getContext("2d",{willReadFrequently:!0}),yt=/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i,ht=new Map,At=a=>{if(!tt)return[1,1,1,1];let s=yt.test(a)&&!/currentcolor/i.test(a),w=s?ht.get(a):void 0;if(w)return[w[0],w[1],w[2],w[3]];let g=document.createElement("span");g.style.color=a,document.body.appendChild(g);let h=getComputedStyle(g).color;g.remove(),tt.clearRect(0,0,1,1),tt.fillStyle=h,tt.fillRect(0,0,1,1);let[m,v,A,k]=tt.getImageData(0,0,1,1).data;return s&&(ht.size>400&&ht.clear(),ht.set(a,[m/255,v/255,A/255,k/255])),[m/255,v/255,A/255,k/255]},se={x:0,y:0,active:!1,moved:!1,mix:0},we={x:0,y:0,over:null,id:-1},Ne=new Map,Ge=!1,_e=a=>a.canvas.parentElement,gt=a=>!!a.blob&&Math.abs(we.x-(a.sx-a.bodyX+a.blob.x))<=a.blob.hx&&Math.abs(we.y-(a.sy+a.blob.y))<=a.blob.hy,Qe=(a,s)=>{if((Math.abs(we.x-s.sx)>s.hx||Math.abs(we.y-s.sy)>s.hy)&&!gt(s))return!1;if(s.free)return!0;let w=_e(a);return!!w&&we.over instanceof Node&&w.contains(we.over)&&!w.matches(':disabled, [data-disabled], [aria-disabled="true"]')},dt=a=>{let s=_e(a);for(let[w,g]of Ne){let h=_e(w);if(w!==a&&!g.free&&w.visible&&s&&h&&h!==s&&s.contains(h)&&Qe(w,g))return!1}return!0},ot=(a,s,w)=>{let g=Ne.get(a);if(!g)return!1;let h=g.press||g.key,m=Ye.on&&h?Ye.press:0;if(w){let v=g.glow.x!==m;return g.glow.x=m,g.glow.v=0,v}return rn(g.glow,m,h?{omega:2*Math.PI/Math.max(Ye.rise,.01),zeta:_(1-Ye.riseBounce,.05,1)}:{omega:2*Math.PI/Math.max(Ye.fade,.01),zeta:1},s)},nt=":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])",ze=new Map,at=(a,s=!1)=>{if(s)return{...at(a),...Tr};if(a<=0)return on;if(a>=1)return $n;let w={...on};for(let g of Object.keys(w))w[g]=Aa(on[g],$n[g],a);return w},Ie=(a,s,w,g,h,m=!1,v=!1)=>{let A=_e(a);if(!A)return null;let k=ze.get(a);k||ze.set(a,k={glow:{x:0,v:0},spread:{x:0,v:0},x:0,y:0,hold:0,level:0,small:0,height:0,by:-1,key:!1,choice:!1,halo:!1,brief:!1});let G=A.getBoundingClientRect();k.glow.x<.08&&(k.spread.x=k.spread.v=0),k.x=s===void 0?0:_(s-(G.left+G.width/2),-G.width/2,G.width/2),k.y=w===void 0?0:_(w-(G.top+G.height/2),-G.height/2,G.height/2),k.choice=!!g,k.halo=m,k.brief=v,k.height=(g??h??A).offsetHeight,k.small=g?0:1-En(2,2.4,(h??A).offsetWidth/Math.max(k.height,1));let E=at(k.small,k.brief);return k.level=Math.min(Math.max(k.glow.x,0)+(g?E.select:1),E.stack),k.hold=E.hold,Ae(),k},Mt=(a,s,w)=>{let g=ze.get(a);if(!g)return!1;if(w){let G=g.glow.x!==0;return g.glow.x=g.glow.v=g.spread.x=g.spread.v=g.hold=0,G}let h=g.by!==-1||g.key||g.hold>0,m=g.hold>0;g.hold=Math.max(0,g.hold-s);let v=at(g.small,g.brief),A=rn(g.glow,h?g.level:0,{omega:h?v.riseSpeed:v.fadeSpeed,zeta:1},s),k=rn(g.spread,h||g.glow.x>.004?1:0,{omega:v.spreadSpeed,zeta:1},s);return m||A||k&&g.glow.x>.004},ft=a=>{let s=ze.get(a);if(!s||s.glow.x<=.004)return;let w=at(s.small,s.brief),g=Math.max(.5,a.grow??1),h=_(s.spread.x),m=s.choice?w.selectReach+w.selectSpread*h:w.reach+w.spread*h;return{x:s.x/g,y:s.y/g,r:s.height*m,amount:Math.max(0,s.glow.x)*w.amount,blob:1,halo:s.halo?{around:"body",amount:w.halo}:void 0}},Xe=new Map,Ct=a=>{let s=Xe.get(a);return s||Xe.set(a,s={x:{x:0,v:0},y:{x:0,v:0},by:null,driftX:0,driftY:0,own:null,moved:"",scaled:""}),s},St=(a,s)=>{let w=a.getBoundingClientRect();return{x:w.left+w.width/2-s.x.x,y:w.top+w.height/2-s.y.x}},Et=(a,s)=>{s.by=null,a.held=!1},Nt=(a,s,w)=>{let g=Xe.get(a);if(!g&&a.grow===void 0)return!1;let h=_e(a);if(!h)return!1;let m=g??Ct(a);m.by&&(a.pull!==!0||!Re.on)&&Et(a,m);let v=1,A=1,k=!1;if(w)m.x.x=m.x.v=m.y.x=m.y.v=m.driftX=m.driftY=0;else if(m.by||m.x.x!==0||m.y.x!==0||m.x.v!==0||m.y.v!==0||m.driftX!==0||m.driftY!==0){let Oe=Math.max(h.offsetWidth,1),Ue=Math.max(h.offsetHeight,1),Le=Math.max(Oe,Ue),Pe=Le<=Re.smallUntil,it=0,Rt=0,le=m.by;if(le){let Fe=St(h,m),It=Pe?le.nowX-le.x-(Fe.x-le.cx):le.nowX-_(le.nowX,Fe.x-Oe/2,Fe.x+Oe/2),Te=Pe?le.nowY-le.y-(Fe.y-le.cy):le.nowY-_(le.nowY,Fe.y-Ue/2,Fe.y+Ue/2),rt=Pe?Re.smallReach+Re.smallReachPerPx*Le:Math.min(Re.reachMax,Re.reach+Re.reachPerPx*Le);it=ka(It,rt,Re.resistance),Rt=ka(Te,rt,Re.resistance),s>0&&(m.driftX+=((Fe.x-le.lastX)/s-m.driftX)*Math.min(1,s*Re.driftIn),m.driftY+=((Fe.y-le.lastY)/s-m.driftY)*Math.min(1,s*Re.driftIn)),le.lastX=Fe.x,le.lastY=Fe.y}else m.driftX=Math.abs(m.driftX)<1?0:m.driftX*Math.exp(-s*Re.driftOut),m.driftY=Math.abs(m.driftY)<1?0:m.driftY*Math.exp(-s*Re.driftOut);let st=le?{omega:2*Math.PI/(Re.follow+Re.followPerPx*le.size),zeta:1}:{omega:2*Math.PI/Re.release,zeta:1-Re.releaseBounce},bn=rn(m.x,it,st,s),Ft=rn(m.y,Rt,st,s),wn=Pe?Re.smallStretchMax:Re.stretchMax,Jt=(Fe,It,Te)=>Math.min(wn,Re.stretch*Math.abs(Fe.x)/It+Re.stretchPerSpeed*Math.abs(Fe.v)+Re.stretchPerDrift*Math.abs(Te)),Qt=Jt(m.x,Oe,m.driftX),en=Jt(m.y,Ue,m.driftY);v=(1+Qt)/Math.sqrt(1+en),A=(1+en)/Math.sqrt(1+Qt),k=!!le||bn||Ft||m.driftX!==0||m.driftY!==0}let G=Math.abs(m.x.x)>.01||Math.abs(m.y.x)>.01,E=`${m.x.x.toFixed(3)}px`,K=`${m.y.x.toFixed(3)}px`,X=G?m.own?`calc(${m.own[0]} + ${E}) calc(${m.own[1]??"0px"} + ${K})`:`${E} ${K}`:"",z=a.grow??1,he=Math.abs(v-1)<1e-4&&Math.abs(A-1)<1e-4,Ce=he?z===1?"":z.toFixed(4):`${(z*v).toFixed(5)} ${(z*A).toFixed(5)}`;(X!==m.moved||Ce!==m.scaled)&&(k=!0),X!==m.moved&&(h.style.translate=m.moved=X),Ce!==m.scaled&&(h.style.scale=m.scaled=Ce);let Me=a.pulled??(a.pulled={x:0,y:0,sx:1,sy:1});return Me.x=G?m.x.x:0,Me.y=G?m.y.x:0,Me.sx=he?1:v,Me.sy=he?1:A,k},C=a=>{let s=se.x-a.screenX,w=se.y-a.screenY,g=Math.hypot(s,w),h=a.cursorLight?se.mix:0;return{aim:h>0&&g>.5?Math.round(Math.atan2(w,s)*(360/Math.PI))*Math.PI/360:-Math.PI/2,mix:h}},V=(a,s)=>{let w=Ye.on&&s.pointerLight!==!1?_(a.glow.x):0;if(w<=0)return null;let g=.2126*s.surface[0]+.7152*s.surface[1]+.0722*s.surface[2],h=a.onBlob&&a.blob?Math.max(a.blob.hx,a.blob.hy):Math.max(s.hx,s.hy),m=_(Ye.size*2*h,Ye.sizeMin,Math.max(Ye.sizeMin,Ye.sizeMax));return[a.x,a.y,m,w*_(Aa(Ye.strengthDark,Ye.strength,En(.25,.6,g)))]},Y=4,ae=Array.from({length:Y},(a,s)=>["uNear","uNearShape","uNearTint","uNearLine","uNearLook","uNearShade","uNearMirror","uNearGlow","uNearLight"].map(w=>`${w}[${s}]`)),ve=Array.from({length:Y},(a,s)=>`uNearPair[${s}]`),pe=ae[0].length*4+2,te=a=>a.refraction?a.strength*Math.max(0,a.tune?.mirror??1)*_((1-a.refraction.frost)/.4):0,$=a=>{let s=a.reflection?_(a.reflection.height*ue.reach,ue.reachMin,Math.max(ue.reachMin,ue.reachMax)):0;return{deep:Math.max(.01,ue.depth)*Math.max(1,Math.min(a.hx,a.hy,s||1/0)),reach:te(a)>0&&a.reflection?s:0,soft:Math.max(0,ue.soft)*s}},Z=new Map,Ee=new Set,je=!1,Lt=(a,s)=>{let w=_e(a);if(!w||!s||s.width<2||s.height<2)return null;let g=s.scale&&s.scale>0?s.scale:1,h=Math.max(0,Math.min(s.radius,s.hx-.5,s.hy-.5)),m=s.refraction?(s.band??0)*s.unit:0;return{v:a,m:s,host:w,g,sx:s.screenX,sy:s.screenY,x:s.screenX+s.bodyX*g,y:s.screenY,hx:Math.max(s.hx,.5*s.unit)*g,hy:Math.max(s.hy,.5*s.unit)*g,r:h*g,fr:Math.min(Math.max(h,m),Math.max(0,Math.min(s.hx,s.hy)-.5))*g,rest:Cr*s.unit*g,du:s.unit*g}},Pt=(a,s,w,g,h)=>{let m=1/a.du,v=s.m,A=v.refraction,k=v.border?Math.max(0,v.borderWidth??1):0,G=v.border??v.color;h.push((s.x-a.sx)*m,(s.y-a.sy)*m,s.hx*m,s.hy*m),h.push(s.r*m,s.fr*m,Math.max(w*m,.001),Math.max(v.bevel,2)*s.du*m),h.push(v.color[0],v.color[1],v.color[2],A?_(A.frost):0),h.push(G[0],G[1],G[2],k>0?_(v.borderAlpha??1):0),h.push((A?.refract??0)*s.du*m,A?1:0,k*s.g*m,C(v).aim),h.push(v.shadow*v.strength,v.shadowSoftness*s.du*m,v.shadowOffset*s.du*m,s.du*m);let E=$(v),K=te(a.m);h.push(E.deep*s.g*m,E.reach*s.g*m,E.soft*s.g*m,K>0?te(v)/K:0);let X=v.glow??ft(s.v);X?h.push((s.sx+X.x*s.g-a.sx)*m,(s.sy+X.y*s.g-a.sy)*m,X.r*s.g*m,Math.max(0,X.amount)):h.push(0,0,1,0);let z=Ne.get(s.v),he=z?V(z,v):null;he?h.push((s.sx+he[0]*s.g-a.sx)*m,(s.sy+he[1]*s.g-a.sy)*m,he[2]*s.g*m,he[3]):h.push(0,0,1,0),h.push(a.host.compareDocumentPosition(s.host)&Node.DOCUMENT_POSITION_FOLLOWING?1:0,g)},un=a=>{let s=[],w=new Set;for(let v of De){if(v.button!==!0||!v.visible)continue;w.add(v);let A=a.get(v);A===void 0&&a.set(v,A=v.lens(!1));let k=Lt(v,A);k&&s.push(k)}Ee=w;let g=new Set,h=new Set,m=new Set;for(let v of s){let A=[];for(let X of s){if(X===v||v.host.contains(X.host)||X.host.contains(v.host))continue;let z=kr(Math.min(v.rest,X.rest));if(z<=0)continue;let he=Math.max(Math.abs(X.x-v.x)-v.hx-X.hx,Math.abs(X.y-v.y)-v.hy-X.hy),Ce=z*(1-En(.5,1,he/z));Ce>.05&&A.push({b:X,gap:he,k:Ce,join:(1-En(z/4,z/2,he))*_(pt.light)})}A.sort((X,z)=>X.gap-z.gap);let k=[],G=[];for(let{b:X,k:z,join:he}of A.slice(0,Y))Pt(v,X,z,he,k),G.push(X.host);let E=Z.get(v.v);((E?.length??0)!==k.length||k.some((X,z)=>X!==E[z]))&&g.add(v.v),k.length?(Z.set(v.v,k),m.add(v.v)):Z.delete(v.v);let K=v.v.near??[];(K.length!==G.length||G.some(X=>!K.includes(X)))&&(v.v.near=G.length?G:void 0,h.add(v.v))}for(let v of[...Z.keys()])m.has(v)||(Z.delete(v),g.add(v));return{changed:g,regrouped:h}},Kt={grain:32,most:.85},cn=(a,s,w,g,h,m)=>{let v=s.refraction;if(!v?.part||m||(v.blur??0)>0||(v.radial??0)>0||v.bezel&&v.bezel.depth>0||v.magnify<=-1||s.blob||s.droplet&&s.droplet.r>0||s.droplets?.length||a.button===!0&&pt.on&&Z.get(a)?.length)return null;let A=s.unit,k=v.magnify>=0?1:1/(1+v.magnify),G=Math.max(s.hx,A/2)+2,E=Math.max(s.hy,A/2)+2,K=Math.abs(v.refract)*(1+.35*Math.abs(v.dispersion))*A,X=Math.max(v.blurCenter,v.blurEdge)+Math.log2(Math.max(A*w/2.27,.001)),z=2**(Math.ceil(Math.max(X,0))+2)+4,he=(Le,Pe,it)=>{let Rt=Math.max(0,Math.floor(_(Le*w,0,it)-z)),le=Math.min(it,Math.ceil(_(Pe*w,0,it)+z)),st=Math.min(it,Math.ceil((le-Rt)/Kt.grain)*Kt.grain);return[Math.max(0,Math.min(Rt,it-st)),st]},[Ce,Me]=he(s.cx+Math.min(0,k*(s.bodyX-G))-K,s.cx+Math.max(0,k*(s.bodyX+G))+K,g),[Oe,Ue]=he(s.cy-k*E-K,s.cy+k*E+K,h);return Me*Ue<Kt.most*g*h?{x:Ce,y:Oe,w:Me,h:Ue}:null},hn=(a,s)=>!a||!!s&&a.x<=s.x&&a.y<=s.y&&a.x+a.w>=s.x+s.w&&a.y+a.h>=s.y+s.h,jt={pad:3,most:.85},lr=(a,s,w,g,h,m)=>{if(h||m||a.blob||a.droplet&&a.droplet.r>0||a.droplets?.length)return null;let v=a.unit,A=Math.max(a.hx/v,.5),k=Math.max(a.hy/v,.5),G=A,E=k,K=k;if(a.shadow*a.strength>0){let Le=a.shadowSoftness,Pe=a.shadowOffset;if(!(Le>0)||!Number.isFinite(Pe))return null;G=A+1.5*Le,E=k+Math.max(0,Le-Pe,1.5*Le-1.6*Pe),K=k+Math.max(0,Le+Pe,1.5*Le+1.6*Pe)}let X=v*s,z=(a.cx+a.bodyX)/v,he=a.cy/v,Ce=Math.max(0,Math.floor((z-G)*X)-jt.pad),Me=Math.min(w,Math.ceil((z+G)*X)+jt.pad),Oe=Math.max(0,Math.floor((he-E)*X)-jt.pad),Ue=Math.min(g,Math.ceil((he+K)*X)+jt.pad);return Me>Ce&&Ue>Oe&&(Me-Ce)*(Ue-Oe)<jt.most*w*g?{x:Ce,y:Oe,w:Me-Ce,h:Ue-Oe}:null},Gn=(a,s,w,g)=>{let h=g!==void 0?g:a.lens(s),m=fe.get(a);if(m||fe.set(a,m={sent:[],box:""}),!h||h.width<2||h.height<2){a.ctx.clearRect(0,0,a.canvas.width,a.canvas.height),m.sent.length=0;return}let v=`${h.left}|${h.top}|${h.width}|${h.height}`;if(v!==m.box){m.box=v;let B=a.canvas.style;B.left=`${h.left}px`,B.top=`${h.top}px`,B.width=`${h.width}px`,B.height=`${h.height}px`}let A=Math.min(window.devicePixelRatio||1,2),k=Math.max(2,Math.round(h.width*A)),G=Math.max(2,Math.round(h.height*A));(a.canvas.width!==k||a.canvas.height!==G)&&(a.canvas.width=k,a.canvas.height=G,m.sent.length=0);let E=h.unit,K=h.refraction,X=!0,z,he,Ce=!!K&&K.paint.length>1,Me=R(h,A),Oe=K?.part?cn(a,h,A,k,G,Me):null;if(K){z=p.get(a),z||p.set(a,z={back:{tex:null,w:0,h:0},front:{tex:null,w:0,h:0},w:0,h:0,skip:0,at:0,held:null});let B=performance.now(),qe=z.w===k&&z.h===G&&z.skip===Me,$e=hn(z.held,Oe);if(X=!w&&qe&&$e&&B-z.at<Q,!X){let et=Me?Math.max(2,Math.ceil(k/2**Me)):k,xt=Me?Math.max(2,Math.ceil(G/2**Me)):G,Ve=S(et,xt,Ce?k:0,Ce?G:0);Ve.back.ctx.setTransform(1,0,0,1,0,0),Ve.back.ctx.clearRect(0,0,et,xt),Me?Ve.back.ctx.setTransform(et/h.width,0,0,xt/h.height,0,0):Ve.back.ctx.setTransform(A,0,0,A,0,0),Ce&&Ve.front&&(Ve.front.ctx.setTransform(1,0,0,1,0,0),Ve.front.ctx.clearRect(0,0,k,G),Ve.front.ctx.setTransform(A,0,0,A,0,0)),X=K.paint(Ve.back.ctx,(Ve.front??T).ctx)===!1&&qe&&$e,X||(he=Ve,z.w=k,z.h=G,z.skip=Me,z.at=B)}}D.length=ee.length=de.length=0;let Ue=K?_((1-K.frost)/.4):0,Le=h.strength*Math.max(0,h.tune?.mirror??1)*Ue,Pe=Le>.001?h.reflection:void 0;if(s&&h.reflection&&!Pe){let B=H.get(a);B&&(B.due=!0)}let it;if(Pe){let B=H.get(a);B||H.set(a,B={pic:{tex:null,w:0,h:0},w:0,h:0,at:0,left:0,top:0,reach:0,due:!0,timer:0,busy:!1});let qe=B,$e=_(Pe.height*ue.reach,ue.reachMin,Math.max(ue.reachMin,ue.reachMax)),et=Math.max(2,Math.ceil((h.width+2*$e)*j)),xt=Math.max(2,Math.ceil((h.height+2*$e)*j)),Ve=performance.now();if((s||Pe.live&&w||B.w!==et||B.h!==xt||B.reach!==$e)&&(B.due=!0),B.due&&B.w&&N&&!Pe.live&&Ve-B.at<ge)B.busy=!0;else if(B.due&&B.w&&Ve-B.at<re)B.timer||(B.timer=window.setTimeout(()=>{qe.timer=0,H.get(a)===qe&&(a.repaint=!0,Ae())},re-(Ve-B.at)));else if(B.due){B.due=!1,(I.canvas.width!==et||I.canvas.height!==xt)&&(I.canvas.width=et,I.canvas.height=xt);let vn=I.ctx;vn.setTransform(1,0,0,1,0,0),vn.clearRect(0,0,et,xt),vn.setTransform(j,0,0,j,$e*j,$e*j),Pe.paint(vn,$e),it=B,B.w=et,B.h=xt,B.at=Ve,B.left=h.left,B.top=h.top,B.reach=$e,q.push(B),X=!1}x("uAroundBox",(B.left-h.left-B.reach)/E,(B.top-h.top-B.reach)/E,B.w/j/E,B.h/j/E),x("uAroundScale",j*E),x("uReach",$e/E)}else x("uAroundBox",0,0,1,1),x("uAroundScale",1),x("uReach",0);x("uTextured",K?1:0),x("uRefract",K?.refract??0),x("uMag",K?.magnify??0),x("uDisp",K?.dispersion??0),x("uBlurCenter",K?.blurCenter??0),x("uBlurEdge",K?.blurEdge??0),x("uBlurShift",Math.log2(Math.max(E*A/2.27,.001))),x("uFrost",K?.frost??0),x("uBackSkip",Me),x("uFrostBlur",Math.max(0,K?.blur??0)/E),x("uFrostMix",_(K?.blurMix??1));let Rt=Math.max(0,K?.radial??0);x("uRadial",Rt*window.innerWidth/E,Rt*window.innerHeight/E);let le=K?.bezel&&K.bezel.depth>0?K.bezel:void 0;x("uBezel",le?le.depth/E:0,le?le.bend/E:0,le?_(le.zoom??1,.25,8):1,le?Math.max(0,le.split??0):0),x("uBezelShine",le?_(le.shine??0):0),x("uCssPx",1/E),x("uSize",k,G),x("uUnit",E*A),x("uDevicePx",1/(E*A)),x("uCenter",h.cx/E,h.cy/E),x("uHalf",Math.max(h.hx/E,.5),Math.max(h.hy/E,.5));let st=Math.max(0,Math.min(h.radius,h.hx-.5,h.hy-.5)/E);x("uRadius",st);let bn=K?le?le.depth/E:h.band??0:0;x("uBand",bn);let Ft=B=>Math.min(Math.max(B,bn),Math.max(0,(Math.min(h.hx,h.hy)-.5)/E));x("uFieldRadius",Ft(st));let[wn,Jt,Qt,en]=h.corners?h.corners.map(B=>Math.max(0,Math.min(B,h.hx-.5,h.hy-.5)/E)):[st,st,st,st];x("uCorners",wn,Jt,Qt,en),x("uFieldCorners",Ft(wn),Ft(Jt),Ft(Qt),Ft(en)),x("uBodyX",h.bodyX/E),x("uDrop",(h.droplet?.x??0)/E,(h.droplet?.r??0)/E,(h.droplet?.k??0)/E);let Fe=h.droplets,It=Fe?Math.min(Ca.length,Fe.length):0;x("uDropCount",It);for(let B=0;B<It;B++)x(Ca[B],Fe[B].x/E,Fe[B].y/E,Fe[B].r/E,Fe[B].k/E);let Te=h.blob;x("uBlob",(Te?.x??0)/E,(Te?.y??0)/E,(Te?.hx??0)/E,(Te?.hy??0)/E),x("uBlobShape",(Te?.r??0)/E,(Te?.k??0)/E),x("uBlobNeck",(Te?.neck?.x??0)/E,(Te?.neck?.w??0)/E),x("uBlobFade",Te?.fade?.amount??0,Te?.fade?.reach??.5);let rt=Te?.material;x("uBlobMat",_(rt?.frost??0),Math.max(0,rt?.blur??0)/E,Math.max(.05,rt?.bendCurve??1.6),.35*Math.max(.05,rt?.bendDepth??1)),x("uBlobLine",Math.max(0,rt?.borderWidth??0)/E,_(rt?.borderAlpha??0),rt?1:0,_(rt?.borderShade??1));let _n=rt?.color??h.color;x("uBlobLook",_n[0],_n[1],_n[2],Math.max(0,rt?.saturation??h.tune?.saturation??1)),x("uBevel",Math.max(h.bevel,2));let lt=h.tune??{};x("uRim",.55*h.strength*(lt.rim??1)),x("uCaustic",.08*h.strength*(lt.caustic??1)),x("uInner",.1*h.strength*(lt.inner??1)),x("uTopRefl",.3*h.strength*(lt.reflection??1)),x("uTopBase",.02*h.strength*(lt.reflection??1)),x("uRimWidth",Math.max(.05,lt.rimWidth??1)),x("uFresnel",.02*(lt.fresnel??1));let ha=h.reflection?_(h.reflection.height*ue.reach,ue.reachMin,Math.max(ue.reachMin,ue.reachMax)):0,cr=Math.max(.01,ue.depth)*Math.max(1,Math.min(h.hx,h.hy,ha||1/0))/E;x("uMirror",_(ue.line)*Le,ue.band*Le,cr,_(ue.dim)),x("uSoft",Math.max(0,ue.soft)*ha/E);let Un=Math.max(ue.near+ue.mid+ue.far,.001);x("uSeen",ue.near/Un,ue.mid/Un,ue.far/Un,Math.max(0,ue.gain)),x("uBounce",Math.max(0,ue.bounce),_(ue.tint)*Ue),x("uFall",Math.max(.05,ue.fall)),x("uUnder",Math.max(0,ue.under),Math.max(ue.under+.001,ue.underFull)),x("uBendCurve",Math.max(.05,lt.bendCurve??1.6)),x("uEdgeBand",.35*Math.max(.05,lt.bendDepth??1)),x("uSaturation",Math.max(0,lt.saturation??1)),x("uFrostEdge",Math.max(.05,lt.frostEdge??1)),x("uShadow",h.shadow*h.strength),x("uShadowSoft",h.shadowSoftness),x("uShadowOffset",h.shadowOffset),x("uShadowFlush",h.shadowFlush?1:0),x("uSurface",...h.surface),x("uColor",...h.color),x("uEdgeClear",h.edgeClear),x("uBorder",...h.border??h.color);let Nn=h.outline&&h.outline.alpha>0?Math.max(0,h.outline.width):0;x("uBorderWidth",h.border?(Math.max(0,h.borderWidth??1)+Nn)/E:0),x("uOutline",...h.outline?.color??h.color,Nn?_(h.outline.alpha):0),x("uOutlineWidth",Nn/E),x("uBorderAlpha",_(h.borderAlpha??1));let{aim:da,mix:hr}=C(h);x("uLightDir",Math.cos(da),Math.sin(da)),x("uLightMix",hr);let bt=h.glow??ft(a);x("uGlow",(bt?.x??0)/E,(bt?.y??0)/E,(bt?.r??0)/E,Math.max(0,bt?.amount??0)),x("uGlowHalo",bt?.halo?bt.halo.around==="blob"&&Te?2:1:0,_(bt?.halo?.amount??0)),x("uGlowBlob",_(bt?.blob??1));let Se=Ne.get(a),Bt=h.lightOf&&h.lightOf!==a?Ne.get(h.lightOf):void 0;if(Bt)Se={...Bt,x:Bt.x+Bt.sx-Bt.bodyX-h.screenX,y:Bt.y+Bt.sy-h.screenY};else if(Ye.on&&h.pointerLight!==!1){if(!Se){let qe=_e(a);Se={glow:{x:0,v:0},x:0,y:0,press:!1,key:!1,free:!!qe&&getComputedStyle(qe).pointerEvents==="none",sx:0,sy:0,hx:0,hy:0,bodyX:0,blob:null,onBlob:!1},Ne.set(a,Se)}Se.sx=h.screenX+h.bodyX,Se.sy=h.screenY,Se.hx=h.hx,Se.hy=h.hy,Se.bodyX=h.bodyX,Se.blob=Te?{x:Te.x,y:Te.y,hx:Te.hx,hy:Te.hy}:null;let B=Se.press||we.id!==-1&&Qe(a,Se)&&dt(a);B!==Se.press&&(Ge=!0,B&&(Se.x=we.x-h.screenX,Se.y=we.y-h.screenY,Se.onBlob=gt(Se)&&(Math.abs(we.x-Se.sx)>Se.hx||Math.abs(we.y-Se.sy)>Se.hy))),Se.press=B}let tn=Se?V(Se,h):null;tn?x("uLight",tn[0]/E,tn[1]/E,tn[2]/E,tn[3]):x("uLight",0,0,1,0);let Tt=a.button===!0&&pt.on?Z.get(a):void 0,xn=Tt?Math.min(Y,Tt.length/pe):0;x("uNearCount",xn),xn&&x("uNearFade",Math.max(.01,pt.lightFade));for(let B=0;B<xn;B++){let qe=ae[B];for(let $e=0;$e<qe.length;$e++){let et=B*pe+$e*4;x(qe[$e],Tt[et],Tt[et+1],Tt[et+2],Tt[et+3])}x(ve[B],Tt[B*pe+pe-2],Tt[B*pe+pe-1])}if(X&&m.sent.length===D.length&&D.every((B,qe)=>B===m.sent[qe]))return;m.sent=D.slice(),(t.width<k||t.height<G)&&(t.width=Math.max(t.width,k),t.height=Math.max(t.height,G)),e.viewport(0,0,k,G),e.activeTexture(e.TEXTURE0),z&&he?z.held=f(z.back,he.back.canvas,!0,Oe):e.bindTexture(e.TEXTURE_2D,z?.back.tex??ce.back),e.activeTexture(e.TEXTURE1),z&&he?.front&&Ce?f(z.front,he.front.canvas,!1):e.bindTexture(e.TEXTURE_2D,Ce&&z?.front.tex||ce.front),e.activeTexture(e.TEXTURE2),it?f(it.pic,I.canvas,!0):e.bindTexture(e.TEXTURE_2D,Pe&&H.get(a)?.pic.tex||ce.back),ye();let fa=K&&!Te?.material?Math.max(0,K.blur??0)*Math.min(1,Math.max(.05,lt.frostEdge??1))*A:0,wt=fa>=O.sigma&&4*h.hx*h.hy*A*A>=O.area?Math.min(O.most,Math.floor(fa/O.texel)):0,ma=wt>=2?Math.ceil(k/wt)+1:0,pa=wt>=2?Math.ceil(G/wt)+1:0;if(wt>=2&&ie(ma,pa)){let B=1/(wt*W.w),qe=1/(wt*W.h);e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,ce.front),e.bindFramebuffer(e.FRAMEBUFFER,W.fbo),e.invalidateFramebuffer(e.FRAMEBUFFER,[e.COLOR_ATTACHMENT0]),e.viewport(0,0,ma,pa),e.uniform4f(oe,1,wt,B,qe),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,k,G),e.bindTexture(e.TEXTURE_2D,W.tex),e.uniform4f(oe,2,wt,B,qe),xe=2}else xe&&(e.uniform4f(oe,0,1,0,0),xe=0);let Ze=lr(h,A,k,G,xn,!!bt?.halo);Ze&&(e.enable(e.SCISSOR_TEST),e.scissor(Ze.x,G-Ze.y-Ze.h,Ze.w,Ze.h)),e.drawArrays(e.TRIANGLES,0,3),a.ctx.clearRect(0,0,k,G),Ze?(e.disable(e.SCISSOR_TEST),a.ctx.drawImage(t,Ze.x,t.height-G+Ze.y,Ze.w,Ze.h,Ze.x,Ze.y,Ze.w,Ze.h)):a.ctx.drawImage(t,0,t.height-G,k,G,0,0,k,G),a.drawn?.()},Zt=new Set,aa=a=>{let s=!1;for(let w of[...Zt])w(a)?s=!0:Zt.delete(w);return s},dn=!1,fn=0,ra=a=>{let s=fn?Math.min((a-fn)/1e3,.03333333333333333):.016666666666666666;fn=a,dn=aa(s),dn?requestAnimationFrame(ra):fn=0},oa=()=>{dn||!Zt.size||(dn=!0,requestAnimationFrame(ra))},mn=0,pn=0,ur=a=>{if(mn=0,He)return;let s=pn?Math.min((a-pn)/1e3,1/30):1/60;pn=a;let w=me.matches,g=se.active&&!w?1:0,h=se.mix;se.mix+=(g-se.mix)*Math.min(1,s*6),Math.abs(se.mix-g)<.002&&(se.mix=g);let m=se.moved||se.mix!==h;se.moved=!1;let v=se.mix!==g;N=J||v,aa(s)&&(v=N=!0);let A=pt.on;if(!A&&Z.size){for(let E of Z.keys())E.near=void 0,E.dirty=!0;Z.clear()}let k=[],G=je;je=!1;for(let E of De){let K=E.step(s,w),X=Nt(E,s,w),z=K||X,he=ot(E,s,w),Ce=Mt(E,s,w),Me=he||Ce;(z||Me)&&(v=N=!0);let Oe=A&&E.button===!0;if(Oe&&E.visible!==Ee.has(E)&&(G=!0),!E.visible)continue;let Ue=E.repaint===!0;if(z||Me||E.dirty||Ue||m){let Le=E.dirty;E.dirty=!1,E.repaint=!1,Oe?k.push({v:E,refresh:Le,repaint:z||Le||Ue}):Gn(E,Le,z||Le||Ue)}}if(A&&(k.length||G)){let E=new Map;for(let z of k)E.set(z.v,z.v.lens(z.refresh));let{changed:K,regrouped:X}=un(E);for(let z of k)Gn(z.v,z.refresh,z.repaint||X.has(z.v),E.get(z.v));for(let z of K)z.visible&&!k.some(he=>he.v===z)&&Gn(z,!1,X.has(z),E.get(z))}if(Ge&&(v=!0),Ge=!1,v)for(let E of q)E.busy=!0;if(q.length=0,J=v,v)Ae();else{mn||(pn=0);let E=!1;for(let[K,X]of H)X.busy&&(X.busy=!1,X.due=!0,X.at=0,K.repaint=!0,E=!0);E&&Ae()}},Ae=()=>{!mn&&!He&&(mn=requestAnimationFrame(ur))},gn=()=>{for(let a of De)a.dirty=!0;Ae()};window.addEventListener("pointermove",a=>{a.pointerType==="mouse"&&(se.x=a.clientX,se.y=a.clientY,se.active=!0,se.moved=!0,Ae())},{passive:!0}),document.documentElement.addEventListener("pointerleave",()=>{se.active=!1,se.moved=!0,Ae()}),window.addEventListener("pointerdown",a=>{if(!Re.on||a.button!==0||me.matches||!(a.target instanceof Node)||qn.has(a))return;let s=null,w=null;for(let m of De){let v=_e(m);if(!(m.pull!==!0||!v||!v.contains(a.target)||v.matches(':disabled, [data-disabled], [aria-disabled="true"]'))){if(Xe.get(m)?.by)return;(!w||w.contains(v))&&(s=m,w=v)}}if(!s||!w)return;let g=Ct(s);if(!g.moved){let m=getComputedStyle(w).translate;g.own=!m||m==="none"?null:m.split(" ")}let h=St(w,g);g.by={id:a.pointerId,x:a.clientX,y:a.clientY,nowX:a.clientX,nowY:a.clientY,cx:h.x,cy:h.y,lastX:h.x,lastY:h.y,size:Math.max(w.offsetWidth,w.offsetHeight)},g.driftX=g.driftY=0,s.held=!0,Ae()},{passive:!0,capture:!0}),window.addEventListener("pointermove",a=>{for(let s of Xe.values())s.by?.id===a.pointerId&&(s.by.nowX=a.clientX,s.by.nowY=a.clientY,Ae())},{passive:!0,capture:!0});let ia=a=>{for(let[s,w]of Xe)w.by?.id===a.pointerId&&(Et(s,w),Ae())};window.addEventListener("pointerup",ia,{passive:!0,capture:!0}),window.addEventListener("pointercancel",ia,{passive:!0,capture:!0});let zn=()=>{se.moved=!0,Ae()};window.addEventListener("pointermove",a=>{!Ye.on||a.pointerId!==we.id||(we.x=a.clientX,we.y=a.clientY,we.over=a.target,zn())},{passive:!0,capture:!0}),window.addEventListener("pointerdown",a=>{!Ye.on||a.button!==0||qn.has(a)||(we.x=a.clientX,we.y=a.clientY,we.over=a.target,we.id=a.pointerId,zn())},{passive:!0,capture:!0});let sa=a=>{if(a.pointerId===we.id){we.id=-1;for(let s of Ne.values())s.press=!1;zn()}};window.addEventListener("pointerup",sa,{passive:!0,capture:!0}),window.addEventListener("pointercancel",sa,{passive:!0,capture:!0}),window.addEventListener("pointerdown",a=>{if(a.button!==0||qn.has(a)||!(a.target instanceof Node))return;let s=a.target instanceof Element?a.target.closest(nt):null,w=s&&!s.matches('[data-disabled], [aria-disabled="true"]')?s:null,g=null,h=null;for(let v of De){let A=_e(v);!A||A.matches(':disabled, [data-disabled], [aria-disabled="true"]')||(v.button===!0?!(v.pressArea??A).contains(a.target):!w||v.choices===!1||!v.visible||!A.contains(w))||(!h||h.contains(A))&&(g=v,h=A)}let m=g&&Ie(g,a.clientX,a.clientY,g.button===!0?void 0:w??void 0);m&&(m.by=a.pointerId)},{passive:!0,capture:!0});let la=a=>{for(let s of ze.values())s.by===a.pointerId&&(s.by=-1,Ae())};window.addEventListener("pointerup",la,{passive:!0,capture:!0}),window.addEventListener("pointercancel",la,{passive:!0,capture:!0});let ua=a=>{if(a.key!==" "&&a.key!=="Enter")return;let s=a.type==="keydown";if(s&&a.repeat)return;if(!s){for(let A of ze.values())A.key=!1;return Ae()}let w=document.activeElement;if(!w)return;let g=w.closest(nt),h=g&&!g.matches('[data-disabled], [aria-disabled="true"]')?g:null,m=null,v=null;for(let A of De){let k=_e(A);if(!(!k||k.matches(':disabled, [data-disabled], [aria-disabled="true"]')))if(A.button===!0){if(!w.contains(A.canvas))continue;let G=Ie(A);G&&(G.key=!0)}else h&&A.choices!==!1&&A.visible&&k.contains(h)&&(!v||v.contains(k))&&(m=A,v=k)}if(m&&h){let A=h.getBoundingClientRect(),k=Ie(m,A.left+A.width/2,A.top+A.height/2,h);k&&(k.key=!0)}Ae()};window.addEventListener("keydown",ua,!0),window.addEventListener("keyup",ua,!0),window.addEventListener("focusout",()=>{for(let a of ze.values())a.key=!1;Ae()},!0);let ca=a=>{if(a.key!==" "&&a.key!=="Enter")return;let s=a.type==="keydown";if(s&&(!Ye.on||a.repeat))return;let w=document.activeElement;for(let[g,h]of Ne){let m=s&&!h.free&&!!w&&w.contains(g.canvas);m&&!h.key&&!h.press&&(h.x=h.bodyX,h.y=0),h.key=m}Ae()};return window.addEventListener("keydown",ca,!0),window.addEventListener("keyup",ca,!0),window.addEventListener("focusout",()=>{for(let a of Ne.values())a.key=!1;Ae()},!0),new MutationObserver(gn).observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","style"]}),new MutationObserver(gn).observe(document.body,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",gn),window.addEventListener("resize",gn,{passive:!0}),t.addEventListener("webglcontextlost",()=>{He=!0;for(let a of De)a.lost(),a.ctx.clearRect(0,0,a.canvas.width,a.canvas.height);for(let[a,s]of Xe){let w=_e(a);a.held=!1,w&&s.moved&&(w.style.translate=""),w&&s.scaled&&(w.style.scale="")}Xe.clear(),oa(),Rn=void 0}),{add:a=>{De.add(a),je=!0,Ae()},remove:a=>{De.delete(a),Ne.delete(a),ze.delete(a),a.button===!0&&(je=!0,Ae()),Z.delete(a),Ee.delete(a),a.near=void 0;let s=Xe.get(a);if(s){Xe.delete(a),a.held=!1;let h=_e(a);h&&s.moved&&(h.style.translate=""),h&&s.scaled&&(h.style.scale="")}let w=H.get(a);w&&(H.delete(a),clearTimeout(w.timer),e.deleteTexture(w.pic.tex));let g=p.get(a);g&&(p.delete(a),e.deleteTexture(g.back.tex),e.deleteTexture(g.front.tex))},wake:Ae,light:(a,s)=>{a.button===!0||s?.press?Ie(a,void 0,void 0,void 0,s?.on,s?.press===!0&&a.button!==!0,s?.brief):Ie(a,void 0,void 0,s?.on??_e(a)??void 0,void 0,!1,s?.brief)},lit:a=>(ze.get(a)?.glow.x??0)>.004||(Ne.get(a)?.glow.x??0)>.004,drive:a=>(Zt.add(a),He?oa():Ae(),()=>{Zt.delete(a)}),resolveColor:At}}function Dt(){return typeof window>"u"?null:(Rn===void 0&&(Rn=Fr()),Rn)}var on,ue,$n,Tr,Ta,xo,Ye,Re,pt,qn,Aa,_,En,Ar,Cr,Ca,Lr,Pr,Rn,Vn=Ot(()=>{"use strict";on={amount:3.55,stack:3,select:.45,selectReach:1.6,selectSpread:1.2,selectLeave:.5,reach:1.65,spread:3,hold:.2,riseSpeed:60,fadeSpeed:5.5,spreadSpeed:5,cover:.9,coverUntil:.1,coverFadeSpeed:10,halo:.35},ue={line:1,band:.7,depth:.58,fall:1,soft:1,gain:1.8,dim:.65,under:.08,underFull:.24,reach:.55,reachMin:24,reachMax:96,near:.25,mid:.35,far:.4,bounce:.6,tint:1},$n={...on,reach:.7,spread:.7,riseSpeed:24,coverUntil:.5},Tr={hold:.05,riseSpeed:90,fadeSpeed:11,spreadSpeed:10},Ta={...on,stack:3.5,hold:.5},xo={...$n,stack:Ta.stack,hold:Ta.hold},Ye={on:!0,strength:.3,strengthDark:.16,press:1,size:.9,sizeMin:36,sizeMax:180,rise:.24,riseBounce:.2,fade:.42},Re={on:!0,smallUntil:72,smallReach:4,smallReachPerPx:.15,reach:3,reachPerPx:.04,reachMax:10,resistance:.55,follow:.18,followPerPx:5e-4,release:.5,releaseBounce:.42,stretch:.5,stretchPerSpeed:7e-5,stretchPerDrift:5e-5,smallStretchMax:.2,stretchMax:.12,driftIn:12,driftOut:10},pt={on:!0,reach:1.2,reachMin:2,reachMax:6,light:.07,lightFade:1};qn=new WeakSet;Aa=(t,e,n)=>t+(e-t)*n,_=(t,e=0,n=1)=>Math.max(e,Math.min(n,t)),En=(t,e,n)=>{let o=_((n-t)/(e-t));return o*o*(3-2*o)},Ar=t=>!!t&&t!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(t)&&!/\/\s*0\)$/.test(t);Cr=120,Ca=["uDrops[0]","uDrops[1]","uDrops[2]","uDrops[3]"],Lr=`#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`,Pr=`#version 300 es
precision highp float;
uniform vec2 uSize, uCenter, uHalf, uLightDir;
uniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;
// The body's four corners, where they differ (GlassLens.corners): top left, top right, bottom
// right, bottom left. uCorners is their radius, uFieldCorners the radius the bend follows at each
// (as uRadius and uFieldRadius, which all four equal on every other glass).
uniform vec4 uCorners, uFieldCorners;
uniform vec3 uDrop;
// More droplets (GlassLens.droplets), four at most: centre, radius, bridge softness.
uniform vec4 uDrops[4];
uniform float uDropCount;
uniform vec4 uBlob;
uniform vec2 uBlobShape, uBlobNeck, uBlobFade;
uniform float uRim, uCaustic, uInner, uTopRefl, uTopBase, uRimWidth, uFresnel;
uniform float uShadow, uShadowSoft, uShadowOffset, uShadowFlush;
uniform float uLightMix, uEdgeClear;
uniform vec3 uSurface, uColor, uBorder;
uniform float uBorderWidth, uBorderAlpha;
// An outline (GlassLens.outline): its colour and opacity, and its width.
uniform vec4 uOutline;
uniform float uOutlineWidth;
uniform sampler2D uBack, uFront;
uniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost, uFrostBlur, uFrostMix;
uniform float uFrostEdge, uSaturation, uBendCurve, uEdgeBand;
uniform vec2 uRadial;
uniform vec4 uBezel;
uniform float uBezelShine;
uniform vec4 uGlow;
uniform vec2 uGlowHalo;
uniform float uGlowBlob;
uniform vec4 uLight;
uniform vec4 uBlobMat;
uniform vec4 uBlobLine;
uniform vec4 uBlobLook;
// The frost of large glass, worked out beforehand at a fraction of the size (FROST_PASS in the
// engine). uFrostPass.x: 0 = no such picture, the frost is worked out here as ever; 1 = this draw
// is that picture; 2 = this draw reads it. Then how many pixels one of its texels covers each
// way, and 1 / (that x the picture's size), to find a pixel in it.
uniform sampler2D uFrostPic;
uniform vec4 uFrostPass;
// How many halvings smaller the picture of the page was painted (BACK_SKIP in the engine): its
// mip levels are read that many lower.
uniform float uBackSkip;
uniform float uCssPx;
uniform sampler2D uAround;
uniform vec4 uAroundBox;
uniform float uAroundScale, uReach;
uniform vec4 uMirror, uSeen;
uniform vec2 uBounce;
uniform float uFall, uSoft;
uniform vec2 uUnder;
// The glass this one melts into (COHESION), up to four, in this glass's design units. uNear: centre
// (from the lens centre) and half size. uNearShape: corner radius, the radius its bend follows (as
// uFieldRadius), the bridge's softness, bevel. What the two share across the bridge: uNearTint
// (tint colour and how much of it covers clear glass, or the colour of tinted glass), uNearLine
// (rim line colour and opacity), uNearLook (bend, 1 = clear, rim line width, cursor light angle),
// uNearShade (shadow, its softness and offset, its design unit in this glass's), uNearMirror (as
// uMirror.z, uReach and uSoft, and how much it mirrors, \xD7 this glass's) and the light of a press,
// uNearGlow and uNearLight (as uGlow and uLight).
// uNearPair: 1 = that glass's canvas lies over this one's; how joined the two are (0 = apart, 1 =
// the bridge between them has some body: the light of a press on either fills both).
uniform float uNearCount;
uniform vec4 uNear[4], uNearShape[4], uNearTint[4], uNearLine[4], uNearLook[4], uNearShade[4], uNearMirror[4], uNearGlow[4], uNearLight[4];
uniform vec2 uNearPair[4];
// How far the light of a press runs into the glass it reaches before it has faded (\xD7 its half height).
uniform float uNearFade;
out vec4 outColor;

// design units -> texture uv (textures are uploaded flipped: top row at v = 1)
vec2 toUv(vec2 d) {
  vec2 q = d * uUnit;
  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));
}
vec3 backdrop(vec2 st, float lod) {
  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// What surrounds the glass (GlassLens.reflection), at a point of the canvas in design units and
// blurred over spread. Where the picture is empty, or there is none, it is the surface colour.
vec3 around(vec2 d, float spread) {
  vec2 st = clamp((d - uAroundBox.xy) / uAroundBox.zw, vec2(0.002), vec2(0.998));
  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// Frosted glass: the backdrop under a gaussian blur of deviation sigma (design units),
// gathered from 32 taps on a golden-angle spiral out to 2.5 deviations. Each tap reads a
// mip about as wide as the gap between taps, so the frost stays smooth while the backdrop moves.
vec3 frosted(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod) * w;
    total += w;
  }
  return sum / total;
}
// The sharp bend: the backdrop at p pushed by bend, its colours split slightly.
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b);
}
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// The body: a rounded box with a radius of its own in each corner. (The four distances agree
// where the quadrants meet: away from a corner, a rounded box does not depend on its radius.)
float bodyRect(vec2 p, vec4 r) {
  return roundRect(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z));
}
float melt(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(a, b, h) - k * h * (1.0 - h);
}
// The glass shape: a pill body, smoothly unioned with a separating droplet.
float bodyShape(vec2 p) {
  float body = bodyRect(p - vec2(uBodyX, 0.0), uCorners);
  if (uDrop.y > 0.0) {
    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;
    float k = max(uDrop.z, 1e-3);
    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);
    body = mix(d, body, h) - k * h * (1.0 - h);
  }
  // A row of droplets: each melts into the body and the droplets before it, so they leave as a chain.
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uDropCount) break;
    body = melt(length(p - uDrops[i].xy) - uDrops[i].z, body, max(uDrops[i].w, 1e-3));
  }
  return body;
}
// ...and with the optional second box (uBlobShape.y = its bridge softness, 0 = none).
float blobSoft(vec2 p) {
  float k = uBlobShape.y;
  if (uBlobNeck.y > 0.0) {
    float n = (p.x - uBlobNeck.x) / uBlobNeck.y;
    // A peaked falloff: as the softness drops, the bridge thins into a thread before it breaks.
    k *= exp(0.2 - sqrt(n * n + 0.04));
  }
  // On a small body the bridge belongs to the side that faces the second box: towards the far
  // edge the softness fades out (uBlobFade: how much, and how far in), or it raises a ridge there.
  if (uBlobFade.x > 0.0) {
    float back = smoothstep(-uHalf.y, -uHalf.y + 2.0 * uHalf.y * max(uBlobFade.y, 0.01), p.y * sign(uBlob.y));
    k *= mix(1.0, back, uBlobFade.x);
  }
  return max(k, 1e-3);
}
// The glass's own shape: the body, its droplet and its blob.
float selfShape(vec2 p) {
  float s = bodyShape(p);
  if (uBlobShape.y <= 0.0) return s;
  return melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), s, blobSoft(p));
}
// A glass this one melts into (COHESION): a rounded box.
float nearBox(int i, vec2 p) {
  return roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].x);
}
// The shape: its own, melted into every glass within reach.
float shape(vec2 p) {
  float s = selfShape(p);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    s = melt(nearBox(i, p), s, max(uNearShape[i].z, 1e-3));
  }
  return s;
}
// What casts the drop shadow: the body alone once a blob has a glass of its own.
float caster(vec2 p) {
  return uBlobShape.y > 0.0 && uBlobLine.z > 0.5 ? bodyShape(p) : shape(p);
}
// The body with corners at least as round as the bend is deep (see uBand in main).
float field(vec2 p) {
  float f = bodyRect(p - vec2(uBodyX, 0.0), uFieldCorners);
  if (uBlobShape.y > 0.0) f = melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), f, blobSoft(p));
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    f = melt(roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].y), f, max(uNearShape[i].z, 1e-3));
  }
  return f;
}
// The reference darkens linear colour; on sRGB values the same factor is k^(1/2.2).
float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}
// Radial bend (the SVG card's): towards the centre, strongest at the rim, fading over the
// half size. uRadial is the full bend per axis (design units); uEdgeBand / 0.35 = bendDepth.
float radialRatio(float d) {
  return clamp(1.0 - abs(d) / (min(uHalf.x, uHalf.y) * uEdgeBand / 0.35), 0.0, 1.0);
}
// d = shape(q): the caller has it already.
vec2 radialBend(vec2 q, float d) {
  vec2 c = q - vec2(uBodyX, 0.0);
  float k = pow(radialRatio(d), uBendCurve) * smoothstep(1.5 * uCssPx, -0.5 * uCssPx, d);
  return -c / max(length(c), 1e-4) * k * uRadial;
}
// Frost after the bend: every tap is bent on its own, and taps outside the glass are left
// out (the SVG filter saw nothing beyond the card), so the rim keeps its colour.
vec3 frostedRadial(vec2 q, float dq, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    vec2 t = q + r * vec2(cos(a), sin(a));
    // One shape per tap: it masks the tap and bends it.
    float dt = shape(t);
    float w = exp(-0.5 * r * r / (sigma * sigma)) * step(dt, 0.0);
    sum += backdrop(toUv(uCenter + t + radialBend(t, dt)), lod) * w;
    total += w;
  }
  return total > 1e-4 ? sum / total : backdrop(toUv(uCenter + q + radialBend(q, dq)), lod);
}
// How much of the frost this deep in the glass is read from the picture (0 = worked out here).
// Within four of the picture's texels of the rim it is worked out in full: it changes too fast
// there for a smaller picture. The picture fades in over the inner half of that band.
float frostDeep(float d) {
  if (uFrostPass.x < 1.5) return 0.0;
  float band = 4.0 * uFrostPass.y * uDevicePx;
  return 1.0 - smoothstep(-band, -0.5 * band, d);
}
vec3 frostPicture() {
  return texture(uFrostPic, gl_FragCoord.xy * uFrostPass.zw).rgb;
}

void main() {
  // The frost's own pass draws one texel for every uFrostPass.y pixels each way, and a little
  // past the rim, so that a pixel on the rim finds its neighbours in the picture.
  bool pre = uFrostPass.x > 0.5 && uFrostPass.x < 1.5;
  vec2 fc = pre ? gl_FragCoord.xy * uFrostPass.y : gl_FragCoord.xy;
  float frostReach = pre ? 1.0 + 2.0 * uFrostPass.y * uDevicePx : 1.0;
  vec2 px = vec2(fc.x, uSize.y - fc.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);

  // Melted into other glass (COHESION), both canvases draw one body: each its own side of the line
  // where the two glasses are as near (side: how much nearer the nearest neighbour is here). What
  // the look depends on is shared across the bridge: a neighbour takes r / (1 + \u03A3 r) of it, none
  // deep in this glass, half on that line, all of it deep in its own glass. Both canvases work out
  // the same values on the line, so it does not show. Without neighbours, each is this glass's own.
  float side = -1.0;
  float share = 1.0;
  float mine = dist;
  float nearTotal = 1.0;
  float nearT[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float nearD[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float scale = 1.0;
  float bevel = uBevel;
  float refract = uRefract;
  float blurShift = uBlurShift;
  float shadowAmount = uShadow;
  float shadowSoft = uShadowSoft;
  float shadowOffset = uShadowOffset;
  float ny = local.y / uHalf.y;
  float nx = (local.x - uBodyX) / uHalf.x;
  float ly = local.y;
  vec2 lightDir = uLightDir;
  vec3 lineColor = uBorder;
  float lineAlpha = step(1e-4, uBorderWidth) * uBorderAlpha;
  float lineWidth = uBorderWidth;
  vec3 mirrorShape = vec3(uMirror.z, uReach, uSoft);
  float glowNear = 0.0;
  float lightNear = 0.0;
  float ownLight = 1.0;
  if (uNearCount > 0.0) {
    mine = selfShape(local);
    float nearest = 1e9;
    float sumScale = 1.0;
    float sumBevel = uBevel;
    float sumRefract = uRefract;
    vec3 sumShadow = vec3(uShadow, uShadowSoft, uShadowOffset);
    vec3 sumPlace = vec3(ny, nx, ly);
    vec2 sumDir = uLightDir;
    vec3 sumLine = uBorder * lineAlpha;
    float sumAlpha = lineAlpha;
    float sumWidth = uBorderWidth * lineAlpha;
    vec3 sumMirror = mirrorShape;
    float apartAll = 0.0;
    float glowJoined = 0.0;
    float lightJoined = 0.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float d = nearBox(i, local);
      nearD[i] = d;
      nearest = min(nearest, d);
      // How far this point has gone over to the neighbour: 0 to 1 across the bridge's softness.
      float t = clamp(0.5 + (mine - d) / max(uNearShape[i].z, 1e-3), 0.0, 1.0);
      nearT[i] = t;
      float r = t / max(1.0 - t, 1e-4);
      nearTotal += r;
      vec4 n = uNear[i];
      sumScale += r * uNearShade[i].w;
      sumBevel += r * uNearShape[i].w;
      sumRefract += r * uNearLook[i].x;
      sumShadow += r * uNearShade[i].xyz;
      sumPlace += r * vec3((local.y - n.y) / n.w, (local.x - n.x) / n.z, local.y - n.y);
      sumDir += r * vec2(cos(uNearLook[i].w), sin(uNearLook[i].w));
      float a = uNearLine[i].w;
      sumLine += r * a * uNearLine[i].rgb;
      sumAlpha += r * a;
      sumWidth += r * a * uNearLook[i].z;
      sumMirror += r * uNearMirror[i].xyz;
      // The light of a press on either glass: shared like the rest while they are apart, and all of
      // it everywhere once they are joined, so it runs on through the whole body.
      // ...fading as it goes deeper into this glass from the line between them, as a reflection would.
      float join = uNearPair[i].y * exp(-max(d - mine, 0.0) / max(uHalf.y * uNearFade, 0.5));
      float apart = r * (1.0 - join);
      apartAll += apart;
      vec2 gd = (local - uNearGlow[i].xy) / max(uNearGlow[i].z, 1.0);
      float glow = uNearGlow[i].w * exp(-dot(gd, gd));
      float light = uNearLight[i].w * max(1.0 - length(local - uNearLight[i].xy) / max(uNearLight[i].z, 1e-3), 0.0);
      glowNear += apart * glow;
      lightNear += apart * light;
      glowJoined += join * glow;
      lightJoined += join * light;
    }
    side = mine - nearest;
    share = clamp(0.5 - side / (4.0 * uDevicePx), 0.0, 1.0);
    // Lengths built into the look (in design units) follow the shared design unit.
    scale = sumScale / nearTotal;
    bevel = sumBevel / nearTotal;
    refract = sumRefract / nearTotal;
    blurShift = uBlurShift + log2(max(scale, 1e-3));
    shadowAmount = sumShadow.x / nearTotal;
    shadowSoft = sumShadow.y / nearTotal;
    shadowOffset = sumShadow.z / nearTotal;
    ny = sumPlace.x / nearTotal;
    nx = sumPlace.y / nearTotal;
    ly = sumPlace.z / nearTotal;
    if (dot(sumDir, sumDir) > 1e-6) lightDir = normalize(sumDir);
    lineAlpha = sumAlpha / nearTotal;
    if (sumAlpha > 1e-4) {
      lineColor = sumLine / sumAlpha;
      lineWidth = sumWidth / sumAlpha;
    }
    mirrorShape = sumMirror / nearTotal;
    glowNear = glowNear / nearTotal + glowJoined;
    lightNear = lightNear / nearTotal + lightJoined;
    ownLight = 1.0 - apartAll / nearTotal;
  }

  // Drop shadow: tight + ambient, kept near the glass, faded before the canvas edge.
  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
  // (uShadowFlush: the shadow is whole from the edge on, with no lighter band between it and the glass.)
  float outside = mix(smoothstep(-4.0 * scale, 14.0 * scale, dist), 1.0, uShadowFlush);
  float near = 1.0 - smoothstep(-6.0 * scale, shadowSoft, caster(local - vec2(0.0, shadowOffset)));
  float far = 1.0 - smoothstep(-10.0 * scale, shadowSoft * 1.5, caster(local - vec2(0.0, shadowOffset * 1.6)));
  float border = min(min(px.x, px.y), min(uSize.x - px.x, uSize.y - px.y));
  float sh = clamp((near + far) * shadowAmount * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));

  // Glow (see below): its strength here. It stays inside the glass unless a halo is asked for
  // (uGlowHalo: 1 = around the body, 2 = around the blob; and how much).
  float glowAt = 0.0;
  if (uGlow.w > 0.0) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    glowAt = uGlow.w * exp(-dot(gd, gd));
    if (uGlowHalo.x > 0.5) {
      // Past that edge it brightens the page the same way: the page's own colour at its
      // brightest, laid over just thick enough to lift the surface colour to L^(1 / (1 + halo)).
      float edgeDist = uGlowHalo.x > 1.5 ? roundRect(local - uBlob.xy, uBlob.zw, uBlobShape.x) : bodyRect(local - vec2(uBodyX, 0.0), uCorners);
      float halo = glowAt * uGlowHalo.y * exp(-max(edgeDist, 0.0) / 28.0) * smoothstep(0.0, 14.0, border);
      float pageL = max(dot(uSurface, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      float pageMax = max(max(uSurface.r, uSurface.g), uSurface.b);
      float cover = clamp((pow(pageL, 1.0 / (1.0 + halo)) / pageL - 1.0) * pageMax / max(1.0 - pageMax, 1e-3), 0.0, 1.0);
      outsideCol = vec4(uSurface / max(pageMax, 1e-3) * cover, cover + outsideCol.a * (1.0 - cover));
    }
  }

  // Outside the glass the shadow (and the halo) is the whole pixel: about half of every canvas
  // stops here, before the bevel, the bend and the light are worked out.
  float aa = max(fwidth(dist), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  // Past the line, the neighbour's own canvas draws the body: here only this glass's share of the
  // shadow the two cast together. Along the line the two canvases cross-fade over a few px: the
  // one beneath draws its glass a little past the line, and the one above fades in over it, so
  // what little the two pictures differ by (each blurs its own picture of the page) does not show
  // as a line. cover: how much of the glass this canvas draws here.
  float cover = 1.0;
  if (uNearCount > 0.0) {
    outsideCol *= share;
    float fade = 4.0 * uCssPx;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float s = mine - nearD[i];
      if (uNearPair[i].x > 0.5) cover *= step(s, fade + 2.0 * uDevicePx);
      else cover *= smoothstep(fade, -fade, s);
    }
    if (cover <= 0.0 && !pre) {
      outColor = outsideCol * (1.0 - mask);
      return;
    }
  }
  if (mask <= 0.0 && !pre) {
    outColor = outsideCol;
    return;
  }

  // The lighting belongs to the body. A melted blob takes none of it (no reflection, inner
  // shading, rim light or caustic): its face stays flat, and the light fades out where it begins.
  float lit = 1.0;
  if (uBlobShape.y > 0.0) lit = 1.0 - smoothstep(-2.0, 8.0, bodyRect(local - vec2(uBodyX, 0.0), uCorners));
  // A blob with a glass of its own: its tint, frost and bend take over where the light leaves.
  float own = (1.0 - lit) * uBlobLine.z;
  float frostCover = mix(uFrost, uBlobMat.x, own);
  float frostBlur = mix(uFrostBlur, uBlobMat.y, own);
  float bendCurve = mix(uBendCurve, uBlobMat.z, own);
  float edgeBand = mix(uEdgeBand, uBlobMat.w, own);

  // Surface normal from the bevel height field.
  float e = 1.25 * scale;
  float h = height(local, bevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), bevel) - h, height(local + vec2(0.0, e), bevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0 * scale, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, bevel * edgeBand, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  vec3 glass;
  if (uTextured > 0.5 && uBezel.x > 0.0) {
    // Bezel bend (Glisse's optics, MIT). uBezel: the bevel's width, the pull at the very edge
    // (design units), the zoom, and how far apart the colours are read along the pull.
    // The way in from the rim turns smoothly round each corner: that of a shape whose corners
    // are at least as round as the bevel is wide (the field; see uFieldRadius).
    float fd = field(local);
    vec2 way = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
    float x = clamp(-dist / uBezel.x, 0.0, 1.0);
    float pull = uBezel.y * (1.0 - sqrt((2.0 - x) * x));
    vec2 middle = uCenter + vec2(uBodyX, 0.0);
    vec2 base = middle + (local - vec2(uBodyX, 0.0)) / uBezel.z - way * pull;
    vec2 spread = way * pull * uBezel.w;
    // (Read apart by under a fifth of a device px, the colours are one reading.)
    bool split = dot(spread, spread) * uUnit * uUnit >= 0.04;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted: each colour gathers its own patch, where the weight of its readings lies.
      // (Deep in large glass it is read from the frost's own picture, as on every other bend.)
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) {
        vec3 here = split
          ? vec3(frosted(base + spread * 0.7778, frostBlur).r, frosted(base, frostBlur).g, frosted(base - spread * 0.7778, frostBlur).b)
          : frosted(base, frostBlur);
        frost = mix(here, frost, deep);
      }
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = frost;
    } else if (split) {
      // Seven readings along the bend: red weighted to the far end, blue to the near, green
      // between, each as soft as the readings are apart, so the colours run into each other.
      float wide = max(log2(max(length(spread) * uUnit / 3.0, 1.0)), 0.0);
      vec3 a = backdrop(toUv(base + spread), wide);
      vec3 b = backdrop(toUv(base + spread * 0.6667), wide);
      vec3 c = backdrop(toUv(base + spread * 0.3333), wide);
      vec3 d = backdrop(toUv(base), wide);
      vec3 f = backdrop(toUv(base - spread * 0.3333), wide);
      vec3 g = backdrop(toUv(base - spread * 0.6667), wide);
      vec3 k = backdrop(toUv(base - spread), wide);
      glass = vec3(
        (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
        (b.g * 0.3333 + c.g * 0.6667 + d.g + f.g * 0.6667 + g.g * 0.3333) / 3.0,
        (f.b * 0.3333 + g.b * 0.6667 + k.b) * 0.5);
    } else {
      glass = backdrop(toUv(base), 0.0);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5 && (uRadial.x > 0.0 || uRadial.y > 0.0)) {
    // Radial bend, then frost: the old SVG card's rim.
    float ratio = radialRatio(dist);
    float sharpLod = max(uBlurShift, 0.0);
    if (uFrostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frostedRadial(local, dist, uFrostBlur * mix(1.0, uFrostEdge, pow(ratio, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod), frost, uFrostMix) : frost;
    } else {
      glass = bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5) {
    // Refraction: magnify the middle, bend inwards at the rim, split colours slightly.
    // A lens with square corners (uBand > 0) bends deeper than its corner radius. The
    // bend then follows a shape whose corners are at least that round: on the real
    // shape its direction would break along the diagonals. Mask and light keep the real shape.
    float bendEdge = edge;
    vec2 bendDir = dir;
    if (uBand > 0.0) {
      float fd = field(local);
      bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
    }
    vec2 magnified = local / (uMag * h + 1.0);
    vec2 bend = -bendDir * refract * pow(bendEdge, bendCurve);
    float split = uDisp * 0.35 * (1.0 - own);
    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + blurShift, 0.0);
    vec2 at = uCenter + magnified;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted (inside the glass only: outside, nothing of it shows). The frost hides the
      // colour split, so one bent point is enough; uFrostMix lets the sharp bend show through.
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frosted(at + bend, frostBlur * mix(1.0, uFrostEdge, pow(bendEdge, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(at, bend, split, lod), frost, uFrostMix) : frost;
    } else {
      glass = bent(at, bend, split, lod);
    }
    // Vibrancy: what shows through, more (or less) saturated; a blob's own glass has its own.
    float vivid = mix(uSaturation, uBlobLook.w, own);
    if (vivid != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, vivid), 0.0);
  } else {
    // Tinted glass: its own colour in the middle, thinning towards the rim.
    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);
  }

  // (The frost's own pass ends here: where there is no frost, its picture is empty.)
  if (pre) {
    outColor = vec4(0.0);
    return;
  }

  // Top reflection.
  float top = ((1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase) * lit;
  vec3 topDim = dim(1.0 - vec3(1.0, 1.0, 0.72) * top);
  glass *= topDim;
  vec3 seenThrough = glass;

  // Frosted resting state: a still lens is the flat highlight colour.
  glass = mix(glass, mix(uColor, uBlobLook.rgb, own), frostCover * step(0.5, uTextured));
  // Melted into a neighbour (COHESION), the glass turns into that one's tint or colour across the
  // bridge. Clear glass beside tinted turns all the way by the line, for the tinted side cannot
  // draw what lies behind: that one keeps its own look, and the clear side meets it there.
  float mirrorShare = 1.0;
  if (uNearCount > 0.0) {
    vec3 sumLook = glass;
    float sumW = 1.0;
    float sumMirrors = 1.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      bool clearNear = uNearLook[i].y > 0.5;
      float t = clearNear == (uTextured > 0.5) ? nearT[i] : (clearNear ? 0.0 : min(1.0, 2.0 * nearT[i]));
      float w = t / max(1.0 - t, 1e-4);
      vec3 look = clearNear ? mix(seenThrough, uNearTint[i].rgb, uNearTint[i].a) : mix(uSurface, uNearTint[i].rgb, 1.0 - edge * uEdgeClear) * topDim;
      sumLook += w * look;
      sumW += w;
      sumMirrors += w * uNearMirror[i].w;
    }
    glass = sumLook / sumW;
    // What it mirrors is shared the same way: towards tinted glass, which mirrors nothing, it fades
    // out. Each canvas mirrors its own picture of the surroundings, so the mirror fades out across
    // the bridge too, to nothing on the line: the middle of one body mirrors nothing anyway.
    mirrorShare = sumMirrors / sumW;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      mirrorShare *= 1.0 - 4.0 * nearT[i] * (1.0 - nearT[i]);
    }
  }

  // Inner shading: just inside the rim, a wide band on the left, a deep ring.
  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float inner = uInner * lit;
  float innerBand = smoothstep(bevel * -0.19, bevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);
  float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * inner * 2.0);
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  float ring = exp(-hx * hx);
  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);

  // Rim light + fresnel; leans a little towards the cursor when there is one.
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, scale) * uRimWidth;
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(ly / (30.0 * scale)) * (ly / (30.0 * scale)));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, lightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float lean = uLightMix * 0.4;
  float rimDir = mix(studio, aimed, lean);
  float front = mix(right, facing, lean);
  float back = mix(left, away, lean);
  // What this point of the glass mirrors. The bevel is a curved mirror: its very edge looks far
  // out, the way the rim faces there, and the look shortens with depth, down to nothing at the
  // band's inner end (uMirror.z). So a neighbour's picture is squeezed into the rim, deepest
  // where it is nearest and thinner as the rim turns away from it: a crescent on a round glass,
  // on a pill a band that tapers round the ends. Each point gathers a soft patch of the
  // surroundings (uSoft wide) at three places along its look, so the picture has no hard edge.
  // What the glass lies on is gathered the same way on the rim's inner side, as far in as the
  // look goes out (no further than the glass's shorter half): the mirror shows what differs from
  // that, so a picture the glass lies on is not taken for a neighbour. It counts once it differs
  // from the page's surface by more than a neighbour's colour can reach in through those soft
  // patches (uUnder: from where, and where in full): on a plain page it is the surface itself.
  float into = clamp(-dist / mirrorShape.x, 0.0, 1.0);
  float look = mirrorShape.y * (1.0 - into);
  vec2 rimAt = uCenter + local - dir * dist;
  vec2 across = vec2(-dir.y, dir.x) * mirrorShape.z * 0.7;
  bool mirrors = uMirror.x + uMirror.y > 0.0 && into < 1.0;
  float inside = min(uHalf.x, uHalf.y);
  vec3 seen = vec3(0.0);
  vec3 under = mirrors ? vec3(0.0) : uSurface;
  for (int i = 0; i < 3; i++) {
    float ahead = look * (0.4 + 0.3 * float(i));
    vec2 at = rimAt + dir * ahead;
    seen += (around(at, mirrorShape.z) * 0.4 + around(at + across, mirrorShape.z) * 0.3 + around(at - across, mirrorShape.z) * 0.3) * uSeen[i];
    if (mirrors) {
      vec2 below = rimAt - dir * min(ahead, inside);
      under += (around(below, mirrorShape.z) * 0.4 + around(below + across, mirrorShape.z) * 0.3 + around(below - across, mirrorShape.z) * 0.3) * uSeen[i];
    }
  }
  vec3 lies = abs(under - uSurface);
  under = mix(uSurface, under, smoothstep(uUnder.x, uUnder.y, max(max(lies.r, lies.g), lies.b)));
  // The light is white where it lands; the far side and the bottom are lit by what bounces back
  // from the surroundings, and take their colour (white from anything dark or grey).
  float seenMax = max(max(seen.r, seen.g), seen.b);
  vec3 bounce = mix(vec3(1.0), seen / max(seenMax, 1e-3), smoothstep(0.08, 0.5, seenMax) * uBounce.y);
  vec3 rimCol = mix(vec3(1.0), bounce, down * 0.6);
  rimCol = mix(rimCol, bounce * uBounce.x, back * 0.85);
  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel * step(0.001, uRim)) * lit;

  // Reflection: the rim mirrors what differs from what the glass lies on (the page's surface, or
  // the picture under it). A neighbour of another colour shows on the rim that faces it; a darker
  // one dims it a little. What lies under the glass itself shows through it and is mirrored
  // nowhere: the tint covers the glass to its edge.
  // (uMirror: on the line, in the band inside it, that band's depth, the dimming. uSeen.w: the gain.)
  // much: how far what is seen differs from what is under; hue: that difference at full strength.
  vec3 differs = (seen - under) * uSeen.w;
  float much = max(max(abs(differs.r), abs(differs.g)), abs(differs.b));
  vec3 hue = differs / max(much, 1e-4);
  much = min(much, 1.0);
  // On the rim it is the rim light's own line, no thicker; the band begins inside that line.
  float band = pow(1.0 - into, uFall) * uMirror.y * smoothstep(0.0, rimW * 1.8, -dist);
  float mirror = min(lit * max(rimLine * uMirror.x, band), 1.0) * much * mirrorShare;
  // What it lacks of the colour under the glass is taken out of the glass; then the glass is
  // lifted towards the neighbour's colour: dark glass mirrors it on any page.
  glass *= 1.0 - max(-hue, 0.0) * mirror * uMirror.w;
  glass += max(clamp(under + hue, 0.0, 1.0) - glass, 0.0) * mirror;

  // Glow: light let in at one point, fading smoothly with distance. It brightens whatever glass
  // is near, evenly from the middle to the rim, a melted blob included (the halo is above),
  // unless the light is kept to the body (uGlowBlob: how much of it the blob takes).
  // Melted, the light of a press on a neighbour runs on into this side of the bridge.
  float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float glowHere = glowAt * mix(uGlowBlob, 1.0, lit);
  if (uNearCount > 0.0) glowHere = glowHere * ownLight + glowNear;
  glass *= pow(glassL, 1.0 / (1.0 + glowHere)) / glassL;

  // Pointer light (LIGHT): white laid over the glass, strongest where the press landed and falling
  // off evenly to nothing at its radius. (uLight: its centre, its radius, how white.)
  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
  if (uNearCount > 0.0) white = white * ownLight + lightNear;
  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));

  // Caustic: warm light gathering inside the bottom edge.
  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * uCaustic * lit;

  // Bordered body (outline buttons): a flat line just inside the edge.
  glass = mix(glass, lineColor, smoothstep(-lineWidth - aa, -lineWidth + aa, dist) * lineAlpha);
  // An outline on the very edge, over that line: what is left of the line shows just inside it.
  if (uOutlineWidth > 0.0) glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineWidth - aa, -uOutlineWidth + aa, dist) * uOutline.a);
  // The light on a bezel's rim (Glisse's, as iOS draws it): a line brightest at the very edge
  // and gone 1.22px in, slightly bowed. A light from the upper left lights the left side and the
  // top, its echo the right side and the bottom; it fades out over the corners between and is a
  // little wider on the two it faces.
  if (uBezelShine > 0.0) {
    float toLight = abs(dir.x + dir.y);
    float along = max(-dist, 0.0) / (1.22 * uCssPx * sqrt(max(1.0, toLight)));
    if (along < 1.0) glass = mix(glass, vec3(1.0), uBezelShine * pow(min(1.0, toLight), 1.5) * (1.0 - pow(along, 1.5)));
  }
  // ...and the line of a blob with its own glass, in its own shade.
  glass = mix(glass, vec3(uBlobLine.w), smoothstep(-uBlobLine.x - aa, -uBlobLine.x + aa, dist) * uBlobLine.y * own);
  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);
  // Front layer (selected labels) sits on the frosted pill and fades as the lens clears.
  vec4 fg = texture(uFront, gl_FragCoord.xy / uSize) * mask * cover * uFrost * step(0.5, uTextured);
  outColor = fg + col * (1.0 - fg.a);
}
`});function zr(t,e,n,o){let r=u=>u*t*Math.exp(-u/n)+e*Math.exp(-2*u/n);if(t*n/Math.E+e*Math.exp(-96/n)<kn)return 0;if(r(o)>=kn)return o;let i=Math.min(n,o);if(r(i)<kn)return i;let d=o;for(let u=0;u<24;u++){let l=(i+d)/2;r(l)>=kn?i=l:d=l}return d}function Pa(){if(qt!==void 0)return qt;qt=null;let t=document.createElement("canvas"),e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1}),n=document.createElement("canvas"),o=n.getContext("2d");if(!e||!o)return null;let r=(b,f)=>{let y=e.createShader(b);return y?(e.shaderSource(y,f),e.compileShader(y),y):null},i=r(e.VERTEX_SHADER,Dr),d=r(e.FRAGMENT_SHADER,Gr),u=e.createProgram();if(!i||!d||!u)return null;if(e.attachShader(u,i),e.attachShader(u,d),e.linkProgram(u),!e.getProgramParameter(u,e.LINK_STATUS)){for(let b of[i,d])e.getShaderParameter(b,e.COMPILE_STATUS)||console.warn("[liquid-glass] gather shader failed to compile",e.getShaderInfoLog(b));return null}e.useProgram(u),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let l=e.getAttribLocation(u,"aPos");e.enableVertexAttribArray(l),e.vertexAttribPointer(l,2,e.FLOAT,!1,0,0),e.uniform1i(e.getUniformLocation(u,"uPage"),0);let c={};for(let b of["uRes","uDpr","uO","uSpan","uReach","uScale","uGather","uHaze","uFront","uWidth","uRing","uLean","uWave","uSplit","uKeep","uKeepR"])c[b]=e.getUniformLocation(u,b);return t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-glass-gather",""),t.style.cssText="position:fixed;z-index:2147482999;pointer-events:none;margin:0",t.addEventListener("webglcontextlost",()=>{Gt?.end(),qt=null}),qt={canvas:t,gl:e,at:c,tex:null,tw:0,th:0,picture:n,ctx:o},qt}function Fa(t,e,n,o){if(!_r())return null;let r=Dt(),i=Pa();if(!r||!i)return null;let{canvas:d,gl:u,at:l,picture:c,ctx:b}=i,f=Math.max(120,e.span??We.span),y=f*We.reach,T=Math.max(0,Math.floor(t.x-y)),P=Math.max(0,Math.ceil(e.above??0),Math.floor(t.y-y)),L=Math.min(innerWidth,Math.ceil(t.x+y)),U=Math.min(innerHeight,Math.ceil(t.y+y)),F=L-T,S=U-P;if(F<8||S<8)return null;let M=Math.min(2,devicePixelRatio||1),R=Gt?.gather??0;Gt?.end();let p=x=>x.hasAttribute("data-glass-skip")||!!e.skip?.(x),I=!1,q=()=>{I=!1,b.setTransform(M,0,0,M,0,0),b.fillStyle=Tn(document.body),b.fillRect(0,0,F,S),Sn(b,document.body,{origin:{left:T,top:P},region:{left:T,top:P,right:L,bottom:U},skip:p,onStale:()=>{I=!0}}),u.texSubImage2D(u.TEXTURE_2D,0,0,0,u.RGBA,u.UNSIGNED_BYTE,c),u.generateMipmap(u.TEXTURE_2D)},H=()=>document.getAnimations().some(x=>{if(x.playState!=="running")return!1;let ne=x.effect?.target;if(!ne)return!1;for(let fe=ne;fe;fe=fe.parentElement)if(p(fe))return!1;let ye=ne.getBoundingClientRect();return ye.width>0&&ye.height>0&&ye.right>T&&ye.left<L&&ye.bottom>P&&ye.top<U});c.width=Math.round(F*M),c.height=Math.round(S*M),d.width=c.width,d.height=c.height,d.style.left=`${T}px`,d.style.top=`${P}px`,d.style.width=`${F}px`,d.style.height=`${S}px`,u.viewport(0,0,d.width,d.height),u.activeTexture(u.TEXTURE0),!i.tex||i.tw!==c.width||i.th!==c.height?(i.tex&&u.deleteTexture(i.tex),i.tex=u.createTexture(),u.bindTexture(u.TEXTURE_2D,i.tex),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_WRAP_S,u.CLAMP_TO_EDGE),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_WRAP_T,u.CLAMP_TO_EDGE),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_MAG_FILTER,u.LINEAR),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_MIN_FILTER,u.LINEAR_MIPMAP_LINEAR),u.texStorage2D(u.TEXTURE_2D,Math.floor(Math.log2(Math.max(c.width,c.height)))+1,u.RGBA8,c.width,c.height),i.tw=c.width,i.th=c.height):u.bindTexture(u.TEXTURE_2D,i.tex),q();let j=performance.now(),re=_(f/600,.25,1),ge=.5*y/Math.sqrt(We.tight);u.uniform2f(l.uRes,F,S),u.uniform1f(l.uDpr,M),u.uniform2f(l.uO,t.x-T,t.y-P),u.uniform1f(l.uSpan,f),u.uniform1f(l.uReach,y),u.uniform1f(l.uScale,re),u.uniform1f(l.uWidth,ge);let N=We.pull,J=We.falloff*f,ce=(e.haze??We.haze)*re;u.uniform2f(l.uLean,N,We.falloff),u.uniform4f(l.uWave,e.haze??We.haze,We.crest,We.trough,We.wake),u.uniform1f(l.uSplit,We.split);let Q=e.keep&&parseFloat(getComputedStyle(e.keep).borderTopLeftRadius)||0,O="",oe=()=>{let x=e.keep?.getBoundingClientRect(),ne=x?`${x.left},${x.top},${x.width},${x.height}`:"";!x||ne===O||(O=ne,u.uniform4f(l.uKeep,x.left+x.width/2-T,x.top+x.height/2-P,x.width/2,x.height/2),u.uniform1f(l.uKeepR,Math.min(x.width/2,x.height/2,Q)))};u.uniform4f(l.uKeep,0,0,0,0),u.uniform1f(l.uKeepR,0),oe();let xe=performance.now(),W=!1,ie=()=>{},be=()=>{W||(W=!0,ie(),removeEventListener("scroll",Be,{capture:!0}),removeEventListener("resize",be),d.remove(),Gt===D&&(Gt=null))},Be=()=>{o?.()||be()},D={end:be,gather:R};Gt=D;let ee=!0,de=()=>{if(W)return!1;let x=performance.now();o?.()||(I?q():x-j>=Br&&(j=x,H()&&q())),e.keep?.isConnected&&!o?.()&&oe();let ne=n(x-xe,R,y);if(!ne)return be(),!1;D.gather=ne.gather;let ye=ne.ring>0?y:zr(Math.abs(ne.gather)*N,Math.abs(ne.haze)*ce,J,y);if(ye<=0)return ee||(ee=!0,u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT)),!0;ee=!1,u.uniform1f(l.uGather,ne.gather),u.uniform1f(l.uHaze,ne.haze),u.uniform1f(l.uFront,ne.front),u.uniform1f(l.uRing,ne.ring),u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT);let fe=Math.max(0,Math.floor((t.x-T-ye-1)*M)),De=Math.min(d.width,Math.ceil((t.x-T+ye+1)*M)),me=Math.max(0,Math.floor((t.y-P-ye-1)*M)),He=Math.min(d.height,Math.ceil((t.y-P+ye+1)*M)),Je=De-fe<d.width||He-me<d.height;return Je&&(u.enable(u.SCISSOR_TEST),u.scissor(fe,d.height-He,Math.max(0,De-fe),Math.max(0,He-me))),u.drawArrays(u.TRIANGLES,0,3),Je&&u.disable(u.SCISSOR_TEST),!0};return addEventListener("scroll",Be,{capture:!0,passive:!0}),addEventListener("resize",be),u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT),document.body.appendChild(d),ie=r.drive(de),{end:be,canvas:d}}function _r(){return typeof window>"u"||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches?!1:!!Dt()&&!!Pa()}function Ba(t,e={}){Gt||Fa(t,e,()=>null)?.end()}function Da(t,e={}){let n=0,o=0,r=0,i=0,d=!1,u=Fa(t,e,(l,c,b)=>({gather:n,haze:o,front:r*b,ring:i}),()=>d);return u&&{lean:(l,c=l)=>{n=_(l,0,La),o=_(c)},ripple:(l,c)=>{r=_(l),i=_(c,0,La)},still:()=>{d=!0},end:u.end,canvas:u.canvas}}var We,Br,Dr,Gr,kn,qt,Gt,La,Ga=Ot(()=>{"use strict";Xn();Vn();We={span:420,reach:1.15,in:360,release:220,run:1100,ramp:140,ringIn:120,peek:.08,tight:28,pull:.16,falloff:.45,haze:16,crest:22,trough:8,wake:14,split:2},Br=120,Dr=`#version 300 es
in vec2 aPos;
out vec2 vUV;
void main() {
  vUV = aPos * 0.5 + 0.5;
  vUV.y = 1.0 - vUV.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`,Gr=`#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uPage;
uniform vec2  uRes;     // the field, CSS px
uniform float uDpr;
uniform vec2  uO;       // the point, CSS px from the field's top left
uniform float uSpan;    // the length the lean is measured by, CSS px
uniform float uReach;   // where the field ends, CSS px from the point
uniform float uScale;   // 0..1, how hard the page moves, by the span
uniform float uGather;  // 0..1, pull towards the point (a lean its caller drives: up to 2)
uniform float uHaze;    // 0..1, how much the gather softens
uniform float uFront;   // the crest, CSS px from the point
uniform float uWidth;   // crest half-width, CSS px
uniform float uRing;    // 0..1, ripple strength (fades as it travels)
uniform vec2  uLean;    // the pull at the point, and the share of the span it fades over
uniform vec4  uWave;    // the haze, the crest, the trough and the wake, CSS px
uniform float uSplit;   // how far apart the colours are read at the crest, CSS px
uniform vec4  uKeep;    // what is left as it is: its centre and its half size, CSS px (no size: nothing is)
uniform float uKeepR;   // its corner radius, CSS px

vec4 page(vec2 p, float lod) {
  return textureLod(uPage, clamp(p / uRes, vec2(0.0), vec2(1.0)), lod);
}

vec4 soft(vec2 p, float r) {
  if (r < 0.4) return page(p, 0.0);
  float lod = max(0.0, log2(r * uDpr / 5.0));
  vec4 acc = page(p, lod);
  for (int i = 1; i < 16; i++) {
    float fi = float(i);
    float a = fi * 2.39996;
    acc += page(p + vec2(cos(a), sin(a)) * sqrt(fi / 16.0) * r, lod);
  }
  return acc / 16.0;
}

void main() {
  vec2 px = vUV * uRes;
  vec2 d = px - uO;
  float dist = length(d);
  vec2 dir = dist > 0.001 ? d / dist : vec2(0.0);
  // The field ends where nothing is moved any more: past it the page itself shows.
  float within = 1.0 - smoothstep(0.6 * uReach, uReach, dist);

  // Gather: read further out near the point, so the page there is drawn in towards it. The
  // softening rings it: the point is where something is about to stand, and the blur comes in around it.
  float near = exp(-dist / (uLean.y * uSpan));
  vec2 move = d * uGather * uLean.x * near;
  float blur = uHaze * uWave.x * uScale * near * near * smoothstep(48.0, 48.0 + 0.22 * uSpan, dist);

  // The crest pushes the page on as it passes and a weaker trough behind it pulls back, so the
  // surface ripples and springs flat. It runs out of the point, every way alike.
  float u = (dist - uFront) / uWidth;
  float crest = exp(-u * u);
  float trough = exp(-pow(abs((u + 2.6) / 1.4), 2.0));
  move -= dir * (crest * uWave.y - trough * uWave.z) * uRing * uScale;
  // Heaviest just behind the crest, easing out ahead of it and over a longer run behind.
  blur += uWave.w * uScale * uRing * exp(-pow(abs((u * 0.5 + 0.2) / 0.9), 2.0));

  move *= within;
  blur *= within;

  // The picture shows only where it differs from the page under it.
  float shown = smoothstep(0.2, 1.2, length(move) + blur);
  // What was pressed is left as it is, live: the page leans in around it.
  if (uKeep.z > 0.0) {
    vec2 q = abs(px - uKeep.xy) - uKeep.zw + uKeepR;
    shown *= smoothstep(-0.5, 0.5, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uKeepR);
  }
  // Where it does not show, the picture is not read at all. (Only this: the lines above stay as
  // they are written. Keeping the ripple's own lines for when a ripple runs would spare three
  // exponentials a pixel, and the compiler then rounds one value in two million another way.)
  if (shown <= 0.0) {
    outColor = vec4(0.0);
    return;
  }

  vec2 sp = px + move;
  vec4 col = soft(sp, blur);

  // A hairline of colour either side of the crest, as soft as the page around it.
  float split = crest * uRing * uSplit * uScale * within;
  if (split > 0.3) {
    float lod = max(0.0, log2(blur * uDpr / 5.0));
    col.r = page(sp + dir * split, lod).r;
    col.b = page(sp - dir * split, lod).b;
  }

  outColor = vec4(col.rgb * shown, shown);
}`,kn=.19;Gt=null;La=2});function Na(t){let e={type:t,anticipation:.5,travel:2.28,launchGap:0,linger:-.35,rimFade:3.03,returnSpeed:1.45,pull:24,inhale:56,gatherGlow:.33,gatherDots:1,amplitude:34,lensWidth:150,aberration:.78,swell:22,blur:18,blurAhead:90,blurBehind:240,lead:130,tail:300,strength:.92,rimWidth:14,rimUnevenness:1,rimStrength:.82,rimSoftness:343,cornerRadius:62,rimPulse:.6,hairlineWidth:1.5,hairlineOpacity:.9,hairlineWhite:.95,hairlineLinger:.47,hairlineFade:3,orientation:.5,particleCount:64,particleSize:1.8,particleReach:150,particleFlight:30,particleGap:24,particleLife:2.19,particleSpread:1,palette:za.colorful};return t!=="center"?e:{...e,anticipation:.25,travel:3.43,rimFade:2.51,hairlineLinger:.96,strength:.6,rimStrength:.6,aberration:0,gatherGlow:0,gatherDots:0,particleCount:89,particleLife:3.93,particleSpread:.64,palette:za.green,cornerRadius:48,pull:14.4,inhale:33.6,amplitude:20.4,lensWidth:90,swell:13.2,blur:10.8,blurAhead:54,blurBehind:144,lead:78,tail:180,rimSoftness:205.8,particleReach:90,particleFlight:18,particleGap:11}}function Kn(t){return t.anticipation+Math.max(t.travel*.6,t.linger+t.rimFade,t.linger+t.hairlineLinger+t.hairlineFade,t.particleLife)}function jn(t,e,n,o){let r=(i,d,u)=>{let l=1-i;return 3*l*l*i*d+3*l*i*i*u+i*i*i};return i=>{if(i<=0)return 0;if(i>=1)return 1;let d=0,u=1;for(let l=0;l<24;l++){let c=(d+u)/2;r(c,t,n)<i?d=c:u=c}return r((d+u)/2,e,o)}}function Ur(t){let e=t.easeX1??.22,n=t.easeY1??1,o=t.easeX2??.36,r=t.easeY2??1;return e===.22&&n===1&&o===.36&&r===1?Ia:((e!==sn[0]||n!==sn[1]||o!==sn[2]||r!==sn[3])&&(sn=[e,n,o,r],_a=jn(Math.min(Math.max(e,0),1),n,Math.min(Math.max(o,0),1),r)),_a)}function Zn(){return{ox:0,oy:0,tilt:0,spine:0,radius:0,moved:0,squash:1,time:0,energy:0,swell:0,width:0,height:0,gravity:0,glow:0,clearRadius:0,hairClearRadius:0,rim:0,sparkle:0,flying:0,launched:!1,hasCleared:!1,ring:!1,sideways:!1,hold:0}}function Oa(t,e,n,o,r,i,d){let u=Kn(r),l=Math.min(Math.max(t,0),1)*u,c=l-r.anticipation,b=Ke(0,Math.max(r.anticipation,.001),l),f=Math.min(Math.max(c/r.travel,0),1),y=Ur(r)(f),T=r.type==="center",P=r.type==="horizontal",L=T?1:Nr,U=e.x+e.w/2,F=e.y+e.h/2,S=Math.min(e.w,e.h)/2,M=P?e.h:e.w,R=T?0:Math.max(0,M/2-S),p=P?Math.PI/2:0,I=Math.cos(p),q=Math.sin(p),H=0;if(!T&&i){let de=P?i.y-F:i.x-U;H=Math.min(Math.max(de/Math.max(M/2,1),-1),1)}let j=H*M/2*r.orientation,re=H*r.orientation*Hr,ge=p+re,N=Ke(0,.45,y),J=Math.cos(ge),ce=Math.sin(ge),Q=0;for(let de=0;de<4;de++){let x=(de&1?n:0)-U-j*I,ne=(de&2?o:0)-F-j*q;Q=Math.max(Q,Math.hypot((J*x+ce*ne)*L,-ce*x+J*ne))}let O=Q+(r.swell+$t)*L,oe=1-Ke(Xr,qr,f),xe=S+Math.max(r.launchGap,0),W=c<0?xe+r.inhale*(1-b):xe+(O+Wr-xe)*y,ie=Math.min(Or*Math.max(r.gatherGlow,0),1),be=S-r.rimSoftness,Be=Q+(r.rimSoftness+r.swell)*L,D=d??Zn(),ee=Ke(0,.1,y);return D.ox=U+j*ee*I,D.oy=F+j*ee*q,D.tilt=p+re*ee,D.spine=R*(1-N),D.radius=W,D.moved=y,D.squash=1+(L-1)*Ke(0,.5,y),D.time=l,D.energy=Ke(0,.05,f)*oe,D.swell=r.swell*Ke(0,.3,y),D.width=n,D.height=o,D.gravity=r.pull*b*(1-Ke(0,Ir,c)),D.glow=c<0?ie*b:(ie+(1-ie)*Ke(0,.07,f))*oe,D.clearRadius=be+(Be-be)*Ua((c-r.linger)/Math.max(r.rimFade,.01)),D.hairClearRadius=be+(Be-be)*Ua((c-r.linger-r.hairlineLinger)/Math.max(r.hairlineFade,.01)),D.rim=r.rimStrength*Ke(0,.1,f)*(1-Ke(.9,1,l/u)),D.sparkle=Ke(0,Math.max(r.anticipation,.001)*.35,l),D.flying=Math.max(c,0),D.launched=c>0,D.hasCleared=W>O,D.ring=T,D.sideways=P,D.hold=T?S:0,D}function Wa(t,e,n,o,r){let i=Math.max(e/2-o,0),d=Math.max(n/2-o,0),u=4*(i+d+.5*Math.PI*o),l=$r;for(let c=0;c<zt;c++){let b=Yn(c,12.9898,1.3),f=Yn(c,78.233,4.1),y=Yn(c,39.425,2.7),T=u*(c+.35*b)/zt+t*(-22+44*f)*(1+2*r),P=u/zt*(.2+.25*y),L=(.25+.3*r)*Math.sin(t*(1.1+1.2*b)*(1+r)+c*2.4);l[c*3]=T,l[c*3+1]=P,l[c*3+2]=(.2+2.6*f)*(1+L)}return l}function Ha(t){let e=[];for(let n=0;n<Math.round(t.particleCount);n++){let o=n+1,r=d=>o*d%1,i=r(.5497004779);e.push({index:o,column:(r(.7548776662)*2-1)*.92,heading:r(.7548776662)*2*Math.PI,pace:.35+.72*Math.sqrt(r(.8191725134)),drift:15+50*r(.6710436067),sway:3+11*r(.4142135624),swayRate:2.5+3.5*r(.7320508076),twinkleRate:8+12*r(.2360679775),phase:r(.6180339887)*2*Math.PI,life:t.particleLife*(.4+.6*r(.6457513111)),size:t.particleSize*(.55+.45*i*i),brightness:.3+.7*r(.6055512755),hop:.16+.14*r(.1231056256),hopOffset:r(.472135955)})}return e}function Xa(t,e,n,o,r={x:0,y:0,a:0}){let i=.5+.5*Math.sin(e.time*t.twinkleRate+t.phase),d=t.brightness*(.7+.3*i),u=Math.min(Math.max(o.particleSpread,0),1),l=n.x+n.w/2,c=n.y+n.h/2;if(!e.launched){let M=e.time/t.hop+t.hopOffset,R=Math.floor(M),p=M-R,I=Ke(0,.25,p)*(1-Ke(.55,1,p)),q=1-Ke(o.anticipation*.75,o.anticipation,e.time),H=e.sparkle*I*q*d*o.gatherDots;if(e.ring){let D=An(t.index,R,1)*2*Math.PI,ee=Math.min(n.w,n.h)/2+o.particleGap+o.particleFlight,x=ee+Math.max(o.particleReach-ee,0)*An(t.index,R,2)-o.particleFlight*p*p;return r.x=l+Math.cos(D)*x,r.y=c+Math.sin(D)*x,r.a=H,r}let j=(e.sideways?n.h:n.w)/2,re=(e.sideways?n.w:n.h)/2,ge=(An(t.index,R,1)*2-1)*(j+24),N=o.particleGap+o.particleFlight,J=N+Math.max(o.particleReach-N,0)*An(t.index,R,2),ce=Math.min(n.w,n.h)/2,Q=re+J,O=Math.min(Math.max(ge,-j+ce),j-ce),oe=e.sideways?l+Q:l+ge,xe=e.sideways?c+ge:c-Q,W=(e.sideways?l+re:l+O)-oe,ie=(e.sideways?c+O:c-re)-xe,be=Math.max(Math.hypot(W,ie),1),Be=o.particleFlight*p*p;return r.x=oe+W/be*Be,r.y=xe+ie/be*Be,r.a=H,r}let f=(1-Ke(t.life*.55,t.life,e.flying))*d,y=t.sway*Math.sin(t.swayRate*e.flying+t.phase)*Math.min(e.flying/.25,1);if(e.ring){let M=Math.min(n.w,n.h)/2,R=M+((e.radius-M)*t.pace+t.drift*e.flying)*u,p=Math.cos(t.heading),I=Math.sin(t.heading);return r.x=e.ox+p*R-I*y,r.y=e.oy+I*R+p*y,r.a=f,r}let T=Math.min(n.w,n.h)/2,P=1+Vr*e.moved*t.pace*u,L=t.column*(e.sideways?n.h:n.w)/2*P+y,U=(T+(e.radius-T)*t.pace*u)*(1-Yr*t.column*t.column)+t.drift*e.flying*u,F=Math.cos(e.tilt),S=Math.sin(e.tilt);return r.x=e.ox+F*L+S*U,r.y=e.oy+S*L-F*U,r.a=f,r}function Cn(t){let e=l=>{let c=l/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)},[n,o,r]=[e(t[0]),e(t[1]),e(t[2])],i=Math.cbrt(.4122214708*n+.5363325363*o+.0514459929*r),d=Math.cbrt(.2119034982*n+.6806995451*o+.1073969566*r),u=Math.cbrt(.0883024619*n+.2817188376*o+.6299787005*r);return[.2104542553*i+.793617785*d-.0040720468*u,1.9779984951*i-2.428592205*d+.4505937099*u,.0259040371*i+.7827717662*d-.808675766*u]}var za,Ia,sn,_a,Ua,Ke,$t,Nr,Ir,Or,Wr,Hr,Xr,qr,zt,$r,Yn,Vr,Yr,An,Jn=Ot(()=>{"use strict";za={colorful:{colors:[[255,201,21],[126,196,255],[180,40,230],[235,100,160],[255,176,122],[154,160,255],[127,217,238]],ahead:[255,122,182],behind:[90,190,255]},green:{colors:[[53,186,0],[140,235,90],[0,196,110],[190,250,130],[40,160,60],[110,225,160],[90,210,40]],ahead:[196,255,120],behind:[0,150,70]},ocean:{colors:[[40,120,255],[90,200,255],[20,80,200],[120,230,240],[60,150,255],[150,180,255],[0,180,220]],ahead:[150,230,255],behind:[30,70,220]},sunset:{colors:[[255,140,60],[255,90,120],[255,200,80],[240,70,90],[255,170,120],[220,90,200],[255,120,80]],ahead:[255,220,120],behind:[200,60,160]},mono:{colors:[[240,240,245],[200,205,215],[255,255,255],[170,175,190],[225,228,235],[190,195,205],[245,245,250]],ahead:[255,255,255],behind:[160,165,180]}};Ia=jn(.22,1,.36,1),sn=[.22,1,.36,1],_a=Ia;Ua=jn(.42,0,.58,1),Ke=(t,e,n)=>{let o=Math.min(Math.max((n-t)/(e-t),0),1);return o*o*(3-2*o)};$t=60,Nr=1.4,Ir=.22,Or=.5,Wr=100,Hr=.45,Xr=.2,qr=.55;zt=7,$r=new Float32Array(zt*3),Yn=(t,e,n)=>{let o=Math.sin(t*e+n)*43758.5453;return o-Math.floor(o)};Vr=.22,Yr=.3,An=(t,e,n)=>{let o=Math.sin(t*12.9898+e*78.233+n*37.719)*43758.5453;return o-Math.floor(o)}});function qa(t,e,n){let o=t.createShader(e);if(t.shaderSource(o,n),t.compileShader(o),!t.getShaderParameter(o,t.COMPILE_STATUS))throw new Error(`${e===t.VERTEX_SHADER?"vertex":"fragment"} shader: ${t.isContextLost()?"context lost":t.getShaderInfoLog(o)}`);return o}function Ln(t,e,n){let o=t.createProgram();if(t.attachShader(o,qa(t,t.VERTEX_SHADER,e)),t.attachShader(o,qa(t,t.FRAGMENT_SHADER,n)),t.bindAttribLocation(o,0,"aPos"),t.bindAttribLocation(o,0,"aDot"),t.linkProgram(o),!t.getProgramParameter(o,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(o)||"link");let r=new Map;return{p:o,loc:d=>(r.has(d)||r.set(d,t.getUniformLocation(o,d)),r.get(d))}}function $a(t){let e=t;return{w:e.naturalWidth||e.videoWidth||e.displayWidth||e.width||1,h:e.naturalHeight||e.videoHeight||e.displayHeight||e.height||1}}var Qn,Kr,jr,Zr,Jr,Qr,eo,_t,Pn,Va=Ot(()=>{"use strict";Jn();Qn=`#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`,Kr=`#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uSigma;
out vec4 outColor;
void main() {
  float r = ceil(uSigma * 3.0);
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (float i = -48.0; i <= 48.0; i += 1.0) {
    if (abs(i) > r) continue;
    float w = exp(-0.5 * i * i / (uSigma * uSigma));
    acc += texture(uTex, vUv + uStep * i) * w;
    wsum += w;
  }
  outColor = acc / wsum;
}`,jr=`#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uLod;
out vec4 outColor;
void main() { outColor = textureLod(uTex, vUv, uLod); }`,Zr=`#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPx;
uniform float uF[19];
uniform sampler2D uC0;
uniform sampler2D uC1;
uniform sampler2D uC2;
uniform sampler2D uR0;
uniform sampler2D uR1;
uniform sampler2D uR2;
uniform int uContent;
uniform int uRevealed;
uniform int uLens;
uniform int uLive;
uniform int uSame;
uniform int uRound;
uniform float uFloor;
uniform float uRelease;
uniform float uAmplitude;
uniform float uLensWidth;
uniform float uAberration;
uniform float uBlur;
uniform float uBlurAhead;
uniform float uBlurBehind;
uniform float uNear;
uniform vec3 uPal[9];
uniform int uPalCount;
uniform vec3 uAhead;
uniform vec3 uBehind;
uniform float uLead;
uniform float uTail;
uniform float uStrength;
uniform float uRimWidth;
uniform float uRimSoftness;
uniform float uCorner;
uniform float uUneven;
uniform float uPulse;
uniform float uHairW;
uniform float uHairO;
uniform float uHairWhite;
uniform vec3 uLumps[${zt}];
out vec4 outColor;

const float coverZone = ${$t.toFixed(1)};
const float PI = 3.14159265;

struct Field { float d; vec2 n; vec2 q; vec2 raw; float g; };

float heldAt(vec2 p) {
  if (uF[16] <= 0.0) return 1.0;
  return smoothstep(uF[16] * 0.9, uF[16] * 1.8, length(p - vec2(uF[0], uF[1])));
}

Field fieldAt(vec2 p) {
  vec2 raw = p - vec2(uF[0], uF[1]);
  float cs = cos(uF[14]), sn = sin(uF[14]);
  vec2 q = vec2(cs * raw.x + sn * raw.y, -sn * raw.x + cs * raw.y);
  float spine = uF[2], radius = uF[3], squash = uF[4], time = uF[5], swell = uF[7];
  float mx = q.x * squash;
  vec2 v = vec2(max(abs(mx) - spine, 0.0), q.y);
  float l = max(length(v), 1e-3);
  vec2 grad = vec2(v.x * sign(q.x) * squash, v.y) / l;
  float g = max(length(grad), 1e-3);
  float bend;
  if (uF[15] > 0.5) {
    float a = atan(q.y, q.x);
    bend = 0.62 * sin(2.0 * a + time * 1.1) + 0.38 * sin(3.0 * a - time * 1.5 + 1.7);
  } else {
    float s = mx * 0.0058;
    bend = 0.62 * sin(s + time * 1.1) + 0.38 * sin(s * 2.1 - time * 1.5 + 1.7);
  }
  vec2 n = grad / g;
  Field o;
  o.d = (l - radius) / g + swell * bend;
  o.n = vec2(cs * n.x - sn * n.y, sn * n.x + cs * n.y);
  o.q = q;
  o.raw = raw;
  o.g = g;
  return o;
}

/* The progressive blur, as the stacked blurred copies: near over sharp, far
   over that, each taking over where the last ends.

   Every read names its level. These calls sit inside branches that differ
   from one pixel to the next, where the derivatives a plain texture() picks
   its mip level from are undefined: along each branch's boundary it would
   read a far smaller level, and draw the boundary as a thin dotted line. */
vec3 side(sampler2D a, sampler2D b, sampler2D c, vec2 s, float tn, float tf) {
  vec2 uv = clamp(s, vec2(0.5), uSize - 0.5) / uSize;
  vec3 col = textureLod(a, uv, 0.0).rgb;
  if (tn > 0.0) col = mix(col, textureLod(b, uv, 0.0).rgb, tn);
  if (tf > 0.0) col = mix(col, textureLod(c, uv, 0.0).rgb, tf);
  return col;
}

const vec3 spectrum[5] = vec3[5](
  vec3(0.571, 0.0, 0.0), vec3(0.343, 0.206, 0.0), vec3(0.086, 0.588, 0.086), vec3(0.0, 0.206, 0.343), vec3(0.0, 0.0, 0.571)
);

vec3 lensed(int which, vec2 s, vec2 split, float tn, float tf) {
  if (dot(split, split) < 0.0625) {
    return which == 0 ? side(uC0, uC1, uC2, s, tn, tf) : side(uR0, uR1, uR2, s, tn, tf);
  }
  vec3 o = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float along = float(i) / 4.0 * 2.0 - 1.0;
    vec3 c = which == 0 ? side(uC0, uC1, uC2, s + split * along, tn, tf) : side(uR0, uR1, uR2, s + split * along, tn, tf);
    o += c * spectrum[i];
  }
  return o;
}

float continuousRectSDF(vec2 p, vec2 halfSize, float radius) {
  float a = min(radius * 1.528665, min(halfSize.x, halfSize.y));
  vec2 q = abs(p) - (halfSize - a);
  if (q.x <= 0.0 || q.y <= 0.0) return max(abs(p.x) - halfSize.x, abs(p.y) - halfSize.y);
  const float n = 3.26;
  vec2 u = q / a;
  float norm = pow(pow(u.x, n) + pow(u.y, n), 1.0 / n);
  vec2 gg = pow(u / max(norm, 1e-4), vec2(n - 1.0));
  return (norm - 1.0) * a / max(length(gg), 1e-3);
}

/* The area's edge: the continuous corners of an iOS screen, or the circular
   ones CSS draws. */
float edgeSDF(vec2 p, vec2 halfSize, float radius) {
  if (uRound == 0) return continuousRectSDF(p, halfSize, radius);
  float r = min(radius, min(halfSize.x, halfSize.y));
  vec2 q = abs(p) - (halfSize - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 perimeterAt(vec2 p, vec2 halfSize, float r) {
  float ex = max(halfSize.x - r, 0.0);
  float ey = max(halfSize.y - r, 0.0);
  float arc = 0.5 * PI * r;
  float P = 4.0 * (ex + ey + arc);
  float ax = abs(p.x), ay = abs(p.y);
  if (ax > ex && ay > ey) {
    vec2 v = p - vec2(sign(p.x) * ex, sign(p.y) * ey);
    float a, base;
    if (p.x >= 0.0 && p.y < 0.0) { a = atan(v.x, -v.y); base = ex; }
    else if (p.x >= 0.0) { a = atan(v.y, v.x); base = ex + arc + 2.0 * ey; }
    else if (p.y >= 0.0) { a = atan(-v.x, v.y); base = 3.0 * ex + 2.0 * arc + 2.0 * ey; }
    else { a = atan(-v.y, -v.x); base = 3.0 * ex + 3.0 * arc + 4.0 * ey; }
    return vec2(base + r * clamp(a, 0.0, 0.5 * PI), P);
  }
  bool sideHit = ax > ex ? true : (ay > ey ? false : (halfSize.x - ax) < (halfSize.y - ay));
  if (sideHit) return vec2(p.x >= 0.0 ? ex + arc + (p.y + ey) : 3.0 * ex + 3.0 * arc + 2.0 * ey + (ey - p.y), P);
  return vec2(p.y < 0.0 ? (p.x >= 0.0 ? p.x : P + p.x) : ex + 2.0 * arc + 2.0 * ey + (ex - p.x), P);
}

float rimThickness(float s, float P) {
  float t = 0.08;
  for (int i = 0; i < ${zt}; i++) {
    float ds = s - uLumps[i].x;
    ds -= P * floor(ds / P + 0.5);
    float k = ds / uLumps[i].y;
    t += uLumps[i].z * exp(-k * k);
  }
  return t / 1.0498;
}

float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }

vec3 paletteAt(float u) {
  float x = fract(u) * float(uPalCount);
  int i = min(int(x), uPalCount - 1);
  int j = i + 1 == uPalCount ? 0 : i + 1;
  float m = fract(x);
  m = m * m * (3.0 - 2.0 * m);
  return mix(uPal[i], uPal[j], m);
}

vec3 oklabToSRGB(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  vec3 lin = clamp(vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ), 0.0, 1.0);
  return mix(12.92 * lin, 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), lin));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y) * (uSize.x / uPx.x);

  if (uLive == 0) {
    outColor = vec4(uRevealed == 1 ? textureLod(uR0, p / uSize, 0.0).rgb : textureLod(uC0, p / uSize, 0.0).rgb, 1.0);
    return;
  }

  Field w = fieldAt(p);
  float energy = uF[6], gravity = uF[10];
  float held = heldAt(p);

  // \u2500\u2500\u2500 The two screens, through the swell (waveLens) \u2500\u2500\u2500
  vec2 s = p;
  vec2 split = vec2(0.0);
  if (uLens == 1) {
    float u = w.d / (uLensWidth * (w.d > 0.0 ? 0.85 : 1.5));
    float lift = exp(-u * u);
    float r = max(length(w.raw), 1.0);
    vec2 swollen = w.n * energy * uAmplitude * lift * held;
    vec2 inward = w.raw / r;
    s = p - swollen + inward * gravity * exp(-r / 900.0) * held;
    split = (swollen - inward * gravity * exp(-r / 240.0) * held) * uAberration;
  }
  // The progressive blur, read where the pixel is (waveBlurMask).
  float bu = w.d / (w.d > 0.0 ? uBlurAhead : uBlurBehind);
  float radius = energy * uBlur * exp(-bu * bu) * held;
  float tn = clamp(radius / max(uNear, 1e-3), 0.0, 1.0);
  tn = tn * tn * (3.0 - 2.0 * tn);
  float tf = clamp((radius - uNear) / max(uBlur - uNear, 1e-3), 0.0, 1.0);
  tf = tf * tf * (3.0 - 2.0 * tf);

  float cover = 1.0;
  if (uContent == 1 && uF[17] > 0.5) cover = smoothstep(-coverZone, coverZone, w.d);
  if (uContent == 0) cover = 0.0;

  // How much of this pixel the canvas owns. All of it when opaque; over a
  // page, only what the wave changes: where the lens moves, splits or blurs
  // the screen, and where the revealed screen has taken over from the
  // content the page is still showing. Each reaches 1 well before its
  // effect can be seen, so the hand-over to the page has no seam.
  float own = uFloor;
  if (own < 1.0) {
    float moved = max(smoothstep(0.03, 0.4, length(s - p)), smoothstep(0.03, 0.4, length(split)));
    own = max(own, max(moved, smoothstep(0.0, 0.6, radius)));
    // (Ours, for a whole page: behind the front the page itself is the revealed screen already, so
    // the canvas lets go of it uRelease points behind the front. 0: it keeps all of it, as the package does.)
    float kept = uRelease > 0.0 ? smoothstep(-uRelease - 40.0, -uRelease, w.d) : 1.0;
    if (uSame == 0 && uContent == 1) own = max(own, (1.0 - smoothstep(0.9, 1.0, cover)) * kept);
  }

  vec3 col = vec3(0.0);
  if (own > 0.0) {
    if (uSame == 1) {
      col = lensed(0, s, split, tn, tf);
    } else {
      bool showRevealed = uRevealed == 1 && w.d <= coverZone + 6.0 && cover < 1.0;
      if (showRevealed) col = lensed(1, s, split, tn, tf);
      if (cover > 0.0) col = mix(col, lensed(0, s, split, tn, tf), cover);
    }
  }

  // \u2500\u2500\u2500 The colour (waveBand) \u2500\u2500\u2500
  float d = w.d, time = uF[5], glow = uF[11], rim = uF[13];
  vec2 c = p - uSize * 0.5;
  float inset = max(-edgeSDF(c, uSize * 0.5, uCorner), 0.0);
  bool nearEdge = rim > 0.0 && inset < max(uRimWidth * 2.2 * (1.0 + 1.9 * uUneven), uHairW * 0.5 + 0.75);
  if (glow <= 0.0 && !nearEdge) {
    outColor = vec4((col + dither(gl_FragCoord.xy) / 255.0) * own, own);
    return;
  }
  bool ring = uF[15] > 0.5;
  float turn = atan(w.q.y, w.q.x);
  float along = w.q.x * 0.0068;
  float lobes = ring
    ? 0.5 + 0.5 * sin(2.0 * turn + time * 1.4) * cos(turn - time * 0.7 + 1.2)
    : 0.5 + 0.5 * sin(along * 1.3 + time * 1.4) * cos(along * 0.6 - time * 0.7 + 1.2);
  float bandA = 0.0;
  if (glow > 0.0 && d < uLead) {
    if (d >= 0.0) {
      float k = 1.0 - d / uLead;
      bandA = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
    } else {
      bandA = pow(1.0 - clamp(-d / (uTail * mix(0.6, 1.3, lobes)), 0.0, 1.0), 2.3);
    }
    bandA *= glow * uStrength * mix(0.6, 1.0, exp(-inset / 140.0)) * held;
  }
  float aroundA = atan(c.y / uSize.y, c.x / uSize.x);
  float rimA = 0.0;
  float hairA = 0.0;
  float shimmer = 0.5;
  if (nearEdge) {
    vec2 edge = perimeterAt(c, uSize * 0.5, uCorner);
    float thickness = 1.0;
    if (uUneven > 0.0) thickness = max(1.0 + (rimThickness(edge.x, edge.y) - 1.0) * uUneven, 0.04);
    float hk = inset / (uRimWidth * thickness);
    float hug = exp(-hk * hk);
    float reached = 1.0 - smoothstep(-uLead * 0.7, uLead * 0.5, d);
    float kept = smoothstep(-uRimSoftness, uRimSoftness, d + (uF[3] - uF[12]) / w.g);
    shimmer = 0.5 + 0.5 * sin(time * 3.4 - edge.x / edge.y * 4.0 * PI);
    rimA = hug * reached * kept * rim * mix(1.0, 0.7 + 0.3 * shimmer, uPulse);
    if (uHairW > 0.0) {
      float line = 1.0 - smoothstep(uHairW * 0.5, uHairW * 0.5 + 0.75, inset);
      float hairKept = smoothstep(-uRimSoftness, uRimSoftness, d + (uF[3] - uF[18]) / w.g);
      hairA = line * reached * hairKept * rim * uHairO
        * mix(0.5, 1.0, smoothstep(0.1, 1.5, thickness))
        * mix(1.0, 0.55 + 0.45 * shimmer, uPulse);
    }
  }
  float a = 1.0 - (1.0 - bandA) * (1.0 - rimA);
  float total = 1.0 - (1.0 - a) * (1.0 - hairA);
  if (total <= 0.0005) {
    outColor = vec4((col + dither(gl_FragCoord.xy) / 255.0) * own, own);
    return;
  }
  float flow = 0.62 + (ring ? turn / (2.0 * PI) : along * 0.2) + time * 0.13 + d * 0.0015 + (ring ? 0.0 : 0.05 * sin(w.q.y * 0.009 + time));
  vec3 lab = paletteAt(flow);
  lab = mix(lab, uAhead, 0.5 * exp(-pow((d - 30.0) / 50.0, 2.0)));
  lab = mix(lab, uBehind, 0.5 * exp(-pow((d + 84.0) / 72.0, 2.0)));
  lab.yz *= 1.22;
  lab = mix(lab, vec3(0.99, 0.0, 0.0), 0.7 * exp(-pow((d + 8.0) / 26.0, 2.0)));
  vec3 rimLab = paletteAt(aroundA / (2.0 * PI) + time * (0.12 + 0.25 * uPulse) + inset * 0.0012);
  rimLab.yz *= 1.1;
  lab = mix(lab, rimLab, rimA / (rimA + bandA + 1e-4));
  vec3 rgb = oklabToSRGB(lab);
  if (hairA > 0.0) {
    vec3 hair = mix(oklabToSRGB(rimLab), vec3(1.0), uHairWhite * (0.5 + 0.5 * shimmer));
    rgb = (rgb * a * (1.0 - hairA) + hair * hairA) / total;
  }
  float noise = dither(gl_FragCoord.xy) * 2.0 / 255.0;
  // The colour over the screens, as the band view over the transition \u2014
  // premultiplied, so it lies as well over the page where the canvas is clear.
  float over = clamp(total + noise, 0.0, 1.0);
  outColor = vec4(col * own * (1.0 - over) + clamp(rgb + noise, 0.0, 1.0) * over, 1.0 - (1.0 - own) * (1.0 - over));
}`,Jr=`#version 300 es
in vec3 aDot;
uniform vec2 uSize;
uniform float uPoint;
out float vA;
void main() {
  vec2 clip = vec2(aDot.x / uSize.x * 2.0 - 1.0, 1.0 - aDot.y / uSize.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = uPoint;
  vA = aDot.z;
}`,Qr=`#version 300 es
precision highp float;
in float vA;
uniform float uScale;
uniform float uPoint;
out vec4 outColor;
void main() {
  float a = fract(vA);
  float size = floor(vA) / 10.0;
  float r = length(gl_PointCoord - 0.5) * uPoint;
  float edge = size * uScale * 0.5;
  float cov = clamp(edge - r + 0.5, 0.0, 1.0);
  outColor = vec4(vec3(1.0) * a * cov, a * cov);
}`;eo=["uC0","uC1","uC2","uR0","uR1","uR2"],_t=7;Pn=class{constructor(e,n={}){ke(this,"canvas",e);ke(this,"gl");ke(this,"quad");ke(this,"dots");ke(this,"main");ke(this,"blur");ke(this,"copy");ke(this,"dot");ke(this,"screens",{content:null,revealed:null});ke(this,"blank",null);ke(this,"sizePt",{w:1,h:1});ke(this,"farBlur",-1);ke(this,"field",new Float32Array(19));ke(this,"dotsSize",0);ke(this,"pal",new Float32Array(27));ke(this,"palKey",null);ke(this,"ahead",new Float32Array(3));ke(this,"behind",new Float32Array(3));ke(this,"alpha");ke(this,"ok");ke(this,"scratches",new Map);this.alpha=!!n.alpha;let o=e.getContext("webgl2",{antialias:!1,premultipliedAlpha:!0,alpha:this.alpha,depth:!1,stencil:!1,preserveDrawingBuffer:!1});if(this.ok=!!o,this.gl=o,!o){this.quad=this.dots=null,this.main=this.blur=this.copy=this.dot=null;return}this.main=Ln(o,Qn,Zr),this.blur=Ln(o,Qn,Kr),this.copy=Ln(o,Qn,jr),this.dot=Ln(o,Jr,Qr),this.quad=o.createBuffer(),o.bindBuffer(o.ARRAY_BUFFER,this.quad),o.bufferData(o.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),o.STATIC_DRAW),this.dots=o.createBuffer()}get lost(){return!this.ok||this.gl.isContextLost()}get maxTextureSize(){return this.ok?this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE):0}has(e){return!!this.screens[e]}texture(e,n,o,r=!1){let i=this.gl,d=i.createTexture();return i.bindTexture(i.TEXTURE_2D,d),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),o?i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,o):i.texImage2D(i.TEXTURE_2D,0,i.RGBA,e,n,0,i.RGBA,i.UNSIGNED_BYTE,null),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,r?i.LINEAR_MIPMAP_LINEAR:i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE),r&&i.generateMipmap(i.TEXTURE_2D),d}target(e,n){let o=this.gl,r=this.texture(e,n),i=o.createFramebuffer();return o.bindFramebuffer(o.FRAMEBUFFER,i),o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,r,0),{tex:r,fb:i,w:e,h:n}}drop(e){e&&(this.gl.deleteTexture(e.tex),this.gl.deleteFramebuffer(e.fb))}quadDraw(e){let n=this.gl;n.useProgram(e.p),n.bindBuffer(n.ARRAY_BUFFER,this.quad),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.drawArrays(n.TRIANGLE_STRIP,0,4)}blurred(e,n,o,r,i){let d=this.gl,u=n/this.sizePt.w,l=r*u,c=Math.max(1,Math.round(l/5)),b=Math.max(1,Math.round(n/c)),f=Math.max(1,Math.round(o/c)),y=i;(!y||y.w!==b||y.h!==f)&&(this.drop(y),y=this.target(b,f));let T=this.scratch(b,f);d.viewport(0,0,b,f),d.bindFramebuffer(d.FRAMEBUFFER,y.fb),d.activeTexture(d.TEXTURE0),d.bindTexture(d.TEXTURE_2D,e),d.useProgram(this.copy.p),d.uniform1i(this.copy.loc("uTex"),0),d.uniform1f(this.copy.loc("uLod"),Math.log2(c)),this.quadDraw(this.copy);let P=l/c;return d.useProgram(this.blur.p),d.uniform1i(this.blur.loc("uTex"),0),d.uniform1f(this.blur.loc("uSigma"),Math.max(P,.01)),d.bindFramebuffer(d.FRAMEBUFFER,T.fb),d.bindTexture(d.TEXTURE_2D,y.tex),d.uniform2f(this.blur.loc("uStep"),1/b,0),this.quadDraw(this.blur),d.bindFramebuffer(d.FRAMEBUFFER,y.fb),d.bindTexture(d.TEXTURE_2D,T.tex),d.uniform2f(this.blur.loc("uStep"),0,1/f),this.quadDraw(this.blur),d.bindFramebuffer(d.FRAMEBUFFER,null),y}scratch(e,n){let o=`${e}x${n}`,r=this.scratches.get(o);return r||(r=this.target(e,n),this.scratches.set(o,r)),r}setScreen(e,n,o,r,i="content"){if(!this.ok)return;let d=this.gl,{w:u,h:l}=$a(e);this.sizePt.w=n,this.sizePt.h=o;let c=this.screens[i];c&&(c.w!==u||c.h!==l)&&(this.dropScreen(c),c=null),c?(d.bindTexture(d.TEXTURE_2D,c.sharp),d.pixelStorei(d.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),d.texImage2D(d.TEXTURE_2D,0,d.RGBA,d.RGBA,d.UNSIGNED_BYTE,e),d.generateMipmap(d.TEXTURE_2D)):c={sharp:this.texture(u,l,e,!0),near:null,far:null,w:u,h:l},c.near=this.blurred(c.sharp,c.w,c.h,_t,c.near),c.far=this.blurred(c.sharp,c.w,c.h,Math.max(r,_t),c.far),this.screens[i]=c,this.farBlur=r}setSize(e,n){this.sizePt.w=Math.max(e,1),this.sizePt.h=Math.max(n,1)}clearScreen(e){this.ok&&(this.dropScreen(this.screens[e]),this.screens[e]=null)}dropScreen(e){e&&(this.gl.deleteTexture(e.sharp),this.drop(e.near),this.drop(e.far))}patchScreen(e,n,o,r){if(!this.ok)return;let i=this.screens[e];if(!i)return;let{w:d,h:u}=$a(n);if(o<0||r<0||o+d>i.w||r+u>i.h)return;let l=this.gl;l.bindTexture(l.TEXTURE_2D,i.sharp),l.pixelStorei(l.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),l.texSubImage2D(l.TEXTURE_2D,0,o,r,l.RGBA,l.UNSIGNED_BYTE,n),l.generateMipmap(l.TEXTURE_2D)}reblur(e){if(!this.ok)return;let n=this.screens[e];n&&(n.near=this.blurred(n.sharp,n.w,n.h,_t,n.near),n.far=this.blurred(n.sharp,n.w,n.h,Math.max(this.farBlur,_t),n.far))}setBlur(e){if(!(!this.ok||e===this.farBlur)){this.farBlur=e;for(let n of[this.screens.content,this.screens.revealed])n&&(n.far=this.blurred(n.sharp,n.w,n.h,Math.max(e,_t),n.far))}}clear(){if(!this.ok)return;let e=this.gl;e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,this.canvas.width,this.canvas.height),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT)}blankTexture(){if(!this.blank){let e=this.gl;this.blank=e.createTexture(),e.bindTexture(e.TEXTURE_2D,this.blank),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST)}return this.blank}render(e,n,o,r,i={}){if(!this.ok)return;let d=this.screens.content;if(!d&&!this.alpha)return;if(!e&&this.alpha){this.clear();return}let u=i.same?d:this.screens.revealed??d,l=this.gl,c=this.canvas.width,b=this.canvas.height;l.bindFramebuffer(l.FRAMEBUFFER,null),l.viewport(0,0,c,b),l.disable(l.BLEND);let f=this.main;l.useProgram(f.p);let y=d?null:this.blankTexture();for(let R=0;R<6;R++){let p=R<3?d:u,I=p?R%3===0?p.sharp:R%3===1?p.near.tex:p.far.tex:y;l.activeTexture(l.TEXTURE0+R),l.bindTexture(l.TEXTURE_2D,I),l.uniform1i(f.loc(eo[R]),R)}l.uniform2f(f.loc("uSize"),this.sizePt.w,this.sizePt.h),l.uniform2f(f.loc("uPx"),c,b);let T=!!e;if(l.uniform1i(f.loc("uLive"),T?1:0),!e){l.uniform1i(f.loc("uRevealed"),0),this.quadDraw(f);return}let P=d?Math.min(Math.max(i.gain??1,0),1):0,L=e.energy*P,U=e.gravity*P,F=this.field;F[0]=e.ox,F[1]=e.oy,F[2]=e.spine,F[3]=e.radius,F[4]=e.squash,F[5]=e.time,F[6]=L,F[7]=e.swell,F[8]=e.width,F[9]=e.height,F[10]=U,F[11]=e.glow,F[12]=e.clearRadius,F[13]=e.rim,F[14]=e.tilt,F[15]=e.ring?1:0,F[16]=e.hold,F[17]=e.launched?1:0,F[18]=e.hairClearRadius,l.uniform1fv(f.loc("uF"),F);let S=L>0;l.uniform1i(f.loc("uContent"),e.hasCleared?0:1),l.uniform1i(f.loc("uRevealed"),e.launched?1:0),l.uniform1i(f.loc("uLens"),S||U>0?1:0),l.uniform1i(f.loc("uSame"),i.same||u===d?1:0),l.uniform1i(f.loc("uRound"),i.round?1:0),l.uniform1f(f.loc("uFloor"),Math.min(Math.max(i.floor??(this.alpha?0:1),0),1)),l.uniform1f(f.loc("uRelease"),Math.max(i.release??0,0)),l.uniform1f(f.loc("uAmplitude"),n.amplitude),l.uniform1f(f.loc("uLensWidth"),n.lensWidth),l.uniform1f(f.loc("uAberration"),n.aberration),l.uniform1f(f.loc("uBlur"),S?Math.max(n.blur,_t):0),l.uniform1f(f.loc("uBlurAhead"),n.blurAhead),l.uniform1f(f.loc("uBlurBehind"),n.blurBehind),l.uniform1f(f.loc("uNear"),_t);let M=Math.min(n.palette.colors.length,9);if(this.palKey!==n.palette){this.palKey=n.palette;for(let R=0;R<M;R++)this.pal.set(Cn(n.palette.colors[R]),R*3);this.ahead.set(Cn(n.palette.ahead)),this.behind.set(Cn(n.palette.behind))}if(l.uniform3fv(f.loc("uPal"),this.pal),l.uniform1i(f.loc("uPalCount"),Math.max(M,1)),l.uniform3fv(f.loc("uAhead"),this.ahead),l.uniform3fv(f.loc("uBehind"),this.behind),l.uniform1f(f.loc("uLead"),n.lead),l.uniform1f(f.loc("uTail"),n.tail),l.uniform1f(f.loc("uStrength"),n.strength),l.uniform1f(f.loc("uRimWidth"),n.rimWidth),l.uniform1f(f.loc("uRimSoftness"),n.rimSoftness),l.uniform1f(f.loc("uCorner"),n.cornerRadius),l.uniform1f(f.loc("uUneven"),n.rimUnevenness),l.uniform1f(f.loc("uPulse"),n.rimPulse),l.uniform1f(f.loc("uHairW"),n.hairlineWidth),l.uniform1f(f.loc("uHairO"),n.hairlineOpacity),l.uniform1f(f.loc("uHairWhite"),n.hairlineWhite),l.uniform3fv(f.loc("uLumps"),o),this.quadDraw(f),r&&r.count>0){let R=this.dot;l.enable(l.BLEND),l.blendFunc(l.ONE,l.ONE_MINUS_SRC_ALPHA),l.useProgram(R.p),l.uniform2f(R.loc("uSize"),this.sizePt.w,this.sizePt.h);let p=c/this.sizePt.w;l.uniform1f(R.loc("uScale"),p),l.uniform1f(R.loc("uPoint"),Math.ceil((n.particleSize+1)*p)+2),l.bindBuffer(l.ARRAY_BUFFER,this.dots),this.dotsSize<r.data.length&&(l.bufferData(l.ARRAY_BUFFER,r.data.byteLength,l.DYNAMIC_DRAW),this.dotsSize=r.data.length),l.bufferSubData(l.ARRAY_BUFFER,0,r.data,0,r.count*3),l.enableVertexAttribArray(0),l.vertexAttribPointer(0,3,l.FLOAT,!1,0,0),l.drawArrays(l.POINTS,0,r.count),l.disable(l.BLEND)}}prime(e,n,o,r,i={}){if(!this.ok)return;let d=this.gl;d.enable(d.SCISSOR_TEST),d.scissor(0,0,1,1),this.render(e,n,o,r,i),d.disable(d.SCISSOR_TEST),this.clear()}dispose(){if(!this.ok)return;let e=this.gl;this.dropScreen(this.screens.content),this.dropScreen(this.screens.revealed),this.screens={content:null,revealed:null},this.blank&&e.deleteTexture(this.blank),this.blank=null;for(let n of this.scratches.values())this.drop(n);this.scratches.clear();for(let n of[this.main,this.blur,this.copy,this.dot])e.deleteProgram(n.p);e.deleteBuffer(this.quad),e.deleteBuffer(this.dots)}}});var or={};fr(or,{SWEEP:()=>ct,SWEEP_CSS:()=>Ya,pullPage:()=>mo,sweepFrom:()=>na,sweepPage:()=>fo,warmSweep:()=>rr});function ja(){if(Vt!==void 0)return Vt;Vt=null;let t=document.createElement("canvas"),e=t.getContext("webgl",{alpha:!0,antialias:!1,premultipliedAlpha:!0});if(!e)return null;let n=(l,c)=>{let b=e.createShader(l);return b?(e.shaderSource(b,c),e.compileShader(b),b):null},o=n(e.VERTEX_SHADER,no),r=n(e.FRAGMENT_SHADER,ao),i=e.createProgram();if(!o||!r||!i)return null;if(e.attachShader(i,o),e.attachShader(i,r),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))return console.warn("[sweep] the band shader failed to compile",e.getShaderInfoLog(r)),null;e.useProgram(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let d=e.getAttribLocation(i,"a");e.enableVertexAttribArray(d),e.vertexAttribPointer(d,2,e.FLOAT,!1,0,0);let u={};for(let l of["uRes","uTime","uProgress","uAlpha","uTight","uTravel","uHue","uBrightness","uSwell","uCurve","uCenter","uFrom","uOrigin","uEdge","uWake","uLine","uDots","uDpr","uLinger","uUnder","uUnderR","uUnderA","uDusk","uTones","uStops","uC0","uC1","uC2","uC3","uPalA","uPalB","uPalC","uPalD"])u[l]=e.getUniformLocation(i,l);return t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-sweep-band",""),t.style.cssText="position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0",t.addEventListener("webglcontextlost",()=>{t.remove(),Vt=void 0}),Za(),Vt={canvas:t,gl:e,at:u,hue:Math.random()*.4,born:performance.now()},Vt}function Za(){if(document.querySelector("style[data-sweep-css]"))return;let t=document.createElement("style");t.setAttribute("data-sweep-css",""),t.textContent=Ya,document.head.appendChild(t)}function Dn(t){let e=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_ELEMENT),n=e.nextNode();for(;n;){let o=!0;if(!t.has(n)&&!n.hasAttribute("data-glass-gather")&&!n.hasAttribute("data-sweep-band")){let r=getComputedStyle(n),i=r.getPropertyValue("view-transition-name");i&&i!=="none"&&(n.setAttribute("data-sweep-unnamed",""),t.add(n)),o=r.display!=="none"}n=o?e.nextNode():ro(e)}}function ro(t){do if(t.nextSibling())return t.currentNode;while(t.parentNode());return null}function Ja(t){for(let e of t)e.removeAttribute("data-sweep-unnamed");t.clear()}function Qa(){if(ln!==void 0)return ln;ln=null;let t=document.createElement("canvas"),e=new Pn(t,{alpha:!0});if(!e.ok)return null;t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-sweep-band",""),t.style.cssText="position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0";let n=()=>{let r=document.createElement("canvas");return r.setAttribute("aria-hidden","true"),r.setAttribute("data-glass-skip",""),r.style.cssText="position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none",r},o={canvas:t,renderer:e,pictures:[n(),n()],cut:null};t.addEventListener("webglcontextlost",()=>{t.remove();for(let r of o.pictures)r.remove();ln=void 0}),Za();try{let r=document.createElement("style");r.setAttribute("data-sweep-cut",""),document.head.appendChild(r);let i=r.sheet;i&&(i.insertRule("html[data-sweep]::view-transition-old(root) {}",0),i.insertRule("html[data-sweep]::view-transition-new(sweep-lean) {}",1),o.cut=[i.cssRules[0],i.cssRules[1]])}catch{}return ln=o,o}function uo(t,e){if(t){let[o,r,i,d]=[0,1,2,3].map(u=>lo(t[u%t.length]));return{colors:[r,i,o,d,r,Fn(i,d,.5),Fn(r,o,.5)],ahead:d,behind:o}}let n=o=>[0,1,2].map(r=>_(e.a[r]+e.b[r]*Math.cos(2*Math.PI*(e.c[r]*o+e.d[r])))*255);return{colors:[0,1,2,3,4,5,6].map(o=>n(o/7)),ahead:Fn(n(.2),[255,255,255],.45),behind:Fn(n(.7),[0,0,0],.3)}}function co({point:t,keep:e,under:n,span:o,above:r,work:i,change:d,S:u,from:l,colors:c,taken:b,engine:f,w:y}){vt=!0;let T=e instanceof HTMLElement?e:null,P=T?.contains(document.activeElement)?document.activeElement:null;T&&(T.inert=!0);let L=()=>{!T||!T.inert||(T.inert=!1,P?.isConnected&&document.activeElement===document.body&&P.focus({preventScroll:!0}))},{canvas:U,renderer:F,pictures:S}=y,M=document.documentElement,R=innerWidth,p=innerHeight,I=b?.lean.canvas.isConnected?b:null,q=I?I.lean:ta(t,o,e,r),H=I?.gather??0,j=I?.haze??0,re=ar(e,t,u.sink,H),ge=()=>u.beat>0?Yt(u.beat):void 0,N=l==="center",J=N?"center":l==="left"||l==="right"?"horizontal":"vertical",ce=l==="right",Q=l==="top",O=_(Math.sqrt(R*p/oo),.6,2.2),oe=R/O,xe=p/O,W=Na(J),ie=W;for(let[C,V]of Object.entries({...so,...u.wave}))typeof V=="number"&&Number.isFinite(V)&&(ie[C]=V);W.palette=uo(c,u.palette),W.cornerRadius=0,W.hairlineWidth/=Math.sqrt(O),W.particleSize/=Math.sqrt(O);let be=Kn(W),Be=Ha(W),D={data:new Float32Array(Be.length*3),count:0},ee=Zn(),de={x:0,y:0,a:0},x=N&&n?.isConnected?n.getBoundingClientRect():null,ne=ce?R-t.x:t.x,ye=Q?p-t.y:t.y,fe;if(N)fe=x&&x.width>0?{x:x.left,y:x.top,w:x.width,h:x.height}:{x:ne-29*O,y:ye-29*O,w:58*O,h:58*O};else if(J==="horizontal"){let C=Math.min(p*.5,240*O);fe={x:-20*O,y:ye-C/2,w:40*O,h:C}}else{let C=Math.min(R-48*O,345*O);fe={x:ne-C/2,y:p-20*O,w:C,h:40*O}}let De={x:fe.x/O,y:fe.y/O,w:fe.w/O,h:fe.h/O},me=Math.min(2,devicePixelRatio||1,Math.sqrt(io/(R*p))),He=Math.max(1,Math.round(R*me)),Je=Math.max(1,Math.round(p*me)),tt=C=>C.hasAttribute("data-glass-skip")||C===e,yt=(C,V)=>{let Y=S[C];Y.isConnected||document.body.appendChild(Y),(Y.width!==He||Y.height!==Je)&&(Y.width=He,Y.height=Je);let ae=Y.getContext("2d");return ae?(ae.setTransform(ce?-me:me,0,0,Q?-me:me,ce?He:0,Q?Je:0),ae.globalAlpha=1,ae.fillStyle=Tn(document.body),ae.fillRect(0,0,R,p),Sn(ae,document.body,{origin:{left:0,top:0},region:{left:0,top:0,right:R,bottom:p},skip:tt}),F.setScreen(Y,oe,xe,W.blur,V),!0):!1};U.width=He,U.height=Je,U.style.width=`${R}px`,U.style.height=`${p}px`,U.style.transform=ce||Q?`scale(${ce?-1:1}, ${Q?-1:1})`:"",F.clear();let ht=(C=0,V=0)=>{let Y=ee.radius-$t;if(Y<=0)return"none";let ae=[],ve=($,Z)=>ae.push(`${($-C).toFixed(1)}px ${(Z-V).toFixed(1)}px`);for(let[$,Z]of[[-.02,-.02],[1.02,-.02],[1.02,1.02],[-.02,1.02],[-.02,-.02]])ve($*R,Z*p);let pe=Math.cos(ee.tilt),te=Math.sin(ee.tilt);for(let $=0;$<=56;$++){let Z=$/56*Math.PI*2,Ee=((Math.cos(Z)>=0?ee.spine:-ee.spine)+Y*Math.cos(Z))/ee.squash,je=Y*Math.sin(Z),Lt=(ee.ox+pe*Ee-te*je)*O,Pt=(ee.oy+te*Ee+pe*je)*O;ve(ce?R-Lt:Lt,Q?p-Pt:Pt)}return`polygon(evenodd, ${ae.join(", ")})`},At=$t+W.swell+12,se="waiting",we=performance.now(),Ne=0,Ge=0,_e=0,gt=1,Qe={gather:H,haze:j},dt=!1,ot=null,nt=null,ze=new Set,at=()=>{for(let C of y.cut??[])C.style.clipPath=""},Ie=()=>{let C=!!ot&&!ee.hasCleared;ot?.skipTransition(),q?.end(),q=null,L(),C&&dt&&(dt=!1,yt(1,"content"))},Mt=C=>{Ie(),C instanceof PointerEvent&&C.isPrimary&&C.button===0&&nr(C)},ft=()=>{ot=null,nt?.cancel(),nt=null,at();for(let C of Bn)removeEventListener(C,Mt,!0);M.removeAttribute("data-sweep"),Ja(ze),e?.removeAttribute("data-sweep-kept"),se==="run"&&Ie()},Xe=()=>{_e=performance.now(),gt=Qe.gather,se="run"},Ct=C=>C.catch(()=>{}).then(()=>{Ie(),dt=!1,yt(0,"content"),requestAnimationFrame(Xe)}),St=()=>{se="turn",q?.still(),yt(0,"content"),document.body.appendChild(U),Dn(ze),M.setAttribute("data-sweep",""),x&&e?.setAttribute("data-sweep-kept","");let C=Promise.resolve(),V=!1,Y=document.startViewTransition(async()=>{C=Promise.resolve().then(d),V=!await Promise.race([C.then(()=>!0,()=>!0),Yt(Ka).then(()=>!1)]),V||(dt=yt(1,"revealed"),Dn(ze))});ot=Y,Y.finished.catch(()=>{}).then(ft),Y.ready.then(()=>{if(V){Y.skipTransition(),Ct(C);return}if(x)try{nt=M.animate({opacity:[1,0]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:"::view-transition-old(sweep-keep)"}),nt.pause()}catch{}for(let ae of Bn)addEventListener(ae,Mt,{capture:!0,passive:!0});Xe()},()=>{Ct(C)})},Et=()=>{q?.end(),q=null,re.end(),ot?.skipTransition(),at(),F.lost||F.clear(),U.remove(),vt=!1,L()};Promise.all([i,Yt(u.gather)]).then(ge).then(()=>{Ne=performance.now(),Ge=Qe.gather,se="snap"},Et);let Nt=x?Math.max(...[x.left,x.right].flatMap(C=>[x.top,x.bottom].map(V=>Math.hypot(C-(x.left+x.width/2),V-(x.top+x.height/2))))):0;return f.drive(()=>{if(!vt)return!1;let C=performance.now(),{gather:V,haze:Y}=Qe;if(se==="waiting"||se==="snap"){let ae=_((C-we)/(u.gather+u.beat));if(V=H+Math.max(0,u.hold-H)*ut(ae)*ae,Y=j,se==="snap"){let ve=Math.max(u.strike,Ge),pe=ve>0?u.snap*(1-Ge/ve):0,te=pe>0?_((C-Ne)/pe):1;if(V=Ge+(ve-Ge)*er(te),Y=j+(1-j)*ut(te),te>=1)return Qe={gather:V,haze:Y},q?.lean(V,Y),re.to(V),St(),!0}}else if(se==="run"){if(F.lost)return Et(),!1;let ae=C-_e,ve=_(ae/(be*1e3)),pe=Math.max(0,1-ae/Math.max(1,u.letGo))**2;if(V=gt*pe,Y=Math.min(1,gt)*pe,ve>=1)return Et(),!1;if(Oa(ve,De,oe,xe,W,null,ee),ot){if(ee.hasCleared)Ie();else if(y.cut){y.cut[0].style.clipPath=ht();let $=q?.canvas.getBoundingClientRect();y.cut[1].style.clipPath=$?ht($.left,$.top):""}nt&&(nt.currentTime=ut(_((ee.radius*O-Nt-24)/(.3*p)))*1e3)}let te=0;for(let $ of Be)Xa($,ee,De,W,de),!(de.a<=.002)&&(D.data[te*3]=de.x,D.data[te*3+1]=de.y,D.data[te*3+2]=Math.floor($.size*10)+Math.min(de.a,.999),te++);D.count=te,F.setSize(oe,xe),F.setBlur(W.blur),F.render(ee,W,Wa(ve*be,oe,xe,0,W.rimPulse),D,{floor:0,gain:1,round:!0,same:!dt,release:dt?At:0})}return Qe={gather:V,haze:Y},q?.lean(V,Y),re.to(V),!0}),!0}function nr(t){let e=r=>{if(o(),r.target!==document.documentElement)return;let i=document.elementFromPoint(t.clientX,t.clientY);!(i instanceof HTMLElement)||i===document.documentElement||(r.stopImmediatePropagation(),i.closest("a[href], button, input, select, textarea, summary, [tabindex]")?.focus({preventScroll:!0}),i.click())},n=setTimeout(()=>o(),1500),o=()=>{clearTimeout(n),removeEventListener("click",e,!0)};addEventListener("click",e,!0)}function ho({zone:t,along:e,lag:n,center:o,sideways:r,far:i}){let l=n+t,c=Math.ceil((l+t+1.5*e)/4),b=c*4,f=document.createElement("canvas");f.width=r?c:96,f.height=r?96:c;let y=f.getContext("2d");if(!y)return null;let T=y.createImageData(f.width,f.height);for(let U=0;U<96;U++){let F=_(((U+.5)/96-o)/.5,-1,1),S=l-n*F*F;for(let M=0;M<c;M++){let R=_(((M+.5)*4-S+t)/(2*t)),p=i?c-1-M:M;T.data[(r?U*f.width+p:p*f.width+U)*4+3]=Math.round(255*R*R*(3-2*R))}}y.putImageData(T,0,0);let P=f.toDataURL("image/png"),L=new Image;return L.src=P,L.decode?.().catch(()=>{}),{url:P,length:b,crest:l,read:L}}function ar(t,e,n,o){let r=n>0&&t instanceof HTMLElement?t:null;if(!r)return{to:u=>{},end:()=>{}};let i=r.getBoundingClientRect(),d={origin:r.style.transformOrigin,transform:r.style.transform};return r.style.transformOrigin=`${e.x-i.left}px ${e.y-i.top}px`,{to:u=>{r.style.transform=`scale(${(1/(1+n*We.pull*Math.max(0,u-o))).toFixed(4)})`},end:()=>{r.style.transformOrigin=d.origin,r.style.transform=d.transform}}}function fo({at:t,keep:e,under:n=e,span:o,above:r,tune:i,work:d,change:u,...l}){let c={...ct,...i},b=l.from??c.from,f=l.colors!==void 0?l.colors:c.colors,y=Ut;Ut=null;let T=ea()&&!vt?Dt():null,P=T&&c.look==="wave"?Qa():null;if(T&&P)return co({point:t,keep:e,under:n,span:o,above:r,work:d,change:u,S:c,from:b,colors:f?.length?f:null,taken:y,engine:T,w:P});let L=T&&ja();if(!T||!L)return y?.lean.end(),!1;vt=!0;let U=e instanceof HTMLElement?e:null,F=U?.contains(document.activeElement)?document.activeElement:null;U&&(U.inert=!0);let{canvas:S,gl:M,at:R}=L,p=document.documentElement,I=innerWidth,q=innerHeight,H=Math.min(2,devicePixelRatio||1),j=y?.lean.canvas.isConnected?y:null,re=j?j.lean:ta(t,o,e,r),ge=j?.gather??0,N=j?.haze??0,J=ar(e,t,c.sink,ge),ce=()=>c.beat>0?Yt(c.beat):void 0,Q=f?.length?f:null,O=b==="center",oe=b==="left"||b==="right",xe=b==="bottom"||b==="right",W=c.wake>0&&!!Q,ie=Math.max(.2,c.linger),be=W?ie:Math.max(.2,Math.sqrt(4.6/c.tight)),Be=Math.hypot(Math.max(t.x,I-t.x),Math.max(t.y,q-t.y))/q,D=O?{start:0,end:Be+be}:{start:-.2,end:1+be+c.curve},ee=_(oe?t.y/q:t.x/I),de=(C,V)=>{let Y=xe?1-V:V;return oe?[Y*I,C*q]:[C*I,Y*q]},x=(C,V=0,Y=0)=>{let ae=D.start+(D.end-D.start)*C,ve=[],pe=(te,$)=>ve.push(`${(te-V).toFixed(1)}px ${($-Y).toFixed(1)}px`);if(O){let te=[[-.02,-.02],[1.02,-.02],[1.02,1.02],[-.02,1.02],[-.02,-.02]];for(let[$,Z]of te)pe($*I,Z*q);for(let $=0;$<=48;$++){let Z=$/48*Math.PI*2;pe(t.x+Math.cos(Z)*ae*q,t.y+Math.sin(Z)*ae*q)}return`polygon(evenodd, ${ve.join(", ")})`}for(let te=0;te<=32;te++){let $=-.02+1.04*te/32,Z=_(($-ee)/.5,-1,1);pe(...de($,ae-c.curve*Z*Z))}return pe(...de(1.02,ae+3)),pe(...de(-.02,ae+3)),`polygon(${ve.join(", ")})`},ne=oe?I:q,ye=O?0:Math.max(0,c.soft)*.5*ne/Math.sqrt(c.tight),fe=ye>0?ho({zone:ye,along:ne,lag:c.curve*ne,center:ee,sideways:oe,far:xe}):null,De=((O?Be:1+c.curve+ye/ne)-D.start)/(D.end-D.start);S.width=Math.round(I*H),S.height=Math.round(q*H),S.style.width=`${I}px`,S.style.height=`${q}px`,M.viewport(0,0,S.width,S.height),M.uniform2f(R.uRes,S.width,S.height),M.uniform1f(R.uTight,c.tight),M.uniform2f(R.uTravel,D.start,D.end),M.uniform1f(R.uHue,L.hue),M.uniform1f(R.uBrightness,p.getAttribute("data-theme")==="dark"?c.dim:c.brightness),M.uniform1f(R.uSwell,c.swell),M.uniform1f(R.uCurve,c.curve),M.uniform1f(R.uCenter,ee),M.uniform1f(R.uFrom,to.indexOf(b)),M.uniform2f(R.uOrigin,t.x*H,t.y*H),M.uniform1f(R.uEdge,c.edge*H),M.uniform1f(R.uTones,c.tones),M.uniform1f(R.uWake,c.wake*H),M.uniform1f(R.uLine,Math.max(.5,c.line)*H),M.uniform1f(R.uDots,c.dots),M.uniform1f(R.uDpr,H),M.uniform1f(R.uLinger,ie);let me=O&&n?n.getBoundingClientRect():null,He=()=>{let C=n?.isConnected?n.getBoundingClientRect():null;if(!n||!C||C.width<=0)return;let V=Math.min(C.width/2,C.height/2,parseFloat(getComputedStyle(n).borderTopLeftRadius)||0);M.uniform4f(R.uUnder,(C.left+C.width/2)*H,(C.top+C.height/2)*H,C.width/2*H,C.height/2*H),M.uniform1f(R.uUnderR,V*H)};M.uniform4f(R.uUnder,0,0,0,0),me&&He();let Je=me?Math.max(Math.hypot(me.left-t.x,me.top-t.y),Math.hypot(me.right-t.x,me.top-t.y),Math.hypot(me.left-t.x,me.bottom-t.y),Math.hypot(me.right-t.x,me.bottom-t.y)):0,tt=[(Je+24)/(D.end*q),(Je+24)/(D.end*q)+.3/D.end].map(C=>_(C,0,.98)),yt=C=>1-ut(_((C-tt[0])/Math.max(.001,tt[1]-tt[0])));if(M.uniform1f(R.uStops,Q?1:0),Q)for(let C=0;C<4;C++)M.uniform3f(R[`uC${C}`],...tr(Q[C%Q.length]));let{a:ht,b:At,c:se,d:we}=c.palette;M.uniform3f(R.uPalA,ht[0],ht[1],ht[2]),M.uniform3f(R.uPalB,At[0],At[1],At[2]),M.uniform3f(R.uPalC,se[0],se[1],se[2]),M.uniform3f(R.uPalD,we[0],we[1],we[2]),M.clearColor(0,0,0,0),M.clear(M.COLOR_BUFFER_BIT),document.body.appendChild(S);let Ne=c.hold>=c.strike,Ge="waiting",_e=performance.now(),gt=0,Qe=0,dt=0,ot=1,nt=1,ze={gather:ge,haze:N,progress:0,strength:0},at=null,Ie=[],Mt=new Set,ft=()=>{at?.skipTransition(),re?.end(),re=null},Xe=C=>{ft(),C instanceof PointerEvent&&C.isPrimary&&C.button===0&&nr(C)},Ct=()=>{at=null;for(let C of Ie)C.cancel();Ie=[];for(let C of Bn)removeEventListener(C,Xe,!0);p.removeAttribute("data-sweep"),Ja(Mt),e?.removeAttribute("data-sweep-kept"),Ge==="run"&&ft()},St=()=>{dt=performance.now(),ot=ze.strength,nt=ze.gather,Ge="run"},Et=()=>{Ge="turn",re?.still(),Dn(Mt),p.setAttribute("data-sweep",""),me&&e?.setAttribute("data-sweep-kept","");let C=Promise.resolve(),V=!1,Y=document.startViewTransition(async()=>{C=Promise.resolve().then(u),V=!await Promise.race([C.then(()=>!0,()=>!0),Yt(Ka).then(()=>!1)]),V||Dn(Mt)});at=Y,Y.finished.catch(()=>{}).then(Ct),Y.ready.then(()=>{if(V){Y.skipTransition(),C.catch(()=>{}).then(()=>{ft(),requestAnimationFrame(St)});return}let ae=($,Z=0,Ee=0)=>{try{let je=p.animate({clipPath:[x(0,Z,Ee),x(1,Z,Ee)]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:$});je.pause(),Ie.push(je)}catch{}},ve=($,Z=0,Ee=0)=>{if(!fe)return!1;try{let je=Kt=>{let cn=(D.start+(D.end-D.start)*Kt)*ne-fe.crest,hn=xe?ne-cn-fe.length:cn;return oe?`${(hn-Z).toFixed(1)}px ${-Ee}px`:`${-Z}px ${(hn-Ee).toFixed(1)}px`},Lt=oe?`${fe.length}px ${q}px`:`${I}px ${fe.length}px`,Pt=`url("${fe.url}")`,un=p.animate({maskImage:[Pt,Pt],maskSize:[Lt,Lt],maskRepeat:["no-repeat","no-repeat"],maskPosition:[je(0),je(1)]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:$});return un.pause(),Ie.push(un),!0}catch{return!1}},pe=($,Z=0,Ee=0)=>{ve($,Z,Ee)||ae($,Z,Ee)};pe("::view-transition-old(root)");let te=re?.canvas.getBoundingClientRect();if(te&&pe("::view-transition-new(sweep-lean)",te.left,te.top),me)try{let $=p.animate({opacity:[1,1,0,0],offset:[0,tt[0],tt[1],1]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:"::view-transition-old(sweep-keep)"});$.pause(),Ie.push($)}catch{}for(let $ of Bn)addEventListener($,Xe,{capture:!0,passive:!0});St()},()=>C.catch(()=>{}).then(()=>{ft(),St()}))},Nt=()=>{re?.end(),re=null,J.end(),at?.skipTransition(),S.remove(),vt=!1,U&&(U.inert=!1,F?.isConnected&&document.activeElement===document.body&&F.focus({preventScroll:!0}))};return Promise.all([d,Yt(c.gather)]).then(ce).then(()=>{gt=performance.now(),Qe=ze.gather,Ge="snap"},Nt),T.drive(()=>{if(!vt)return!1;let C=performance.now(),{gather:V,haze:Y,progress:ae,strength:ve}=ze,pe={along:0,ring:0};if(Ge==="waiting"||Ge==="snap"){let te=_((C-_e)/(c.gather+c.beat));if(V=ge+Math.max(0,c.hold-ge)*ut(te)*te,Y=Ne?Math.max(N,Math.min(1,V)):N,ve=(Ne?1:.55)*ut(te),ae=c.peek*ut(te),Ge==="snap"){let $=Math.max(c.strike,Qe),Z=$>0?c.snap*(1-Qe/$):0,Ee=Z>0?_((C-gt)/Z):1;V=Qe+($-Qe)*er(Ee),Y=N+(1-N)*ut(Ee),ve=Math.max(ve,ut(Ee)),Ee>=1&&Et()}}else if(Ge==="run"){let te=C-dt,$=_(te/c.run),Z=Math.max(0,1-te/c.release)**2;V=nt*Z,Y=Math.min(1,nt)*Z;let Ee=c.rippleRun>0?_(te/c.rippleRun):1;pe={along:We.peek+(1-We.peek)*(1-(1-Ee)**2.4),ring:c.ripple*(1-Ee)**1.2*ut(_(te/c.ramp))},ae=c.peek+(1-c.peek)*(1-(1-$)**2.4),ve=(W?1-ut(_(($-.7)/.3)):(1-$)**1.2)*(ot+(1-ot)*ut(_(te/c.ramp)));for(let je of Ie)je.currentTime=_(ae)*1e3;if(at&&ae>=De&&ft(),$>=1)return Nt(),!1}return ze={gather:V,haze:Y,progress:ae,strength:ve},re?.lean(V,Y),J.to(V),re?.ripple(pe.along,pe.ring),M.uniform1f(R.uTime,(C-L.born)/1e3),M.uniform1f(R.uProgress,ae),M.uniform1f(R.uAlpha,_(ve*c.alpha,0,1.5)),M.uniform1f(R.uUnderA,Ge==="run"?yt(ae):1),M.uniform1f(R.uDusk,_(c.dusk)*_(V)),me&&He(),M.clear(M.COLOR_BUFFER_BIT),M.drawArrays(M.TRIANGLE_STRIP,0,4),!0}),!0}function na(t,e=ct.from){let n=t.getBoundingClientRect(),o=e==="center"&&t.matches('[role="slider"]'),r={x:o?n.right-n.height/2:n.left+n.width/2,y:n.top+n.height/2},i=0;for(let b of document.querySelectorAll("[data-sweep-above]"))i=Math.max(i,b.getBoundingClientRect().bottom);let d=i<r.y?i:0,u=e==="top"?{x:r.x,y:d}:e==="bottom"?{x:r.x,y:innerHeight}:e==="left"?{x:0,y:r.y}:e==="right"?{x:innerWidth,y:r.y}:r,l=e==="center"&&i<r.y?(r.y-i)/We.reach:1/0,c=o&&t.querySelector('[data-glass-slide="disc"]')||t;return{at:u,keep:t.closest("[data-sweep-keep]")??t,under:c,span:Math.min(innerWidth,innerHeight,l),above:d,from:e}}function rr(t,e=ct.from){if(typeof window>"u")return()=>{};let n=0,o=0,r=!1,i=[()=>{if(!t?.isConnected)return;let{at:l,keep:c,span:b,above:f}=na(t,e);Ba(l,{span:b??Math.min(innerWidth,innerHeight),keep:c,above:f,skip:c&&(y=>y===c)})},()=>{ct.look==="wave"&&Qa()?null:ja()}],d=()=>{if(r)return;let l=!vt&&!Ut&&ea()&&Dt()?i.shift():void 0;if(l){try{l()}catch{}i.length&&u()}},u=()=>{typeof requestIdleCallback=="function"?o=requestIdleCallback(d,{timeout:2e3}):n=window.setTimeout(d,120)};return u(),()=>{r=!0,window.clearTimeout(n),o&&typeof cancelIdleCallback=="function"&&cancelIdleCallback(o)}}function mo(t,e=ct.from){let n=!1,o=!1,r=null,i=()=>{},d=()=>{},u=typeof window<"u"&&ct.warm>0?window.setTimeout(()=>{d=rr(t,e)},ct.warm):0,l=()=>{window.clearTimeout(u),d()},c=()=>{r&&Ut===r&&(Ut=null,r.lean.end()),r=null},b=()=>{if(r&&Ut!==r)r=null;else{let L=_(Number(t.getAttribute("aria-valuenow"))/100||0);if(!r&&L>0&&ct.drag>0){let{at:U,keep:F,span:S,above:M}=na(t,e),R=ta(U,S,F,M);R?r=Ut={lean:R,gather:0,haze:0}:n=!1}if(r&&(L<=0&&!n||!r.lean.canvas.isConnected)&&(c(),n=!1),r){let U=L**Math.max(.05,ct.dragCurve);return r.gather=ct.drag*U,r.haze=ct.dragHaze*U,r.lean.lean(r.gather,r.haze),!0}if(n)return!0}return o=!1},f=()=>{if(n=!0,l(),o||!ea()||vt)return;let L=Dt();L&&(o=!0,i=L.drive(b))},y=()=>{n=!1},T=["pointerdown","keydown"],P=["pointerup","pointercancel","keyup","blur"];for(let L of T)t.addEventListener(L,f);for(let L of P)t.addEventListener(L,y);return()=>{for(let L of T)t.removeEventListener(L,f);for(let L of P)t.removeEventListener(L,y);l(),i(),c()}}var to,ct,Ya,Ka,Bn,no,ao,Vt,ln,oo,io,so,lo,Fn,ut,er,tr,Yt,vt,ea,ta,Ut,ir=Ot(()=>{"use strict";Xn();Vn();Ga();Jn();Va();to=["top","bottom","left","right","center"],ct={look:"wave",wave:{},letGo:240,from:"top",colors:null,edge:0,tones:1,soft:0,dusk:0,wake:600,line:30,dots:.5,linger:.5,drag:.2,dragCurve:3,dragHaze:1,warm:3e3,gather:1500,hold:1.35,strike:1.8,sink:0,beat:0,snap:700,ripple:1,rippleRun:900,release:1200,run:1700,ramp:140,peek:.08,tight:15,curve:.4,alpha:1.1,brightness:1.8,dim:1.8,swell:.3,palette:{a:[.3868,.4775,.9051],b:[.3987,.2431,.0931],c:[.5,.5,.5],d:[.4333,.0268,.7671]}},Ya=`
html[data-sweep] { view-transition-name: root !important; }
html[data-sweep] [data-sweep-unnamed] { view-transition-name: none !important; }
html[data-sweep] [data-glass-gather] { view-transition-name: sweep-lean !important; }
html[data-sweep] [data-sweep-band] { view-transition-name: sweep-band !important; }
html[data-sweep] [data-sweep-kept] { view-transition-name: sweep-keep !important; }
@keyframes sweep-hold { from { opacity: 1; } to { opacity: 1; } }
html[data-sweep]::view-transition { pointer-events: none; }
html[data-sweep]::view-transition-group(*) { animation: sweep-hold 86400s linear both; }
html[data-sweep]::view-transition-image-pair(*) { isolation: auto; }
html[data-sweep]::view-transition-old(*),
html[data-sweep]::view-transition-new(*) { animation: none; mix-blend-mode: normal; opacity: 1; }
html[data-sweep]::view-transition-old(root) { z-index: 2; }
html[data-sweep]::view-transition-new(root) { z-index: 1; }
html[data-sweep]::view-transition-group(sweep-lean) { z-index: 2147483645; }
html[data-sweep]::view-transition-group(sweep-band) { z-index: 2147483646; }
html[data-sweep]::view-transition-group(sweep-keep) { z-index: 2147483647; }
html[data-sweep]::view-transition-old(sweep-lean),
html[data-sweep]::view-transition-old(sweep-band),
html[data-sweep]::view-transition-old(sweep-keep) { display: none; }
html[data-sweep]::view-transition-old(sweep-keep):only-child { display: block; }
`,Ka=200,Bn=["pointerdown","wheel","keydown"],no=`
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`,ao=`
precision mediump float;
uniform vec2  uRes;
uniform float uTime;
uniform float uProgress;    // 0..1 along the travel
uniform float uAlpha;
uniform float uTight;
uniform vec2  uTravel;      // where the crest starts and ends, in screens from the side it leaves
uniform float uFrom;        // 0 top, 1 bottom, 2 left, 3 right, 4 a ring from uOrigin
uniform vec2  uOrigin;      // where the ring opens, in pixels from the top left corner
uniform float uEdge;        // how far in from the edges its colour is left, in pixels (0: none)
uniform float uWake;        // how long the wake behind the front is, in pixels (0: a crest)
uniform float uLine;        // how thick the pale line at the front is, in pixels
uniform float uDots;        // how many specks of light the wake carries, 0..1
uniform float uDpr;
uniform float uLinger;      // how far past an edge the front is when its colour has gone, in screens
uniform vec4  uUnder;       // what a ring comes out from under: its centre and half size, in pixels (no size: nothing)
uniform float uUnderR;      // its corner radius, in pixels
uniform float uUnderA;      // 0..1, how much of it is still kept clear of the band
uniform float uDusk;        // 0..1, how much the page away from uOrigin darkens (while it leans in)
uniform float uTones;       // how far the colours run across the band and along it
uniform float uStops;       // 1: four colours of its own, 0: the palette
uniform vec3  uC0;
uniform vec3  uC1;
uniform vec3  uC2;
uniform vec3  uC3;
uniform float uHue;
uniform float uBrightness;
uniform float uSwell;
uniform float uCurve;       // how far the ends trail the middle, in screen heights
uniform float uCenter;      // where the curve centres, 0..1 across
uniform vec3  uPalA;
uniform vec3  uPalB;
uniform vec3  uPalC;
uniform vec3  uPalD;

#define PI 3.14159265359

vec3 pal(float t) {
  if (uStops < 0.5) return uPalA + uPalB * cos(2.0 * PI * (uPalC * t + uPalD));
  // Four colours in a ring, each run into the next.
  float f = fract(t) * 4.0;
  float k = smoothstep(0.0, 1.0, fract(f));
  if (f < 1.0) return mix(uC0, uC1, k);
  if (f < 2.0) return mix(uC1, uC2, k);
  if (f < 3.0) return mix(uC2, uC3, k);
  return mix(uC3, uC0, k);
}

// The page under the band darkens a little while it leans in, least at the point it leans towards.
vec4 dusked(vec4 c) {
  if (uDusk <= 0.0) return c;
  vec2 at = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float near = exp(-distance(at, uOrigin) / (0.45 * min(uRes.x, uRes.y)));
  return vec4(c.rgb, c.a + (1.0 - c.a) * uDusk * (1.0 - near));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 s = vec2(uv.x, 1.0 - uv.y);   // from the top left corner
  // What a ring comes out from under is left clear: the band is drawn around it, not over it.
  float clear = 1.0;
  if (uUnder.z > 0.0) {
    vec2 q = abs(s * uRes - uUnder.xy) - uUnder.zw + uUnderR;
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uUnderR;
    clear = mix(1.0, smoothstep(-0.5 * uDpr, 0.5 * uDpr, edge), uUnderA);
  }
  float pos = uTravel.x + uProgress * (uTravel.y - uTravel.x);
  float cross = s.x;
  float unit = uRes.y;   // what d is measured in, in pixels
  float d;
  if (uFrom > 3.5) {
    // A ring: how far out from where it opened, in screen heights.
    d = distance(s * uRes, uOrigin) / uRes.y - pos;
  } else {
    // A band: away from the side it leaves, down the screen from the top.
    bool sideways = uFrom > 1.5;
    float axis = sideways ? s.x : s.y;
    if (sideways) cross = s.y;
    if (mod(uFrom, 2.0) > 0.5) axis = 1.0 - axis;
    float shape = sideways ? uRes.x / uRes.y : uRes.y / uRes.x;
    if (sideways) unit = uRes.x;

    // The ends trail the middle on a parabola.
    float c = (cross - uCenter) / 0.5;
    float cc = clamp(c, -1.0, 1.0);
    d = axis - pos + uCurve * cc * cc;
    // Measured square to the band, not along its travel: its slanted ends would come out thinner.
    // Past the end of the curve (a band centred on something near a side of the screen runs
    // straight from there on) the measure is let go over a quarter of the screen, not at once:
    // the band would change its width along a line.
    float bend = 2.0 * uCurve * cc / 0.5 * (1.0 - smoothstep(1.0, 1.5, abs(c))) * shape;
    d /= sqrt(1.0 + bend * bend);
  }
  if (uWake > 0.5 && uStops > 0.5) {
    // A front with a wake. From the front back: a pale line, the light colour, the vivid one,
    // then the deep one thinning out; ahead of it, a faint dark haze.
    float far = d * unit;
    vec2 at = s * uRes;
    float turn = uFrom > 3.5 ? atan(at.y - uOrigin.y, at.x - uOrigin.x) / (2.0 * PI) : cross;
    float uneven = 1.0 + uTones * (sin(turn * 2.0 * PI * 3.0 + uTime * 0.6) * 0.18 + sin(turn * 2.0 * PI * 7.0 - uTime * 0.4) * 0.08);
    float b = max(-far, 0.0) / (uWake * uneven);
    float a = max(far, 0.0) / (uWake * 0.3);
    vec3 wakeCol = b < 0.07 ? mix(uC3, uC2, b / 0.07) : b < 0.22 ? mix(uC2, uC1, (b - 0.07) / 0.15) : mix(uC1, uC0, clamp((b - 0.22) / 0.4, 0.0, 1.0));
    float wakeA = step(far, 0.0) * min(0.9 * exp(-b * 4.5) + 0.35 * (1.0 - smoothstep(0.35, 1.0, b)), 1.0);
    float hazeA = step(0.0, far) * 0.45 * exp(-a * a * 1.6);
    vec3 rgb = uC0 * 0.45 * hazeA + wakeCol * wakeA;
    float alpha = hazeA + wakeA;

    // Specks of light in the wake, each in a cell of its own, coming and going.
    vec2 cell = floor(at / (16.0 * uDpr));
    float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    vec2 spot = (cell + 0.2 + 0.6 * vec2(fract(h * 17.0), fract(h * 71.0))) * 16.0 * uDpr;
    float speck = step(1.0 - uDots * 0.35, h) * (1.0 - smoothstep(0.5 * uDpr, 1.5 * uDpr, distance(at, spot)));
    speck *= (0.5 + 0.5 * sin(uTime * 3.0 + h * 40.0)) * step(far, 0.0) * (1.0 - smoothstep(0.1, 1.0, b));
    rgb = rgb * (1.0 - speck) + vec3(speck);
    alpha = alpha * (1.0 - speck) + speck;

    // The colour it leaves on the edges of the screen: pale as it arrives, then vivid, then deep, then gone.
    float behindIt = max(-d, 0.0);
    float inset = min(min(at.x, uRes.x - at.x), min(at.y, uRes.y - at.y)) / max(uEdge, 1.0);
    float age = clamp(behindIt / uLinger, 0.0, 1.0);
    vec3 rimCol = age < 0.12 ? mix(uC3, uC2, age / 0.12) : age < 0.4 ? mix(uC2, uC1, (age - 0.12) / 0.28) : mix(uC1, uC0, (age - 0.4) / 0.6);
    rimCol = mix(rimCol, uC0, clamp(inset * 0.6, 0.0, 1.0));
    float rimA = exp(-inset * inset) * smoothstep(0.0, 0.04, behindIt) * (1.0 - smoothstep(0.55, 1.0, age)) * step(0.5, uEdge);
    rgb = rgb * (1.0 - rimA) + rimCol * rimA;
    alpha = alpha * (1.0 - rimA) + rimA;

    // The line at the front, over all of it.
    float line = 0.85 * exp(-far * far / (uLine * uLine));
    rgb = rgb * (1.0 - line) + mix(uC3, vec3(1.0), 0.6) * line;
    alpha = alpha * (1.0 - line) + line;

    float k = min(uAlpha, 1.0);
    gl_FragColor = dusked(vec4(rgb * uBrightness * k, alpha * k) * clear);
    return;
  }

  float band = exp(-d * d * uTight);

  // The slope of the crest, as if it stood up from the page: the colours turn with it.
  float slope = -2.0 * d * uTight * band;
  vec3 N = normalize(vec3(0.0, -slope * 0.18, 1.0));

  // A short, faint wake behind the crest, and a halo while it is mid-screen.
  float behind = max(-d, 0.0);
  float trail = smoothstep(0.0, 0.08, behind) * (1.0 - smoothstep(0.12, 0.65, behind)) * 0.10;
  float halo = exp(-d * d * 2.5) * 0.05 * 4.0 * uProgress * (1.0 - uProgress);
  // The colour it leaves on the edges of the screen, where it has passed.
  vec2 px = s * uRes;
  float inset = min(min(px.x, uRes.x - px.x), min(px.y, uRes.y - px.y)) / max(uEdge, 1.0);
  float rim = exp(-inset * inset) * smoothstep(0.0, 0.12, behind) * step(0.5, uEdge);
  float intensity = clamp(max(band, trail) + halo * (1.0 - band) + rim, 0.0, 1.0);

  float ripple = sin(cross * 12.0 + uv.y * 3.0 + uTime * 0.40) * 0.015;
  float t = N.y * 0.08 + uv.y * 0.90 + cross * 0.16 + ripple + uHue + uTime * 0.04;
  // Several tones at once: the colours run across the band, front to back, and drift along it.
  float along = uFrom > 3.5 ? atan(s.y * uRes.y - uOrigin.y, s.x * uRes.x - uOrigin.x) / (2.0 * PI) : cross;
  t += uTones * (d * 2.4 + sin(along * 2.0 * PI * 2.0 + uTime * 0.30) * 0.14 + sin(along * 2.0 * PI * 5.0 - uTime * 0.22) * 0.06);
  // Neighbouring hues run into one another instead of standing in lanes (less so with tones on: they would run into one).
  float near = mix(0.18, 0.05, clamp(uTones, 0.0, 1.0));
  vec3 col = (pal(t) * 0.50 + pal(t - near) * 0.25 + pal(t + near) * 0.25) * uBrightness;

  vec3 H = normalize(normalize(vec3(0.35, 0.55, 0.9)) + vec3(0.0, 0.0, 1.0));
  float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 3.0);
  float spec = pow(clamp(dot(N, H), 0.0, 1.0), 80.0);

  // Weaker as it comes on and as it leaves the screen.
  float entry = mix(0.2, 1.0, 4.0 * uProgress * (1.0 - uProgress));
  float bodyA = intensity * uAlpha * entry;
  float high = band * uAlpha * entry * uSwell;
  vec3 emit = (col * fresnel * 0.55 + vec3(spec) * 1.1) * high;
  gl_FragColor = dusked(vec4(col * bodyA + emit, min(bodyA + (fresnel * 0.4 + spec * 0.9) * high, 1.0)) * clear);
}`;oo=393*852,io=9e6,so={anticipation:0,pull:0,inhale:0,gatherGlow:0,gatherDots:0};lo=t=>{let[e,n,o]=tr(t);return[e*255,n*255,o*255]},Fn=(t,e,n)=>[t[0]+(e[0]-t[0])*n,t[1]+(e[1]-t[1])*n,t[2]+(e[2]-t[2])*n];ut=t=>t*t*(3-2*t),er=t=>1-(1-t)**3,tr=t=>{let e=t.replace("#",""),n=parseInt(e.length===3?e.replace(/./g,"$&$&"):e,16)||0;return[(n>>16)/255,(n>>8&255)/255,(n&255)/255]},Yt=t=>new Promise(e=>setTimeout(e,t));vt=!1,ea=()=>typeof document<"u"&&!document.hidden&&typeof document.startViewTransition=="function"&&!matchMedia("(prefers-reduced-motion: reduce)").matches,ta=(t,e,n,o)=>Da(t,{span:e??Math.min(innerWidth,innerHeight),keep:n,above:o,skip:n&&(r=>r===n)});Ut=null});var po={look:"band",gather:620,hold:1,strike:1,snap:440,release:220,run:2700,tight:28,curve:.12,alpha:1.1,brightness:1.15,dim:1.15,swell:.15,tones:0,soft:1.2,dusk:.09},go={dark:{a:[.6845,.4668,.5485],b:[.3523,.3275,.4449],c:[.5,.5,.5],d:[.8777,.2144,.525]},light:{a:[.2145,.5587,.8347],b:[.258,.2285,.173],c:[.5,.5,.5],d:[.3511,.9302,.6401]}},sr=()=>Promise.resolve().then(()=>(ir(),or)),Bo=()=>{sr().catch(()=>{})};function Do(t,e,n){if(!e||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches){n();return}sr().then(({sweepFrom:o,sweepPage:r})=>{let{at:i,keep:d,above:u}=o(e,"center");r({at:i,keep:d,above:u,from:"top",colors:null,tune:{...po,palette:go[t]},work:Promise.resolve(),change:n})||n()},n)}export{go as THEME_PALETTE,po as THEME_TURN,sr as loadThemeSweep,Do as turnGlassTheme,Bo as warmThemeSweep};
