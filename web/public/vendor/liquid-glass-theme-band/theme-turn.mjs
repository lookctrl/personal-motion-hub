var ga=Object.defineProperty;var dr=(t,e,n)=>e in t?ga(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n;var Xt=(t,e,n)=>()=>{if(n)throw n[0];try{return t&&(e=t(t=0)),e}catch(o){throw n=[o],o}};var fr=(t,e)=>{for(var n in e)ga(t,n,{get:e[n],enumerable:!0})};var Ae=(t,e,n)=>dr(t,typeof e!="symbol"?e+"":e,n);function At(t,e){let n=[],o=0,r=0;for(let i=0;i<t.length;i++){let h=t[i];h==="("?o++:h===")"?o--:h===e&&o===0&&(n.push(t.slice(r,i)),r=i+1)}return n.push(t.slice(r)),n.map(i=>i.trim()).filter(Boolean)}function qt(t,e){if(!t)return e/2;let n=/^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(t);return n?e*Number(n[1])/100+(n[2]==="-"?-1:1)*Number(n[3]):/^-?[\d.]/.test(t)?rn(t,e):t==="left"||t==="top"?0:t==="right"||t==="bottom"?e:e/2}function Wn(t,e,n){let[o,r,i,h]=At(t," ");return h?[o==="right"?e-qt(r,e):qt(r,e),i==="bottom"?n-qt(h,n):qt(h,n)]:((o==="top"||o==="bottom"||r==="left"||r==="right")&&([o,r]=[r,o]),[qt(o,e),qt(r,n)])}function Vt(t,e=""){let n=ba.get(t);if(n&&n.key===e)return n.ok;let o=!1;try{let r=document.createElement("canvas");r.width=r.height=1;let i=r.getContext("2d",{willReadFrequently:!0});i&&(i.drawImage(t,0,0,1,1),i.getImageData(0,0,1,1),o=!0)}catch{}return ba.set(t,{key:e,ok:o}),o}function Hn(t,e){if(t.complete)return t.naturalWidth>0;if(!e)return!1;let n=In.get(t);if(!n){let o=n=new Set;In.set(t,o),t.addEventListener("load",()=>{In.delete(t),o.forEach(r=>r())},{once:!0})}return n.add(e),!1}function Ra(t){let e=vn.get(t);return e||(vn.size>200&&vn.clear(),e=new Image,mr(t)||(e.crossOrigin="anonymous"),e.decoding="async",e.src=t,vn.set(t,e)),e}function wa(t,e,n,o,r,i,h){let u=h.objectFit,l=r.w,d=r.h;if(u!=="fill"){let R=Math.min(r.w/n,r.h/o),C=u==="cover"?Math.max(r.w/n,r.h/o):u==="none"?1:u==="scale-down"?Math.min(1,R):R;l=n*C,d=o*C}let[f,m]=Wn(h.objectPosition,r.w-l,r.h-d),y=i>0||l>r.w+.5||d>r.h+.5;y&&(t.save(),t.beginPath(),t.roundRect(r.x,r.y,r.w,r.h,i),t.clip()),t.drawImage(e,r.x+f,r.y+m,l,d),y&&t.restore()}function pr(t,e,n,o,r,i){if(va)return;let h=`${n}|${i}|${Math.round(o.w)}x${Math.round(o.h)}`,u=xa.get(e);if(!u||u.key!==h){let l=e.cloneNode(!0),d=[e,...e.querySelectorAll("*")],f=[l,...l.querySelectorAll("*")];d.forEach((y,R)=>{let C=getComputedStyle(y),P=f[R];P.removeAttribute("class"),P.style.fill=C.fill,P.style.stroke=C.stroke,P.style.animation="none"}),l.setAttribute("xmlns","http://www.w3.org/2000/svg"),l.setAttribute("width",String(o.w)),l.setAttribute("height",String(o.h)),l.style.color=n;let m=new Image;m.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(l))}`,u={key:h,image:m},xa.set(e,u)}Hn(u.image,r)&&(Vt(u.image)?t.drawImage(u.image,o.x,o.y,o.w,o.h):va=!0)}function ya(t,e){let n=[];for(let o of t){let r=At(o," "),i=[];for(;r.length&&/^-?[\d.]+(%|px)$/.test(r[r.length-1]);)i.unshift(r.pop());if(!r.length)continue;let h=r.join(" ").replace(/currentcolor/gi,e);i.length||n.push({color:h,at:null,px:!1});for(let u of i)n.push({color:h,at:parseFloat(u),px:u.endsWith("px")})}return n.length>1?n:null}function gr(t,e){let n=/^url\((['"]?)(.*)\1\)$/.exec(t);if(n)return{kind:"url",src:n[2]};let o=/^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(t);if(!o)return null;let r=!!o[1],i=At(o[3],","),h=i[0]??"",u=h.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i,"").trim(),l=u===""&&h!=="";if(o[2]==="linear"){let C=Math.PI,P="",O=l;if(/^to\s/.test(u)){let M=/top/.test(u)?"t":/bottom/.test(u)?"b":"",A=/left/.test(u)?"l":/right/.test(u)?"r":"";M&&A?P=M+A:C={t:0,r:Math.PI/2,b:Math.PI,l:Math.PI*1.5}[M||A]??Math.PI,O=!0}else if(/^-?[\d.]+(deg|grad|rad|turn)$/.test(u)){let M=parseFloat(u);C=u.endsWith("turn")?M*Math.PI*2:u.endsWith("grad")?M*Math.PI/200:u.endsWith("rad")?M:M*Math.PI/180,O=!0}let F=ya(O?i.slice(1):i,e);return F&&{kind:"linear",repeating:r,stops:F,angle:C,corner:P}}let d=l||/^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(u),[f="",m="center"]=d?u.split(/\s*\bat\s+/):[],y=f.match(/-?[\d.]+(px|%)/g)??[],R=ya(d?i.slice(1):i,e);return R&&{kind:"radial",repeating:r,stops:R,circle:/circle/.test(f)||y.length===1,extent:/(closest|farthest)-(side|corner)/.exec(f)?.[0]??"farthest-corner",size:y,at:m}}function br(t){let e=t.backgroundImage,n=/currentcolor/i.test(e)?`${e}|${t.color}`:e,o=yn.get(n);return o||(yn.size>300&&yn.clear(),o=At(e,",").map(r=>gr(r,t.color)),yn.set(n,o)),o}function Ma(t){let e=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(t);if(e)return`rgba(${e[1]}, ${e[2]}, ${e[3]}, 0)`;let n=/^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(t);return n?`${n[1]} / 0)`:t}function Sa(t,e,n,o=1){let r=t.map(f=>f.at===null?null:f.px?f.at/Math.max(e,1e-6):f.at/100);r[0]===null&&(r[0]=0),r[r.length-1]===null&&(r[r.length-1]=1);for(let f=1;f<r.length;f++){if(r[f]===null){let m=f;for(;r[m]===null;)m++;let y=r[f-1],R=Math.max(r[m],y);for(let C=f;C<m;C++)r[C]=y+(R-y)*(C-f+1)/(m-f+1)}r[f]=Math.max(r[f],r[f-1])}let i=[];t.forEach((f,m)=>{let y=r[m],R=t[m-1],C=t[m+1],P=!an(f.color),O=P&&!!R&&an(R.color),F=P&&!!C&&an(C.color);O&&i.push([y,Ma(R.color)]),F&&i.push([y,Ma(C.color)]),!O&&!F&&i.push([y,f.color])});let h=i[0][0],u=i[i.length-1][0],l=u-h;if(n&&l>1e-4){let f=Math.floor(-h/l),m=Math.ceil((o-h)/l)-f;if(m>200)return null;let y=i;i=[];for(let R=f;R<f+m;R++)for(let[C,P]of y)i.push([C+R*l,P]);h+=f*l,u=h+m*l}let d=Math.max(u-h,.02/Math.max(e,1e-6));return{from:h,to:h+d,stops:i.map(([f,m])=>[Math.min(1,Math.max(0,(f-h)/d)),m])}}function wr(t,e,n,o){if(e.kind==="linear"){let C=e.angle;if(e.corner){let _=Math.atan2(o,n);C={tr:_,br:Math.PI-_,bl:Math.PI+_,tl:-_}[e.corner]??_}let P=Math.sin(C),O=Math.cos(C),F=Math.abs(n*P)+Math.abs(o*O),M=Sa(e.stops,F,e.repeating);if(!M)return;let A=_=>n/2+P*F*(_-.5),E=_=>o/2-O*F*(_-.5),p=t.createLinearGradient(A(M.from),E(M.from),A(M.to),E(M.to));for(let[_,ee]of M.stops)p.addColorStop(_,ee);t.fillStyle=p,t.fillRect(0,0,n,o);return}let[r,i]=Wn(e.at,n,o),h=[Math.abs(r),Math.abs(n-r)],u=[Math.abs(i),Math.abs(o-i)],l=e.extent.startsWith("closest")?Math.min:Math.max,d=l(...h),f=l(...u);if(e.size.length?(d=rn(e.size[0],n),f=e.size[1]?rn(e.size[1],o):d):e.circle?d=f=e.extent.endsWith("corner")?Math.hypot(d,f):l(d,f):e.extent.endsWith("corner")&&(d*=Math.SQRT2,f*=Math.SQRT2),d<.01||f<.01)return;let m=Sa(e.stops,d,e.repeating,Math.hypot(Math.max(...h)/d,Math.max(...u)/f));if(!m)return;let y=Math.max(0,d*m.from),R=t.createRadialGradient(0,0,y,0,0,Math.max(d*m.to,y+.001));for(let[C,P]of m.stops)R.addColorStop(C,P);t.save(),t.translate(r,i),t.scale(1,f/d),t.fillStyle=R,t.fillRect(-r,-i*d/f,n,o*d/f),t.restore()}function xr(t,e,n,o,r){let i=br(e),h=At(e.backgroundSize,","),u=At(e.backgroundPosition,","),l=At(e.backgroundRepeat,",");for(let d=i.length-1;d>=0;d--){let f=i[d];if(!f)continue;let m=null,y=n.w,R=n.h;if(f.kind==="url"){if(m=Ra(f.src),!Hn(m,r)||!Vt(m))continue;y=m.naturalWidth,R=m.naturalHeight}let C=h[d%h.length]??"auto";if(C==="cover"||C==="contain"){let N=(C==="cover"?Math.max:Math.min)(n.w/y,n.h/R);y*=N,R*=N}else{let[N="auto",Z="auto"]=At(C," "),we=y/R;N!=="auto"&&(y=rn(N,n.w)),Z!=="auto"&&(R=rn(Z,n.h)),m&&N!=="auto"&&Z==="auto"&&(R=y/we),m&&N==="auto"&&Z!=="auto"&&(y=R*we)}if(!(y>=.5&&R>=.5))continue;let[P,O]=Wn(u[d%u.length]??"0% 0%",n.w-y,n.h-R),F=l[d%l.length]??"repeat",[M,A=M]=F.split(" "),E=F!=="repeat-y"&&M!=="no-repeat",p=F!=="repeat-x"&&A!=="no-repeat",_=n.x+P,ee=n.y+O,U=E?Math.floor((o.x-_)/y):0,W=E?Math.floor((o.x+o.w-_-.01)/y):0,he=p?Math.floor((o.y-ee)/R):0,le=p?Math.floor((o.y+o.h-ee-.01)/R):0;if(!((W-U+1)*(le-he+1)>400))try{for(let N=he;N<=le;N++)for(let Z=U;Z<=W;Z++)t.save(),t.translate(_+Z*y,ee+N*R),m?t.drawImage(m,0,0,y,R):wr(t,f,y,R),t.restore()}catch{t.restore()}}}function vr(t,e,n,o,r,i,h,u){let l=e.textContent??"",d=l.replace(/\s+/g," ").trim();if(!d)return;u.selectNodeContents(e);let f=[...u.getClientRects()].filter(A=>A.width>.5);if(!f.some(h))return;let m=n.textTransform;m==="uppercase"?d=d.toLocaleUpperCase(i):m==="lowercase"?d=d.toLocaleLowerCase(i):m==="capitalize"&&(d=d.replace(/(^|\s)(\S)/g,(A,E,p)=>E+p.toUpperCase()));let y=n.direction==="rtl";t.font=`${n.fontStyle} ${n.fontWeight} ${n.fontSize} ${n.fontFamily}`,"letterSpacing"in t&&(t.letterSpacing=n.letterSpacing==="normal"?"0px":n.letterSpacing),t.direction=y?"rtl":"ltr",t.textAlign="left",t.fillStyle=n.color,t.textBaseline="alphabetic";let R=t.measureText("Hg\u0130\u015F"),C=R.fontBoundingBoxAscent,P=R.fontBoundingBoxDescent,O=t.measureText(" ").width,F=d.split(" "),M=0;f.forEach((A,E)=>{let p="";if(E===f.length-1)p=F.slice(M).join(" ");else for(;M<F.length;){let U=p?`${p} ${F[M]}`:F[M];if(p&&t.measureText(U).width>A.width+1)break;p=U,M++}if(!p||!h(A))return;let _=E===0&&!y&&/^\s/.test(l)&&A.width-t.measureText(p).width>O*.5?O:0,ee=A.top-r+(A.height-(C+P))/2+C;t.fillText(p,A.left-o+_,ee)})}function yr(t,e,n,o){let r=t.getTransform(),i=r.a,h=r.d,u=Math.max(0,Math.floor(e.x*i+r.e)),l=Math.max(0,Math.floor(e.y*h+r.f)),d=Math.min(t.canvas.width,Math.ceil((e.x+e.w)*i+r.e))-u,f=Math.min(t.canvas.height,Math.ceil((e.y+e.h)*h+r.f))-l;if(d<1||f<1)return;let m=Math.ceil(o*i*3);dt??(dt=document.createElement("canvas")),dt.width=d+2*m,dt.height=f+2*m;let y=dt.getContext("2d");y&&(y.imageSmoothingEnabled=!1,y.drawImage(t.canvas,u,l,d,f,m,m,d,f),y.drawImage(dt,m,m,1,f,0,m,m,f),y.drawImage(dt,m+d-1,m,1,f,m+d,m,m,f),y.drawImage(dt,0,m,d+2*m,1,0,0,d+2*m,m),y.drawImage(dt,0,m+f-1,d+2*m,1,0,m+f,d+2*m,m),t.save(),t.beginPath(),t.roundRect(e.x,e.y,e.w,e.h,n),t.clip(),t.setTransform(1,0,0,1,0,0),t.globalAlpha=1,t.clearRect(u,l,d,f),t.filter=`blur(${o*i}px)`,t.drawImage(dt,u-m,l-m),t.restore())}function Mr(t,e){let n=t.position!=="static",o=(n||e)&&t.zIndex!=="auto"&&parseInt(t.zIndex,10)||0;return o?[o<0?0:3,o]:[n||t.opacity!=="1"||t.transform!=="none"||t.filter!=="none"||t.isolation==="isolate"||(t.backdropFilter||"none")!=="none"?2:1,0]}function Sr(t,e){if(!t||t==="none")return null;let n=/^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(t);if(n){let P=new Path2D;return P.addPath(new Path2D(n[1]),new DOMMatrix().translate(e.x,e.y)),P}let o=/^inset\((.*)\)$/s.exec(t);if(!o)return null;let[r,i=""]=o[1].split(/\s+round\s+/),h=(P,O)=>P.endsWith("%")?parseFloat(P)/100*O:parseFloat(P)||0,u=r.trim().split(/\s+/),l=h(u[0],e.h),d=h(u[1]??u[0],e.w),f=h(u[2]??u[0],e.h),m=h(u[3]??u[1]??u[0],e.w),y=Math.max(0,e.w-m-d),R=Math.max(0,e.h-l-f),C=new Path2D;return C.roundRect(e.x+m,e.y+l,y,R,Math.min(i?h(i.trim().split(/\s+/)[0],Math.min(y,R)):0,y/2,R/2)),C}function Rr(t){if(On?.of===t)return On.is;let e;try{e=Intl.getCanonicalLocales(t)[0]}catch{}return On={of:t,is:e},e}function Mn(t,e,n){let{origin:o,region:r,pinnedIn:i,skip:h,onStale:u,cacheKey:l=document.documentElement.className,found:d}=n,f=o.left,m=o.top,y=[],R=M=>!r||M.right>r.left&&M.left<r.right&&M.bottom>r.top&&M.top<r.bottom,C=Rr(document.documentElement.lang),P=document.createRange(),O=(M,A,E=!1,p=getComputedStyle(M),_)=>{if(h?.(M)||p.display==="none"||p.visibility==="hidden")return;let ee=A*Number(p.opacity);if(ee<.01)return;if(!E&&M!==e&&(p.position==="fixed"||p.position==="sticky")){y.push({element:M,opacity:A}),d?.pinned.push(M);return}let U=()=>{let N=/flex|grid/.test(p.display),Z=[];if(p.contentVisibility==="hidden")return;let we=M instanceof HTMLDetailsElement&&!M.open?M.querySelector(":scope > summary"):void 0;for(let ae of M.childNodes){if(we!==void 0&&ae!==we)continue;if(!(ae instanceof Element)){Z.push({node:ae,childStyle:null,layer:1,z:0});continue}let te=getComputedStyle(ae),q;if(te.position!=="fixed"&&te.position!=="sticky"&&te.display!=="contents"&&(q=ae.getBoundingClientRect(),Ea(q)||!R(q)))continue;let[me,Y]=Mr(te,N);Z.push({node:ae,childStyle:te,layer:me,z:Y,rect:q})}Z.sort((ae,te)=>ae.layer-te.layer||ae.z-te.z);for(let{node:ae,childStyle:te,rect:q}of Z)te?O(ae,ee,!1,te,q):ae.nodeType===Node.TEXT_NODE&&(t.globalAlpha=ee,vr(t,ae,p,f,m,C,R,P))};if(p.display==="contents"){U();return}let W=_??M.getBoundingClientRect();if(Ea(W)||!R(W))return;if(d){if(E)d.touched=!0;else if(!d.loose){let N=M.style;d.loose=p.animationName!=="none"||p.backgroundImage!=="none"&&p.backgroundAttachment.includes("fixed")||!!N&&!!(N.transform||N.translate||N.rotate||N.scale)}}let he={x:W.left-f,y:W.top-m,w:W.width,h:W.height},le=Sr(p.clipPath,he);le&&(t.save(),t.clip(le));try{F(M,p,W,he,ee,U)}finally{le&&t.restore()}},F=(M,A,E,p,_,ee)=>{let U=Math.min(parseFloat(A.borderTopLeftRadius)||0,E.width/2,E.height/2),W=/blur\(([\d.]+)px\)/.exec(A.backdropFilter);W&&yr(t,p,U,Number(W[1])),t.globalAlpha=_;let he=A.backgroundClip!=="text";if(he&&an(A.backgroundColor)&&(t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,U),t.fillStyle=A.backgroundColor,t.fill()),he&&A.backgroundImage!=="none"){let N={...p};r&&(N.x=Math.max(p.x,r.left-f),N.y=Math.max(p.y,r.top-m),N.w=Math.min(p.x+p.w,r.right-f)-N.x,N.h=Math.min(p.y+p.h,r.bottom-m)-N.y);let Z=A.backgroundAttachment.includes("fixed")?{x:-f,y:-m,w:innerWidth,h:innerHeight}:p;t.save(),t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,U),t.clip(),xr(t,A,Z,N,u),t.restore()}if(A.borderWidth!=="0px"){let N=Er.map(K=>({width:parseFloat(A[`border${K}Width`])||0,line:A[`border${K}Style`],color:A[`border${K}Color`]})),[Z,we,ae,te]=N.map(K=>K.width),q=N.every(K=>K.width===Z&&K.line===N[0].line&&K.color===N[0].color),me=[[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]],Y=[[p.x+te,p.y+Z],[p.x+p.w-we,p.y+Z],[p.x+p.w-we,p.y+p.h-ae],[p.x+te,p.y+p.h-ae]];N.forEach(({width:K,line:ve,color:ze},H)=>{if(!(!(K>0)||ve==="none"||!an(ze)||q&&H>0)){if(t.save(),t.beginPath(),q)t.roundRect(p.x+K/2,p.y+K/2,p.w-K,p.h-K,Math.max(0,U-K/2));else{let[Q,ne,v,$]=[me[H],me[(H+1)%4],Y[(H+1)%4],Y[H]];U>0&&(t.roundRect(p.x,p.y,p.w,p.h,U),t.clip(),t.beginPath());for(let[pe,at]of[$t(Q,$),$t(ne,v),$t(v,ne),$t($,Q)])t.lineTo(pe,at);t.clip(),t.beginPath();let xe=[(Q[0]+$[0])/2,(Q[1]+$[1])/2],Ce=[(ne[0]+v[0])/2,(ne[1]+v[1])/2];t.moveTo(...$t(xe,Ce)),t.lineTo(...$t(Ce,xe))}t.lineWidth=K,t.strokeStyle=ze,t.setLineDash(ve==="dashed"?[4,3]:[]),t.stroke(),t.restore()}})}if(M instanceof SVGSVGElement){pr(t,M,A.color,p,u,l);return}if(M instanceof HTMLCanvasElement){M.width&&M.height&&Vt(M)&&t.drawImage(M,p.x,p.y,p.w,p.h);return}if(M instanceof HTMLImageElement){let N=M.currentSrc||M.src;if(!N)return;let Z=M.complete&&M.naturalWidth&&Vt(M,N)?M:Ra(N);Hn(Z,u)&&Vt(Z,N)&&wa(t,Z,Z.naturalWidth,Z.naturalHeight,p,U,A);return}if(M instanceof HTMLVideoElement){M.readyState>=2&&M.videoWidth&&Vt(M,M.currentSrc)&&wa(t,M,M.videoWidth,M.videoHeight,p,U,A);return}let le=M!==e&&A.overflow!=="visible"&&M!==document.body&&M!==document.documentElement;le&&(t.save(),t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,U),t.clip()),ee(),le&&t.restore()};O(e,1);for(let M=0;M<y.length;M++){if(i){let A=y[M].element.getBoundingClientRect();if(!(A.right>i.left&&A.left<i.right&&A.bottom>i.top&&A.top<i.bottom))continue}O(y[M].element,y[M].opacity,!0)}t.globalAlpha=1}var an,rn,ba,In,mr,vn,xa,va,yn,dt,Er,$t,Ea,On,Xn=Xt(()=>{"use strict";an=t=>!!t&&t!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(t)&&!/\/\s*0\)$/.test(t);rn=(t,e)=>t.endsWith("%")?e*parseFloat(t)/100:parseFloat(t)||0;ba=new WeakMap;In=new WeakMap;mr=t=>{try{let e=new URL(t,location.href);return e.protocol==="data:"||e.protocol==="blob:"||e.origin===location.origin}catch{return!1}},vn=new Map;xa=new WeakMap,va=!1;yn=new Map;Er=["Top","Right","Bottom","Left"],$t=(t,e)=>[2*t[0]-e[0],2*t[1]-e[1]],Ea=t=>t.width<=0||t.height<=0||t.width<=1&&t.height<=1});function on(t,e,{omega:n,zeta:o},r){let i=t.x-e;if(o>.9995){let l=t.v+n*i,d=Math.exp(-n*r);t.x=e+(i+l*r)*d,t.v=(t.v-n*l*r)*d}else{let l=n*Math.sqrt(1-o*o),d=(t.v+o*n*i)/l,f=Math.exp(-o*n*r),m=Math.cos(l*r),y=Math.sin(l*r),R=(i*m+d*y)*f;t.x=e+R,t.v=f*l*(d*m-i*y)-o*n*R}let h=Math.max(1,Math.abs(e)),u=Math.abs(t.x-e)<5e-4*h&&Math.abs(t.v)<.005*h;return u&&(t.x=e,t.v=0),!u}function kr(t){return ft.on?Math.min(Math.max(ft.reach*t,ft.reachMin),Math.max(ft.reachMin,ft.reachMax)):0}function ka(t,e,n=.55){return e>0?Math.sign(t)*e*(1-1/(Math.abs(t)*n/e+1)):0}function Rn(t){for(let e=t;e;e=e.parentElement){let n=getComputedStyle(e).backgroundColor;if(Ar(n))return n}return getComputedStyle(document.documentElement).colorScheme.includes("dark")?"black":"white"}function Fr(){let t=document.createElement("canvas"),e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!e)return null;let n=(a,s)=>{let w=e.createShader(a);return w?(e.shaderSource(w,s),e.compileShader(w),w):null},o=n(e.VERTEX_SHADER,Lr),r=n(e.FRAGMENT_SHADER,Pr),i=e.createProgram();if(!o||!r||!i)return null;if(e.attachShader(i,o),e.attachShader(i,r),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS)){for(let a of[o,r])e.getShaderParameter(a,e.COMPILE_STATUS)||console.warn("[liquid-glass] shader failed to compile",e.getShaderInfoLog(a));return null}e.useProgram(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let h=e.getAttribLocation(i,"a");e.enableVertexAttribArray(h),e.vertexAttribPointer(h,2,e.FLOAT,!1,0,0);let u=()=>{let a=document.createElement("canvas");return{canvas:a,ctx:a.getContext("2d")}},l=a=>{e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,a?e.LINEAR_MIPMAP_LINEAR:e.LINEAR)},d=a=>{let s=e.createTexture();return e.bindTexture(e.TEXTURE_2D,s),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),l(a),a&&e.generateMipmap(e.TEXTURE_2D),s},f=u(),m=(a,s,w,b)=>{let c=s.width,g=s.height;if(!a.tex||a.w!==c||a.h!==g?(a.tex&&e.deleteTexture(a.tex),a.tex=e.createTexture(),e.bindTexture(e.TEXTURE_2D,a.tex),l(w),e.texStorage2D(e.TEXTURE_2D,w?Math.floor(Math.log2(Math.max(c,g)))+1:1,e.RGBA8,c,g),a.w=c,a.h=g,b=null):e.bindTexture(e.TEXTURE_2D,a.tex),b&&f.ctx){let x=Math.min(c,Math.max(f.canvas.width,b.w)),k=Math.min(g,Math.max(f.canvas.height,b.h));(f.canvas.width!==x||f.canvas.height!==k)&&(f.canvas.width=x,f.canvas.height=k),b={x:Math.min(b.x,c-x),y:Math.min(b.y,g-k),w:x,h:k};let T=f.ctx;T.globalCompositeOperation="copy",T.imageSmoothingEnabled=!1,T.drawImage(s,b.x,b.y,b.w,b.h,0,0,b.w,b.h),e.texSubImage2D(e.TEXTURE_2D,0,b.x,g-b.y-b.h,e.RGBA,e.UNSIGNED_BYTE,f.canvas)}else b=null,e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,s);return w&&e.generateMipmap(e.TEXTURE_2D),b??null},y=u(),R=u();if(!y.ctx||!R.ctx)return null;let C=12,P=new Map,O=0,F=(a,s)=>{let w=u();return w.canvas.width=a,w.canvas.height=s,w},M=(a,s,w,b)=>{let c=`${a}x${s}|${w}x${b}`,g=P.get(c);if(!g){if(P.size>=C){let x="",k=1/0;for(let[D,S]of P)S.used<k&&([x,k]=[D,S.used]);let T=P.get(x);for(let D of T?[T.back,T.front]:[])D&&(D.canvas.width=D.canvas.height=0);P.delete(x)}P.set(c,g={back:F(a,s),front:null,used:0})}return w&&!g.front&&(g.front=F(w,b)),g.used=++O,g},A={most:2},E=(a,s)=>{let w=a.refraction;if(!w||a.blob?.material||z(w.blurMix??1)<1)return 0;let b=Math.max(0,w.blur??0)*Math.min(1,Math.max(.05,a.tune?.frostEdge??1))*s;return b>0?z(Math.floor(Math.log2(b*.8)-.5),0,A.most):0},p=new Map,_=u();if(!_.ctx)return null;let ee=[],U=new Map,W=.5,he=400,le=2e3,N=!1,Z=!1,we={back:d(!0),front:d(!1)};e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,we.front),e.activeTexture(e.TEXTURE0);let ae=120;e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.uniform1i(e.getUniformLocation(i,"uBack"),0),e.uniform1i(e.getUniformLocation(i,"uFront"),1),e.uniform1i(e.getUniformLocation(i,"uAround"),2);let te={area:15e4,sigma:5,texel:2.5,most:3};e.uniform1i(e.getUniformLocation(i,"uFrostPic"),3);let q=e.getUniformLocation(i,"uFrostPass"),me=0,Y={tex:null,fbo:null,w:0,h:0,broken:!1},K=(a,s)=>{if(Y.broken)return!1;if(Y.tex&&Y.w>=a&&Y.h>=s)return!0;let w=Math.max(Y.w,a),b=Math.max(Y.h,s);return Y.tex&&e.deleteTexture(Y.tex),Y.tex=e.createTexture(),e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,Y.tex),l(!1),e.texStorage2D(e.TEXTURE_2D,1,e.RGBA8,w,b),Y.fbo??(Y.fbo=e.createFramebuffer()),e.bindFramebuffer(e.FRAMEBUFFER,Y.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,Y.tex,0),Y.broken=e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE,e.bindFramebuffer(e.FRAMEBUFFER,null),Y.w=w,Y.h=b,!Y.broken},ve=new Map,ze=a=>(ve.has(a)||ve.set(a,e.getUniformLocation(i,a)),ve.get(a)??null),H=[],Q=[],ne=[],v=(a,s,w,b,c)=>{Q.push(a),ne.push(w===void 0?1:b===void 0?2:c===void 0?3:4),H.push(s,w??0,b??0,c??0)},$=new Map,xe=()=>{for(let a=0;a<Q.length;a++){let s=a*4,w=H[s],b=H[s+1],c=H[s+2],g=H[s+3],x=$.get(Q[a]);if(x&&x[0]===w&&x[1]===b&&x[2]===c&&x[3]===g)continue;x?[x[0],x[1],x[2],x[3]]=[w,b,c,g]:$.set(Q[a],x=[w,b,c,g]);let k=ze(Q[a]);ne[a]===1?e.uniform1f(k,w):ne[a]===2?e.uniform2f(k,w,b):ne[a]===3?e.uniform3f(k,w,b,c):e.uniform4f(k,w,b,c,g)}},Ce=new WeakMap,pe=new Set,at=window.matchMedia("(prefers-reduced-motion: reduce)"),ge=!1,Ye=document.createElement("canvas");Ye.width=Ye.height=1;let Je=Ye.getContext("2d",{willReadFrequently:!0}),mt=/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i,ct=new Map,Mt=a=>{if(!Je)return[1,1,1,1];let s=mt.test(a)&&!/currentcolor/i.test(a),w=s?ct.get(a):void 0;if(w)return[w[0],w[1],w[2],w[3]];let b=document.createElement("span");b.style.color=a,document.body.appendChild(b);let c=getComputedStyle(b).color;b.remove(),Je.clearRect(0,0,1,1),Je.fillStyle=c,Je.fillRect(0,0,1,1);let[g,x,k,T]=Je.getImageData(0,0,1,1).data;return s&&(ct.size>400&&ct.clear(),ct.set(a,[g/255,x/255,k/255,T/255])),[g/255,x/255,k/255,T/255]},ye={x:0,y:0,active:!1,moved:!1,mix:0},ie={x:0,y:0,over:null,id:-1},Ne=new Map,pt=!1,be=a=>a.canvas.parentElement,Ct=a=>!!a.blob&&Math.abs(ie.x-(a.sx-a.bodyX+a.blob.x))<=a.blob.hx&&Math.abs(ie.y-(a.sy+a.blob.y))<=a.blob.hy,gt=(a,s)=>{if((Math.abs(ie.x-s.sx)>s.hx||Math.abs(ie.y-s.sy)>s.hy)&&!Ct(s))return!1;if(s.free)return!0;let w=be(a);return!!w&&ie.over instanceof Node&&w.contains(ie.over)&&!w.matches(':disabled, [data-disabled], [aria-disabled="true"]')},Qe=a=>{let s=be(a);for(let[w,b]of Ne){let c=be(w);if(w!==a&&!b.free&&w.visible&&s&&c&&c!==s&&s.contains(c)&&gt(w,b))return!1}return!0},ht=(a,s,w)=>{let b=Ne.get(a);if(!b)return!1;let c=b.press||b.key,g=qe.on&&c?qe.press:0;if(w){let x=b.glow.x!==g;return b.glow.x=g,b.glow.v=0,x}return on(b.glow,g,c?{omega:2*Math.PI/Math.max(qe.rise,.01),zeta:z(1-qe.riseBounce,.05,1)}:{omega:2*Math.PI/Math.max(qe.fade,.01),zeta:1},s)},et=":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])",Be=new Map,Ke=(a,s=!1)=>{if(s)return{...Ke(a),...Tr};if(a<=0)return sn;if(a>=1)return $n;let w={...sn};for(let b of Object.keys(w))w[b]=Aa(sn[b],$n[b],a);return w},je=(a,s,w,b,c,g=!1,x=!1)=>{let k=be(a);if(!k)return null;let T=Be.get(a);T||Be.set(a,T={glow:{x:0,v:0},spread:{x:0,v:0},x:0,y:0,hold:0,level:0,small:0,height:0,by:-1,key:!1,choice:!1,halo:!1,brief:!1});let D=k.getBoundingClientRect();T.glow.x<.08&&(T.spread.x=T.spread.v=0),T.x=s===void 0?0:z(s-(D.left+D.width/2),-D.width/2,D.width/2),T.y=w===void 0?0:z(w-(D.top+D.height/2),-D.height/2,D.height/2),T.choice=!!b,T.halo=g,T.brief=x,T.height=(b??c??k).offsetHeight,T.small=b?0:1-Sn(2,2.4,(c??k).offsetWidth/Math.max(T.height,1));let S=Ke(T.small,T.brief);return T.level=Math.min(Math.max(T.glow.x,0)+(b?S.select:1),S.stack),T.hold=S.hold,Le(),T},tt=(a,s,w)=>{let b=Be.get(a);if(!b)return!1;if(w){let D=b.glow.x!==0;return b.glow.x=b.glow.v=b.spread.x=b.spread.v=b.hold=0,D}let c=b.by!==-1||b.key||b.hold>0,g=b.hold>0;b.hold=Math.max(0,b.hold-s);let x=Ke(b.small,b.brief),k=on(b.glow,c?b.level:0,{omega:c?x.riseSpeed:x.fadeSpeed,zeta:1},s),T=on(b.spread,c||b.glow.x>.004?1:0,{omega:x.spreadSpeed,zeta:1},s);return g||k||T&&b.glow.x>.004},bt=a=>{let s=Be.get(a);if(!s||s.glow.x<=.004)return;let w=Ke(s.small,s.brief),b=Math.max(.5,a.grow??1),c=z(s.spread.x),g=s.choice?w.selectReach+w.selectSpread*c:w.reach+w.spread*c;return{x:s.x/b,y:s.y/b,r:s.height*g,amount:Math.max(0,s.glow.x)*w.amount,blob:1,halo:s.halo?{around:"body",amount:w.halo}:void 0}},_e=new Map,St=a=>{let s=_e.get(a);return s||_e.set(a,s={x:{x:0,v:0},y:{x:0,v:0},by:null,driftX:0,driftY:0,own:null,moved:"",scaled:""}),s},Lt=(a,s)=>{let w=a.getBoundingClientRect();return{x:w.left+w.width/2-s.x.x,y:w.top+w.height/2-s.y.x}},Et=(a,s)=>{s.by=null,a.held=!1},Pt=(a,s,w)=>{let b=_e.get(a);if(!b&&a.grow===void 0)return!1;let c=be(a);if(!c)return!1;let g=b??St(a);g.by&&(a.pull!==!0||!Te.on)&&Et(a,g);let x=1,k=1,T=!1;if(w)g.x.x=g.x.v=g.y.x=g.y.v=g.driftX=g.driftY=0;else if(g.by||g.x.x!==0||g.y.x!==0||g.x.v!==0||g.y.v!==0||g.driftX!==0||g.driftY!==0){let Ie=Math.max(c.offsetWidth,1),Ue=Math.max(c.offsetHeight,1),Fe=Math.max(Ie,Ue),De=Fe<=Te.smallUntil,ot=0,Tt=0,ue=g.by;if(ue){let Ge=Lt(c,g),Ht=De?ue.nowX-ue.x-(Ge.x-ue.cx):ue.nowX-z(ue.nowX,Ge.x-Ie/2,Ge.x+Ie/2),ke=De?ue.nowY-ue.y-(Ge.y-ue.cy):ue.nowY-z(ue.nowY,Ge.y-Ue/2,Ge.y+Ue/2),nt=De?Te.smallReach+Te.smallReachPerPx*Fe:Math.min(Te.reachMax,Te.reach+Te.reachPerPx*Fe);ot=ka(Ht,nt,Te.resistance),Tt=ka(ke,nt,Te.resistance),s>0&&(g.driftX+=((Ge.x-ue.lastX)/s-g.driftX)*Math.min(1,s*Te.driftIn),g.driftY+=((Ge.y-ue.lastY)/s-g.driftY)*Math.min(1,s*Te.driftIn)),ue.lastX=Ge.x,ue.lastY=Ge.y}else g.driftX=Math.abs(g.driftX)<1?0:g.driftX*Math.exp(-s*Te.driftOut),g.driftY=Math.abs(g.driftY)<1?0:g.driftY*Math.exp(-s*Te.driftOut);let it=ue?{omega:2*Math.PI/(Te.follow+Te.followPerPx*ue.size),zeta:1}:{omega:2*Math.PI/Te.release,zeta:1-Te.releaseBounce},gn=on(g.x,ot,it,s),Gt=on(g.y,Tt,it,s),bn=De?Te.smallStretchMax:Te.stretchMax,Qt=(Ge,Ht,ke)=>Math.min(bn,Te.stretch*Math.abs(Ge.x)/Ht+Te.stretchPerSpeed*Math.abs(Ge.v)+Te.stretchPerDrift*Math.abs(ke)),en=Qt(g.x,Ie,g.driftX),tn=Qt(g.y,Ue,g.driftY);x=(1+en)/Math.sqrt(1+tn),k=(1+tn)/Math.sqrt(1+en),T=!!ue||gn||Gt||g.driftX!==0||g.driftY!==0}let D=Math.abs(g.x.x)>.01||Math.abs(g.y.x)>.01,S=`${g.x.x.toFixed(3)}px`,j=`${g.y.x.toFixed(3)}px`,X=D?g.own?`calc(${g.own[0]} + ${S}) calc(${g.own[1]??"0px"} + ${j})`:`${S} ${j}`:"",G=a.grow??1,de=Math.abs(x-1)<1e-4&&Math.abs(k-1)<1e-4,Pe=de?G===1?"":G.toFixed(4):`${(G*x).toFixed(5)} ${(G*k).toFixed(5)}`;(X!==g.moved||Pe!==g.scaled)&&(T=!0),X!==g.moved&&(c.style.translate=g.moved=X),Pe!==g.scaled&&(c.style.scale=g.scaled=Pe);let Ee=a.pulled??(a.pulled={x:0,y:0,sx:1,sy:1});return Ee.x=D?g.x.x:0,Ee.y=D?g.y.x:0,Ee.sx=de?1:x,Ee.sy=de?1:k,T},Ft=a=>{let s=ye.x-a.screenX,w=ye.y-a.screenY,b=Math.hypot(s,w),c=a.cursorLight?ye.mix:0;return{aim:c>0&&b>.5?Math.round(Math.atan2(w,s)*(360/Math.PI))*Math.PI/360:-Math.PI/2,mix:c}},L=(a,s)=>{let w=qe.on&&s.pointerLight!==!1?z(a.glow.x):0;if(w<=0)return null;let b=.2126*s.surface[0]+.7152*s.surface[1]+.0722*s.surface[2],c=a.onBlob&&a.blob?Math.max(a.blob.hx,a.blob.hy):Math.max(s.hx,s.hy),g=z(qe.size*2*c,qe.sizeMin,Math.max(qe.sizeMin,qe.sizeMax));return[a.x,a.y,g,w*z(Aa(qe.strengthDark,qe.strength,Sn(.25,.6,b)))]},V=4,J=Array.from({length:V},(a,s)=>["uNear","uNearShape","uNearTint","uNearLine","uNearLook","uNearShade","uNearMirror","uNearGlow","uNearLight"].map(w=>`${w}[${s}]`)),oe=Array.from({length:V},(a,s)=>`uNearPair[${s}]`),fe=J[0].length*4+2,Me=a=>a.refraction?a.strength*Math.max(0,a.tune?.mirror??1)*z((1-a.refraction.frost)/.4):0,re=a=>{let s=a.reflection?z(a.reflection.height*ce.reach,ce.reachMin,Math.max(ce.reachMin,ce.reachMax)):0;return{deep:Math.max(.01,ce.depth)*Math.max(1,Math.min(a.hx,a.hy,s||1/0)),reach:Me(a)>0&&a.reflection?s:0,soft:Math.max(0,ce.soft)*s}},I=new Map,se=new Set,Se=!1,rt=(a,s)=>{let w=be(a);if(!w||!s||s.width<2||s.height<2)return null;let b=s.scale&&s.scale>0?s.scale:1,c=Math.max(0,Math.min(s.radius,s.hx-.5,s.hy-.5)),g=s.refraction?(s.band??0)*s.unit:0;return{v:a,m:s,host:w,g:b,sx:s.screenX,sy:s.screenY,x:s.screenX+s.bodyX*b,y:s.screenY,hx:Math.max(s.hx,.5*s.unit)*b,hy:Math.max(s.hy,.5*s.unit)*b,r:c*b,fr:Math.min(Math.max(c,g),Math.max(0,Math.min(s.hx,s.hy)-.5))*b,rest:Cr*s.unit*b,du:s.unit*b}},Bt=(a,s,w,b,c)=>{let g=1/a.du,x=s.m,k=x.refraction,T=x.border?Math.max(0,x.borderWidth??1):0,D=x.border??x.color;c.push((s.x-a.sx)*g,(s.y-a.sy)*g,s.hx*g,s.hy*g),c.push(s.r*g,s.fr*g,Math.max(w*g,.001),Math.max(x.bevel,2)*s.du*g),c.push(x.color[0],x.color[1],x.color[2],k?z(k.frost):0),c.push(D[0],D[1],D[2],T>0?z(x.borderAlpha??1):0),c.push((k?.refract??0)*s.du*g,k?1:0,T*s.g*g,Ft(x).aim),c.push(x.shadow*x.strength,x.shadowSoftness*s.du*g,x.shadowOffset*s.du*g,s.du*g);let S=re(x),j=Me(a.m);c.push(S.deep*s.g*g,S.reach*s.g*g,S.soft*s.g*g,j>0?Me(x)/j:0);let X=x.glow??bt(s.v);X?c.push((s.sx+X.x*s.g-a.sx)*g,(s.sy+X.y*s.g-a.sy)*g,X.r*s.g*g,Math.max(0,X.amount)):c.push(0,0,1,0);let G=Ne.get(s.v),de=G?L(G,x):null;de?c.push((s.sx+de[0]*s.g-a.sx)*g,(s.sy+de[1]*s.g-a.sy)*g,de[2]*s.g*g,de[3]):c.push(0,0,1,0),c.push(a.host.compareDocumentPosition(s.host)&Node.DOCUMENT_POSITION_FOLLOWING?1:0,b)},Dt=a=>{let s=[],w=new Set;for(let x of pe){if(x.button!==!0||!x.visible)continue;w.add(x);let k=a.get(x);k===void 0&&a.set(x,k=x.lens(!1));let T=rt(x,k);T&&s.push(T)}se=w;let b=new Set,c=new Set,g=new Set;for(let x of s){let k=[];for(let X of s){if(X===x||x.host.contains(X.host)||X.host.contains(x.host))continue;let G=kr(Math.min(x.rest,X.rest));if(G<=0)continue;let de=Math.max(Math.abs(X.x-x.x)-x.hx-X.hx,Math.abs(X.y-x.y)-x.hy-X.hy),Pe=G*(1-Sn(.5,1,de/G));Pe>.05&&k.push({b:X,gap:de,k:Pe,join:(1-Sn(G/4,G/2,de))*z(ft.light)})}k.sort((X,G)=>X.gap-G.gap);let T=[],D=[];for(let{b:X,k:G,join:de}of k.slice(0,V))Bt(x,X,G,de,T),D.push(X.host);let S=I.get(x.v);((S?.length??0)!==T.length||T.some((X,G)=>X!==S[G]))&&b.add(x.v),T.length?(I.set(x.v,T),g.add(x.v)):I.delete(x.v);let j=x.v.near??[];(j.length!==D.length||D.some(X=>!j.includes(X)))&&(x.v.near=D.length?D:void 0,c.add(x.v))}for(let x of[...I.keys()])g.has(x)||(I.delete(x),b.add(x));return{changed:b,regrouped:c}},Wt={grain:32,most:.85},Dn=(a,s,w,b,c,g)=>{let x=s.refraction;if(!x?.part||g||(x.blur??0)>0||(x.radial??0)>0||x.bezel&&x.bezel.depth>0||x.magnify<=-1||s.blob||s.droplet&&s.droplet.r>0||s.droplets?.length||a.button===!0&&ft.on&&I.get(a)?.length)return null;let k=s.unit,T=x.magnify>=0?1:1/(1+x.magnify),D=Math.max(s.hx,k/2)+2,S=Math.max(s.hy,k/2)+2,j=Math.abs(x.refract)*(1+.35*Math.abs(x.dispersion))*k,X=Math.max(x.blurCenter,x.blurEdge)+Math.log2(Math.max(k*w/2.27,.001)),G=2**(Math.ceil(Math.max(X,0))+2)+4,de=(Fe,De,ot)=>{let Tt=Math.max(0,Math.floor(z(Fe*w,0,ot)-G)),ue=Math.min(ot,Math.ceil(z(De*w,0,ot)+G)),it=Math.min(ot,Math.ceil((ue-Tt)/Wt.grain)*Wt.grain);return[Math.max(0,Math.min(Tt,ot-it)),it]},[Pe,Ee]=de(s.cx+Math.min(0,T*(s.bodyX-D))-j,s.cx+Math.max(0,T*(s.bodyX+D))+j,b),[Ie,Ue]=de(s.cy-T*S-j,s.cy+T*S+j,c);return Ee*Ue<Wt.most*b*c?{x:Pe,y:Ie,w:Ee,h:Ue}:null},cn=(a,s)=>!a||!!s&&a.x<=s.x&&a.y<=s.y&&a.x+a.w>=s.x+s.w&&a.y+a.h>=s.y+s.h,Rt={pad:3,most:.85},lr=(a,s,w,b,c,g)=>{if(c||g||a.blob||a.droplet&&a.droplet.r>0||a.droplets?.length)return null;let x=a.unit,k=Math.max(a.hx/x,.5),T=Math.max(a.hy/x,.5),D=k,S=T,j=T;if(a.shadow*a.strength>0){let Fe=a.shadowSoftness,De=a.shadowOffset;if(!(Fe>0)||!Number.isFinite(De))return null;D=k+1.5*Fe,S=T+Math.max(0,Fe-De,1.5*Fe-1.6*De),j=T+Math.max(0,Fe+De,1.5*Fe+1.6*De)}let X=x*s,G=(a.cx+a.bodyX)/x,de=a.cy/x,Pe=Math.max(0,Math.floor((G-D)*X)-Rt.pad),Ee=Math.min(w,Math.ceil((G+D)*X)+Rt.pad),Ie=Math.max(0,Math.floor((de-S)*X)-Rt.pad),Ue=Math.min(b,Math.ceil((de+j)*X)+Rt.pad);return Ee>Pe&&Ue>Ie&&(Ee-Pe)*(Ue-Ie)<Rt.most*w*b?{x:Pe,y:Ie,w:Ee-Pe,h:Ue-Ie}:null},Gn=(a,s,w,b)=>{let c=b!==void 0?b:a.lens(s),g=Ce.get(a);if(g||Ce.set(a,g={sent:[],box:""}),!c||c.width<2||c.height<2){a.ctx.clearRect(0,0,a.canvas.width,a.canvas.height),g.sent.length=0;return}let x=`${c.left}|${c.top}|${c.width}|${c.height}`;if(x!==g.box){g.box=x;let B=a.canvas.style;B.left=`${c.left}px`,B.top=`${c.top}px`,B.width=`${c.width}px`,B.height=`${c.height}px`}let k=Math.min(window.devicePixelRatio||1,2),T=Math.max(2,Math.round(c.width*k)),D=Math.max(2,Math.round(c.height*k));(a.canvas.width!==T||a.canvas.height!==D)&&(a.canvas.width=T,a.canvas.height=D,g.sent.length=0);let S=c.unit,j=c.refraction,X=!0,G,de,Pe=!!j&&j.paint.length>1,Ee=E(c,k),Ie=j?.part?Dn(a,c,k,T,D,Ee):null;if(j){G=p.get(a),G||p.set(a,G={back:{tex:null,w:0,h:0},front:{tex:null,w:0,h:0},w:0,h:0,skip:0,at:0,held:null});let B=performance.now(),We=G.w===T&&G.h===D&&G.skip===Ee,He=cn(G.held,Ie);if(X=!w&&We&&He&&B-G.at<ae,!X){let Ze=Ee?Math.max(2,Math.ceil(T/2**Ee)):T,vt=Ee?Math.max(2,Math.ceil(D/2**Ee)):D,Xe=M(Ze,vt,Pe?T:0,Pe?D:0);Xe.back.ctx.setTransform(1,0,0,1,0,0),Xe.back.ctx.clearRect(0,0,Ze,vt),Ee?Xe.back.ctx.setTransform(Ze/c.width,0,0,vt/c.height,0,0):Xe.back.ctx.setTransform(k,0,0,k,0,0),Pe&&Xe.front&&(Xe.front.ctx.setTransform(1,0,0,1,0,0),Xe.front.ctx.clearRect(0,0,T,D),Xe.front.ctx.setTransform(k,0,0,k,0,0)),X=j.paint(Xe.back.ctx,(Xe.front??R).ctx)===!1&&We&&He,X||(de=Xe,G.w=T,G.h=D,G.skip=Ee,G.at=B)}}H.length=Q.length=ne.length=0;let Ue=j?z((1-j.frost)/.4):0,Fe=c.strength*Math.max(0,c.tune?.mirror??1)*Ue,De=Fe>.001?c.reflection:void 0;if(s&&c.reflection&&!De){let B=U.get(a);B&&(B.due=!0)}let ot;if(De){let B=U.get(a);B||U.set(a,B={pic:{tex:null,w:0,h:0},w:0,h:0,at:0,left:0,top:0,reach:0,due:!0,timer:0,busy:!1});let We=B,He=z(De.height*ce.reach,ce.reachMin,Math.max(ce.reachMin,ce.reachMax)),Ze=Math.max(2,Math.ceil((c.width+2*He)*W)),vt=Math.max(2,Math.ceil((c.height+2*He)*W)),Xe=performance.now();if((s||De.live&&w||B.w!==Ze||B.h!==vt||B.reach!==He)&&(B.due=!0),B.due&&B.w&&N&&!De.live&&Xe-B.at<le)B.busy=!0;else if(B.due&&B.w&&Xe-B.at<he)B.timer||(B.timer=window.setTimeout(()=>{We.timer=0,U.get(a)===We&&(a.repaint=!0,Le())},he-(Xe-B.at)));else if(B.due){B.due=!1,(_.canvas.width!==Ze||_.canvas.height!==vt)&&(_.canvas.width=Ze,_.canvas.height=vt);let xn=_.ctx;xn.setTransform(1,0,0,1,0,0),xn.clearRect(0,0,Ze,vt),xn.setTransform(W,0,0,W,He*W,He*W),De.paint(xn,He),ot=B,B.w=Ze,B.h=vt,B.at=Xe,B.left=c.left,B.top=c.top,B.reach=He,ee.push(B),X=!1}v("uAroundBox",(B.left-c.left-B.reach)/S,(B.top-c.top-B.reach)/S,B.w/W/S,B.h/W/S),v("uAroundScale",W*S),v("uReach",He/S)}else v("uAroundBox",0,0,1,1),v("uAroundScale",1),v("uReach",0);v("uTextured",j?1:0),v("uRefract",j?.refract??0),v("uMag",j?.magnify??0),v("uDisp",j?.dispersion??0),v("uBlurCenter",j?.blurCenter??0),v("uBlurEdge",j?.blurEdge??0),v("uBlurShift",Math.log2(Math.max(S*k/2.27,.001))),v("uFrost",j?.frost??0),v("uBackSkip",Ee),v("uFrostBlur",Math.max(0,j?.blur??0)/S),v("uFrostMix",z(j?.blurMix??1));let Tt=Math.max(0,j?.radial??0);v("uRadial",Tt*window.innerWidth/S,Tt*window.innerHeight/S);let ue=j?.bezel&&j.bezel.depth>0?j.bezel:void 0;v("uBezel",ue?ue.depth/S:0,ue?ue.bend/S:0,ue?z(ue.zoom??1,.25,8):1,ue?Math.max(0,ue.split??0):0),v("uBezelShine",ue?z(ue.shine??0):0),v("uCssPx",1/S),v("uSize",T,D),v("uUnit",S*k),v("uDevicePx",1/(S*k)),v("uCenter",c.cx/S,c.cy/S),v("uHalf",Math.max(c.hx/S,.5),Math.max(c.hy/S,.5));let it=Math.max(0,Math.min(c.radius,c.hx-.5,c.hy-.5)/S);v("uRadius",it);let gn=j?ue?ue.depth/S:c.band??0:0;v("uBand",gn);let Gt=B=>Math.min(Math.max(B,gn),Math.max(0,(Math.min(c.hx,c.hy)-.5)/S));v("uFieldRadius",Gt(it));let[bn,Qt,en,tn]=c.corners?c.corners.map(B=>Math.max(0,Math.min(B,c.hx-.5,c.hy-.5)/S)):[it,it,it,it];v("uCorners",bn,Qt,en,tn),v("uFieldCorners",Gt(bn),Gt(Qt),Gt(en),Gt(tn)),v("uBodyX",c.bodyX/S),v("uDrop",(c.droplet?.x??0)/S,(c.droplet?.r??0)/S,(c.droplet?.k??0)/S);let Ge=c.droplets,Ht=Ge?Math.min(Ca.length,Ge.length):0;v("uDropCount",Ht);for(let B=0;B<Ht;B++)v(Ca[B],Ge[B].x/S,Ge[B].y/S,Ge[B].r/S,Ge[B].k/S);let ke=c.blob;v("uBlob",(ke?.x??0)/S,(ke?.y??0)/S,(ke?.hx??0)/S,(ke?.hy??0)/S),v("uBlobShape",(ke?.r??0)/S,(ke?.k??0)/S),v("uBlobNeck",(ke?.neck?.x??0)/S,(ke?.neck?.w??0)/S),v("uBlobFade",ke?.fade?.amount??0,ke?.fade?.reach??.5);let nt=ke?.material;v("uBlobMat",z(nt?.frost??0),Math.max(0,nt?.blur??0)/S,Math.max(.05,nt?.bendCurve??1.6),.35*Math.max(.05,nt?.bendDepth??1)),v("uBlobLine",Math.max(0,nt?.borderWidth??0)/S,z(nt?.borderAlpha??0),nt?1:0,z(nt?.borderShade??1));let _n=nt?.color??c.color;v("uBlobLook",_n[0],_n[1],_n[2],Math.max(0,nt?.saturation??c.tune?.saturation??1)),v("uBevel",Math.max(c.bevel,2));let st=c.tune??{};v("uRim",.55*c.strength*(st.rim??1)),v("uCaustic",.08*c.strength*(st.caustic??1)),v("uInner",.1*c.strength*(st.inner??1)),v("uTopRefl",.3*c.strength*(st.reflection??1)),v("uTopBase",.02*c.strength*(st.reflection??1)),v("uRimWidth",Math.max(.05,st.rimWidth??1)),v("uFresnel",.02*(st.fresnel??1));let ha=c.reflection?z(c.reflection.height*ce.reach,ce.reachMin,Math.max(ce.reachMin,ce.reachMax)):0,cr=Math.max(.01,ce.depth)*Math.max(1,Math.min(c.hx,c.hy,ha||1/0))/S;v("uMirror",z(ce.line)*Fe,ce.band*Fe,cr,z(ce.dim)),v("uSoft",Math.max(0,ce.soft)*ha/S);let Un=Math.max(ce.near+ce.mid+ce.far,.001);v("uSeen",ce.near/Un,ce.mid/Un,ce.far/Un,Math.max(0,ce.gain)),v("uBounce",Math.max(0,ce.bounce),z(ce.tint)*Ue),v("uFall",Math.max(.05,ce.fall)),v("uUnder",Math.max(0,ce.under),Math.max(ce.under+.001,ce.underFull)),v("uBendCurve",Math.max(.05,st.bendCurve??1.6)),v("uEdgeBand",.35*Math.max(.05,st.bendDepth??1)),v("uSaturation",Math.max(0,st.saturation??1)),v("uFrostEdge",Math.max(.05,st.frostEdge??1)),v("uShadow",c.shadow*c.strength),v("uShadowSoft",c.shadowSoftness),v("uShadowOffset",c.shadowOffset),v("uShadowFlush",c.shadowFlush?1:0),v("uSurface",...c.surface),v("uColor",...c.color),v("uEdgeClear",c.edgeClear),v("uBorder",...c.border??c.color);let Nn=c.outline&&c.outline.alpha>0?Math.max(0,c.outline.width):0;v("uBorderWidth",c.border?(Math.max(0,c.borderWidth??1)+Nn)/S:0),v("uOutline",...c.outline?.color??c.color,Nn?z(c.outline.alpha):0),v("uOutlineWidth",Nn/S),v("uBorderAlpha",z(c.borderAlpha??1));let{aim:da,mix:hr}=Ft(c);v("uLightDir",Math.cos(da),Math.sin(da)),v("uLightMix",hr);let wt=c.glow??bt(a);v("uGlow",(wt?.x??0)/S,(wt?.y??0)/S,(wt?.r??0)/S,Math.max(0,wt?.amount??0)),v("uGlowHalo",wt?.halo?wt.halo.around==="blob"&&ke?2:1:0,z(wt?.halo?.amount??0)),v("uGlowBlob",z(wt?.blob??1));let Re=Ne.get(a),zt=c.lightOf&&c.lightOf!==a?Ne.get(c.lightOf):void 0;if(zt)Re={...zt,x:zt.x+zt.sx-zt.bodyX-c.screenX,y:zt.y+zt.sy-c.screenY};else if(qe.on&&c.pointerLight!==!1){if(!Re){let We=be(a);Re={glow:{x:0,v:0},x:0,y:0,press:!1,key:!1,free:!!We&&getComputedStyle(We).pointerEvents==="none",sx:0,sy:0,hx:0,hy:0,bodyX:0,blob:null,onBlob:!1},Ne.set(a,Re)}Re.sx=c.screenX+c.bodyX,Re.sy=c.screenY,Re.hx=c.hx,Re.hy=c.hy,Re.bodyX=c.bodyX,Re.blob=ke?{x:ke.x,y:ke.y,hx:ke.hx,hy:ke.hy}:null;let B=Re.press||ie.id!==-1&&gt(a,Re)&&Qe(a);B!==Re.press&&(pt=!0,B&&(Re.x=ie.x-c.screenX,Re.y=ie.y-c.screenY,Re.onBlob=Ct(Re)&&(Math.abs(ie.x-Re.sx)>Re.hx||Math.abs(ie.y-Re.sy)>Re.hy))),Re.press=B}let nn=Re?L(Re,c):null;nn?v("uLight",nn[0]/S,nn[1]/S,nn[2]/S,nn[3]):v("uLight",0,0,1,0);let kt=a.button===!0&&ft.on?I.get(a):void 0,wn=kt?Math.min(V,kt.length/fe):0;v("uNearCount",wn),wn&&v("uNearFade",Math.max(.01,ft.lightFade));for(let B=0;B<wn;B++){let We=J[B];for(let He=0;He<We.length;He++){let Ze=B*fe+He*4;v(We[He],kt[Ze],kt[Ze+1],kt[Ze+2],kt[Ze+3])}v(oe[B],kt[B*fe+fe-2],kt[B*fe+fe-1])}if(X&&g.sent.length===H.length&&H.every((B,We)=>B===g.sent[We]))return;g.sent=H.slice(),(t.width<T||t.height<D)&&(t.width=Math.max(t.width,T),t.height=Math.max(t.height,D)),e.viewport(0,0,T,D),e.activeTexture(e.TEXTURE0),G&&de?G.held=m(G.back,de.back.canvas,!0,Ie):e.bindTexture(e.TEXTURE_2D,G?.back.tex??we.back),e.activeTexture(e.TEXTURE1),G&&de?.front&&Pe?m(G.front,de.front.canvas,!1):e.bindTexture(e.TEXTURE_2D,Pe&&G?.front.tex||we.front),e.activeTexture(e.TEXTURE2),ot?m(ot.pic,_.canvas,!0):e.bindTexture(e.TEXTURE_2D,De&&U.get(a)?.pic.tex||we.back),xe();let fa=j&&!ke?.material?Math.max(0,j.blur??0)*Math.min(1,Math.max(.05,st.frostEdge??1))*k:0,xt=fa>=te.sigma&&4*c.hx*c.hy*k*k>=te.area?Math.min(te.most,Math.floor(fa/te.texel)):0,ma=xt>=2?Math.ceil(T/xt)+1:0,pa=xt>=2?Math.ceil(D/xt)+1:0;if(xt>=2&&K(ma,pa)){let B=1/(xt*Y.w),We=1/(xt*Y.h);e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,we.front),e.bindFramebuffer(e.FRAMEBUFFER,Y.fbo),e.invalidateFramebuffer(e.FRAMEBUFFER,[e.COLOR_ATTACHMENT0]),e.viewport(0,0,ma,pa),e.uniform4f(q,1,xt,B,We),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,T,D),e.bindTexture(e.TEXTURE_2D,Y.tex),e.uniform4f(q,2,xt,B,We),me=2}else me&&(e.uniform4f(q,0,1,0,0),me=0);let Ve=lr(c,k,T,D,wn,!!wt?.halo);Ve&&(e.enable(e.SCISSOR_TEST),e.scissor(Ve.x,D-Ve.y-Ve.h,Ve.w,Ve.h)),e.drawArrays(e.TRIANGLES,0,3),a.ctx.clearRect(0,0,T,D),Ve?(e.disable(e.SCISSOR_TEST),a.ctx.drawImage(t,Ve.x,t.height-D+Ve.y,Ve.w,Ve.h,Ve.x,Ve.y,Ve.w,Ve.h)):a.ctx.drawImage(t,0,t.height-D,T,D,0,0,T,D),a.drawn?.()},Jt=new Set,aa=a=>{let s=!1;for(let w of[...Jt])w(a)?s=!0:Jt.delete(w);return s},hn=!1,dn=0,ra=a=>{let s=dn?Math.min((a-dn)/1e3,.03333333333333333):.016666666666666666;dn=a,hn=aa(s),hn?requestAnimationFrame(ra):dn=0},oa=()=>{hn||!Jt.size||(hn=!0,requestAnimationFrame(ra))},fn=0,mn=0,ur=a=>{if(fn=0,ge)return;let s=mn?Math.min((a-mn)/1e3,1/30):1/60;mn=a;let w=at.matches,b=ye.active&&!w?1:0,c=ye.mix;ye.mix+=(b-ye.mix)*Math.min(1,s*6),Math.abs(ye.mix-b)<.002&&(ye.mix=b);let g=ye.moved||ye.mix!==c;ye.moved=!1;let x=ye.mix!==b;N=Z||x,aa(s)&&(x=N=!0);let k=ft.on;if(!k&&I.size){for(let S of I.keys())S.near=void 0,S.dirty=!0;I.clear()}let T=[],D=Se;Se=!1;for(let S of pe){let j=S.step(s,w),X=Pt(S,s,w),G=j||X,de=ht(S,s,w),Pe=tt(S,s,w),Ee=de||Pe;(G||Ee)&&(x=N=!0);let Ie=k&&S.button===!0;if(Ie&&S.visible!==se.has(S)&&(D=!0),!S.visible)continue;let Ue=S.repaint===!0;if(G||Ee||S.dirty||Ue||g){let Fe=S.dirty;S.dirty=!1,S.repaint=!1,Ie?T.push({v:S,refresh:Fe,repaint:G||Fe||Ue}):Gn(S,Fe,G||Fe||Ue)}}if(k&&(T.length||D)){let S=new Map;for(let G of T)S.set(G.v,G.v.lens(G.refresh));let{changed:j,regrouped:X}=Dt(S);for(let G of T)Gn(G.v,G.refresh,G.repaint||X.has(G.v),S.get(G.v));for(let G of j)G.visible&&!T.some(de=>de.v===G)&&Gn(G,!1,X.has(G),S.get(G))}if(pt&&(x=!0),pt=!1,x)for(let S of ee)S.busy=!0;if(ee.length=0,Z=x,x)Le();else{fn||(mn=0);let S=!1;for(let[j,X]of U)X.busy&&(X.busy=!1,X.due=!0,X.at=0,j.repaint=!0,S=!0);S&&Le()}},Le=()=>{!fn&&!ge&&(fn=requestAnimationFrame(ur))},pn=()=>{for(let a of pe)a.dirty=!0;Le()};window.addEventListener("pointermove",a=>{a.pointerType==="mouse"&&(ye.x=a.clientX,ye.y=a.clientY,ye.active=!0,ye.moved=!0,Le())},{passive:!0}),document.documentElement.addEventListener("pointerleave",()=>{ye.active=!1,ye.moved=!0,Le()}),window.addEventListener("pointerdown",a=>{if(!Te.on||a.button!==0||at.matches||!(a.target instanceof Node)||qn.has(a))return;let s=null,w=null;for(let g of pe){let x=be(g);if(!(g.pull!==!0||!x||!x.contains(a.target)||x.matches(':disabled, [data-disabled], [aria-disabled="true"]'))){if(_e.get(g)?.by)return;(!w||w.contains(x))&&(s=g,w=x)}}if(!s||!w)return;let b=St(s);if(!b.moved){let g=getComputedStyle(w).translate;b.own=!g||g==="none"?null:g.split(" ")}let c=Lt(w,b);b.by={id:a.pointerId,x:a.clientX,y:a.clientY,nowX:a.clientX,nowY:a.clientY,cx:c.x,cy:c.y,lastX:c.x,lastY:c.y,size:Math.max(w.offsetWidth,w.offsetHeight)},b.driftX=b.driftY=0,s.held=!0,Le()},{passive:!0,capture:!0}),window.addEventListener("pointermove",a=>{for(let s of _e.values())s.by?.id===a.pointerId&&(s.by.nowX=a.clientX,s.by.nowY=a.clientY,Le())},{passive:!0,capture:!0});let ia=a=>{for(let[s,w]of _e)w.by?.id===a.pointerId&&(Et(s,w),Le())};window.addEventListener("pointerup",ia,{passive:!0,capture:!0}),window.addEventListener("pointercancel",ia,{passive:!0,capture:!0});let zn=()=>{ye.moved=!0,Le()};window.addEventListener("pointermove",a=>{!qe.on||a.pointerId!==ie.id||(ie.x=a.clientX,ie.y=a.clientY,ie.over=a.target,zn())},{passive:!0,capture:!0}),window.addEventListener("pointerdown",a=>{!qe.on||a.button!==0||qn.has(a)||(ie.x=a.clientX,ie.y=a.clientY,ie.over=a.target,ie.id=a.pointerId,zn())},{passive:!0,capture:!0});let sa=a=>{if(a.pointerId===ie.id){ie.id=-1;for(let s of Ne.values())s.press=!1;zn()}};window.addEventListener("pointerup",sa,{passive:!0,capture:!0}),window.addEventListener("pointercancel",sa,{passive:!0,capture:!0}),window.addEventListener("pointerdown",a=>{if(a.button!==0||qn.has(a)||!(a.target instanceof Node))return;let s=a.target instanceof Element?a.target.closest(et):null,w=s&&!s.matches('[data-disabled], [aria-disabled="true"]')?s:null,b=null,c=null;for(let x of pe){let k=be(x);!k||k.matches(':disabled, [data-disabled], [aria-disabled="true"]')||(x.button===!0?!(x.pressArea??k).contains(a.target):!w||x.choices===!1||!x.visible||!k.contains(w))||(!c||c.contains(k))&&(b=x,c=k)}let g=b&&je(b,a.clientX,a.clientY,b.button===!0?void 0:w??void 0);g&&(g.by=a.pointerId)},{passive:!0,capture:!0});let la=a=>{for(let s of Be.values())s.by===a.pointerId&&(s.by=-1,Le())};window.addEventListener("pointerup",la,{passive:!0,capture:!0}),window.addEventListener("pointercancel",la,{passive:!0,capture:!0});let ua=a=>{if(a.key!==" "&&a.key!=="Enter")return;let s=a.type==="keydown";if(s&&a.repeat)return;if(!s){for(let k of Be.values())k.key=!1;return Le()}let w=document.activeElement;if(!w)return;let b=w.closest(et),c=b&&!b.matches('[data-disabled], [aria-disabled="true"]')?b:null,g=null,x=null;for(let k of pe){let T=be(k);if(!(!T||T.matches(':disabled, [data-disabled], [aria-disabled="true"]')))if(k.button===!0){if(!w.contains(k.canvas))continue;let D=je(k);D&&(D.key=!0)}else c&&k.choices!==!1&&k.visible&&T.contains(c)&&(!x||x.contains(T))&&(g=k,x=T)}if(g&&c){let k=c.getBoundingClientRect(),T=je(g,k.left+k.width/2,k.top+k.height/2,c);T&&(T.key=!0)}Le()};window.addEventListener("keydown",ua,!0),window.addEventListener("keyup",ua,!0),window.addEventListener("focusout",()=>{for(let a of Be.values())a.key=!1;Le()},!0);let ca=a=>{if(a.key!==" "&&a.key!=="Enter")return;let s=a.type==="keydown";if(s&&(!qe.on||a.repeat))return;let w=document.activeElement;for(let[b,c]of Ne){let g=s&&!c.free&&!!w&&w.contains(b.canvas);g&&!c.key&&!c.press&&(c.x=c.bodyX,c.y=0),c.key=g}Le()};return window.addEventListener("keydown",ca,!0),window.addEventListener("keyup",ca,!0),window.addEventListener("focusout",()=>{for(let a of Ne.values())a.key=!1;Le()},!0),new MutationObserver(pn).observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","style"]}),new MutationObserver(pn).observe(document.body,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",pn),window.addEventListener("resize",pn,{passive:!0}),t.addEventListener("webglcontextlost",()=>{ge=!0;for(let a of pe)a.lost(),a.ctx.clearRect(0,0,a.canvas.width,a.canvas.height);for(let[a,s]of _e){let w=be(a);a.held=!1,w&&s.moved&&(w.style.translate=""),w&&s.scaled&&(w.style.scale="")}_e.clear(),oa(),En=void 0}),{add:a=>{pe.add(a),Se=!0,Le()},remove:a=>{pe.delete(a),Ne.delete(a),Be.delete(a),a.button===!0&&(Se=!0,Le()),I.delete(a),se.delete(a),a.near=void 0;let s=_e.get(a);if(s){_e.delete(a),a.held=!1;let c=be(a);c&&s.moved&&(c.style.translate=""),c&&s.scaled&&(c.style.scale="")}let w=U.get(a);w&&(U.delete(a),clearTimeout(w.timer),e.deleteTexture(w.pic.tex));let b=p.get(a);b&&(p.delete(a),e.deleteTexture(b.back.tex),e.deleteTexture(b.front.tex))},wake:Le,light:(a,s)=>{a.button===!0||s?.press?je(a,void 0,void 0,void 0,s?.on,s?.press===!0&&a.button!==!0,s?.brief):je(a,void 0,void 0,s?.on??be(a)??void 0,void 0,!1,s?.brief)},lit:a=>(Be.get(a)?.glow.x??0)>.004||(Ne.get(a)?.glow.x??0)>.004,drive:a=>(Jt.add(a),ge?oa():Le(),()=>{Jt.delete(a)}),resolveColor:Mt}}function _t(){return typeof window>"u"?null:(En===void 0&&(En=Fr()),En)}var sn,ce,$n,Tr,Ta,xo,qe,Te,ft,qn,Aa,z,Sn,Ar,Cr,Ca,Lr,Pr,En,Vn=Xt(()=>{"use strict";sn={amount:3.55,stack:3,select:.45,selectReach:1.6,selectSpread:1.2,selectLeave:.5,reach:1.65,spread:3,hold:.2,riseSpeed:60,fadeSpeed:5.5,spreadSpeed:5,cover:.9,coverUntil:.1,coverFadeSpeed:10,halo:.35},ce={line:1,band:.7,depth:.58,fall:1,soft:1,gain:1.8,dim:.65,under:.08,underFull:.24,reach:.55,reachMin:24,reachMax:96,near:.25,mid:.35,far:.4,bounce:.6,tint:1},$n={...sn,reach:.7,spread:.7,riseSpeed:24,coverUntil:.5},Tr={hold:.05,riseSpeed:90,fadeSpeed:11,spreadSpeed:10},Ta={...sn,stack:3.5,hold:.5},xo={...$n,stack:Ta.stack,hold:Ta.hold},qe={on:!0,strength:.3,strengthDark:.16,press:1,size:.9,sizeMin:36,sizeMax:180,rise:.24,riseBounce:.2,fade:.42},Te={on:!0,smallUntil:72,smallReach:4,smallReachPerPx:.15,reach:3,reachPerPx:.04,reachMax:10,resistance:.55,follow:.18,followPerPx:5e-4,release:.5,releaseBounce:.42,stretch:.5,stretchPerSpeed:7e-5,stretchPerDrift:5e-5,smallStretchMax:.2,stretchMax:.12,driftIn:12,driftOut:10},ft={on:!0,reach:1.2,reachMin:2,reachMax:6,light:.07,lightFade:1};qn=new WeakSet;Aa=(t,e,n)=>t+(e-t)*n,z=(t,e=0,n=1)=>Math.max(e,Math.min(n,t)),Sn=(t,e,n)=>{let o=z((n-t)/(e-t));return o*o*(3-2*o)},Ar=t=>!!t&&t!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(t)&&!/\/\s*0\)$/.test(t);Cr=120,Ca=["uDrops[0]","uDrops[1]","uDrops[2]","uDrops[3]"],Lr=`#version 300 es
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
`});function zr(t,e,n,o){let r=u=>u*t*Math.exp(-u/n)+e*Math.exp(-2*u/n);if(t*n/Math.E+e*Math.exp(-96/n)<Tn)return 0;if(r(o)>=Tn)return o;let i=Math.min(n,o);if(r(i)<Tn)return i;let h=o;for(let u=0;u<24;u++){let l=(i+h)/2;r(l)>=Tn?i=l:h=l}return h}function Pa(){if(Yt!==void 0)return Yt;Yt=null;let t=document.createElement("canvas"),e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1}),n=document.createElement("canvas"),o=n.getContext("2d");if(!e||!o)return null;let r=(f,m)=>{let y=e.createShader(f);return y?(e.shaderSource(y,m),e.compileShader(y),y):null},i=r(e.VERTEX_SHADER,Dr),h=r(e.FRAGMENT_SHADER,Gr),u=e.createProgram();if(!i||!h||!u)return null;if(e.attachShader(u,i),e.attachShader(u,h),e.linkProgram(u),!e.getProgramParameter(u,e.LINK_STATUS)){for(let f of[i,h])e.getShaderParameter(f,e.COMPILE_STATUS)||console.warn("[liquid-glass] gather shader failed to compile",e.getShaderInfoLog(f));return null}e.useProgram(u),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let l=e.getAttribLocation(u,"aPos");e.enableVertexAttribArray(l),e.vertexAttribPointer(l,2,e.FLOAT,!1,0,0),e.uniform1i(e.getUniformLocation(u,"uPage"),0);let d={};for(let f of["uRes","uDpr","uO","uSpan","uReach","uScale","uGather","uHaze","uFront","uWidth","uRing","uLean","uWave","uSplit","uKeep","uKeepR"])d[f]=e.getUniformLocation(u,f);return t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-glass-gather",""),t.style.cssText="position:fixed;z-index:2147482999;pointer-events:none;margin:0",t.addEventListener("webglcontextlost",()=>{Ut?.end(),Yt=null}),Yt={canvas:t,gl:e,at:d,tex:null,tw:0,th:0,picture:n,ctx:o},Yt}function Fa(t,e,n,o){if(!_r())return null;let r=_t(),i=Pa();if(!r||!i)return null;let{canvas:h,gl:u,at:l,picture:d,ctx:f}=i,m=Math.max(120,e.span??Oe.span),y=m*Oe.reach,R=Math.max(0,Math.floor(t.x-y)),C=Math.max(0,Math.ceil(e.above??0),Math.floor(t.y-y)),P=Math.min(innerWidth,Math.ceil(t.x+y)),O=Math.min(innerHeight,Math.ceil(t.y+y)),F=P-R,M=O-C;if(F<8||M<8)return null;let A=Math.min(2,devicePixelRatio||1),E=Ut?.gather??0;Ut?.end();let p=v=>v.hasAttribute("data-glass-skip")||!!e.skip?.(v),_=!1,ee=()=>{_=!1,f.setTransform(A,0,0,A,0,0),f.fillStyle=Rn(document.body),f.fillRect(0,0,F,M),Mn(f,document.body,{origin:{left:R,top:C},region:{left:R,top:C,right:P,bottom:O},skip:p,onStale:()=>{_=!0}}),u.texSubImage2D(u.TEXTURE_2D,0,0,0,u.RGBA,u.UNSIGNED_BYTE,d),u.generateMipmap(u.TEXTURE_2D)},U=()=>document.getAnimations().some(v=>{if(v.playState!=="running")return!1;let $=v.effect?.target;if(!$)return!1;for(let Ce=$;Ce;Ce=Ce.parentElement)if(p(Ce))return!1;let xe=$.getBoundingClientRect();return xe.width>0&&xe.height>0&&xe.right>R&&xe.left<P&&xe.bottom>C&&xe.top<O});d.width=Math.round(F*A),d.height=Math.round(M*A),h.width=d.width,h.height=d.height,h.style.left=`${R}px`,h.style.top=`${C}px`,h.style.width=`${F}px`,h.style.height=`${M}px`,u.viewport(0,0,h.width,h.height),u.activeTexture(u.TEXTURE0),!i.tex||i.tw!==d.width||i.th!==d.height?(i.tex&&u.deleteTexture(i.tex),i.tex=u.createTexture(),u.bindTexture(u.TEXTURE_2D,i.tex),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_WRAP_S,u.CLAMP_TO_EDGE),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_WRAP_T,u.CLAMP_TO_EDGE),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_MAG_FILTER,u.LINEAR),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_MIN_FILTER,u.LINEAR_MIPMAP_LINEAR),u.texStorage2D(u.TEXTURE_2D,Math.floor(Math.log2(Math.max(d.width,d.height)))+1,u.RGBA8,d.width,d.height),i.tw=d.width,i.th=d.height):u.bindTexture(u.TEXTURE_2D,i.tex),ee();let W=performance.now(),he=z(m/600,.25,1),le=.5*y/Math.sqrt(Oe.tight);u.uniform2f(l.uRes,F,M),u.uniform1f(l.uDpr,A),u.uniform2f(l.uO,t.x-R,t.y-C),u.uniform1f(l.uSpan,m),u.uniform1f(l.uReach,y),u.uniform1f(l.uScale,he),u.uniform1f(l.uWidth,le);let N=Oe.pull,Z=Oe.falloff*m,we=(e.haze??Oe.haze)*he;u.uniform2f(l.uLean,N,Oe.falloff),u.uniform4f(l.uWave,e.haze??Oe.haze,Oe.crest,Oe.trough,Oe.wake),u.uniform1f(l.uSplit,Oe.split);let ae=e.keep&&parseFloat(getComputedStyle(e.keep).borderTopLeftRadius)||0,te="",q=()=>{let v=e.keep?.getBoundingClientRect(),$=v?`${v.left},${v.top},${v.width},${v.height}`:"";!v||$===te||(te=$,u.uniform4f(l.uKeep,v.left+v.width/2-R,v.top+v.height/2-C,v.width/2,v.height/2),u.uniform1f(l.uKeepR,Math.min(v.width/2,v.height/2,ae)))};u.uniform4f(l.uKeep,0,0,0,0),u.uniform1f(l.uKeepR,0),q();let me=performance.now(),Y=!1,K=()=>{},ve=()=>{Y||(Y=!0,K(),removeEventListener("scroll",ze,{capture:!0}),removeEventListener("resize",ve),h.remove(),Ut===H&&(Ut=null))},ze=()=>{o?.()||ve()},H={end:ve,gather:E};Ut=H;let Q=!0,ne=()=>{if(Y)return!1;let v=performance.now();o?.()||(_?ee():v-W>=Br&&(W=v,U()&&ee())),e.keep?.isConnected&&!o?.()&&q();let $=n(v-me,E,y);if(!$)return ve(),!1;H.gather=$.gather;let xe=$.ring>0?y:zr(Math.abs($.gather)*N,Math.abs($.haze)*we,Z,y);if(xe<=0)return Q||(Q=!0,u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT)),!0;Q=!1,u.uniform1f(l.uGather,$.gather),u.uniform1f(l.uHaze,$.haze),u.uniform1f(l.uFront,$.front),u.uniform1f(l.uRing,$.ring),u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT);let Ce=Math.max(0,Math.floor((t.x-R-xe-1)*A)),pe=Math.min(h.width,Math.ceil((t.x-R+xe+1)*A)),at=Math.max(0,Math.floor((t.y-C-xe-1)*A)),ge=Math.min(h.height,Math.ceil((t.y-C+xe+1)*A)),Ye=pe-Ce<h.width||ge-at<h.height;return Ye&&(u.enable(u.SCISSOR_TEST),u.scissor(Ce,h.height-ge,Math.max(0,pe-Ce),Math.max(0,ge-at))),u.drawArrays(u.TRIANGLES,0,3),Ye&&u.disable(u.SCISSOR_TEST),!0};return addEventListener("scroll",ze,{capture:!0,passive:!0}),addEventListener("resize",ve),u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT),document.body.appendChild(h),K=r.drive(ne),{end:ve,canvas:h}}function _r(){return typeof window>"u"||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches?!1:!!_t()&&!!Pa()}function Ba(t,e={}){Ut||Fa(t,e,()=>null)?.end()}function Da(t,e={}){let n=0,o=0,r=0,i=0,h=!1,u=Fa(t,e,(l,d,f)=>({gather:n,haze:o,front:r*f,ring:i}),()=>h);return u&&{lean:(l,d=l)=>{n=z(l,0,La),o=z(d)},ripple:(l,d)=>{r=z(l),i=z(d,0,La)},still:()=>{h=!0},end:u.end,canvas:u.canvas}}var Oe,Br,Dr,Gr,Tn,Yt,Ut,La,Ga=Xt(()=>{"use strict";Xn();Vn();Oe={span:420,reach:1.15,in:360,release:220,run:1100,ramp:140,ringIn:120,peek:.08,tight:28,pull:.16,falloff:.45,haze:16,crest:22,trough:8,wake:14,split:2},Br=120,Dr=`#version 300 es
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
}`,Tn=.19;Ut=null;La=2});function Na(t){let e={type:t,anticipation:.5,travel:2.28,launchGap:0,linger:-.35,rimFade:3.03,returnSpeed:1.45,pull:24,inhale:56,gatherGlow:.33,gatherDots:1,amplitude:34,lensWidth:150,aberration:.78,swell:22,blur:18,blurAhead:90,blurBehind:240,lead:130,tail:300,strength:.92,rimWidth:14,rimUnevenness:1,rimStrength:.82,rimSoftness:343,cornerRadius:62,rimPulse:.6,hairlineWidth:1.5,hairlineOpacity:.9,hairlineWhite:.95,hairlineLinger:.47,hairlineFade:3,orientation:.5,particleCount:64,particleSize:1.8,particleReach:150,particleFlight:30,particleGap:24,particleLife:2.19,particleSpread:1,palette:za.colorful};return t!=="center"?e:{...e,anticipation:.25,travel:3.43,rimFade:2.51,hairlineLinger:.96,strength:.6,rimStrength:.6,aberration:0,gatherGlow:0,gatherDots:0,particleCount:89,particleLife:3.93,particleSpread:.64,palette:za.green,cornerRadius:48,pull:14.4,inhale:33.6,amplitude:20.4,lensWidth:90,swell:13.2,blur:10.8,blurAhead:54,blurBehind:144,lead:78,tail:180,rimSoftness:205.8,particleReach:90,particleFlight:18,particleGap:11}}function Kn(t){return t.anticipation+Math.max(t.travel*.6,t.linger+t.rimFade,t.linger+t.hairlineLinger+t.hairlineFade,t.particleLife)}function jn(t,e,n,o){let r=(i,h,u)=>{let l=1-i;return 3*l*l*i*h+3*l*i*i*u+i*i*i};return i=>{if(i<=0)return 0;if(i>=1)return 1;let h=0,u=1;for(let l=0;l<24;l++){let d=(h+u)/2;r(d,t,n)<i?h=d:u=d}return r((h+u)/2,e,o)}}function Ur(t){let e=t.easeX1??.22,n=t.easeY1??1,o=t.easeX2??.36,r=t.easeY2??1;return e===.22&&n===1&&o===.36&&r===1?Ia:((e!==ln[0]||n!==ln[1]||o!==ln[2]||r!==ln[3])&&(ln=[e,n,o,r],_a=jn(Math.min(Math.max(e,0),1),n,Math.min(Math.max(o,0),1),r)),_a)}function Zn(){return{ox:0,oy:0,tilt:0,spine:0,radius:0,moved:0,squash:1,time:0,energy:0,swell:0,width:0,height:0,gravity:0,glow:0,clearRadius:0,hairClearRadius:0,rim:0,sparkle:0,flying:0,launched:!1,hasCleared:!1,ring:!1,sideways:!1,hold:0}}function Oa(t,e,n,o,r,i,h){let u=Kn(r),l=Math.min(Math.max(t,0),1)*u,d=l-r.anticipation,f=$e(0,Math.max(r.anticipation,.001),l),m=Math.min(Math.max(d/r.travel,0),1),y=Ur(r)(m),R=r.type==="center",C=r.type==="horizontal",P=R?1:Nr,O=e.x+e.w/2,F=e.y+e.h/2,M=Math.min(e.w,e.h)/2,A=C?e.h:e.w,E=R?0:Math.max(0,A/2-M),p=C?Math.PI/2:0,_=Math.cos(p),ee=Math.sin(p),U=0;if(!R&&i){let ne=C?i.y-F:i.x-O;U=Math.min(Math.max(ne/Math.max(A/2,1),-1),1)}let W=U*A/2*r.orientation,he=U*r.orientation*Hr,le=p+he,N=$e(0,.45,y),Z=Math.cos(le),we=Math.sin(le),ae=0;for(let ne=0;ne<4;ne++){let v=(ne&1?n:0)-O-W*_,$=(ne&2?o:0)-F-W*ee;ae=Math.max(ae,Math.hypot((Z*v+we*$)*P,-we*v+Z*$))}let te=ae+(r.swell+Kt)*P,q=1-$e(Xr,qr,m),me=M+Math.max(r.launchGap,0),Y=d<0?me+r.inhale*(1-f):me+(te+Wr-me)*y,K=Math.min(Or*Math.max(r.gatherGlow,0),1),ve=M-r.rimSoftness,ze=ae+(r.rimSoftness+r.swell)*P,H=h??Zn(),Q=$e(0,.1,y);return H.ox=O+W*Q*_,H.oy=F+W*Q*ee,H.tilt=p+he*Q,H.spine=E*(1-N),H.radius=Y,H.moved=y,H.squash=1+(P-1)*$e(0,.5,y),H.time=l,H.energy=$e(0,.05,m)*q,H.swell=r.swell*$e(0,.3,y),H.width=n,H.height=o,H.gravity=r.pull*f*(1-$e(0,Ir,d)),H.glow=d<0?K*f:(K+(1-K)*$e(0,.07,m))*q,H.clearRadius=ve+(ze-ve)*Ua((d-r.linger)/Math.max(r.rimFade,.01)),H.hairClearRadius=ve+(ze-ve)*Ua((d-r.linger-r.hairlineLinger)/Math.max(r.hairlineFade,.01)),H.rim=r.rimStrength*$e(0,.1,m)*(1-$e(.9,1,l/u)),H.sparkle=$e(0,Math.max(r.anticipation,.001)*.35,l),H.flying=Math.max(d,0),H.launched=d>0,H.hasCleared=Y>te,H.ring=R,H.sideways=C,H.hold=R?M:0,H}function Wa(t,e,n,o,r){let i=Math.max(e/2-o,0),h=Math.max(n/2-o,0),u=4*(i+h+.5*Math.PI*o),l=$r;for(let d=0;d<Nt;d++){let f=Yn(d,12.9898,1.3),m=Yn(d,78.233,4.1),y=Yn(d,39.425,2.7),R=u*(d+.35*f)/Nt+t*(-22+44*m)*(1+2*r),C=u/Nt*(.2+.25*y),P=(.25+.3*r)*Math.sin(t*(1.1+1.2*f)*(1+r)+d*2.4);l[d*3]=R,l[d*3+1]=C,l[d*3+2]=(.2+2.6*m)*(1+P)}return l}function Ha(t){let e=[];for(let n=0;n<Math.round(t.particleCount);n++){let o=n+1,r=h=>o*h%1,i=r(.5497004779);e.push({index:o,column:(r(.7548776662)*2-1)*.92,heading:r(.7548776662)*2*Math.PI,pace:.35+.72*Math.sqrt(r(.8191725134)),drift:15+50*r(.6710436067),sway:3+11*r(.4142135624),swayRate:2.5+3.5*r(.7320508076),twinkleRate:8+12*r(.2360679775),phase:r(.6180339887)*2*Math.PI,life:t.particleLife*(.4+.6*r(.6457513111)),size:t.particleSize*(.55+.45*i*i),brightness:.3+.7*r(.6055512755),hop:.16+.14*r(.1231056256),hopOffset:r(.472135955)})}return e}function Xa(t,e,n,o,r={x:0,y:0,a:0}){let i=.5+.5*Math.sin(e.time*t.twinkleRate+t.phase),h=t.brightness*(.7+.3*i),u=Math.min(Math.max(o.particleSpread,0),1),l=n.x+n.w/2,d=n.y+n.h/2;if(!e.launched){let A=e.time/t.hop+t.hopOffset,E=Math.floor(A),p=A-E,_=$e(0,.25,p)*(1-$e(.55,1,p)),ee=1-$e(o.anticipation*.75,o.anticipation,e.time),U=e.sparkle*_*ee*h*o.gatherDots;if(e.ring){let H=kn(t.index,E,1)*2*Math.PI,Q=Math.min(n.w,n.h)/2+o.particleGap+o.particleFlight,v=Q+Math.max(o.particleReach-Q,0)*kn(t.index,E,2)-o.particleFlight*p*p;return r.x=l+Math.cos(H)*v,r.y=d+Math.sin(H)*v,r.a=U,r}let W=(e.sideways?n.h:n.w)/2,he=(e.sideways?n.w:n.h)/2,le=(kn(t.index,E,1)*2-1)*(W+24),N=o.particleGap+o.particleFlight,Z=N+Math.max(o.particleReach-N,0)*kn(t.index,E,2),we=Math.min(n.w,n.h)/2,ae=he+Z,te=Math.min(Math.max(le,-W+we),W-we),q=e.sideways?l+ae:l+le,me=e.sideways?d+le:d-ae,Y=(e.sideways?l+he:l+te)-q,K=(e.sideways?d+te:d-he)-me,ve=Math.max(Math.hypot(Y,K),1),ze=o.particleFlight*p*p;return r.x=q+Y/ve*ze,r.y=me+K/ve*ze,r.a=U,r}let m=(1-$e(t.life*.55,t.life,e.flying))*h,y=t.sway*Math.sin(t.swayRate*e.flying+t.phase)*Math.min(e.flying/.25,1);if(e.ring){let A=Math.min(n.w,n.h)/2,E=A+((e.radius-A)*t.pace+t.drift*e.flying)*u,p=Math.cos(t.heading),_=Math.sin(t.heading);return r.x=e.ox+p*E-_*y,r.y=e.oy+_*E+p*y,r.a=m,r}let R=Math.min(n.w,n.h)/2,C=1+Vr*e.moved*t.pace*u,P=t.column*(e.sideways?n.h:n.w)/2*C+y,O=(R+(e.radius-R)*t.pace*u)*(1-Yr*t.column*t.column)+t.drift*e.flying*u,F=Math.cos(e.tilt),M=Math.sin(e.tilt);return r.x=e.ox+F*P+M*O,r.y=e.oy+M*P-F*O,r.a=m,r}function An(t){let e=l=>{let d=l/255;return d<=.04045?d/12.92:Math.pow((d+.055)/1.055,2.4)},[n,o,r]=[e(t[0]),e(t[1]),e(t[2])],i=Math.cbrt(.4122214708*n+.5363325363*o+.0514459929*r),h=Math.cbrt(.2119034982*n+.6806995451*o+.1073969566*r),u=Math.cbrt(.0883024619*n+.2817188376*o+.6299787005*r);return[.2104542553*i+.793617785*h-.0040720468*u,1.9779984951*i-2.428592205*h+.4505937099*u,.0259040371*i+.7827717662*h-.808675766*u]}var za,Ia,ln,_a,Ua,$e,Kt,Nr,Ir,Or,Wr,Hr,Xr,qr,Nt,$r,Yn,Vr,Yr,kn,Jn=Xt(()=>{"use strict";za={colorful:{colors:[[255,201,21],[126,196,255],[180,40,230],[235,100,160],[255,176,122],[154,160,255],[127,217,238]],ahead:[255,122,182],behind:[90,190,255]},green:{colors:[[53,186,0],[140,235,90],[0,196,110],[190,250,130],[40,160,60],[110,225,160],[90,210,40]],ahead:[196,255,120],behind:[0,150,70]},ocean:{colors:[[40,120,255],[90,200,255],[20,80,200],[120,230,240],[60,150,255],[150,180,255],[0,180,220]],ahead:[150,230,255],behind:[30,70,220]},sunset:{colors:[[255,140,60],[255,90,120],[255,200,80],[240,70,90],[255,170,120],[220,90,200],[255,120,80]],ahead:[255,220,120],behind:[200,60,160]},mono:{colors:[[240,240,245],[200,205,215],[255,255,255],[170,175,190],[225,228,235],[190,195,205],[245,245,250]],ahead:[255,255,255],behind:[160,165,180]}};Ia=jn(.22,1,.36,1),ln=[.22,1,.36,1],_a=Ia;Ua=jn(.42,0,.58,1),$e=(t,e,n)=>{let o=Math.min(Math.max((n-t)/(e-t),0),1);return o*o*(3-2*o)};Kt=60,Nr=1.4,Ir=.22,Or=.5,Wr=100,Hr=.45,Xr=.2,qr=.55;Nt=7,$r=new Float32Array(Nt*3),Yn=(t,e,n)=>{let o=Math.sin(t*e+n)*43758.5453;return o-Math.floor(o)};Vr=.22,Yr=.3,kn=(t,e,n)=>{let o=Math.sin(t*12.9898+e*78.233+n*37.719)*43758.5453;return o-Math.floor(o)}});function qa(t,e,n){let o=t.createShader(e);if(t.shaderSource(o,n),t.compileShader(o),!t.getShaderParameter(o,t.COMPILE_STATUS))throw new Error(`${e===t.VERTEX_SHADER?"vertex":"fragment"} shader: ${t.isContextLost()?"context lost":t.getShaderInfoLog(o)}`);return o}function Cn(t,e,n){let o=t.createProgram();if(t.attachShader(o,qa(t,t.VERTEX_SHADER,e)),t.attachShader(o,qa(t,t.FRAGMENT_SHADER,n)),t.bindAttribLocation(o,0,"aPos"),t.bindAttribLocation(o,0,"aDot"),t.linkProgram(o),!t.getProgramParameter(o,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(o)||"link");let r=new Map;return{p:o,loc:h=>(r.has(h)||r.set(h,t.getUniformLocation(o,h)),r.get(h))}}function $a(t){let e=t;return{w:e.naturalWidth||e.videoWidth||e.displayWidth||e.width||1,h:e.naturalHeight||e.videoHeight||e.displayHeight||e.height||1}}var Qn,Kr,jr,Zr,Jr,Qr,eo,It,Ln,Va=Xt(()=>{"use strict";Jn();Qn=`#version 300 es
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
uniform vec3 uLumps[${Nt}];
out vec4 outColor;

const float coverZone = ${Kt.toFixed(1)};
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
  for (int i = 0; i < ${Nt}; i++) {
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
}`;eo=["uC0","uC1","uC2","uR0","uR1","uR2"],It=7;Ln=class{constructor(e,n={}){Ae(this,"canvas",e);Ae(this,"gl");Ae(this,"quad");Ae(this,"dots");Ae(this,"main");Ae(this,"blur");Ae(this,"copy");Ae(this,"dot");Ae(this,"screens",{content:null,revealed:null});Ae(this,"blank",null);Ae(this,"sizePt",{w:1,h:1});Ae(this,"farBlur",-1);Ae(this,"field",new Float32Array(19));Ae(this,"dotsSize",0);Ae(this,"pal",new Float32Array(27));Ae(this,"palKey",null);Ae(this,"ahead",new Float32Array(3));Ae(this,"behind",new Float32Array(3));Ae(this,"alpha");Ae(this,"ok");Ae(this,"scratches",new Map);this.alpha=!!n.alpha;let o=e.getContext("webgl2",{antialias:!1,premultipliedAlpha:!0,alpha:this.alpha,depth:!1,stencil:!1,preserveDrawingBuffer:!1});if(this.ok=!!o,this.gl=o,!o){this.quad=this.dots=null,this.main=this.blur=this.copy=this.dot=null;return}this.main=Cn(o,Qn,Zr),this.blur=Cn(o,Qn,Kr),this.copy=Cn(o,Qn,jr),this.dot=Cn(o,Jr,Qr),this.quad=o.createBuffer(),o.bindBuffer(o.ARRAY_BUFFER,this.quad),o.bufferData(o.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),o.STATIC_DRAW),this.dots=o.createBuffer()}get lost(){return!this.ok||this.gl.isContextLost()}get maxTextureSize(){return this.ok?this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE):0}has(e){return!!this.screens[e]}texture(e,n,o,r=!1){let i=this.gl,h=i.createTexture();return i.bindTexture(i.TEXTURE_2D,h),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),o?i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,o):i.texImage2D(i.TEXTURE_2D,0,i.RGBA,e,n,0,i.RGBA,i.UNSIGNED_BYTE,null),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,r?i.LINEAR_MIPMAP_LINEAR:i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE),r&&i.generateMipmap(i.TEXTURE_2D),h}target(e,n){let o=this.gl,r=this.texture(e,n),i=o.createFramebuffer();return o.bindFramebuffer(o.FRAMEBUFFER,i),o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,r,0),{tex:r,fb:i,w:e,h:n}}drop(e){e&&(this.gl.deleteTexture(e.tex),this.gl.deleteFramebuffer(e.fb))}quadDraw(e){let n=this.gl;n.useProgram(e.p),n.bindBuffer(n.ARRAY_BUFFER,this.quad),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.drawArrays(n.TRIANGLE_STRIP,0,4)}blurred(e,n,o,r,i){let h=this.gl,u=n/this.sizePt.w,l=r*u,d=Math.max(1,Math.round(l/5)),f=Math.max(1,Math.round(n/d)),m=Math.max(1,Math.round(o/d)),y=i;(!y||y.w!==f||y.h!==m)&&(this.drop(y),y=this.target(f,m));let R=this.scratch(f,m);h.viewport(0,0,f,m),h.bindFramebuffer(h.FRAMEBUFFER,y.fb),h.activeTexture(h.TEXTURE0),h.bindTexture(h.TEXTURE_2D,e),h.useProgram(this.copy.p),h.uniform1i(this.copy.loc("uTex"),0),h.uniform1f(this.copy.loc("uLod"),Math.log2(d)),this.quadDraw(this.copy);let C=l/d;return h.useProgram(this.blur.p),h.uniform1i(this.blur.loc("uTex"),0),h.uniform1f(this.blur.loc("uSigma"),Math.max(C,.01)),h.bindFramebuffer(h.FRAMEBUFFER,R.fb),h.bindTexture(h.TEXTURE_2D,y.tex),h.uniform2f(this.blur.loc("uStep"),1/f,0),this.quadDraw(this.blur),h.bindFramebuffer(h.FRAMEBUFFER,y.fb),h.bindTexture(h.TEXTURE_2D,R.tex),h.uniform2f(this.blur.loc("uStep"),0,1/m),this.quadDraw(this.blur),h.bindFramebuffer(h.FRAMEBUFFER,null),y}scratch(e,n){let o=`${e}x${n}`,r=this.scratches.get(o);return r||(r=this.target(e,n),this.scratches.set(o,r)),r}setScreen(e,n,o,r,i="content"){if(!this.ok)return;let h=this.gl,{w:u,h:l}=$a(e);this.sizePt.w=n,this.sizePt.h=o;let d=this.screens[i];d&&(d.w!==u||d.h!==l)&&(this.dropScreen(d),d=null),d?(h.bindTexture(h.TEXTURE_2D,d.sharp),h.pixelStorei(h.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),h.texImage2D(h.TEXTURE_2D,0,h.RGBA,h.RGBA,h.UNSIGNED_BYTE,e),h.generateMipmap(h.TEXTURE_2D)):d={sharp:this.texture(u,l,e,!0),near:null,far:null,w:u,h:l},d.near=this.blurred(d.sharp,d.w,d.h,It,d.near),d.far=this.blurred(d.sharp,d.w,d.h,Math.max(r,It),d.far),this.screens[i]=d,this.farBlur=r}setSize(e,n){this.sizePt.w=Math.max(e,1),this.sizePt.h=Math.max(n,1)}clearScreen(e){this.ok&&(this.dropScreen(this.screens[e]),this.screens[e]=null)}dropScreen(e){e&&(this.gl.deleteTexture(e.sharp),this.drop(e.near),this.drop(e.far))}patchScreen(e,n,o,r){if(!this.ok)return;let i=this.screens[e];if(!i)return;let{w:h,h:u}=$a(n);if(o<0||r<0||o+h>i.w||r+u>i.h)return;let l=this.gl;l.bindTexture(l.TEXTURE_2D,i.sharp),l.pixelStorei(l.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),l.texSubImage2D(l.TEXTURE_2D,0,o,r,l.RGBA,l.UNSIGNED_BYTE,n),l.generateMipmap(l.TEXTURE_2D)}reblur(e){if(!this.ok)return;let n=this.screens[e];n&&(n.near=this.blurred(n.sharp,n.w,n.h,It,n.near),n.far=this.blurred(n.sharp,n.w,n.h,Math.max(this.farBlur,It),n.far))}setBlur(e){if(!(!this.ok||e===this.farBlur)){this.farBlur=e;for(let n of[this.screens.content,this.screens.revealed])n&&(n.far=this.blurred(n.sharp,n.w,n.h,Math.max(e,It),n.far))}}clear(){if(!this.ok)return;let e=this.gl;e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,this.canvas.width,this.canvas.height),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT)}blankTexture(){if(!this.blank){let e=this.gl;this.blank=e.createTexture(),e.bindTexture(e.TEXTURE_2D,this.blank),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST)}return this.blank}render(e,n,o,r,i={}){if(!this.ok)return;let h=this.screens.content;if(!h&&!this.alpha)return;if(!e&&this.alpha){this.clear();return}let u=i.same?h:this.screens.revealed??h,l=this.gl,d=this.canvas.width,f=this.canvas.height;l.bindFramebuffer(l.FRAMEBUFFER,null),l.viewport(0,0,d,f),l.disable(l.BLEND);let m=this.main;l.useProgram(m.p);let y=h?null:this.blankTexture();for(let E=0;E<6;E++){let p=E<3?h:u,_=p?E%3===0?p.sharp:E%3===1?p.near.tex:p.far.tex:y;l.activeTexture(l.TEXTURE0+E),l.bindTexture(l.TEXTURE_2D,_),l.uniform1i(m.loc(eo[E]),E)}l.uniform2f(m.loc("uSize"),this.sizePt.w,this.sizePt.h),l.uniform2f(m.loc("uPx"),d,f);let R=!!e;if(l.uniform1i(m.loc("uLive"),R?1:0),!e){l.uniform1i(m.loc("uRevealed"),0),this.quadDraw(m);return}let C=h?Math.min(Math.max(i.gain??1,0),1):0,P=e.energy*C,O=e.gravity*C,F=this.field;F[0]=e.ox,F[1]=e.oy,F[2]=e.spine,F[3]=e.radius,F[4]=e.squash,F[5]=e.time,F[6]=P,F[7]=e.swell,F[8]=e.width,F[9]=e.height,F[10]=O,F[11]=e.glow,F[12]=e.clearRadius,F[13]=e.rim,F[14]=e.tilt,F[15]=e.ring?1:0,F[16]=e.hold,F[17]=e.launched?1:0,F[18]=e.hairClearRadius,l.uniform1fv(m.loc("uF"),F);let M=P>0;l.uniform1i(m.loc("uContent"),e.hasCleared?0:1),l.uniform1i(m.loc("uRevealed"),e.launched?1:0),l.uniform1i(m.loc("uLens"),M||O>0?1:0),l.uniform1i(m.loc("uSame"),i.same||u===h?1:0),l.uniform1i(m.loc("uRound"),i.round?1:0),l.uniform1f(m.loc("uFloor"),Math.min(Math.max(i.floor??(this.alpha?0:1),0),1)),l.uniform1f(m.loc("uRelease"),Math.max(i.release??0,0)),l.uniform1f(m.loc("uAmplitude"),n.amplitude),l.uniform1f(m.loc("uLensWidth"),n.lensWidth),l.uniform1f(m.loc("uAberration"),n.aberration),l.uniform1f(m.loc("uBlur"),M?Math.max(n.blur,It):0),l.uniform1f(m.loc("uBlurAhead"),n.blurAhead),l.uniform1f(m.loc("uBlurBehind"),n.blurBehind),l.uniform1f(m.loc("uNear"),It);let A=Math.min(n.palette.colors.length,9);if(this.palKey!==n.palette){this.palKey=n.palette;for(let E=0;E<A;E++)this.pal.set(An(n.palette.colors[E]),E*3);this.ahead.set(An(n.palette.ahead)),this.behind.set(An(n.palette.behind))}if(l.uniform3fv(m.loc("uPal"),this.pal),l.uniform1i(m.loc("uPalCount"),Math.max(A,1)),l.uniform3fv(m.loc("uAhead"),this.ahead),l.uniform3fv(m.loc("uBehind"),this.behind),l.uniform1f(m.loc("uLead"),n.lead),l.uniform1f(m.loc("uTail"),n.tail),l.uniform1f(m.loc("uStrength"),n.strength),l.uniform1f(m.loc("uRimWidth"),n.rimWidth),l.uniform1f(m.loc("uRimSoftness"),n.rimSoftness),l.uniform1f(m.loc("uCorner"),n.cornerRadius),l.uniform1f(m.loc("uUneven"),n.rimUnevenness),l.uniform1f(m.loc("uPulse"),n.rimPulse),l.uniform1f(m.loc("uHairW"),n.hairlineWidth),l.uniform1f(m.loc("uHairO"),n.hairlineOpacity),l.uniform1f(m.loc("uHairWhite"),n.hairlineWhite),l.uniform3fv(m.loc("uLumps"),o),this.quadDraw(m),r&&r.count>0){let E=this.dot;l.enable(l.BLEND),l.blendFunc(l.ONE,l.ONE_MINUS_SRC_ALPHA),l.useProgram(E.p),l.uniform2f(E.loc("uSize"),this.sizePt.w,this.sizePt.h);let p=d/this.sizePt.w;l.uniform1f(E.loc("uScale"),p),l.uniform1f(E.loc("uPoint"),Math.ceil((n.particleSize+1)*p)+2),l.bindBuffer(l.ARRAY_BUFFER,this.dots),this.dotsSize<r.data.length&&(l.bufferData(l.ARRAY_BUFFER,r.data.byteLength,l.DYNAMIC_DRAW),this.dotsSize=r.data.length),l.bufferSubData(l.ARRAY_BUFFER,0,r.data,0,r.count*3),l.enableVertexAttribArray(0),l.vertexAttribPointer(0,3,l.FLOAT,!1,0,0),l.drawArrays(l.POINTS,0,r.count),l.disable(l.BLEND)}}prime(e,n,o,r,i={}){if(!this.ok)return;let h=this.gl;h.enable(h.SCISSOR_TEST),h.scissor(0,0,1,1),this.render(e,n,o,r,i),h.disable(h.SCISSOR_TEST),this.clear()}dispose(){if(!this.ok)return;let e=this.gl;this.dropScreen(this.screens.content),this.dropScreen(this.screens.revealed),this.screens={content:null,revealed:null},this.blank&&e.deleteTexture(this.blank),this.blank=null;for(let n of this.scratches.values())this.drop(n);this.scratches.clear();for(let n of[this.main,this.blur,this.copy,this.dot])e.deleteProgram(n.p);e.deleteBuffer(this.quad),e.deleteBuffer(this.dots)}}});var or={};fr(or,{SWEEP:()=>ut,SWEEP_CSS:()=>Ya,pullPage:()=>mo,sweepFrom:()=>na,sweepPage:()=>fo,warmSweep:()=>rr});function ja(){if(jt!==void 0)return jt;jt=null;let t=document.createElement("canvas"),e=t.getContext("webgl",{alpha:!0,antialias:!1,premultipliedAlpha:!0});if(!e)return null;let n=(l,d)=>{let f=e.createShader(l);return f?(e.shaderSource(f,d),e.compileShader(f),f):null},o=n(e.VERTEX_SHADER,no),r=n(e.FRAGMENT_SHADER,ao),i=e.createProgram();if(!o||!r||!i)return null;if(e.attachShader(i,o),e.attachShader(i,r),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))return console.warn("[sweep] the band shader failed to compile",e.getShaderInfoLog(r)),null;e.useProgram(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let h=e.getAttribLocation(i,"a");e.enableVertexAttribArray(h),e.vertexAttribPointer(h,2,e.FLOAT,!1,0,0);let u={};for(let l of["uRes","uTime","uProgress","uAlpha","uTight","uTravel","uHue","uBrightness","uSwell","uCurve","uCenter","uFrom","uOrigin","uEdge","uWake","uLine","uDots","uDpr","uLinger","uUnder","uUnderR","uUnderA","uDusk","uTones","uStops","uC0","uC1","uC2","uC3","uPalA","uPalB","uPalC","uPalD"])u[l]=e.getUniformLocation(i,l);return t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-sweep-band",""),t.style.cssText="position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0",t.addEventListener("webglcontextlost",()=>{t.remove(),jt=void 0}),Za(),jt={canvas:t,gl:e,at:u,hue:Math.random()*.4,born:performance.now()},jt}function Za(){if(document.querySelector("style[data-sweep-css]"))return;let t=document.createElement("style");t.setAttribute("data-sweep-css",""),t.textContent=Ya,document.head.appendChild(t)}function Bn(t){let e=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_ELEMENT),n=e.nextNode();for(;n;){let o=!0;if(!t.has(n)&&!n.hasAttribute("data-glass-gather")&&!n.hasAttribute("data-sweep-band")){let r=getComputedStyle(n),i=r.getPropertyValue("view-transition-name");i&&i!=="none"&&(n.setAttribute("data-sweep-unnamed",""),t.add(n)),o=r.display!=="none"}n=o?e.nextNode():ro(e)}}function ro(t){do if(t.nextSibling())return t.currentNode;while(t.parentNode());return null}function Ja(t){for(let e of t)e.removeAttribute("data-sweep-unnamed");t.clear()}function Qa(){if(un!==void 0)return un;un=null;let t=document.createElement("canvas"),e=new Ln(t,{alpha:!0});if(!e.ok)return null;t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-sweep-band",""),t.style.cssText="position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0";let n=()=>{let r=document.createElement("canvas");return r.setAttribute("aria-hidden","true"),r.setAttribute("data-glass-skip",""),r.style.cssText="position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none",r},o={canvas:t,renderer:e,pictures:[n(),n()],cut:null};t.addEventListener("webglcontextlost",()=>{t.remove();for(let r of o.pictures)r.remove();un=void 0}),Za();try{let r=document.createElement("style");r.setAttribute("data-sweep-cut",""),document.head.appendChild(r);let i=r.sheet;i&&(i.insertRule("html[data-sweep]::view-transition-old(root) {}",0),i.insertRule("html[data-sweep]::view-transition-new(sweep-lean) {}",1),o.cut=[i.cssRules[0],i.cssRules[1]])}catch{}return un=o,o}function uo(t,e){if(t){let[o,r,i,h]=[0,1,2,3].map(u=>lo(t[u%t.length]));return{colors:[r,i,o,h,r,Pn(i,h,.5),Pn(r,o,.5)],ahead:h,behind:o}}let n=o=>[0,1,2].map(r=>z(e.a[r]+e.b[r]*Math.cos(2*Math.PI*(e.c[r]*o+e.d[r])))*255);return{colors:[0,1,2,3,4,5,6].map(o=>n(o/7)),ahead:Pn(n(.2),[255,255,255],.45),behind:Pn(n(.7),[0,0,0],.3)}}function co({point:t,keep:e,under:n,span:o,above:r,work:i,change:h,done:u,S:l,from:d,colors:f,taken:m,engine:y,w:R}){yt=!0;let C=e instanceof HTMLElement?e:null,P=C?.contains(document.activeElement)?document.activeElement:null;C&&(C.inert=!0);let O=()=>{!C||!C.inert||(C.inert=!1,P?.isConnected&&document.activeElement===document.body&&P.focus({preventScroll:!0}))},{canvas:F,renderer:M,pictures:A}=R,E=document.documentElement,p=innerWidth,_=innerHeight,ee=m?.lean.canvas.isConnected?m:null,U=ee?ee.lean:ta(t,o,e,r),W=ee?.gather??0,he=ee?.haze??0,le=ar(e,t,l.sink,W),N=()=>l.beat>0?Zt(l.beat):void 0,Z=d==="center",we=Z?"center":d==="left"||d==="right"?"horizontal":"vertical",ae=d==="right",te=d==="top",q=z(Math.sqrt(p*_/oo),.6,2.2),me=p/q,Y=_/q,K=Na(we),ve=K;for(let[L,V]of Object.entries({...so,...l.wave}))typeof V=="number"&&Number.isFinite(V)&&(ve[L]=V);K.palette=uo(f,l.palette),K.cornerRadius=0,K.hairlineWidth/=Math.sqrt(q),K.particleSize/=Math.sqrt(q);let ze=Kn(K),H=Ha(K),Q={data:new Float32Array(H.length*3),count:0},ne=Zn(),v={x:0,y:0,a:0},$=Z&&n?.isConnected?n.getBoundingClientRect():null,xe=ae?p-t.x:t.x,Ce=te?_-t.y:t.y,pe;if(Z)pe=$&&$.width>0?{x:$.left,y:$.top,w:$.width,h:$.height}:{x:xe-29*q,y:Ce-29*q,w:58*q,h:58*q};else if(we==="horizontal"){let L=Math.min(_*.5,240*q);pe={x:-20*q,y:Ce-L/2,w:40*q,h:L}}else{let L=Math.min(p-48*q,345*q);pe={x:xe-L/2,y:_-20*q,w:L,h:40*q}}let at={x:pe.x/q,y:pe.y/q,w:pe.w/q,h:pe.h/q},ge=Math.min(2,devicePixelRatio||1,Math.sqrt(io/(p*_))),Ye=Math.max(1,Math.round(p*ge)),Je=Math.max(1,Math.round(_*ge)),mt=L=>L.hasAttribute("data-glass-skip")||L===e,ct=(L,V)=>{let J=A[L];J.isConnected||document.body.appendChild(J),(J.width!==Ye||J.height!==Je)&&(J.width=Ye,J.height=Je);let oe=J.getContext("2d");return oe?(oe.setTransform(ae?-ge:ge,0,0,te?-ge:ge,ae?Ye:0,te?Je:0),oe.globalAlpha=1,oe.fillStyle=Rn(document.body),oe.fillRect(0,0,p,_),Mn(oe,document.body,{origin:{left:0,top:0},region:{left:0,top:0,right:p,bottom:_},skip:mt}),M.setScreen(J,me,Y,K.blur,V),!0):!1};F.width=Ye,F.height=Je,F.style.width=`${p}px`,F.style.height=`${_}px`,F.style.transform=ae||te?`scale(${ae?-1:1}, ${te?-1:1})`:"",M.clear();let Mt=(L=0,V=0)=>{let J=ne.radius-Kt;if(J<=0)return"none";let oe=[],fe=(I,se)=>oe.push(`${(I-L).toFixed(1)}px ${(se-V).toFixed(1)}px`);for(let[I,se]of[[-.02,-.02],[1.02,-.02],[1.02,1.02],[-.02,1.02],[-.02,-.02]])fe(I*p,se*_);let Me=Math.cos(ne.tilt),re=Math.sin(ne.tilt);for(let I=0;I<=56;I++){let se=I/56*Math.PI*2,Se=((Math.cos(se)>=0?ne.spine:-ne.spine)+J*Math.cos(se))/ne.squash,rt=J*Math.sin(se),Bt=(ne.ox+Me*Se-re*rt)*q,Dt=(ne.oy+re*Se+Me*rt)*q;fe(ae?p-Bt:Bt,te?_-Dt:Dt)}return`polygon(evenodd, ${oe.join(", ")})`},ye=Kt+K.swell+12,ie="waiting",Ne=performance.now(),pt=0,be=0,Ct=0,gt=1,Qe={gather:W,haze:he},ht=!1,et=null,Be=null,Ke=new Set,je=()=>{for(let L of R.cut??[])L.style.clipPath=""},tt=()=>{let L=!!et&&!ne.hasCleared;et?.skipTransition(),U?.end(),U=null,O(),L&&ht&&(ht=!1,ct(1,"content"))},bt=L=>{tt(),L instanceof PointerEvent&&L.isPrimary&&L.button===0&&nr(L)},_e=()=>{et=null,Be?.cancel(),Be=null,je();for(let L of Fn)removeEventListener(L,bt,!0);E.removeAttribute("data-sweep"),Ja(Ke),e?.removeAttribute("data-sweep-kept"),ie==="run"&&tt()},St=()=>{Ct=performance.now(),gt=Qe.gather,ie="run"},Lt=L=>L.catch(()=>{}).then(()=>{tt(),ht=!1,ct(0,"content"),requestAnimationFrame(St)}),Et=()=>{ie="turn",U?.still(),ct(0,"content"),document.body.appendChild(F),Bn(Ke),E.setAttribute("data-sweep",""),$&&e?.setAttribute("data-sweep-kept","");let L=Promise.resolve(),V=!1,J=document.startViewTransition(async()=>{L=Promise.resolve().then(h),V=!await Promise.race([L.then(()=>!0,()=>!0),Zt(Ka).then(()=>!1)]),V||(ht=ct(1,"revealed"),Bn(Ke))});et=J,J.finished.catch(()=>{}).then(_e),J.ready.then(()=>{if(V){J.skipTransition(),Lt(L);return}if($)try{Be=E.animate({opacity:[1,0]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:"::view-transition-old(sweep-keep)"}),Be.pause()}catch{}for(let oe of Fn)addEventListener(oe,bt,{capture:!0,passive:!0});St()},()=>{Lt(L)})},Pt=()=>{U?.end(),U=null,le.end(),et?.skipTransition(),je(),M.lost||M.clear(),F.remove(),yt=!1,O(),u?.()};Promise.all([i,Zt(l.gather)]).then(N).then(()=>{pt=performance.now(),be=Qe.gather,ie="snap"},Pt);let Ft=$?Math.max(...[$.left,$.right].flatMap(L=>[$.top,$.bottom].map(V=>Math.hypot(L-($.left+$.width/2),V-($.top+$.height/2))))):0;return y.drive(()=>{if(!yt)return!1;let L=performance.now(),{gather:V,haze:J}=Qe;if(ie==="waiting"||ie==="snap"){let oe=z((L-Ne)/(l.gather+l.beat));if(V=W+Math.max(0,l.hold-W)*lt(oe)*oe,J=he,ie==="snap"){let fe=Math.max(l.strike,be),Me=fe>0?l.snap*(1-be/fe):0,re=Me>0?z((L-pt)/Me):1;if(V=be+(fe-be)*er(re),J=he+(1-he)*lt(re),re>=1)return Qe={gather:V,haze:J},U?.lean(V,J),le.to(V),Et(),!0}}else if(ie==="run"){if(M.lost)return Pt(),!1;let oe=L-Ct,fe=z(oe/(ze*1e3)),Me=Math.max(0,1-oe/Math.max(1,l.letGo))**2;if(V=gt*Me,J=Math.min(1,gt)*Me,fe>=1)return Pt(),!1;if(Oa(fe,at,me,Y,K,null,ne),et){if(ne.hasCleared)tt();else if(R.cut){R.cut[0].style.clipPath=Mt();let I=U?.canvas.getBoundingClientRect();R.cut[1].style.clipPath=I?Mt(I.left,I.top):""}Be&&(Be.currentTime=lt(z((ne.radius*q-Ft-24)/(.3*_)))*1e3)}let re=0;for(let I of H)Xa(I,ne,at,K,v),!(v.a<=.002)&&(Q.data[re*3]=v.x,Q.data[re*3+1]=v.y,Q.data[re*3+2]=Math.floor(I.size*10)+Math.min(v.a,.999),re++);Q.count=re,M.setSize(me,Y),M.setBlur(K.blur),M.render(ne,K,Wa(fe*ze,me,Y,0,K.rimPulse),Q,{floor:0,gain:1,round:!0,same:!ht,release:ht?ye:0})}return Qe={gather:V,haze:J},U?.lean(V,J),le.to(V),!0}),!0}function nr(t){let e=r=>{if(o(),r.target!==document.documentElement)return;let i=document.elementFromPoint(t.clientX,t.clientY);!(i instanceof HTMLElement)||i===document.documentElement||(r.stopImmediatePropagation(),i.closest("a[href], button, input, select, textarea, summary, [tabindex]")?.focus({preventScroll:!0}),i.click())},n=setTimeout(()=>o(),1500),o=()=>{clearTimeout(n),removeEventListener("click",e,!0)};addEventListener("click",e,!0)}function ho({zone:t,along:e,lag:n,center:o,sideways:r,far:i}){let l=n+t,d=Math.ceil((l+t+1.5*e)/4),f=d*4,m=document.createElement("canvas");m.width=r?d:96,m.height=r?96:d;let y=m.getContext("2d");if(!y)return null;let R=y.createImageData(m.width,m.height);for(let O=0;O<96;O++){let F=z(((O+.5)/96-o)/.5,-1,1),M=l-n*F*F;for(let A=0;A<d;A++){let E=z(((A+.5)*4-M+t)/(2*t)),p=i?d-1-A:A;R.data[(r?O*m.width+p:p*m.width+O)*4+3]=Math.round(255*E*E*(3-2*E))}}y.putImageData(R,0,0);let C=m.toDataURL("image/png"),P=new Image;return P.src=C,P.decode?.().catch(()=>{}),{url:C,length:f,crest:l,read:P}}function ar(t,e,n,o){let r=n>0&&t instanceof HTMLElement?t:null;if(!r)return{to:u=>{},end:()=>{}};let i=r.getBoundingClientRect(),h={origin:r.style.transformOrigin,transform:r.style.transform};return r.style.transformOrigin=`${e.x-i.left}px ${e.y-i.top}px`,{to:u=>{r.style.transform=`scale(${(1/(1+n*Oe.pull*Math.max(0,u-o))).toFixed(4)})`},end:()=>{r.style.transformOrigin=h.origin,r.style.transform=h.transform}}}function fo({at:t,keep:e,under:n=e,span:o,above:r,tune:i,work:h,change:u,done:l,...d}){let f={...ut,...i},m=d.from??f.from,y=d.colors!==void 0?d.colors:f.colors,R=Ot;Ot=null;let C=ea()&&!yt?_t():null,P=C&&f.look==="wave"?Qa():null;if(C&&P)return co({point:t,keep:e,under:n,span:o,above:r,work:h,change:u,done:l,S:f,from:m,colors:y?.length?y:null,taken:R,engine:C,w:P});let O=C&&ja();if(!C||!O)return R?.lean.end(),!1;yt=!0;let F=e instanceof HTMLElement?e:null,M=F?.contains(document.activeElement)?document.activeElement:null;F&&(F.inert=!0);let{canvas:A,gl:E,at:p}=O,_=document.documentElement,ee=innerWidth,U=innerHeight,W=Math.min(2,devicePixelRatio||1),he=R?.lean.canvas.isConnected?R:null,le=he?he.lean:ta(t,o,e,r),N=he?.gather??0,Z=he?.haze??0,we=ar(e,t,f.sink,N),ae=()=>f.beat>0?Zt(f.beat):void 0,te=y?.length?y:null,q=m==="center",me=m==="left"||m==="right",Y=m==="bottom"||m==="right",K=f.wake>0&&!!te,ve=Math.max(.2,f.linger),ze=K?ve:Math.max(.2,Math.sqrt(4.6/f.tight)),H=Math.hypot(Math.max(t.x,ee-t.x),Math.max(t.y,U-t.y))/U,Q=q?{start:0,end:H+ze}:{start:-.2,end:1+ze+f.curve},ne=z(me?t.y/U:t.x/ee),v=(L,V)=>{let J=Y?1-V:V;return me?[J*ee,L*U]:[L*ee,J*U]},$=(L,V=0,J=0)=>{let oe=Q.start+(Q.end-Q.start)*L,fe=[],Me=(re,I)=>fe.push(`${(re-V).toFixed(1)}px ${(I-J).toFixed(1)}px`);if(q){let re=[[-.02,-.02],[1.02,-.02],[1.02,1.02],[-.02,1.02],[-.02,-.02]];for(let[I,se]of re)Me(I*ee,se*U);for(let I=0;I<=48;I++){let se=I/48*Math.PI*2;Me(t.x+Math.cos(se)*oe*U,t.y+Math.sin(se)*oe*U)}return`polygon(evenodd, ${fe.join(", ")})`}for(let re=0;re<=32;re++){let I=-.02+1.04*re/32,se=z((I-ne)/.5,-1,1);Me(...v(I,oe-f.curve*se*se))}return Me(...v(1.02,oe+3)),Me(...v(-.02,oe+3)),`polygon(${fe.join(", ")})`},xe=me?ee:U,Ce=q?0:Math.max(0,f.soft)*.5*xe/Math.sqrt(f.tight),pe=Ce>0?ho({zone:Ce,along:xe,lag:f.curve*xe,center:ne,sideways:me,far:Y}):null,at=((q?H:1+f.curve+Ce/xe)-Q.start)/(Q.end-Q.start);A.width=Math.round(ee*W),A.height=Math.round(U*W),A.style.width=`${ee}px`,A.style.height=`${U}px`,E.viewport(0,0,A.width,A.height),E.uniform2f(p.uRes,A.width,A.height),E.uniform1f(p.uTight,f.tight),E.uniform2f(p.uTravel,Q.start,Q.end),E.uniform1f(p.uHue,O.hue),E.uniform1f(p.uBrightness,_.getAttribute("data-theme")==="dark"?f.dim:f.brightness),E.uniform1f(p.uSwell,f.swell),E.uniform1f(p.uCurve,f.curve),E.uniform1f(p.uCenter,ne),E.uniform1f(p.uFrom,to.indexOf(m)),E.uniform2f(p.uOrigin,t.x*W,t.y*W),E.uniform1f(p.uEdge,f.edge*W),E.uniform1f(p.uTones,f.tones),E.uniform1f(p.uWake,f.wake*W),E.uniform1f(p.uLine,Math.max(.5,f.line)*W),E.uniform1f(p.uDots,f.dots),E.uniform1f(p.uDpr,W),E.uniform1f(p.uLinger,ve);let ge=q&&n?n.getBoundingClientRect():null,Ye=()=>{let L=n?.isConnected?n.getBoundingClientRect():null;if(!n||!L||L.width<=0)return;let V=Math.min(L.width/2,L.height/2,parseFloat(getComputedStyle(n).borderTopLeftRadius)||0);E.uniform4f(p.uUnder,(L.left+L.width/2)*W,(L.top+L.height/2)*W,L.width/2*W,L.height/2*W),E.uniform1f(p.uUnderR,V*W)};E.uniform4f(p.uUnder,0,0,0,0),ge&&Ye();let Je=ge?Math.max(Math.hypot(ge.left-t.x,ge.top-t.y),Math.hypot(ge.right-t.x,ge.top-t.y),Math.hypot(ge.left-t.x,ge.bottom-t.y),Math.hypot(ge.right-t.x,ge.bottom-t.y)):0,mt=[(Je+24)/(Q.end*U),(Je+24)/(Q.end*U)+.3/Q.end].map(L=>z(L,0,.98)),ct=L=>1-lt(z((L-mt[0])/Math.max(.001,mt[1]-mt[0])));if(E.uniform1f(p.uStops,te?1:0),te)for(let L=0;L<4;L++)E.uniform3f(p[`uC${L}`],...tr(te[L%te.length]));let{a:Mt,b:ye,c:ie,d:Ne}=f.palette;E.uniform3f(p.uPalA,Mt[0],Mt[1],Mt[2]),E.uniform3f(p.uPalB,ye[0],ye[1],ye[2]),E.uniform3f(p.uPalC,ie[0],ie[1],ie[2]),E.uniform3f(p.uPalD,Ne[0],Ne[1],Ne[2]),E.clearColor(0,0,0,0),E.clear(E.COLOR_BUFFER_BIT),document.body.appendChild(A);let pt=f.hold>=f.strike,be="waiting",Ct=performance.now(),gt=0,Qe=0,ht=0,et=1,Be=1,Ke={gather:N,haze:Z,progress:0,strength:0},je=null,tt=[],bt=new Set,_e=()=>{je?.skipTransition(),le?.end(),le=null},St=L=>{_e(),L instanceof PointerEvent&&L.isPrimary&&L.button===0&&nr(L)},Lt=()=>{je=null;for(let L of tt)L.cancel();tt=[];for(let L of Fn)removeEventListener(L,St,!0);_.removeAttribute("data-sweep"),Ja(bt),e?.removeAttribute("data-sweep-kept"),be==="run"&&_e()},Et=()=>{ht=performance.now(),et=Ke.strength,Be=Ke.gather,be="run"},Pt=()=>{be="turn",le?.still(),Bn(bt),_.setAttribute("data-sweep",""),ge&&e?.setAttribute("data-sweep-kept","");let L=Promise.resolve(),V=!1,J=document.startViewTransition(async()=>{L=Promise.resolve().then(u),V=!await Promise.race([L.then(()=>!0,()=>!0),Zt(Ka).then(()=>!1)]),V||Bn(bt)});je=J,J.finished.catch(()=>{}).then(Lt),J.ready.then(()=>{if(V){J.skipTransition(),L.catch(()=>{}).then(()=>{_e(),requestAnimationFrame(Et)});return}let oe=(I,se=0,Se=0)=>{try{let rt=_.animate({clipPath:[$(0,se,Se),$(1,se,Se)]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:I});rt.pause(),tt.push(rt)}catch{}},fe=(I,se=0,Se=0)=>{if(!pe)return!1;try{let rt=Dn=>{let cn=(Q.start+(Q.end-Q.start)*Dn)*xe-pe.crest,Rt=Y?xe-cn-pe.length:cn;return me?`${(Rt-se).toFixed(1)}px ${-Se}px`:`${-se}px ${(Rt-Se).toFixed(1)}px`},Bt=me?`${pe.length}px ${U}px`:`${ee}px ${pe.length}px`,Dt=`url("${pe.url}")`,Wt=_.animate({maskImage:[Dt,Dt],maskSize:[Bt,Bt],maskRepeat:["no-repeat","no-repeat"],maskPosition:[rt(0),rt(1)]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:I});return Wt.pause(),tt.push(Wt),!0}catch{return!1}},Me=(I,se=0,Se=0)=>{fe(I,se,Se)||oe(I,se,Se)};Me("::view-transition-old(root)");let re=le?.canvas.getBoundingClientRect();if(re&&Me("::view-transition-new(sweep-lean)",re.left,re.top),ge)try{let I=_.animate({opacity:[1,1,0,0],offset:[0,mt[0],mt[1],1]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:"::view-transition-old(sweep-keep)"});I.pause(),tt.push(I)}catch{}for(let I of Fn)addEventListener(I,St,{capture:!0,passive:!0});Et()},()=>L.catch(()=>{}).then(()=>{_e(),Et()}))},Ft=()=>{le?.end(),le=null,we.end(),je?.skipTransition(),A.remove(),yt=!1,F&&(F.inert=!1,M?.isConnected&&document.activeElement===document.body&&M.focus({preventScroll:!0})),l?.()};return Promise.all([h,Zt(f.gather)]).then(ae).then(()=>{gt=performance.now(),Qe=Ke.gather,be="snap"},Ft),C.drive(()=>{if(!yt)return!1;let L=performance.now(),{gather:V,haze:J,progress:oe,strength:fe}=Ke,Me={along:0,ring:0};if(be==="waiting"||be==="snap"){let re=z((L-Ct)/(f.gather+f.beat));if(V=N+Math.max(0,f.hold-N)*lt(re)*re,J=pt?Math.max(Z,Math.min(1,V)):Z,fe=(pt?1:.55)*lt(re),oe=f.peek*lt(re),be==="snap"){let I=Math.max(f.strike,Qe),se=I>0?f.snap*(1-Qe/I):0,Se=se>0?z((L-gt)/se):1;V=Qe+(I-Qe)*er(Se),J=Z+(1-Z)*lt(Se),fe=Math.max(fe,lt(Se)),Se>=1&&Pt()}}else if(be==="run"){let re=L-ht,I=z(re/f.run),se=Math.max(0,1-re/f.release)**2;V=Be*se,J=Math.min(1,Be)*se;let Se=f.rippleRun>0?z(re/f.rippleRun):1;Me={along:Oe.peek+(1-Oe.peek)*(1-(1-Se)**2.4),ring:f.ripple*(1-Se)**1.2*lt(z(re/f.ramp))},oe=f.peek+(1-f.peek)*(1-(1-I)**2.4),fe=(K?1-lt(z((I-.7)/.3)):(1-I)**1.2)*(et+(1-et)*lt(z(re/f.ramp)));for(let rt of tt)rt.currentTime=z(oe)*1e3;if(je&&oe>=at&&_e(),I>=1)return Ft(),!1}return Ke={gather:V,haze:J,progress:oe,strength:fe},le?.lean(V,J),we.to(V),le?.ripple(Me.along,Me.ring),E.uniform1f(p.uTime,(L-O.born)/1e3),E.uniform1f(p.uProgress,oe),E.uniform1f(p.uAlpha,z(fe*f.alpha,0,1.5)),E.uniform1f(p.uUnderA,be==="run"?ct(oe):1),E.uniform1f(p.uDusk,z(f.dusk)*z(V)),ge&&Ye(),E.clear(E.COLOR_BUFFER_BIT),E.drawArrays(E.TRIANGLE_STRIP,0,4),!0}),!0}function na(t,e=ut.from){let n=t.getBoundingClientRect(),o=e==="center"&&t.matches('[role="slider"]'),r={x:o?n.right-n.height/2:n.left+n.width/2,y:n.top+n.height/2},i=0;for(let f of document.querySelectorAll("[data-sweep-above]"))i=Math.max(i,f.getBoundingClientRect().bottom);let h=i<r.y?i:0,u=e==="top"?{x:r.x,y:h}:e==="bottom"?{x:r.x,y:innerHeight}:e==="left"?{x:0,y:r.y}:e==="right"?{x:innerWidth,y:r.y}:r,l=e==="center"&&i<r.y?(r.y-i)/Oe.reach:1/0,d=o&&t.querySelector('[data-glass-slide="disc"]')||t;return{at:u,keep:t.closest("[data-sweep-keep]")??t,under:d,span:Math.min(innerWidth,innerHeight,l),above:h,from:e}}function rr(t,e=ut.from){if(typeof window>"u")return()=>{};let n=0,o=0,r=!1,i=[()=>{if(!t?.isConnected)return;let{at:l,keep:d,span:f,above:m}=na(t,e);Ba(l,{span:f??Math.min(innerWidth,innerHeight),keep:d,above:m,skip:d&&(y=>y===d)})},()=>{ut.look==="wave"&&Qa()?null:ja()}],h=()=>{if(r)return;let l=!yt&&!Ot&&ea()&&_t()?i.shift():void 0;if(l){try{l()}catch{}i.length&&u()}},u=()=>{typeof requestIdleCallback=="function"?o=requestIdleCallback(h,{timeout:2e3}):n=window.setTimeout(h,120)};return u(),()=>{r=!0,window.clearTimeout(n),o&&typeof cancelIdleCallback=="function"&&cancelIdleCallback(o)}}function mo(t,e=ut.from){let n=!1,o=!1,r=null,i=()=>{},h=()=>{},u=typeof window<"u"&&ut.warm>0?window.setTimeout(()=>{h=rr(t,e)},ut.warm):0,l=()=>{window.clearTimeout(u),h()},d=()=>{r&&Ot===r&&(Ot=null,r.lean.end()),r=null},f=()=>{if(r&&Ot!==r)r=null;else{let P=z(Number(t.getAttribute("aria-valuenow"))/100||0);if(!r&&P>0&&ut.drag>0){let{at:O,keep:F,span:M,above:A}=na(t,e),E=ta(O,M,F,A);E?r=Ot={lean:E,gather:0,haze:0}:n=!1}if(r&&(P<=0&&!n||!r.lean.canvas.isConnected)&&(d(),n=!1),r){let O=P**Math.max(.05,ut.dragCurve);return r.gather=ut.drag*O,r.haze=ut.dragHaze*O,r.lean.lean(r.gather,r.haze),!0}if(n)return!0}return o=!1},m=()=>{if(n=!0,l(),o||!ea()||yt)return;let P=_t();P&&(o=!0,i=P.drive(f))},y=()=>{n=!1},R=["pointerdown","keydown"],C=["pointerup","pointercancel","keyup","blur"];for(let P of R)t.addEventListener(P,m);for(let P of C)t.addEventListener(P,y);return()=>{for(let P of R)t.removeEventListener(P,m);for(let P of C)t.removeEventListener(P,y);l(),i(),d()}}var to,ut,Ya,Ka,Fn,no,ao,jt,un,oo,io,so,lo,Pn,lt,er,tr,Zt,yt,ea,ta,Ot,ir=Xt(()=>{"use strict";Xn();Vn();Ga();Jn();Va();to=["top","bottom","left","right","center"],ut={look:"wave",wave:{},letGo:240,from:"top",colors:null,edge:0,tones:1,soft:0,dusk:0,wake:600,line:30,dots:.5,linger:.5,drag:.2,dragCurve:3,dragHaze:1,warm:3e3,gather:1500,hold:1.35,strike:1.8,sink:0,beat:0,snap:700,ripple:1,rippleRun:900,release:1200,run:1700,ramp:140,peek:.08,tight:15,curve:.4,alpha:1.1,brightness:1.8,dim:1.8,swell:.3,palette:{a:[.3868,.4775,.9051],b:[.3987,.2431,.0931],c:[.5,.5,.5],d:[.4333,.0268,.7671]}},Ya=`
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
`,Ka=200,Fn=["pointerdown","wheel","keydown"],no=`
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
}`;oo=393*852,io=9e6,so={anticipation:0,pull:0,inhale:0,gatherGlow:0,gatherDots:0};lo=t=>{let[e,n,o]=tr(t);return[e*255,n*255,o*255]},Pn=(t,e,n)=>[t[0]+(e[0]-t[0])*n,t[1]+(e[1]-t[1])*n,t[2]+(e[2]-t[2])*n];lt=t=>t*t*(3-2*t),er=t=>1-(1-t)**3,tr=t=>{let e=t.replace("#",""),n=parseInt(e.length===3?e.replace(/./g,"$&$&"):e,16)||0;return[(n>>16)/255,(n>>8&255)/255,(n&255)/255]},Zt=t=>new Promise(e=>setTimeout(e,t));yt=!1,ea=()=>typeof document<"u"&&!document.hidden&&typeof document.startViewTransition=="function"&&!matchMedia("(prefers-reduced-motion: reduce)").matches,ta=(t,e,n,o)=>Da(t,{span:e??Math.min(innerWidth,innerHeight),keep:n,above:o,skip:n&&(r=>r===n)});Ot=null});var po={look:"band",gather:620,hold:1,strike:1,snap:440,release:220,run:2700,tight:28,curve:.12,alpha:1.1,brightness:1.15,dim:1.15,swell:.15,tones:0,soft:1.2,dusk:.09},go={dark:{a:[.6845,.4668,.5485],b:[.3523,.3275,.4449],c:[.5,.5,.5],d:[.8777,.2144,.525]},light:{a:[.2145,.5587,.8347],b:[.258,.2285,.173],c:[.5,.5,.5],d:[.3511,.9302,.6401]}},sr=()=>Promise.resolve().then(()=>(ir(),or)),Bo=()=>{sr().catch(()=>{})};function Do(t,e,n,o){let r=!1,i=()=>{r||(r=!0,o?.())};if(!e||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches){n(),i();return}sr().then(({sweepFrom:h,sweepPage:u})=>{try{let{at:l,keep:d,above:f}=h(e,"center");u({at:l,keep:d,above:f,from:"top",colors:null,tune:{...po,palette:go[t]},work:Promise.resolve(),change:n,done:i})||(n(),i())}catch{n(),i()}},()=>{n(),i()})}export{go as THEME_PALETTE,po as THEME_TURN,sr as loadThemeSweep,Do as turnGlassTheme,Bo as warmThemeSweep};
