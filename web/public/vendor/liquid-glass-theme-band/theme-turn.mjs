var ba=Object.defineProperty;var dr=(t,e,n)=>e in t?ba(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n;var Yt=(t,e,n)=>()=>{if(n)throw n[0];try{return t&&(e=t(t=0)),e}catch(o){throw n=[o],o}};var fr=(t,e)=>{for(var n in e)ba(t,n,{get:e[n],enumerable:!0})};var Pe=(t,e,n)=>dr(t,typeof e!="symbol"?e+"":e,n);function Dt(t,e){let n=[],o=0,r=0;for(let i=0;i<t.length;i++){let h=t[i];h==="("?o++:h===")"?o--:h===e&&o===0&&(n.push(t.slice(r,i)),r=i+1)}return n.push(t.slice(r)),n.map(i=>i.trim()).filter(Boolean)}function Kt(t,e){if(!t)return e/2;let n=/^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(t);return n?e*Number(n[1])/100+(n[2]==="-"?-1:1)*Number(n[3]):/^-?[\d.]/.test(t)?un(t,e):t==="left"||t==="top"?0:t==="right"||t==="bottom"?e:e/2}function Hn(t,e,n){let[o,r,i,h]=Dt(t," ");return h?[o==="right"?e-Kt(r,e):Kt(r,e),i==="bottom"?n-Kt(h,n):Kt(h,n)]:((o==="top"||o==="bottom"||r==="left"||r==="right")&&([o,r]=[r,o]),[Kt(o,e),Kt(r,n)])}function Zt(t,e=""){let n=wa.get(t);if(n&&n.key===e)return n.ok;let o=!1;try{let r=document.createElement("canvas");r.width=r.height=1;let i=r.getContext("2d",{willReadFrequently:!0});i&&(i.drawImage(t,0,0,1,1),i.getImageData(0,0,1,1),o=!0)}catch{}return wa.set(t,{key:e,ok:o}),o}function Xn(t,e){if(t.complete)return t.naturalWidth>0;if(!e)return!1;let n=Wn.get(t);if(!n){let o=n=new Set;Wn.set(t,o),t.addEventListener("load",()=>{Wn.delete(t),o.forEach(r=>r())},{once:!0})}return n.add(e),!1}function Ta(t){let e=Sn.get(t);return e||(Sn.size>200&&Sn.clear(),e=new Image,mr(t)||(e.crossOrigin="anonymous"),e.decoding="async",e.src=t,Sn.set(t,e)),e}function xa(t,e,n,o,r,i,h){let u=h.objectFit,l=r.w,d=r.h;if(u!=="fill"){let R=Math.min(r.w/n,r.h/o),C=u==="cover"?Math.max(r.w/n,r.h/o):u==="none"?1:u==="scale-down"?Math.min(1,R):R;l=n*C,d=o*C}let[f,m]=Hn(h.objectPosition,r.w-l,r.h-d),y=i>0||l>r.w+.5||d>r.h+.5;y&&(t.save(),t.beginPath(),t.roundRect(r.x,r.y,r.w,r.h,i),t.clip()),t.drawImage(e,r.x+f,r.y+m,l,d),y&&t.restore()}function pr(t,e,n,o,r,i){if(ya)return;let h=`${n}|${i}|${Math.round(o.w)}x${Math.round(o.h)}`,u=va.get(e);if(!u||u.key!==h){let l=e.cloneNode(!0),d=[e,...e.querySelectorAll("*")],f=[l,...l.querySelectorAll("*")];d.forEach((y,R)=>{let C=getComputedStyle(y),L=f[R];L.removeAttribute("class"),L.style.fill=C.fill,L.style.stroke=C.stroke,L.style.animation="none"}),l.setAttribute("xmlns","http://www.w3.org/2000/svg"),l.setAttribute("width",String(o.w)),l.setAttribute("height",String(o.h)),l.style.color=n;let m=new Image;m.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(l))}`,u={key:h,image:m},va.set(e,u)}Xn(u.image,r)&&(Zt(u.image)?t.drawImage(u.image,o.x,o.y,o.w,o.h):ya=!0)}function Ma(t,e){let n=[];for(let o of t){let r=Dt(o," "),i=[];for(;r.length&&/^-?[\d.]+(%|px)$/.test(r[r.length-1]);)i.unshift(r.pop());if(!r.length)continue;let h=r.join(" ").replace(/currentcolor/gi,e);i.length||n.push({color:h,at:null,px:!1});for(let u of i)n.push({color:h,at:parseFloat(u),px:u.endsWith("px")})}return n.length>1?n:null}function gr(t,e){let n=/^url\((['"]?)(.*)\1\)$/.exec(t);if(n)return{kind:"url",src:n[2]};let o=/^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(t);if(!o)return null;let r=!!o[1],i=Dt(o[3],","),h=i[0]??"",u=h.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i,"").trim(),l=u===""&&h!=="";if(o[2]==="linear"){let C=Math.PI,L="",W=l;if(/^to\s/.test(u)){let M=/top/.test(u)?"t":/bottom/.test(u)?"b":"",A=/left/.test(u)?"l":/right/.test(u)?"r":"";M&&A?L=M+A:C={t:0,r:Math.PI/2,b:Math.PI,l:Math.PI*1.5}[M||A]??Math.PI,W=!0}else if(/^-?[\d.]+(deg|grad|rad|turn)$/.test(u)){let M=parseFloat(u);C=u.endsWith("turn")?M*Math.PI*2:u.endsWith("grad")?M*Math.PI/200:u.endsWith("rad")?M:M*Math.PI/180,W=!0}let P=Ma(W?i.slice(1):i,e);return P&&{kind:"linear",repeating:r,stops:P,angle:C,corner:L}}let d=l||/^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(u),[f="",m="center"]=d?u.split(/\s*\bat\s+/):[],y=f.match(/-?[\d.]+(px|%)/g)??[],R=Ma(d?i.slice(1):i,e);return R&&{kind:"radial",repeating:r,stops:R,circle:/circle/.test(f)||y.length===1,extent:/(closest|farthest)-(side|corner)/.exec(f)?.[0]??"farthest-corner",size:y,at:m}}function br(t){let e=t.backgroundImage,n=/currentcolor/i.test(e)?`${e}|${t.color}`:e,o=En.get(n);return o||(En.size>300&&En.clear(),o=Dt(e,",").map(r=>gr(r,t.color)),En.set(n,o)),o}function Sa(t){let e=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(t);if(e)return`rgba(${e[1]}, ${e[2]}, ${e[3]}, 0)`;let n=/^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(t);return n?`${n[1]} / 0)`:t}function Ea(t,e,n,o=1){let r=t.map(f=>f.at===null?null:f.px?f.at/Math.max(e,1e-6):f.at/100);r[0]===null&&(r[0]=0),r[r.length-1]===null&&(r[r.length-1]=1);for(let f=1;f<r.length;f++){if(r[f]===null){let m=f;for(;r[m]===null;)m++;let y=r[f-1],R=Math.max(r[m],y);for(let C=f;C<m;C++)r[C]=y+(R-y)*(C-f+1)/(m-f+1)}r[f]=Math.max(r[f],r[f-1])}let i=[];t.forEach((f,m)=>{let y=r[m],R=t[m-1],C=t[m+1],L=!ln(f.color),W=L&&!!R&&ln(R.color),P=L&&!!C&&ln(C.color);W&&i.push([y,Sa(R.color)]),P&&i.push([y,Sa(C.color)]),!W&&!P&&i.push([y,f.color])});let h=i[0][0],u=i[i.length-1][0],l=u-h;if(n&&l>1e-4){let f=Math.floor(-h/l),m=Math.ceil((o-h)/l)-f;if(m>200)return null;let y=i;i=[];for(let R=f;R<f+m;R++)for(let[C,L]of y)i.push([C+R*l,L]);h+=f*l,u=h+m*l}let d=Math.max(u-h,.02/Math.max(e,1e-6));return{from:h,to:h+d,stops:i.map(([f,m])=>[Math.min(1,Math.max(0,(f-h)/d)),m])}}function wr(t,e,n,o){if(e.kind==="linear"){let C=e.angle;if(e.corner){let _=Math.atan2(o,n);C={tr:_,br:Math.PI-_,bl:Math.PI+_,tl:-_}[e.corner]??_}let L=Math.sin(C),W=Math.cos(C),P=Math.abs(n*L)+Math.abs(o*W),M=Ea(e.stops,P,e.repeating);if(!M)return;let A=_=>n/2+L*P*(_-.5),S=_=>o/2-W*P*(_-.5),p=t.createLinearGradient(A(M.from),S(M.from),A(M.to),S(M.to));for(let[_,J]of M.stops)p.addColorStop(_,J);t.fillStyle=p,t.fillRect(0,0,n,o);return}let[r,i]=Hn(e.at,n,o),h=[Math.abs(r),Math.abs(n-r)],u=[Math.abs(i),Math.abs(o-i)],l=e.extent.startsWith("closest")?Math.min:Math.max,d=l(...h),f=l(...u);if(e.size.length?(d=un(e.size[0],n),f=e.size[1]?un(e.size[1],o):d):e.circle?d=f=e.extent.endsWith("corner")?Math.hypot(d,f):l(d,f):e.extent.endsWith("corner")&&(d*=Math.SQRT2,f*=Math.SQRT2),d<.01||f<.01)return;let m=Ea(e.stops,d,e.repeating,Math.hypot(Math.max(...h)/d,Math.max(...u)/f));if(!m)return;let y=Math.max(0,d*m.from),R=t.createRadialGradient(0,0,y,0,0,Math.max(d*m.to,y+.001));for(let[C,L]of m.stops)R.addColorStop(C,L);t.save(),t.translate(r,i),t.scale(1,f/d),t.fillStyle=R,t.fillRect(-r,-i*d/f,n,o*d/f),t.restore()}function xr(t,e,n,o,r){let i=br(e),h=Dt(e.backgroundSize,","),u=Dt(e.backgroundPosition,","),l=Dt(e.backgroundRepeat,",");for(let d=i.length-1;d>=0;d--){let f=i[d];if(!f)continue;let m=null,y=n.w,R=n.h;if(f.kind==="url"){if(m=Ta(f.src),!Xn(m,r)||!Zt(m))continue;y=m.naturalWidth,R=m.naturalHeight}let C=h[d%h.length]??"auto";if(C==="cover"||C==="contain"){let N=(C==="cover"?Math.max:Math.min)(n.w/y,n.h/R);y*=N,R*=N}else{let[N="auto",j="auto"]=Dt(C," "),pe=y/R;N!=="auto"&&(y=un(N,n.w)),j!=="auto"&&(R=un(j,n.h)),m&&N!=="auto"&&j==="auto"&&(R=y/pe),m&&N==="auto"&&j!=="auto"&&(y=R*pe)}if(!(y>=.5&&R>=.5))continue;let[L,W]=Hn(u[d%u.length]??"0% 0%",n.w-y,n.h-R),P=l[d%l.length]??"repeat",[M,A=M]=P.split(" "),S=P!=="repeat-y"&&M!=="no-repeat",p=P!=="repeat-x"&&A!=="no-repeat",_=n.x+L,J=n.y+W,U=S?Math.floor((o.x-_)/y):0,O=S?Math.floor((o.x+o.w-_-.01)/y):0,ce=p?Math.floor((o.y-J)/R):0,ie=p?Math.floor((o.y+o.h-J-.01)/R):0;if(!((O-U+1)*(ie-ce+1)>400))try{for(let N=ce;N<=ie;N++)for(let j=U;j<=O;j++)t.save(),t.translate(_+j*y,J+N*R),m?t.drawImage(m,0,0,y,R):wr(t,f,y,R),t.restore()}catch{t.restore()}}}function vr(t,e,n,o,r,i,h,u){let l=e.textContent??"",d=l.replace(/\s+/g," ").trim();if(!d)return;u.selectNodeContents(e);let f=[...u.getClientRects()].filter(A=>A.width>.5);if(!f.some(h))return;let m=n.textTransform;m==="uppercase"?d=d.toLocaleUpperCase(i):m==="lowercase"?d=d.toLocaleLowerCase(i):m==="capitalize"&&(d=d.replace(/(^|\s)(\S)/g,(A,S,p)=>S+p.toUpperCase()));let y=n.direction==="rtl";t.font=`${n.fontStyle} ${n.fontWeight} ${n.fontSize} ${n.fontFamily}`,"letterSpacing"in t&&(t.letterSpacing=n.letterSpacing==="normal"?"0px":n.letterSpacing),t.direction=y?"rtl":"ltr",t.textAlign="left",t.fillStyle=n.color,t.textBaseline="alphabetic";let R=t.measureText("Hg\u0130\u015F"),C=R.fontBoundingBoxAscent,L=R.fontBoundingBoxDescent,W=t.measureText(" ").width,P=d.split(" "),M=0;f.forEach((A,S)=>{let p="";if(S===f.length-1)p=P.slice(M).join(" ");else for(;M<P.length;){let U=p?`${p} ${P[M]}`:P[M];if(p&&t.measureText(U).width>A.width+1)break;p=U,M++}if(!p||!h(A))return;let _=S===0&&!y&&/^\s/.test(l)&&A.width-t.measureText(p).width>W*.5?W:0,J=A.top-r+(A.height-(C+L))/2+C;t.fillText(p,A.left-o+_,J)})}function yr(t,e,n,o){let r=t.getTransform(),i=r.a,h=r.d,u=Math.max(0,Math.floor(e.x*i+r.e)),l=Math.max(0,Math.floor(e.y*h+r.f)),d=Math.min(t.canvas.width,Math.ceil((e.x+e.w)*i+r.e))-u,f=Math.min(t.canvas.height,Math.ceil((e.y+e.h)*h+r.f))-l;if(d<1||f<1)return;let m=Math.ceil(o*i*3);wt??(wt=document.createElement("canvas")),wt.width=d+2*m,wt.height=f+2*m;let y=wt.getContext("2d");y&&(y.imageSmoothingEnabled=!1,y.drawImage(t.canvas,u,l,d,f,m,m,d,f),y.drawImage(wt,m,m,1,f,0,m,m,f),y.drawImage(wt,m+d-1,m,1,f,m+d,m,m,f),y.drawImage(wt,0,m,d+2*m,1,0,0,d+2*m,m),y.drawImage(wt,0,m+f-1,d+2*m,1,0,m+f,d+2*m,m),t.save(),t.beginPath(),t.roundRect(e.x,e.y,e.w,e.h,n),t.clip(),t.setTransform(1,0,0,1,0,0),t.globalAlpha=1,t.clearRect(u,l,d,f),t.filter=`blur(${o*i}px)`,t.drawImage(wt,u-m,l-m),t.restore())}function Mr(t,e){let n=t.position!=="static",o=(n||e)&&t.zIndex!=="auto"&&parseInt(t.zIndex,10)||0;return o?[o<0?0:3,o]:[n||t.opacity!=="1"||t.transform!=="none"||t.filter!=="none"||t.isolation==="isolate"||(t.backdropFilter||"none")!=="none"?2:1,0]}function Sr(t,e){if(!t||t==="none")return null;let n=/^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(t);if(n){let L=new Path2D;return L.addPath(new Path2D(n[1]),new DOMMatrix().translate(e.x,e.y)),L}let o=/^inset\((.*)\)$/s.exec(t);if(!o)return null;let[r,i=""]=o[1].split(/\s+round\s+/),h=(L,W)=>L.endsWith("%")?parseFloat(L)/100*W:parseFloat(L)||0,u=r.trim().split(/\s+/),l=h(u[0],e.h),d=h(u[1]??u[0],e.w),f=h(u[2]??u[0],e.h),m=h(u[3]??u[1]??u[0],e.w),y=Math.max(0,e.w-m-d),R=Math.max(0,e.h-l-f),C=new Path2D;return C.roundRect(e.x+m,e.y+l,y,R,Math.min(i?h(i.trim().split(/\s+/)[0],Math.min(y,R)):0,y/2,R/2)),C}function Rr(t){if(On?.of===t)return On.is;let e;try{e=Intl.getCanonicalLocales(t)[0]}catch{}return On={of:t,is:e},e}function Rn(t,e,n){let{origin:o,region:r,pinnedIn:i,skip:h,onStale:u,cacheKey:l=document.documentElement.className,found:d}=n,f=o.left,m=o.top,y=[],R=M=>!r||M.right>r.left&&M.left<r.right&&M.bottom>r.top&&M.top<r.bottom,C=Rr(document.documentElement.lang),L=document.createRange(),W=(M,A,S=!1,p=getComputedStyle(M),_)=>{if(h?.(M)||p.display==="none"||p.visibility==="hidden")return;let J=A*Number(p.opacity);if(J<.01)return;if(!S&&M!==e&&(p.position==="fixed"||p.position==="sticky")){y.push({element:M,opacity:A}),d?.pinned.push(M);return}let U=()=>{let N=/flex|grid/.test(p.display),j=[];if(p.contentVisibility==="hidden")return;let pe=M instanceof HTMLDetailsElement&&!M.open?M.querySelector(":scope > summary"):void 0;for(let ae of M.childNodes){if(pe!==void 0&&ae!==pe)continue;if(!(ae instanceof Element)){j.push({node:ae,childStyle:null,layer:1,z:0});continue}let Q=getComputedStyle(ae),H;if(Q.position!=="fixed"&&Q.position!=="sticky"&&Q.display!=="contents"&&(H=ae.getBoundingClientRect(),Ra(H)||!R(H)))continue;let[me,V]=Mr(Q,N);j.push({node:ae,childStyle:Q,layer:me,z:V,rect:H})}j.sort((ae,Q)=>ae.layer-Q.layer||ae.z-Q.z);for(let{node:ae,childStyle:Q,rect:H}of j)Q?W(ae,J,!1,Q,H):ae.nodeType===Node.TEXT_NODE&&(t.globalAlpha=J,vr(t,ae,p,f,m,C,R,L))};if(p.display==="contents"){U();return}let O=_??M.getBoundingClientRect();if(Ra(O)||!R(O))return;if(d){if(S)d.touched=!0;else if(!d.loose){let N=M.style;d.loose=p.animationName!=="none"||p.backgroundImage!=="none"&&p.backgroundAttachment.includes("fixed")||!!N&&!!(N.transform||N.translate||N.rotate||N.scale)}}let ce={x:O.left-f,y:O.top-m,w:O.width,h:O.height},ie=Sr(p.clipPath,ce);ie&&(t.save(),t.clip(ie));try{P(M,p,O,ce,J,U)}finally{ie&&t.restore()}},P=(M,A,S,p,_,J)=>{let U=Math.min(parseFloat(A.borderTopLeftRadius)||0,S.width/2,S.height/2),O=/blur\(([\d.]+)px\)/.exec(A.backdropFilter);O&&yr(t,p,U,Number(O[1])),t.globalAlpha=_;let ce=A.backgroundClip!=="text";if(ce&&ln(A.backgroundColor)&&(t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,U),t.fillStyle=A.backgroundColor,t.fill()),ce&&A.backgroundImage!=="none"){let N={...p};r&&(N.x=Math.max(p.x,r.left-f),N.y=Math.max(p.y,r.top-m),N.w=Math.min(p.x+p.w,r.right-f)-N.x,N.h=Math.min(p.y+p.h,r.bottom-m)-N.y);let j=A.backgroundAttachment.includes("fixed")?{x:-f,y:-m,w:innerWidth,h:innerHeight}:p;t.save(),t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,U),t.clip(),xr(t,A,j,N,u),t.restore()}if(A.borderWidth!=="0px"){let N=Er.map(Y=>({width:parseFloat(A[`border${Y}Width`])||0,line:A[`border${Y}Style`],color:A[`border${Y}Color`]})),[j,pe,ae,Q]=N.map(Y=>Y.width),H=N.every(Y=>Y.width===j&&Y.line===N[0].line&&Y.color===N[0].color),me=[[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.h],[p.x,p.y+p.h]],V=[[p.x+Q,p.y+j],[p.x+p.w-pe,p.y+j],[p.x+p.w-pe,p.y+p.h-ae],[p.x+Q,p.y+p.h-ae]];N.forEach(({width:Y,line:ve,color:Ne},I)=>{if(!(!(Y>0)||ve==="none"||!ln(Ne)||H&&I>0)){if(t.save(),t.beginPath(),H)t.roundRect(p.x+Y/2,p.y+Y/2,p.w-Y,p.h-Y,Math.max(0,U-Y/2));else{let[he,q,v,$]=[me[I],me[(I+1)%4],V[(I+1)%4],V[I]];U>0&&(t.roundRect(p.x,p.y,p.w,p.h,U),t.clip(),t.beginPath());for(let[we,Oe]of[jt(he,$),jt(q,v),jt(v,q),jt($,he)])t.lineTo(we,Oe);t.clip(),t.beginPath();let Te=[(he[0]+$[0])/2,(he[1]+$[1])/2],ye=[(q[0]+v[0])/2,(q[1]+v[1])/2];t.moveTo(...jt(Te,ye)),t.lineTo(...jt(ye,Te))}t.lineWidth=Y,t.strokeStyle=Ne,t.setLineDash(ve==="dashed"?[4,3]:[]),t.stroke(),t.restore()}})}if(M instanceof SVGSVGElement){pr(t,M,A.color,p,u,l);return}if(M instanceof HTMLCanvasElement){M.width&&M.height&&Zt(M)&&t.drawImage(M,p.x,p.y,p.w,p.h);return}if(M instanceof HTMLImageElement){let N=M.currentSrc||M.src;if(!N)return;let j=M.complete&&M.naturalWidth&&Zt(M,N)?M:Ta(N);Xn(j,u)&&Zt(j,N)&&xa(t,j,j.naturalWidth,j.naturalHeight,p,U,A);return}if(M instanceof HTMLVideoElement){M.readyState>=2&&M.videoWidth&&Zt(M,M.currentSrc)&&xa(t,M,M.videoWidth,M.videoHeight,p,U,A);return}let ie=M!==e&&A.overflow!=="visible"&&M!==document.body&&M!==document.documentElement;ie&&(t.save(),t.beginPath(),t.roundRect(p.x,p.y,p.w,p.h,U),t.clip()),J(),ie&&t.restore()};W(e,1);for(let M=0;M<y.length;M++){if(i){let A=y[M].element.getBoundingClientRect();if(!(A.right>i.left&&A.left<i.right&&A.bottom>i.top&&A.top<i.bottom))continue}W(y[M].element,y[M].opacity,!0)}t.globalAlpha=1}var ln,un,wa,Wn,mr,Sn,va,ya,En,wt,Er,jt,Ra,On,qn=Yt(()=>{"use strict";ln=t=>!!t&&t!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(t)&&!/\/\s*0\)$/.test(t);un=(t,e)=>t.endsWith("%")?e*parseFloat(t)/100:parseFloat(t)||0;wa=new WeakMap;Wn=new WeakMap;mr=t=>{try{let e=new URL(t,location.href);return e.protocol==="data:"||e.protocol==="blob:"||e.origin===location.origin}catch{return!1}},Sn=new Map;va=new WeakMap,ya=!1;En=new Map;Er=["Top","Right","Bottom","Left"],jt=(t,e)=>[2*t[0]-e[0],2*t[1]-e[1]],Ra=t=>t.width<=0||t.height<=0||t.width<=1&&t.height<=1});function cn(t,e,{omega:n,zeta:o},r){let i=t.x-e;if(o>.9995){let l=t.v+n*i,d=Math.exp(-n*r);t.x=e+(i+l*r)*d,t.v=(t.v-n*l*r)*d}else{let l=n*Math.sqrt(1-o*o),d=(t.v+o*n*i)/l,f=Math.exp(-o*n*r),m=Math.cos(l*r),y=Math.sin(l*r),R=(i*m+d*y)*f;t.x=e+R,t.v=f*l*(d*m-i*y)-o*n*R}let h=Math.max(1,Math.abs(e)),u=Math.abs(t.x-e)<5e-4*h&&Math.abs(t.v)<.005*h;return u&&(t.x=e,t.v=0),!u}function kr(t){return xt.on?Math.min(Math.max(xt.reach*t,xt.reachMin),Math.max(xt.reachMin,xt.reachMax)):0}function Aa(t,e,n=.55){return e>0?Math.sign(t)*e*(1-1/(Math.abs(t)*n/e+1)):0}function An(t){for(let e=t;e;e=e.parentElement){let n=getComputedStyle(e).backgroundColor;if(Ar(n))return n}return getComputedStyle(document.documentElement).colorScheme.includes("dark")?"black":"white"}function Fr(){let t=document.createElement("canvas"),e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1});if(!e)return null;let n=(a,s)=>{let w=e.createShader(a);return w?(e.shaderSource(w,s),e.compileShader(w),w):null},o=n(e.VERTEX_SHADER,Lr),r=n(e.FRAGMENT_SHADER,Pr),i=e.createProgram();if(!o||!r||!i)return null;if(e.attachShader(i,o),e.attachShader(i,r),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS)){for(let a of[o,r])e.getShaderParameter(a,e.COMPILE_STATUS)||console.warn("[liquid-glass] shader failed to compile",e.getShaderInfoLog(a));return null}e.useProgram(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let h=e.getAttribLocation(i,"a");e.enableVertexAttribArray(h),e.vertexAttribPointer(h,2,e.FLOAT,!1,0,0);let u=()=>{let a=document.createElement("canvas");return{canvas:a,ctx:a.getContext("2d")}},l=a=>{e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,a?e.LINEAR_MIPMAP_LINEAR:e.LINEAR)},d=a=>{let s=e.createTexture();return e.bindTexture(e.TEXTURE_2D,s),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),l(a),a&&e.generateMipmap(e.TEXTURE_2D),s},f=u(),m=(a,s,w,b)=>{let c=s.width,g=s.height;if(!a.tex||a.w!==c||a.h!==g?(a.tex&&e.deleteTexture(a.tex),a.tex=e.createTexture(),e.bindTexture(e.TEXTURE_2D,a.tex),l(w),e.texStorage2D(e.TEXTURE_2D,w?Math.floor(Math.log2(Math.max(c,g)))+1:1,e.RGBA8,c,g),a.w=c,a.h=g,b=null):e.bindTexture(e.TEXTURE_2D,a.tex),b&&f.ctx){let x=Math.min(c,Math.max(f.canvas.width,b.w)),k=Math.min(g,Math.max(f.canvas.height,b.h));(f.canvas.width!==x||f.canvas.height!==k)&&(f.canvas.width=x,f.canvas.height=k),b={x:Math.min(b.x,c-x),y:Math.min(b.y,g-k),w:x,h:k};let T=f.ctx;T.globalCompositeOperation="copy",T.imageSmoothingEnabled=!1,T.drawImage(s,b.x,b.y,b.w,b.h,0,0,b.w,b.h),e.texSubImage2D(e.TEXTURE_2D,0,b.x,g-b.y-b.h,e.RGBA,e.UNSIGNED_BYTE,f.canvas)}else b=null,e.texSubImage2D(e.TEXTURE_2D,0,0,0,e.RGBA,e.UNSIGNED_BYTE,s);return w&&e.generateMipmap(e.TEXTURE_2D),b??null},y=u(),R=u();if(!y.ctx||!R.ctx)return null;let C=12,L=new Map,W=0,P=(a,s)=>{let w=u();return w.canvas.width=a,w.canvas.height=s,w},M=(a,s,w,b)=>{let c=`${a}x${s}|${w}x${b}`,g=L.get(c);if(!g){if(L.size>=C){let x="",k=1/0;for(let[D,E]of L)E.used<k&&([x,k]=[D,E.used]);let T=L.get(x);for(let D of T?[T.back,T.front]:[])D&&(D.canvas.width=D.canvas.height=0);L.delete(x)}L.set(c,g={back:P(a,s),front:null,used:0})}return w&&!g.front&&(g.front=P(w,b)),g.used=++W,g},A={most:2},S=(a,s)=>{let w=a.refraction;if(!w||a.blob?.material||z(w.blurMix??1)<1)return 0;let b=Math.max(0,w.blur??0)*Math.min(1,Math.max(.05,a.tune?.frostEdge??1))*s;return b>0?z(Math.floor(Math.log2(b*.8)-.5),0,A.most):0},p=new Map,_=u();if(!_.ctx)return null;let J=[],U=new Map,O=.5,ce=400,ie=2e3,N=!1,j=!1,pe={back:d(!0),front:d(!1)};e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,pe.front),e.activeTexture(e.TEXTURE0);let ae=120;e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.uniform1i(e.getUniformLocation(i,"uBack"),0),e.uniform1i(e.getUniformLocation(i,"uFront"),1),e.uniform1i(e.getUniformLocation(i,"uAround"),2);let Q={area:15e4,sigma:5,texel:2.5,most:3};e.uniform1i(e.getUniformLocation(i,"uFrostPic"),3);let H=e.getUniformLocation(i,"uFrostPass"),me=0,V={tex:null,fbo:null,w:0,h:0,broken:!1},Y=(a,s)=>{if(V.broken)return!1;if(V.tex&&V.w>=a&&V.h>=s)return!0;let w=Math.max(V.w,a),b=Math.max(V.h,s);return V.tex&&e.deleteTexture(V.tex),V.tex=e.createTexture(),e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,V.tex),l(!1),e.texStorage2D(e.TEXTURE_2D,1,e.RGBA8,w,b),V.fbo??(V.fbo=e.createFramebuffer()),e.bindFramebuffer(e.FRAMEBUFFER,V.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,V.tex,0),V.broken=e.checkFramebufferStatus(e.FRAMEBUFFER)!==e.FRAMEBUFFER_COMPLETE,e.bindFramebuffer(e.FRAMEBUFFER,null),V.w=w,V.h=b,!V.broken},ve=new Map,Ne=a=>(ve.has(a)||ve.set(a,e.getUniformLocation(i,a)),ve.get(a)??null),I=[],he=[],q=[],v=(a,s,w,b,c)=>{he.push(a),q.push(w===void 0?1:b===void 0?2:c===void 0?3:4),I.push(s,w??0,b??0,c??0)},$=new Map,Te=()=>{for(let a=0;a<he.length;a++){let s=a*4,w=I[s],b=I[s+1],c=I[s+2],g=I[s+3],x=$.get(he[a]);if(x&&x[0]===w&&x[1]===b&&x[2]===c&&x[3]===g)continue;x?[x[0],x[1],x[2],x[3]]=[w,b,c,g]:$.set(he[a],x=[w,b,c,g]);let k=Ne(he[a]);q[a]===1?e.uniform1f(k,w):q[a]===2?e.uniform2f(k,w,b):q[a]===3?e.uniform3f(k,w,b,c):e.uniform4f(k,w,b,c,g)}},ye=new WeakMap,we=new Set,Oe=window.matchMedia("(prefers-reduced-motion: reduce)"),Fe=!1,nt=document.createElement("canvas");nt.width=nt.height=1;let Me=nt.getContext("2d",{willReadFrequently:!0}),$t=/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i,rt=new Map,gt=a=>{if(!Me)return[1,1,1,1];let s=$t.test(a)&&!/currentcolor/i.test(a),w=s?rt.get(a):void 0;if(w)return[w[0],w[1],w[2],w[3]];let b=document.createElement("span");b.style.color=a,document.body.appendChild(b);let c=getComputedStyle(b).color;b.remove(),Me.clearRect(0,0,1,1),Me.fillStyle=c,Me.fillRect(0,0,1,1);let[g,x,k,T]=Me.getImageData(0,0,1,1).data;return s&&(rt.size>400&&rt.clear(),rt.set(a,[g/255,x/255,k/255,T/255])),[g/255,x/255,k/255,T/255]},Se={x:0,y:0,active:!1,moved:!1,mix:0},re={x:0,y:0,over:null,id:-1},He=new Map,bt=!1,ke=a=>a.canvas.parentElement,At=a=>!!a.blob&&Math.abs(re.x-(a.sx-a.bodyX+a.blob.x))<=a.blob.hx&&Math.abs(re.y-(a.sy+a.blob.y))<=a.blob.hy,$e=(a,s)=>{if((Math.abs(re.x-s.sx)>s.hx||Math.abs(re.y-s.sy)>s.hy)&&!At(s))return!1;if(s.free)return!0;let w=ke(a);return!!w&&re.over instanceof Node&&w.contains(re.over)&&!w.matches(':disabled, [data-disabled], [aria-disabled="true"]')},vt=a=>{let s=ke(a);for(let[w,b]of He){let c=ke(w);if(w!==a&&!b.free&&w.visible&&s&&c&&c!==s&&s.contains(c)&&$e(w,b))return!1}return!0},ft=(a,s,w)=>{let b=He.get(a);if(!b)return!1;let c=b.press||b.key,g=je.on&&c?je.press:0;if(w){let x=b.glow.x!==g;return b.glow.x=g,b.glow.v=0,x}return cn(b.glow,g,c?{omega:2*Math.PI/Math.max(je.rise,.01),zeta:z(1-je.riseBounce,.05,1)}:{omega:2*Math.PI/Math.max(je.fade,.01),zeta:1},s)},Je=":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])",Ie=new Map,ot=(a,s=!1)=>{if(s)return{...ot(a),...Tr};if(a<=0)return hn;if(a>=1)return Vn;let w={...hn};for(let b of Object.keys(w))w[b]=Ca(hn[b],Vn[b],a);return w},it=(a,s,w,b,c,g=!1,x=!1)=>{let k=ke(a);if(!k)return null;let T=Ie.get(a);T||Ie.set(a,T={glow:{x:0,v:0},spread:{x:0,v:0},x:0,y:0,hold:0,level:0,small:0,height:0,by:-1,key:!1,choice:!1,halo:!1,brief:!1});let D=k.getBoundingClientRect();T.glow.x<.08&&(T.spread.x=T.spread.v=0),T.x=s===void 0?0:z(s-(D.left+D.width/2),-D.width/2,D.width/2),T.y=w===void 0?0:z(w-(D.top+D.height/2),-D.height/2,D.height/2),T.choice=!!b,T.halo=g,T.brief=x,T.height=(b??c??k).offsetHeight,T.small=b?0:1-Tn(2,2.4,(c??k).offsetWidth/Math.max(T.height,1));let E=ot(T.small,T.brief);return T.level=Math.min(Math.max(T.glow.x,0)+(b?E.select:1),E.stack),T.hold=E.hold,Be(),T},st=(a,s,w)=>{let b=Ie.get(a);if(!b)return!1;if(w){let D=b.glow.x!==0;return b.glow.x=b.glow.v=b.spread.x=b.spread.v=b.hold=0,D}let c=b.by!==-1||b.key||b.hold>0,g=b.hold>0;b.hold=Math.max(0,b.hold-s);let x=ot(b.small,b.brief),k=cn(b.glow,c?b.level:0,{omega:c?x.riseSpeed:x.fadeSpeed,zeta:1},s),T=cn(b.spread,c||b.glow.x>.004?1:0,{omega:x.spreadSpeed,zeta:1},s);return g||k||T&&b.glow.x>.004},mt=a=>{let s=Ie.get(a);if(!s||s.glow.x<=.004)return;let w=ot(s.small,s.brief),b=Math.max(.5,a.grow??1),c=z(s.spread.x),g=s.choice?w.selectReach+w.selectSpread*c:w.reach+w.spread*c;return{x:s.x/b,y:s.y/b,r:s.height*g,amount:Math.max(0,s.glow.x)*w.amount,blob:1,halo:s.halo?{around:"body",amount:w.halo}:void 0}},ze=new Map,yt=a=>{let s=ze.get(a);return s||ze.set(a,s={x:{x:0,v:0},y:{x:0,v:0},by:null,driftX:0,driftY:0,own:null,moved:"",scaled:""}),s},pt=(a,s)=>{let w=a.getBoundingClientRect();return{x:w.left+w.width/2-s.x.x,y:w.top+w.height/2-s.y.x}},Gt=(a,s)=>{s.by=null,a.held=!1},zt=(a,s,w)=>{let b=ze.get(a);if(!b&&a.grow===void 0)return!1;let c=ke(a);if(!c)return!1;let g=b??yt(a);g.by&&(a.pull!==!0||!Ae.on)&&Gt(a,g);let x=1,k=1,T=!1;if(w)g.x.x=g.x.v=g.y.x=g.y.v=g.driftX=g.driftY=0;else if(g.by||g.x.x!==0||g.y.x!==0||g.x.v!==0||g.y.v!==0||g.driftX!==0||g.driftY!==0){let Xe=Math.max(c.offsetWidth,1),We=Math.max(c.offsetHeight,1),Ge=Math.max(Xe,We),_e=Ge<=Ae.smallUntil,lt=0,Ft=0,le=g.by;if(le){let Ue=pt(c,g),Vt=_e?le.nowX-le.x-(Ue.x-le.cx):le.nowX-z(le.nowX,Ue.x-Xe/2,Ue.x+Xe/2),Le=_e?le.nowY-le.y-(Ue.y-le.cy):le.nowY-z(le.nowY,Ue.y-We/2,Ue.y+We/2),at=_e?Ae.smallReach+Ae.smallReachPerPx*Ge:Math.min(Ae.reachMax,Ae.reach+Ae.reachPerPx*Ge);lt=Aa(Vt,at,Ae.resistance),Ft=Aa(Le,at,Ae.resistance),s>0&&(g.driftX+=((Ue.x-le.lastX)/s-g.driftX)*Math.min(1,s*Ae.driftIn),g.driftY+=((Ue.y-le.lastY)/s-g.driftY)*Math.min(1,s*Ae.driftIn)),le.lastX=Ue.x,le.lastY=Ue.y}else g.driftX=Math.abs(g.driftX)<1?0:g.driftX*Math.exp(-s*Ae.driftOut),g.driftY=Math.abs(g.driftY)<1?0:g.driftY*Math.exp(-s*Ae.driftOut);let ut=le?{omega:2*Math.PI/(Ae.follow+Ae.followPerPx*le.size),zeta:1}:{omega:2*Math.PI/Ae.release,zeta:1-Ae.releaseBounce},xn=cn(g.x,lt,ut,s),Nt=cn(g.y,Ft,ut,s),vn=_e?Ae.smallStretchMax:Ae.stretchMax,an=(Ue,Vt,Le)=>Math.min(vn,Ae.stretch*Math.abs(Ue.x)/Vt+Ae.stretchPerSpeed*Math.abs(Ue.v)+Ae.stretchPerDrift*Math.abs(Le)),rn=an(g.x,Xe,g.driftX),on=an(g.y,We,g.driftY);x=(1+rn)/Math.sqrt(1+on),k=(1+on)/Math.sqrt(1+rn),T=!!le||xn||Nt||g.driftX!==0||g.driftY!==0}let D=Math.abs(g.x.x)>.01||Math.abs(g.y.x)>.01,E=`${g.x.x.toFixed(3)}px`,K=`${g.y.x.toFixed(3)}px`,X=D?g.own?`calc(${g.own[0]} + ${E}) calc(${g.own[1]??"0px"} + ${K})`:`${E} ${K}`:"",G=a.grow??1,fe=Math.abs(x-1)<1e-4&&Math.abs(k-1)<1e-4,De=fe?G===1?"":G.toFixed(4):`${(G*x).toFixed(5)} ${(G*k).toFixed(5)}`;(X!==g.moved||De!==g.scaled)&&(T=!0),X!==g.moved&&(c.style.translate=g.moved=X),De!==g.scaled&&(c.style.scale=g.scaled=De);let Ee=a.pulled??(a.pulled={x:0,y:0,sx:1,sy:1});return Ee.x=D?g.x.x:0,Ee.y=D?g.y.x:0,Ee.sx=fe?1:x,Ee.sy=fe?1:k,T},Ct=a=>{let s=Se.x-a.screenX,w=Se.y-a.screenY,b=Math.hypot(s,w),c=a.cursorLight?Se.mix:0;return{aim:c>0&&b>.5?Math.round(Math.atan2(w,s)*(360/Math.PI))*Math.PI/360:-Math.PI/2,mix:c}},Z=(a,s)=>{let w=je.on&&s.pointerLight!==!1?z(a.glow.x):0;if(w<=0)return null;let b=.2126*s.surface[0]+.7152*s.surface[1]+.0722*s.surface[2],c=a.onBlob&&a.blob?Math.max(a.blob.hx,a.blob.hy):Math.max(s.hx,s.hy),g=z(je.size*2*c,je.sizeMin,Math.max(je.sizeMin,je.sizeMax));return[a.x,a.y,g,w*z(Ca(je.strengthDark,je.strength,Tn(.25,.6,b)))]},de=4,B=Array.from({length:de},(a,s)=>["uNear","uNearShape","uNearTint","uNearLine","uNearLook","uNearShade","uNearMirror","uNearGlow","uNearLight"].map(w=>`${w}[${s}]`)),te=Array.from({length:de},(a,s)=>`uNearPair[${s}]`),se=B[0].length*4+2,ge=a=>a.refraction?a.strength*Math.max(0,a.tune?.mirror??1)*z((1-a.refraction.frost)/.4):0,xe=a=>{let s=a.reflection?z(a.reflection.height*ue.reach,ue.reachMin,Math.max(ue.reachMin,ue.reachMax)):0;return{deep:Math.max(.01,ue.depth)*Math.max(1,Math.min(a.hx,a.hy,s||1/0)),reach:ge(a)>0&&a.reflection?s:0,soft:Math.max(0,ue.soft)*s}},ne=new Map,oe=new Set,ee=!1,be=(a,s)=>{let w=ke(a);if(!w||!s||s.width<2||s.height<2)return null;let b=s.scale&&s.scale>0?s.scale:1,c=Math.max(0,Math.min(s.radius,s.hx-.5,s.hy-.5)),g=s.refraction?(s.band??0)*s.unit:0;return{v:a,m:s,host:w,g:b,sx:s.screenX,sy:s.screenY,x:s.screenX+s.bodyX*b,y:s.screenY,hx:Math.max(s.hx,.5*s.unit)*b,hy:Math.max(s.hy,.5*s.unit)*b,r:c*b,fr:Math.min(Math.max(c,g),Math.max(0,Math.min(s.hx,s.hy)-.5))*b,rest:Cr*s.unit*b,du:s.unit*b}},Ce=(a,s,w,b,c)=>{let g=1/a.du,x=s.m,k=x.refraction,T=x.border?Math.max(0,x.borderWidth??1):0,D=x.border??x.color;c.push((s.x-a.sx)*g,(s.y-a.sy)*g,s.hx*g,s.hy*g),c.push(s.r*g,s.fr*g,Math.max(w*g,.001),Math.max(x.bevel,2)*s.du*g),c.push(x.color[0],x.color[1],x.color[2],k?z(k.frost):0),c.push(D[0],D[1],D[2],T>0?z(x.borderAlpha??1):0),c.push((k?.refract??0)*s.du*g,k?1:0,T*s.g*g,Ct(x).aim),c.push(x.shadow*x.strength,x.shadowSoftness*s.du*g,x.shadowOffset*s.du*g,s.du*g);let E=xe(x),K=ge(a.m);c.push(E.deep*s.g*g,E.reach*s.g*g,E.soft*s.g*g,K>0?ge(x)/K:0);let X=x.glow??mt(s.v);X?c.push((s.sx+X.x*s.g-a.sx)*g,(s.sy+X.y*s.g-a.sy)*g,X.r*s.g*g,Math.max(0,X.amount)):c.push(0,0,1,0);let G=He.get(s.v),fe=G?Z(G,x):null;fe?c.push((s.sx+fe[0]*s.g-a.sx)*g,(s.sy+fe[1]*s.g-a.sy)*g,fe[2]*s.g*g,fe[3]):c.push(0,0,1,0),c.push(a.host.compareDocumentPosition(s.host)&Node.DOCUMENT_POSITION_FOLLOWING?1:0,b)},Qe=a=>{let s=[],w=new Set;for(let x of we){if(x.button!==!0||!x.visible)continue;w.add(x);let k=a.get(x);k===void 0&&a.set(x,k=x.lens(!1));let T=be(x,k);T&&s.push(T)}oe=w;let b=new Set,c=new Set,g=new Set;for(let x of s){let k=[];for(let X of s){if(X===x||x.host.contains(X.host)||X.host.contains(x.host))continue;let G=kr(Math.min(x.rest,X.rest));if(G<=0)continue;let fe=Math.max(Math.abs(X.x-x.x)-x.hx-X.hx,Math.abs(X.y-x.y)-x.hy-X.hy),De=G*(1-Tn(.5,1,fe/G));De>.05&&k.push({b:X,gap:fe,k:De,join:(1-Tn(G/4,G/2,fe))*z(xt.light)})}k.sort((X,G)=>X.gap-G.gap);let T=[],D=[];for(let{b:X,k:G,join:fe}of k.slice(0,de))Ce(x,X,G,fe,T),D.push(X.host);let E=ne.get(x.v);((E?.length??0)!==T.length||T.some((X,G)=>X!==E[G]))&&b.add(x.v),T.length?(ne.set(x.v,T),g.add(x.v)):ne.delete(x.v);let K=x.v.near??[];(K.length!==D.length||D.some(X=>!K.includes(X)))&&(x.v.near=D.length?D:void 0,c.add(x.v))}for(let x of[...ne.keys()])g.has(x)||(ne.delete(x),b.add(x));return{changed:b,regrouped:c}},Mt={grain:32,most:.85},Lt=(a,s,w,b,c,g)=>{let x=s.refraction;if(!x?.part||g||(x.blur??0)>0||(x.radial??0)>0||x.bezel&&x.bezel.depth>0||x.magnify<=-1||s.blob||s.droplet&&s.droplet.r>0||s.droplets?.length||a.button===!0&&xt.on&&ne.get(a)?.length)return null;let k=s.unit,T=x.magnify>=0?1:1/(1+x.magnify),D=Math.max(s.hx,k/2)+2,E=Math.max(s.hy,k/2)+2,K=Math.abs(x.refract)*(1+.35*Math.abs(x.dispersion))*k,X=Math.max(x.blurCenter,x.blurEdge)+Math.log2(Math.max(k*w/2.27,.001)),G=2**(Math.ceil(Math.max(X,0))+2)+4,fe=(Ge,_e,lt)=>{let Ft=Math.max(0,Math.floor(z(Ge*w,0,lt)-G)),le=Math.min(lt,Math.ceil(z(_e*w,0,lt)+G)),ut=Math.min(lt,Math.ceil((le-Ft)/Mt.grain)*Mt.grain);return[Math.max(0,Math.min(Ft,lt-ut)),ut]},[De,Ee]=fe(s.cx+Math.min(0,T*(s.bodyX-D))-K,s.cx+Math.max(0,T*(s.bodyX+D))+K,b),[Xe,We]=fe(s.cy-T*E-K,s.cy+T*E+K,c);return Ee*We<Mt.most*b*c?{x:De,y:Xe,w:Ee,h:We}:null},_t=(a,s)=>!a||!!s&&a.x<=s.x&&a.y<=s.y&&a.x+a.w>=s.x+s.w&&a.y+a.h>=s.y+s.h,Pt={pad:3,most:.85},Ut=(a,s,w,b,c,g)=>{if(c||g||a.blob||a.droplet&&a.droplet.r>0||a.droplets?.length)return null;let x=a.unit,k=Math.max(a.hx/x,.5),T=Math.max(a.hy/x,.5),D=k,E=T,K=T;if(a.shadow*a.strength>0){let Ge=a.shadowSoftness,_e=a.shadowOffset;if(!(Ge>0)||!Number.isFinite(_e))return null;D=k+1.5*Ge,E=T+Math.max(0,Ge-_e,1.5*Ge-1.6*_e),K=T+Math.max(0,Ge+_e,1.5*Ge+1.6*_e)}let X=x*s,G=(a.cx+a.bodyX)/x,fe=a.cy/x,De=Math.max(0,Math.floor((G-D)*X)-Pt.pad),Ee=Math.min(w,Math.ceil((G+D)*X)+Pt.pad),Xe=Math.max(0,Math.floor((fe-E)*X)-Pt.pad),We=Math.min(b,Math.ceil((fe+K)*X)+Pt.pad);return Ee>De&&We>Xe&&(Ee-De)*(We-Xe)<Pt.most*w*b?{x:De,y:Xe,w:Ee-De,h:We-Xe}:null},St=(a,s,w,b)=>{let c=b!==void 0?b:a.lens(s),g=ye.get(a);if(g||ye.set(a,g={sent:[],box:""}),!c||c.width<2||c.height<2){a.ctx.clearRect(0,0,a.canvas.width,a.canvas.height),g.sent.length=0;return}let x=`${c.left}|${c.top}|${c.width}|${c.height}`;if(x!==g.box){g.box=x;let F=a.canvas.style;F.left=`${c.left}px`,F.top=`${c.top}px`,F.width=`${c.width}px`,F.height=`${c.height}px`}let k=Math.min(window.devicePixelRatio||1,2),T=Math.max(2,Math.round(c.width*k)),D=Math.max(2,Math.round(c.height*k));(a.canvas.width!==T||a.canvas.height!==D)&&(a.canvas.width=T,a.canvas.height=D,g.sent.length=0);let E=c.unit,K=c.refraction,X=!0,G,fe,De=!!K&&K.paint.length>1,Ee=S(c,k),Xe=K?.part?Lt(a,c,k,T,D,Ee):null;if(K){G=p.get(a),G||p.set(a,G={back:{tex:null,w:0,h:0},front:{tex:null,w:0,h:0},w:0,h:0,skip:0,at:0,held:null});let F=performance.now(),Ve=G.w===T&&G.h===D&&G.skip===Ee,Ye=_t(G.held,Xe);if(X=!w&&Ve&&Ye&&F-G.at<ae,!X){let tt=Ee?Math.max(2,Math.ceil(T/2**Ee)):T,Tt=Ee?Math.max(2,Math.ceil(D/2**Ee)):D,Ke=M(tt,Tt,De?T:0,De?D:0);Ke.back.ctx.setTransform(1,0,0,1,0,0),Ke.back.ctx.clearRect(0,0,tt,Tt),Ee?Ke.back.ctx.setTransform(tt/c.width,0,0,Tt/c.height,0,0):Ke.back.ctx.setTransform(k,0,0,k,0,0),De&&Ke.front&&(Ke.front.ctx.setTransform(1,0,0,1,0,0),Ke.front.ctx.clearRect(0,0,T,D),Ke.front.ctx.setTransform(k,0,0,k,0,0)),X=K.paint(Ke.back.ctx,(Ke.front??R).ctx)===!1&&Ve&&Ye,X||(fe=Ke,G.w=T,G.h=D,G.skip=Ee,G.at=F)}}I.length=he.length=q.length=0;let We=K?z((1-K.frost)/.4):0,Ge=c.strength*Math.max(0,c.tune?.mirror??1)*We,_e=Ge>.001?c.reflection:void 0;if(s&&c.reflection&&!_e){let F=U.get(a);F&&(F.due=!0)}let lt;if(_e){let F=U.get(a);F||U.set(a,F={pic:{tex:null,w:0,h:0},w:0,h:0,at:0,left:0,top:0,reach:0,due:!0,timer:0,busy:!1});let Ve=F,Ye=z(_e.height*ue.reach,ue.reachMin,Math.max(ue.reachMin,ue.reachMax)),tt=Math.max(2,Math.ceil((c.width+2*Ye)*O)),Tt=Math.max(2,Math.ceil((c.height+2*Ye)*O)),Ke=performance.now();if((s||_e.live&&w||F.w!==tt||F.h!==Tt||F.reach!==Ye)&&(F.due=!0),F.due&&F.w&&N&&!_e.live&&Ke-F.at<ie)F.busy=!0;else if(F.due&&F.w&&Ke-F.at<ce)F.timer||(F.timer=window.setTimeout(()=>{Ve.timer=0,U.get(a)===Ve&&(a.repaint=!0,Be())},ce-(Ke-F.at)));else if(F.due){F.due=!1,(_.canvas.width!==tt||_.canvas.height!==Tt)&&(_.canvas.width=tt,_.canvas.height=Tt);let Mn=_.ctx;Mn.setTransform(1,0,0,1,0,0),Mn.clearRect(0,0,tt,Tt),Mn.setTransform(O,0,0,O,Ye*O,Ye*O),_e.paint(Mn,Ye),lt=F,F.w=tt,F.h=Tt,F.at=Ke,F.left=c.left,F.top=c.top,F.reach=Ye,J.push(F),X=!1}v("uAroundBox",(F.left-c.left-F.reach)/E,(F.top-c.top-F.reach)/E,F.w/O/E,F.h/O/E),v("uAroundScale",O*E),v("uReach",Ye/E)}else v("uAroundBox",0,0,1,1),v("uAroundScale",1),v("uReach",0);v("uTextured",K?1:0),v("uRefract",K?.refract??0),v("uMag",K?.magnify??0),v("uDisp",K?.dispersion??0),v("uBlurCenter",K?.blurCenter??0),v("uBlurEdge",K?.blurEdge??0),v("uBlurShift",Math.log2(Math.max(E*k/2.27,.001))),v("uFrost",K?.frost??0),v("uBackSkip",Ee),v("uFrostBlur",Math.max(0,K?.blur??0)/E),v("uFrostMix",z(K?.blurMix??1));let Ft=Math.max(0,K?.radial??0);v("uRadial",Ft*window.innerWidth/E,Ft*window.innerHeight/E);let le=K?.bezel&&K.bezel.depth>0?K.bezel:void 0;v("uBezel",le?le.depth/E:0,le?le.bend/E:0,le?z(le.zoom??1,.25,8):1,le?Math.max(0,le.split??0):0),v("uBezelShine",le?z(le.shine??0):0),v("uCssPx",1/E),v("uSize",T,D),v("uUnit",E*k),v("uDevicePx",1/(E*k)),v("uCenter",c.cx/E,c.cy/E),v("uHalf",Math.max(c.hx/E,.5),Math.max(c.hy/E,.5));let ut=Math.max(0,Math.min(c.radius,c.hx-.5,c.hy-.5)/E);v("uRadius",ut);let xn=K?le?le.depth/E:c.band??0:0;v("uBand",xn);let Nt=F=>Math.min(Math.max(F,xn),Math.max(0,(Math.min(c.hx,c.hy)-.5)/E));v("uFieldRadius",Nt(ut));let[vn,an,rn,on]=c.corners?c.corners.map(F=>Math.max(0,Math.min(F,c.hx-.5,c.hy-.5)/E)):[ut,ut,ut,ut];v("uCorners",vn,an,rn,on),v("uFieldCorners",Nt(vn),Nt(an),Nt(rn),Nt(on)),v("uBodyX",c.bodyX/E),v("uDrop",(c.droplet?.x??0)/E,(c.droplet?.r??0)/E,(c.droplet?.k??0)/E);let Ue=c.droplets,Vt=Ue?Math.min(La.length,Ue.length):0;v("uDropCount",Vt);for(let F=0;F<Vt;F++)v(La[F],Ue[F].x/E,Ue[F].y/E,Ue[F].r/E,Ue[F].k/E);let Le=c.blob;v("uBlob",(Le?.x??0)/E,(Le?.y??0)/E,(Le?.hx??0)/E,(Le?.hy??0)/E),v("uBlobShape",(Le?.r??0)/E,(Le?.k??0)/E),v("uBlobNeck",(Le?.neck?.x??0)/E,(Le?.neck?.w??0)/E),v("uBlobFade",Le?.fade?.amount??0,Le?.fade?.reach??.5);let at=Le?.material;v("uBlobMat",z(at?.frost??0),Math.max(0,at?.blur??0)/E,Math.max(.05,at?.bendCurve??1.6),.35*Math.max(.05,at?.bendDepth??1)),v("uBlobLine",Math.max(0,at?.borderWidth??0)/E,z(at?.borderAlpha??0),at?1:0,z(at?.borderShade??1));let Un=at?.color??c.color;v("uBlobLook",Un[0],Un[1],Un[2],Math.max(0,at?.saturation??c.tune?.saturation??1)),v("uBevel",Math.max(c.bevel,2));let ct=c.tune??{};v("uRim",.55*c.strength*(ct.rim??1)),v("uCaustic",.08*c.strength*(ct.caustic??1)),v("uInner",.1*c.strength*(ct.inner??1)),v("uTopRefl",.3*c.strength*(ct.reflection??1)),v("uTopBase",.02*c.strength*(ct.reflection??1)),v("uRimWidth",Math.max(.05,ct.rimWidth??1)),v("uFresnel",.02*(ct.fresnel??1));let da=c.reflection?z(c.reflection.height*ue.reach,ue.reachMin,Math.max(ue.reachMin,ue.reachMax)):0,cr=Math.max(.01,ue.depth)*Math.max(1,Math.min(c.hx,c.hy,da||1/0))/E;v("uMirror",z(ue.line)*Ge,ue.band*Ge,cr,z(ue.dim)),v("uSoft",Math.max(0,ue.soft)*da/E);let Nn=Math.max(ue.near+ue.mid+ue.far,.001);v("uSeen",ue.near/Nn,ue.mid/Nn,ue.far/Nn,Math.max(0,ue.gain)),v("uBounce",Math.max(0,ue.bounce),z(ue.tint)*We),v("uFall",Math.max(.05,ue.fall)),v("uUnder",Math.max(0,ue.under),Math.max(ue.under+.001,ue.underFull)),v("uBendCurve",Math.max(.05,ct.bendCurve??1.6)),v("uEdgeBand",.35*Math.max(.05,ct.bendDepth??1)),v("uSaturation",Math.max(0,ct.saturation??1)),v("uFrostEdge",Math.max(.05,ct.frostEdge??1)),v("uShadow",c.shadow*c.strength),v("uShadowSoft",c.shadowSoftness),v("uShadowOffset",c.shadowOffset),v("uShadowFlush",c.shadowFlush?1:0),v("uSurface",...c.surface),v("uColor",...c.color),v("uEdgeClear",c.edgeClear),v("uBorder",...c.border??c.color);let In=c.outline&&c.outline.alpha>0?Math.max(0,c.outline.width):0;v("uBorderWidth",c.border?(Math.max(0,c.borderWidth??1)+In)/E:0),v("uOutline",...c.outline?.color??c.color,In?z(c.outline.alpha):0),v("uOutlineWidth",In/E),v("uBorderAlpha",z(c.borderAlpha??1));let{aim:fa,mix:hr}=Ct(c);v("uLightDir",Math.cos(fa),Math.sin(fa)),v("uLightMix",hr);let Et=c.glow??mt(a);v("uGlow",(Et?.x??0)/E,(Et?.y??0)/E,(Et?.r??0)/E,Math.max(0,Et?.amount??0)),v("uGlowHalo",Et?.halo?Et.halo.around==="blob"&&Le?2:1:0,z(Et?.halo?.amount??0)),v("uGlowBlob",z(Et?.blob??1));let Re=He.get(a),It=c.lightOf&&c.lightOf!==a?He.get(c.lightOf):void 0;if(It)Re={...It,x:It.x+It.sx-It.bodyX-c.screenX,y:It.y+It.sy-c.screenY};else if(je.on&&c.pointerLight!==!1){if(!Re){let Ve=ke(a);Re={glow:{x:0,v:0},x:0,y:0,press:!1,key:!1,free:!!Ve&&getComputedStyle(Ve).pointerEvents==="none",sx:0,sy:0,hx:0,hy:0,bodyX:0,blob:null,onBlob:!1},He.set(a,Re)}Re.sx=c.screenX+c.bodyX,Re.sy=c.screenY,Re.hx=c.hx,Re.hy=c.hy,Re.bodyX=c.bodyX,Re.blob=Le?{x:Le.x,y:Le.y,hx:Le.hx,hy:Le.hy}:null;let F=Re.press||re.id!==-1&&$e(a,Re)&&vt(a);F!==Re.press&&(bt=!0,F&&(Re.x=re.x-c.screenX,Re.y=re.y-c.screenY,Re.onBlob=At(Re)&&(Math.abs(re.x-Re.sx)>Re.hx||Math.abs(re.y-Re.sy)>Re.hy))),Re.press=F}let sn=Re?Z(Re,c):null;sn?v("uLight",sn[0]/E,sn[1]/E,sn[2]/E,sn[3]):v("uLight",0,0,1,0);let Bt=a.button===!0&&xt.on?ne.get(a):void 0,yn=Bt?Math.min(de,Bt.length/se):0;v("uNearCount",yn),yn&&v("uNearFade",Math.max(.01,xt.lightFade));for(let F=0;F<yn;F++){let Ve=B[F];for(let Ye=0;Ye<Ve.length;Ye++){let tt=F*se+Ye*4;v(Ve[Ye],Bt[tt],Bt[tt+1],Bt[tt+2],Bt[tt+3])}v(te[F],Bt[F*se+se-2],Bt[F*se+se-1])}if(X&&g.sent.length===I.length&&I.every((F,Ve)=>F===g.sent[Ve]))return;g.sent=I.slice(),(t.width<T||t.height<D)&&(t.width=Math.max(t.width,T),t.height=Math.max(t.height,D)),e.viewport(0,0,T,D),e.activeTexture(e.TEXTURE0),G&&fe?G.held=m(G.back,fe.back.canvas,!0,Xe):e.bindTexture(e.TEXTURE_2D,G?.back.tex??pe.back),e.activeTexture(e.TEXTURE1),G&&fe?.front&&De?m(G.front,fe.front.canvas,!1):e.bindTexture(e.TEXTURE_2D,De&&G?.front.tex||pe.front),e.activeTexture(e.TEXTURE2),lt?m(lt.pic,_.canvas,!0):e.bindTexture(e.TEXTURE_2D,_e&&U.get(a)?.pic.tex||pe.back),Te();let ma=K&&!Le?.material?Math.max(0,K.blur??0)*Math.min(1,Math.max(.05,ct.frostEdge??1))*k:0,Rt=ma>=Q.sigma&&4*c.hx*c.hy*k*k>=Q.area?Math.min(Q.most,Math.floor(ma/Q.texel)):0,pa=Rt>=2?Math.ceil(T/Rt)+1:0,ga=Rt>=2?Math.ceil(D/Rt)+1:0;if(Rt>=2&&Y(pa,ga)){let F=1/(Rt*V.w),Ve=1/(Rt*V.h);e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,pe.front),e.bindFramebuffer(e.FRAMEBUFFER,V.fbo),e.invalidateFramebuffer(e.FRAMEBUFFER,[e.COLOR_ATTACHMENT0]),e.viewport(0,0,pa,ga),e.uniform4f(H,1,Rt,F,Ve),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,T,D),e.bindTexture(e.TEXTURE_2D,V.tex),e.uniform4f(H,2,Rt,F,Ve),me=2}else me&&(e.uniform4f(H,0,1,0,0),me=0);let et=Ut(c,k,T,D,yn,!!Et?.halo);et&&(e.enable(e.SCISSOR_TEST),e.scissor(et.x,D-et.y-et.h,et.w,et.h)),e.drawArrays(e.TRIANGLES,0,3),a.ctx.clearRect(0,0,T,D),et?(e.disable(e.SCISSOR_TEST),a.ctx.drawImage(t,et.x,t.height-D+et.y,et.w,et.h,et.x,et.y,et.w,et.h)):a.ctx.drawImage(t,0,t.height-D,T,D,0,0,T,D),a.drawn?.()},nn=new Set,ra=a=>{let s=!1;for(let w of[...nn])w(a)?s=!0:nn.delete(w);return s},mn=!1,pn=0,oa=a=>{let s=pn?Math.min((a-pn)/1e3,.03333333333333333):.016666666666666666;pn=a,mn=ra(s),mn?requestAnimationFrame(oa):pn=0},ia=()=>{mn||!nn.size||(mn=!0,requestAnimationFrame(oa))},gn=0,bn=0,ur=a=>{if(gn=0,Fe)return;let s=bn?Math.min((a-bn)/1e3,1/30):1/60;bn=a;let w=Oe.matches,b=Se.active&&!w?1:0,c=Se.mix;Se.mix+=(b-Se.mix)*Math.min(1,s*6),Math.abs(Se.mix-b)<.002&&(Se.mix=b);let g=Se.moved||Se.mix!==c;Se.moved=!1;let x=Se.mix!==b;N=j||x,ra(s)&&(x=N=!0);let k=xt.on;if(!k&&ne.size){for(let E of ne.keys())E.near=void 0,E.dirty=!0;ne.clear()}let T=[],D=ee;ee=!1;for(let E of we){let K=E.step(s,w),X=zt(E,s,w),G=K||X,fe=ft(E,s,w),De=st(E,s,w),Ee=fe||De;(G||Ee)&&(x=N=!0);let Xe=k&&E.button===!0;if(Xe&&E.visible!==oe.has(E)&&(D=!0),!E.visible)continue;let We=E.repaint===!0;if(G||Ee||E.dirty||We||g){let Ge=E.dirty;E.dirty=!1,E.repaint=!1,Xe?T.push({v:E,refresh:Ge,repaint:G||Ge||We}):St(E,Ge,G||Ge||We)}}if(k&&(T.length||D)){let E=new Map;for(let G of T)E.set(G.v,G.v.lens(G.refresh));let{changed:K,regrouped:X}=Qe(E);for(let G of T)St(G.v,G.refresh,G.repaint||X.has(G.v),E.get(G.v));for(let G of K)G.visible&&!T.some(fe=>fe.v===G)&&St(G,!1,X.has(G),E.get(G))}if(bt&&(x=!0),bt=!1,x)for(let E of J)E.busy=!0;if(J.length=0,j=x,x)Be();else{gn||(bn=0);let E=!1;for(let[K,X]of U)X.busy&&(X.busy=!1,X.due=!0,X.at=0,K.repaint=!0,E=!0);E&&Be()}},Be=()=>{!gn&&!Fe&&(gn=requestAnimationFrame(ur))},wn=()=>{for(let a of we)a.dirty=!0;Be()};window.addEventListener("pointermove",a=>{a.pointerType==="mouse"&&(Se.x=a.clientX,Se.y=a.clientY,Se.active=!0,Se.moved=!0,Be())},{passive:!0}),document.documentElement.addEventListener("pointerleave",()=>{Se.active=!1,Se.moved=!0,Be()}),window.addEventListener("pointerdown",a=>{if(!Ae.on||a.button!==0||Oe.matches||!(a.target instanceof Node)||$n.has(a))return;let s=null,w=null;for(let g of we){let x=ke(g);if(!(g.pull!==!0||!x||!x.contains(a.target)||x.matches(':disabled, [data-disabled], [aria-disabled="true"]'))){if(ze.get(g)?.by)return;(!w||w.contains(x))&&(s=g,w=x)}}if(!s||!w)return;let b=yt(s);if(!b.moved){let g=getComputedStyle(w).translate;b.own=!g||g==="none"?null:g.split(" ")}let c=pt(w,b);b.by={id:a.pointerId,x:a.clientX,y:a.clientY,nowX:a.clientX,nowY:a.clientY,cx:c.x,cy:c.y,lastX:c.x,lastY:c.y,size:Math.max(w.offsetWidth,w.offsetHeight)},b.driftX=b.driftY=0,s.held=!0,Be()},{passive:!0,capture:!0}),window.addEventListener("pointermove",a=>{for(let s of ze.values())s.by?.id===a.pointerId&&(s.by.nowX=a.clientX,s.by.nowY=a.clientY,Be())},{passive:!0,capture:!0});let sa=a=>{for(let[s,w]of ze)w.by?.id===a.pointerId&&(Gt(s,w),Be())};window.addEventListener("pointerup",sa,{passive:!0,capture:!0}),window.addEventListener("pointercancel",sa,{passive:!0,capture:!0});let _n=()=>{Se.moved=!0,Be()};window.addEventListener("pointermove",a=>{!je.on||a.pointerId!==re.id||(re.x=a.clientX,re.y=a.clientY,re.over=a.target,_n())},{passive:!0,capture:!0}),window.addEventListener("pointerdown",a=>{!je.on||a.button!==0||$n.has(a)||(re.x=a.clientX,re.y=a.clientY,re.over=a.target,re.id=a.pointerId,_n())},{passive:!0,capture:!0});let la=a=>{if(a.pointerId===re.id){re.id=-1;for(let s of He.values())s.press=!1;_n()}};window.addEventListener("pointerup",la,{passive:!0,capture:!0}),window.addEventListener("pointercancel",la,{passive:!0,capture:!0}),window.addEventListener("pointerdown",a=>{if(a.button!==0||$n.has(a)||!(a.target instanceof Node))return;let s=a.target instanceof Element?a.target.closest(Je):null,w=s&&!s.matches('[data-disabled], [aria-disabled="true"]')?s:null,b=null,c=null;for(let x of we){let k=ke(x);!k||k.matches(':disabled, [data-disabled], [aria-disabled="true"]')||(x.button===!0?!(x.pressArea??k).contains(a.target):!w||x.choices===!1||!x.visible||!k.contains(w))||(!c||c.contains(k))&&(b=x,c=k)}let g=b&&it(b,a.clientX,a.clientY,b.button===!0?void 0:w??void 0);g&&(g.by=a.pointerId)},{passive:!0,capture:!0});let ua=a=>{for(let s of Ie.values())s.by===a.pointerId&&(s.by=-1,Be())};window.addEventListener("pointerup",ua,{passive:!0,capture:!0}),window.addEventListener("pointercancel",ua,{passive:!0,capture:!0});let ca=a=>{if(a.key!==" "&&a.key!=="Enter")return;let s=a.type==="keydown";if(s&&a.repeat)return;if(!s){for(let k of Ie.values())k.key=!1;return Be()}let w=document.activeElement;if(!w)return;let b=w.closest(Je),c=b&&!b.matches('[data-disabled], [aria-disabled="true"]')?b:null,g=null,x=null;for(let k of we){let T=ke(k);if(!(!T||T.matches(':disabled, [data-disabled], [aria-disabled="true"]')))if(k.button===!0){if(!w.contains(k.canvas))continue;let D=it(k);D&&(D.key=!0)}else c&&k.choices!==!1&&k.visible&&T.contains(c)&&(!x||x.contains(T))&&(g=k,x=T)}if(g&&c){let k=c.getBoundingClientRect(),T=it(g,k.left+k.width/2,k.top+k.height/2,c);T&&(T.key=!0)}Be()};window.addEventListener("keydown",ca,!0),window.addEventListener("keyup",ca,!0),window.addEventListener("focusout",()=>{for(let a of Ie.values())a.key=!1;Be()},!0);let ha=a=>{if(a.key!==" "&&a.key!=="Enter")return;let s=a.type==="keydown";if(s&&(!je.on||a.repeat))return;let w=document.activeElement;for(let[b,c]of He){let g=s&&!c.free&&!!w&&w.contains(b.canvas);g&&!c.key&&!c.press&&(c.x=c.bodyX,c.y=0),c.key=g}Be()};return window.addEventListener("keydown",ha,!0),window.addEventListener("keyup",ha,!0),window.addEventListener("focusout",()=>{for(let a of He.values())a.key=!1;Be()},!0),new MutationObserver(wn).observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","style"]}),new MutationObserver(wn).observe(document.body,{attributes:!0,attributeFilter:["data-theme"],subtree:!0}),window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",wn),window.addEventListener("resize",wn,{passive:!0}),t.addEventListener("webglcontextlost",()=>{Fe=!0;for(let a of we)a.lost(),a.ctx.clearRect(0,0,a.canvas.width,a.canvas.height);for(let[a,s]of ze){let w=ke(a);a.held=!1,w&&s.moved&&(w.style.translate=""),w&&s.scaled&&(w.style.scale="")}ze.clear(),ia(),kn=void 0}),{add:a=>{we.add(a),ee=!0,Be()},remove:a=>{we.delete(a),He.delete(a),Ie.delete(a),a.button===!0&&(ee=!0,Be()),ne.delete(a),oe.delete(a),a.near=void 0;let s=ze.get(a);if(s){ze.delete(a),a.held=!1;let c=ke(a);c&&s.moved&&(c.style.translate=""),c&&s.scaled&&(c.style.scale="")}let w=U.get(a);w&&(U.delete(a),clearTimeout(w.timer),e.deleteTexture(w.pic.tex));let b=p.get(a);b&&(p.delete(a),e.deleteTexture(b.back.tex),e.deleteTexture(b.front.tex))},wake:Be,light:(a,s)=>{a.button===!0||s?.press?it(a,void 0,void 0,void 0,s?.on,s?.press===!0&&a.button!==!0,s?.brief):it(a,void 0,void 0,s?.on??ke(a)??void 0,void 0,!1,s?.brief)},lit:a=>(Ie.get(a)?.glow.x??0)>.004||(He.get(a)?.glow.x??0)>.004,drive:a=>(nn.add(a),Fe?ia():Be(),()=>{nn.delete(a)}),resolveColor:gt}}function Wt(){return typeof window>"u"?null:(kn===void 0&&(kn=Fr()),kn)}var hn,ue,Vn,Tr,ka,xo,je,Ae,xt,$n,Ca,z,Tn,Ar,Cr,La,Lr,Pr,kn,Yn=Yt(()=>{"use strict";hn={amount:3.55,stack:3,select:.45,selectReach:1.6,selectSpread:1.2,selectLeave:.5,reach:1.65,spread:3,hold:.2,riseSpeed:60,fadeSpeed:5.5,spreadSpeed:5,cover:.9,coverUntil:.1,coverFadeSpeed:10,halo:.35},ue={line:1,band:.7,depth:.58,fall:1,soft:1,gain:1.8,dim:.65,under:.08,underFull:.24,reach:.55,reachMin:24,reachMax:96,near:.25,mid:.35,far:.4,bounce:.6,tint:1},Vn={...hn,reach:.7,spread:.7,riseSpeed:24,coverUntil:.5},Tr={hold:.05,riseSpeed:90,fadeSpeed:11,spreadSpeed:10},ka={...hn,stack:3.5,hold:.5},xo={...Vn,stack:ka.stack,hold:ka.hold},je={on:!0,strength:.3,strengthDark:.16,press:1,size:.9,sizeMin:36,sizeMax:180,rise:.24,riseBounce:.2,fade:.42},Ae={on:!0,smallUntil:72,smallReach:4,smallReachPerPx:.15,reach:3,reachPerPx:.04,reachMax:10,resistance:.55,follow:.18,followPerPx:5e-4,release:.5,releaseBounce:.42,stretch:.5,stretchPerSpeed:7e-5,stretchPerDrift:5e-5,smallStretchMax:.2,stretchMax:.12,driftIn:12,driftOut:10},xt={on:!0,reach:1.2,reachMin:2,reachMax:6,light:.07,lightFade:1};$n=new WeakSet;Ca=(t,e,n)=>t+(e-t)*n,z=(t,e=0,n=1)=>Math.max(e,Math.min(n,t)),Tn=(t,e,n)=>{let o=z((n-t)/(e-t));return o*o*(3-2*o)},Ar=t=>!!t&&t!=="transparent"&&!/rgba\(.*,\s*0\)$/.test(t)&&!/\/\s*0\)$/.test(t);Cr=120,La=["uDrops[0]","uDrops[1]","uDrops[2]","uDrops[3]"],Lr=`#version 300 es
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
`});function zr(t,e,n,o){let r=u=>u*t*Math.exp(-u/n)+e*Math.exp(-2*u/n);if(t*n/Math.E+e*Math.exp(-96/n)<Cn)return 0;if(r(o)>=Cn)return o;let i=Math.min(n,o);if(r(i)<Cn)return i;let h=o;for(let u=0;u<24;u++){let l=(i+h)/2;r(l)>=Cn?i=l:h=l}return h}function Fa(){if(Jt!==void 0)return Jt;Jt=null;let t=document.createElement("canvas"),e=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1}),n=document.createElement("canvas"),o=n.getContext("2d");if(!e||!o)return null;let r=(f,m)=>{let y=e.createShader(f);return y?(e.shaderSource(y,m),e.compileShader(y),y):null},i=r(e.VERTEX_SHADER,Dr),h=r(e.FRAGMENT_SHADER,Gr),u=e.createProgram();if(!i||!h||!u)return null;if(e.attachShader(u,i),e.attachShader(u,h),e.linkProgram(u),!e.getProgramParameter(u,e.LINK_STATUS)){for(let f of[i,h])e.getShaderParameter(f,e.COMPILE_STATUS)||console.warn("[liquid-glass] gather shader failed to compile",e.getShaderInfoLog(f));return null}e.useProgram(u),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let l=e.getAttribLocation(u,"aPos");e.enableVertexAttribArray(l),e.vertexAttribPointer(l,2,e.FLOAT,!1,0,0),e.uniform1i(e.getUniformLocation(u,"uPage"),0);let d={};for(let f of["uRes","uDpr","uO","uSpan","uReach","uScale","uGather","uHaze","uFront","uWidth","uRing","uLean","uWave","uSplit","uKeep","uKeepR"])d[f]=e.getUniformLocation(u,f);return t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-glass-gather",""),t.style.cssText="position:fixed;z-index:2147482999;pointer-events:none;margin:0",t.addEventListener("webglcontextlost",()=>{Ot?.end(),Jt=null}),Jt={canvas:t,gl:e,at:d,tex:null,tw:0,th:0,picture:n,ctx:o},Jt}function Ba(t,e,n,o){if(!_r())return null;let r=Wt(),i=Fa();if(!r||!i)return null;let{canvas:h,gl:u,at:l,picture:d,ctx:f}=i,m=Math.max(120,e.span??qe.span),y=m*qe.reach,R=Math.max(0,Math.floor(t.x-y)),C=Math.max(0,Math.ceil(e.above??0),Math.floor(t.y-y)),L=Math.min(innerWidth,Math.ceil(t.x+y)),W=Math.min(innerHeight,Math.ceil(t.y+y)),P=L-R,M=W-C;if(P<8||M<8)return null;let A=Math.min(2,devicePixelRatio||1),S=Ot?.gather??0;Ot?.end();let p=v=>v.hasAttribute("data-glass-skip")||!!e.skip?.(v),_=!1,J=()=>{_=!1,f.setTransform(A,0,0,A,0,0),f.fillStyle=An(document.body),f.fillRect(0,0,P,M),Rn(f,document.body,{origin:{left:R,top:C},region:{left:R,top:C,right:L,bottom:W},skip:p,onStale:()=>{_=!0}}),u.texSubImage2D(u.TEXTURE_2D,0,0,0,u.RGBA,u.UNSIGNED_BYTE,d),u.generateMipmap(u.TEXTURE_2D)},U=()=>document.getAnimations().some(v=>{if(v.playState!=="running")return!1;let $=v.effect?.target;if(!$)return!1;for(let ye=$;ye;ye=ye.parentElement)if(p(ye))return!1;let Te=$.getBoundingClientRect();return Te.width>0&&Te.height>0&&Te.right>R&&Te.left<L&&Te.bottom>C&&Te.top<W});d.width=Math.round(P*A),d.height=Math.round(M*A),h.width=d.width,h.height=d.height,h.style.left=`${R}px`,h.style.top=`${C}px`,h.style.width=`${P}px`,h.style.height=`${M}px`,u.viewport(0,0,h.width,h.height),u.activeTexture(u.TEXTURE0),!i.tex||i.tw!==d.width||i.th!==d.height?(i.tex&&u.deleteTexture(i.tex),i.tex=u.createTexture(),u.bindTexture(u.TEXTURE_2D,i.tex),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_WRAP_S,u.CLAMP_TO_EDGE),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_WRAP_T,u.CLAMP_TO_EDGE),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_MAG_FILTER,u.LINEAR),u.texParameteri(u.TEXTURE_2D,u.TEXTURE_MIN_FILTER,u.LINEAR_MIPMAP_LINEAR),u.texStorage2D(u.TEXTURE_2D,Math.floor(Math.log2(Math.max(d.width,d.height)))+1,u.RGBA8,d.width,d.height),i.tw=d.width,i.th=d.height):u.bindTexture(u.TEXTURE_2D,i.tex),J();let O=performance.now(),ce=z(m/600,.25,1),ie=.5*y/Math.sqrt(qe.tight);u.uniform2f(l.uRes,P,M),u.uniform1f(l.uDpr,A),u.uniform2f(l.uO,t.x-R,t.y-C),u.uniform1f(l.uSpan,m),u.uniform1f(l.uReach,y),u.uniform1f(l.uScale,ce),u.uniform1f(l.uWidth,ie);let N=qe.pull,j=qe.falloff*m,pe=(e.haze??qe.haze)*ce;u.uniform2f(l.uLean,N,qe.falloff),u.uniform4f(l.uWave,e.haze??qe.haze,qe.crest,qe.trough,qe.wake),u.uniform1f(l.uSplit,qe.split);let ae=e.keep&&parseFloat(getComputedStyle(e.keep).borderTopLeftRadius)||0,Q="",H=()=>{let v=e.keep?.getBoundingClientRect(),$=v?`${v.left},${v.top},${v.width},${v.height}`:"";!v||$===Q||(Q=$,u.uniform4f(l.uKeep,v.left+v.width/2-R,v.top+v.height/2-C,v.width/2,v.height/2),u.uniform1f(l.uKeepR,Math.min(v.width/2,v.height/2,ae)))};u.uniform4f(l.uKeep,0,0,0,0),u.uniform1f(l.uKeepR,0),H();let me=performance.now(),V=!1,Y=()=>{},ve=()=>{V||(V=!0,Y(),removeEventListener("scroll",Ne,{capture:!0}),removeEventListener("resize",ve),h.remove(),Ot===I&&(Ot=null))},Ne=()=>{o?.()||ve()},I={end:ve,gather:S};Ot=I;let he=!0,q=()=>{if(V)return!1;let v=performance.now();o?.()||(_?J():v-O>=Br&&(O=v,U()&&J())),e.keep?.isConnected&&!o?.()&&H();let $=n(v-me,S,y);if(!$)return ve(),!1;I.gather=$.gather;let Te=$.ring>0?y:zr(Math.abs($.gather)*N,Math.abs($.haze)*pe,j,y);if(Te<=0)return he||(he=!0,u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT)),!0;he=!1,u.uniform1f(l.uGather,$.gather),u.uniform1f(l.uHaze,$.haze),u.uniform1f(l.uFront,$.front),u.uniform1f(l.uRing,$.ring),u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT);let ye=Math.max(0,Math.floor((t.x-R-Te-1)*A)),we=Math.min(h.width,Math.ceil((t.x-R+Te+1)*A)),Oe=Math.max(0,Math.floor((t.y-C-Te-1)*A)),Fe=Math.min(h.height,Math.ceil((t.y-C+Te+1)*A)),nt=we-ye<h.width||Fe-Oe<h.height;return nt&&(u.enable(u.SCISSOR_TEST),u.scissor(ye,h.height-Fe,Math.max(0,we-ye),Math.max(0,Fe-Oe))),u.drawArrays(u.TRIANGLES,0,3),nt&&u.disable(u.SCISSOR_TEST),!0};return addEventListener("scroll",Ne,{capture:!0,passive:!0}),addEventListener("resize",ve),u.clearColor(0,0,0,0),u.clear(u.COLOR_BUFFER_BIT),document.body.appendChild(h),Y=r.drive(q),{end:ve,canvas:h}}function _r(){return typeof window>"u"||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches?!1:!!Wt()&&!!Fa()}function Da(t,e={}){Ot||Ba(t,e,()=>null)?.end()}function Ga(t,e={}){let n=0,o=0,r=0,i=0,h=!1,u=Ba(t,e,(l,d,f)=>({gather:n,haze:o,front:r*f,ring:i}),()=>h);return u&&{lean:(l,d=l)=>{n=z(l,0,Pa),o=z(d)},ripple:(l,d)=>{r=z(l),i=z(d,0,Pa)},still:()=>{h=!0},end:u.end,canvas:u.canvas}}var qe,Br,Dr,Gr,Cn,Jt,Ot,Pa,za=Yt(()=>{"use strict";qn();Yn();qe={span:420,reach:1.15,in:360,release:220,run:1100,ramp:140,ringIn:120,peek:.08,tight:28,pull:.16,falloff:.45,haze:16,crest:22,trough:8,wake:14,split:2},Br=120,Dr=`#version 300 es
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
}`,Cn=.19;Ot=null;Pa=2});function Ia(t){let e={type:t,anticipation:.5,travel:2.28,launchGap:0,linger:-.35,rimFade:3.03,returnSpeed:1.45,pull:24,inhale:56,gatherGlow:.33,gatherDots:1,amplitude:34,lensWidth:150,aberration:.78,swell:22,blur:18,blurAhead:90,blurBehind:240,lead:130,tail:300,strength:.92,rimWidth:14,rimUnevenness:1,rimStrength:.82,rimSoftness:343,cornerRadius:62,rimPulse:.6,hairlineWidth:1.5,hairlineOpacity:.9,hairlineWhite:.95,hairlineLinger:.47,hairlineFade:3,orientation:.5,particleCount:64,particleSize:1.8,particleReach:150,particleFlight:30,particleGap:24,particleLife:2.19,particleSpread:1,palette:_a.colorful};return t!=="center"?e:{...e,anticipation:.25,travel:3.43,rimFade:2.51,hairlineLinger:.96,strength:.6,rimStrength:.6,aberration:0,gatherGlow:0,gatherDots:0,particleCount:89,particleLife:3.93,particleSpread:.64,palette:_a.green,cornerRadius:48,pull:14.4,inhale:33.6,amplitude:20.4,lensWidth:90,swell:13.2,blur:10.8,blurAhead:54,blurBehind:144,lead:78,tail:180,rimSoftness:205.8,particleReach:90,particleFlight:18,particleGap:11}}function jn(t){return t.anticipation+Math.max(t.travel*.6,t.linger+t.rimFade,t.linger+t.hairlineLinger+t.hairlineFade,t.particleLife)}function Zn(t,e,n,o){let r=(i,h,u)=>{let l=1-i;return 3*l*l*i*h+3*l*i*i*u+i*i*i};return i=>{if(i<=0)return 0;if(i>=1)return 1;let h=0,u=1;for(let l=0;l<24;l++){let d=(h+u)/2;r(d,t,n)<i?h=d:u=d}return r((h+u)/2,e,o)}}function Ur(t){let e=t.easeX1??.22,n=t.easeY1??1,o=t.easeX2??.36,r=t.easeY2??1;return e===.22&&n===1&&o===.36&&r===1?Wa:((e!==dn[0]||n!==dn[1]||o!==dn[2]||r!==dn[3])&&(dn=[e,n,o,r],Ua=Zn(Math.min(Math.max(e,0),1),n,Math.min(Math.max(o,0),1),r)),Ua)}function Jn(){return{ox:0,oy:0,tilt:0,spine:0,radius:0,moved:0,squash:1,time:0,energy:0,swell:0,width:0,height:0,gravity:0,glow:0,clearRadius:0,hairClearRadius:0,rim:0,sparkle:0,flying:0,launched:!1,hasCleared:!1,ring:!1,sideways:!1,hold:0}}function Oa(t,e,n,o,r,i,h){let u=jn(r),l=Math.min(Math.max(t,0),1)*u,d=l-r.anticipation,f=Ze(0,Math.max(r.anticipation,.001),l),m=Math.min(Math.max(d/r.travel,0),1),y=Ur(r)(m),R=r.type==="center",C=r.type==="horizontal",L=R?1:Nr,W=e.x+e.w/2,P=e.y+e.h/2,M=Math.min(e.w,e.h)/2,A=C?e.h:e.w,S=R?0:Math.max(0,A/2-M),p=C?Math.PI/2:0,_=Math.cos(p),J=Math.sin(p),U=0;if(!R&&i){let q=C?i.y-P:i.x-W;U=Math.min(Math.max(q/Math.max(A/2,1),-1),1)}let O=U*A/2*r.orientation,ce=U*r.orientation*Hr,ie=p+ce,N=Ze(0,.45,y),j=Math.cos(ie),pe=Math.sin(ie),ae=0;for(let q=0;q<4;q++){let v=(q&1?n:0)-W-O*_,$=(q&2?o:0)-P-O*J;ae=Math.max(ae,Math.hypot((j*v+pe*$)*L,-pe*v+j*$))}let Q=ae+(r.swell+Qt)*L,H=1-Ze(Xr,qr,m),me=M+Math.max(r.launchGap,0),V=d<0?me+r.inhale*(1-f):me+(Q+Or-me)*y,Y=Math.min(Wr*Math.max(r.gatherGlow,0),1),ve=M-r.rimSoftness,Ne=ae+(r.rimSoftness+r.swell)*L,I=h??Jn(),he=Ze(0,.1,y);return I.ox=W+O*he*_,I.oy=P+O*he*J,I.tilt=p+ce*he,I.spine=S*(1-N),I.radius=V,I.moved=y,I.squash=1+(L-1)*Ze(0,.5,y),I.time=l,I.energy=Ze(0,.05,m)*H,I.swell=r.swell*Ze(0,.3,y),I.width=n,I.height=o,I.gravity=r.pull*f*(1-Ze(0,Ir,d)),I.glow=d<0?Y*f:(Y+(1-Y)*Ze(0,.07,m))*H,I.clearRadius=ve+(Ne-ve)*Na((d-r.linger)/Math.max(r.rimFade,.01)),I.hairClearRadius=ve+(Ne-ve)*Na((d-r.linger-r.hairlineLinger)/Math.max(r.hairlineFade,.01)),I.rim=r.rimStrength*Ze(0,.1,m)*(1-Ze(.9,1,l/u)),I.sparkle=Ze(0,Math.max(r.anticipation,.001)*.35,l),I.flying=Math.max(d,0),I.launched=d>0,I.hasCleared=V>Q,I.ring=R,I.sideways=C,I.hold=R?M:0,I}function Ha(t,e,n,o,r){let i=Math.max(e/2-o,0),h=Math.max(n/2-o,0),u=4*(i+h+.5*Math.PI*o),l=$r;for(let d=0;d<Ht;d++){let f=Kn(d,12.9898,1.3),m=Kn(d,78.233,4.1),y=Kn(d,39.425,2.7),R=u*(d+.35*f)/Ht+t*(-22+44*m)*(1+2*r),C=u/Ht*(.2+.25*y),L=(.25+.3*r)*Math.sin(t*(1.1+1.2*f)*(1+r)+d*2.4);l[d*3]=R,l[d*3+1]=C,l[d*3+2]=(.2+2.6*m)*(1+L)}return l}function Xa(t){let e=[];for(let n=0;n<Math.round(t.particleCount);n++){let o=n+1,r=h=>o*h%1,i=r(.5497004779);e.push({index:o,column:(r(.7548776662)*2-1)*.92,heading:r(.7548776662)*2*Math.PI,pace:.35+.72*Math.sqrt(r(.8191725134)),drift:15+50*r(.6710436067),sway:3+11*r(.4142135624),swayRate:2.5+3.5*r(.7320508076),twinkleRate:8+12*r(.2360679775),phase:r(.6180339887)*2*Math.PI,life:t.particleLife*(.4+.6*r(.6457513111)),size:t.particleSize*(.55+.45*i*i),brightness:.3+.7*r(.6055512755),hop:.16+.14*r(.1231056256),hopOffset:r(.472135955)})}return e}function qa(t,e,n,o,r={x:0,y:0,a:0}){let i=.5+.5*Math.sin(e.time*t.twinkleRate+t.phase),h=t.brightness*(.7+.3*i),u=Math.min(Math.max(o.particleSpread,0),1),l=n.x+n.w/2,d=n.y+n.h/2;if(!e.launched){let A=e.time/t.hop+t.hopOffset,S=Math.floor(A),p=A-S,_=Ze(0,.25,p)*(1-Ze(.55,1,p)),J=1-Ze(o.anticipation*.75,o.anticipation,e.time),U=e.sparkle*_*J*h*o.gatherDots;if(e.ring){let I=Ln(t.index,S,1)*2*Math.PI,he=Math.min(n.w,n.h)/2+o.particleGap+o.particleFlight,v=he+Math.max(o.particleReach-he,0)*Ln(t.index,S,2)-o.particleFlight*p*p;return r.x=l+Math.cos(I)*v,r.y=d+Math.sin(I)*v,r.a=U,r}let O=(e.sideways?n.h:n.w)/2,ce=(e.sideways?n.w:n.h)/2,ie=(Ln(t.index,S,1)*2-1)*(O+24),N=o.particleGap+o.particleFlight,j=N+Math.max(o.particleReach-N,0)*Ln(t.index,S,2),pe=Math.min(n.w,n.h)/2,ae=ce+j,Q=Math.min(Math.max(ie,-O+pe),O-pe),H=e.sideways?l+ae:l+ie,me=e.sideways?d+ie:d-ae,V=(e.sideways?l+ce:l+Q)-H,Y=(e.sideways?d+Q:d-ce)-me,ve=Math.max(Math.hypot(V,Y),1),Ne=o.particleFlight*p*p;return r.x=H+V/ve*Ne,r.y=me+Y/ve*Ne,r.a=U,r}let m=(1-Ze(t.life*.55,t.life,e.flying))*h,y=t.sway*Math.sin(t.swayRate*e.flying+t.phase)*Math.min(e.flying/.25,1);if(e.ring){let A=Math.min(n.w,n.h)/2,S=A+((e.radius-A)*t.pace+t.drift*e.flying)*u,p=Math.cos(t.heading),_=Math.sin(t.heading);return r.x=e.ox+p*S-_*y,r.y=e.oy+_*S+p*y,r.a=m,r}let R=Math.min(n.w,n.h)/2,C=1+Vr*e.moved*t.pace*u,L=t.column*(e.sideways?n.h:n.w)/2*C+y,W=(R+(e.radius-R)*t.pace*u)*(1-Yr*t.column*t.column)+t.drift*e.flying*u,P=Math.cos(e.tilt),M=Math.sin(e.tilt);return r.x=e.ox+P*L+M*W,r.y=e.oy+M*L-P*W,r.a=m,r}function Pn(t){let e=l=>{let d=l/255;return d<=.04045?d/12.92:Math.pow((d+.055)/1.055,2.4)},[n,o,r]=[e(t[0]),e(t[1]),e(t[2])],i=Math.cbrt(.4122214708*n+.5363325363*o+.0514459929*r),h=Math.cbrt(.2119034982*n+.6806995451*o+.1073969566*r),u=Math.cbrt(.0883024619*n+.2817188376*o+.6299787005*r);return[.2104542553*i+.793617785*h-.0040720468*u,1.9779984951*i-2.428592205*h+.4505937099*u,.0259040371*i+.7827717662*h-.808675766*u]}var _a,Wa,dn,Ua,Na,Ze,Qt,Nr,Ir,Wr,Or,Hr,Xr,qr,Ht,$r,Kn,Vr,Yr,Ln,Qn=Yt(()=>{"use strict";_a={colorful:{colors:[[255,201,21],[126,196,255],[180,40,230],[235,100,160],[255,176,122],[154,160,255],[127,217,238]],ahead:[255,122,182],behind:[90,190,255]},green:{colors:[[53,186,0],[140,235,90],[0,196,110],[190,250,130],[40,160,60],[110,225,160],[90,210,40]],ahead:[196,255,120],behind:[0,150,70]},ocean:{colors:[[40,120,255],[90,200,255],[20,80,200],[120,230,240],[60,150,255],[150,180,255],[0,180,220]],ahead:[150,230,255],behind:[30,70,220]},sunset:{colors:[[255,140,60],[255,90,120],[255,200,80],[240,70,90],[255,170,120],[220,90,200],[255,120,80]],ahead:[255,220,120],behind:[200,60,160]},mono:{colors:[[240,240,245],[200,205,215],[255,255,255],[170,175,190],[225,228,235],[190,195,205],[245,245,250]],ahead:[255,255,255],behind:[160,165,180]}};Wa=Zn(.22,1,.36,1),dn=[.22,1,.36,1],Ua=Wa;Na=Zn(.42,0,.58,1),Ze=(t,e,n)=>{let o=Math.min(Math.max((n-t)/(e-t),0),1);return o*o*(3-2*o)};Qt=60,Nr=1.4,Ir=.22,Wr=.5,Or=100,Hr=.45,Xr=.2,qr=.55;Ht=7,$r=new Float32Array(Ht*3),Kn=(t,e,n)=>{let o=Math.sin(t*e+n)*43758.5453;return o-Math.floor(o)};Vr=.22,Yr=.3,Ln=(t,e,n)=>{let o=Math.sin(t*12.9898+e*78.233+n*37.719)*43758.5453;return o-Math.floor(o)}});function $a(t,e,n){let o=t.createShader(e);if(t.shaderSource(o,n),t.compileShader(o),!t.getShaderParameter(o,t.COMPILE_STATUS))throw new Error(`${e===t.VERTEX_SHADER?"vertex":"fragment"} shader: ${t.isContextLost()?"context lost":t.getShaderInfoLog(o)}`);return o}function Fn(t,e,n){let o=t.createProgram();if(t.attachShader(o,$a(t,t.VERTEX_SHADER,e)),t.attachShader(o,$a(t,t.FRAGMENT_SHADER,n)),t.bindAttribLocation(o,0,"aPos"),t.bindAttribLocation(o,0,"aDot"),t.linkProgram(o),!t.getProgramParameter(o,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(o)||"link");let r=new Map;return{p:o,loc:h=>(r.has(h)||r.set(h,t.getUniformLocation(o,h)),r.get(h))}}function Va(t){let e=t;return{w:e.naturalWidth||e.videoWidth||e.displayWidth||e.width||1,h:e.naturalHeight||e.videoHeight||e.displayHeight||e.height||1}}var ea,Kr,jr,Zr,Jr,Qr,eo,Xt,Bn,Ya=Yt(()=>{"use strict";Qn();ea=`#version 300 es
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
uniform vec3 uLumps[${Ht}];
out vec4 outColor;

const float coverZone = ${Qt.toFixed(1)};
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
  for (int i = 0; i < ${Ht}; i++) {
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
}`;eo=["uC0","uC1","uC2","uR0","uR1","uR2"],Xt=7;Bn=class{constructor(e,n={}){Pe(this,"canvas",e);Pe(this,"gl");Pe(this,"quad");Pe(this,"dots");Pe(this,"main");Pe(this,"blur");Pe(this,"copy");Pe(this,"dot");Pe(this,"screens",{content:null,revealed:null});Pe(this,"blank",null);Pe(this,"sizePt",{w:1,h:1});Pe(this,"farBlur",-1);Pe(this,"field",new Float32Array(19));Pe(this,"dotsSize",0);Pe(this,"pal",new Float32Array(27));Pe(this,"palKey",null);Pe(this,"ahead",new Float32Array(3));Pe(this,"behind",new Float32Array(3));Pe(this,"alpha");Pe(this,"ok");Pe(this,"scratches",new Map);this.alpha=!!n.alpha;let o=e.getContext("webgl2",{antialias:!1,premultipliedAlpha:!0,alpha:this.alpha,depth:!1,stencil:!1,preserveDrawingBuffer:!1});if(this.ok=!!o,this.gl=o,!o){this.quad=this.dots=null,this.main=this.blur=this.copy=this.dot=null;return}this.main=Fn(o,ea,Zr),this.blur=Fn(o,ea,Kr),this.copy=Fn(o,ea,jr),this.dot=Fn(o,Jr,Qr),this.quad=o.createBuffer(),o.bindBuffer(o.ARRAY_BUFFER,this.quad),o.bufferData(o.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),o.STATIC_DRAW),this.dots=o.createBuffer()}get lost(){return!this.ok||this.gl.isContextLost()}get maxTextureSize(){return this.ok?this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE):0}has(e){return!!this.screens[e]}texture(e,n,o,r=!1){let i=this.gl,h=i.createTexture();return i.bindTexture(i.TEXTURE_2D,h),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),o?i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,o):i.texImage2D(i.TEXTURE_2D,0,i.RGBA,e,n,0,i.RGBA,i.UNSIGNED_BYTE,null),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,r?i.LINEAR_MIPMAP_LINEAR:i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE),r&&i.generateMipmap(i.TEXTURE_2D),h}target(e,n){let o=this.gl,r=this.texture(e,n),i=o.createFramebuffer();return o.bindFramebuffer(o.FRAMEBUFFER,i),o.framebufferTexture2D(o.FRAMEBUFFER,o.COLOR_ATTACHMENT0,o.TEXTURE_2D,r,0),{tex:r,fb:i,w:e,h:n}}drop(e){e&&(this.gl.deleteTexture(e.tex),this.gl.deleteFramebuffer(e.fb))}quadDraw(e){let n=this.gl;n.useProgram(e.p),n.bindBuffer(n.ARRAY_BUFFER,this.quad),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.drawArrays(n.TRIANGLE_STRIP,0,4)}blurred(e,n,o,r,i){let h=this.gl,u=n/this.sizePt.w,l=r*u,d=Math.max(1,Math.round(l/5)),f=Math.max(1,Math.round(n/d)),m=Math.max(1,Math.round(o/d)),y=i;(!y||y.w!==f||y.h!==m)&&(this.drop(y),y=this.target(f,m));let R=this.scratch(f,m);h.viewport(0,0,f,m),h.bindFramebuffer(h.FRAMEBUFFER,y.fb),h.activeTexture(h.TEXTURE0),h.bindTexture(h.TEXTURE_2D,e),h.useProgram(this.copy.p),h.uniform1i(this.copy.loc("uTex"),0),h.uniform1f(this.copy.loc("uLod"),Math.log2(d)),this.quadDraw(this.copy);let C=l/d;return h.useProgram(this.blur.p),h.uniform1i(this.blur.loc("uTex"),0),h.uniform1f(this.blur.loc("uSigma"),Math.max(C,.01)),h.bindFramebuffer(h.FRAMEBUFFER,R.fb),h.bindTexture(h.TEXTURE_2D,y.tex),h.uniform2f(this.blur.loc("uStep"),1/f,0),this.quadDraw(this.blur),h.bindFramebuffer(h.FRAMEBUFFER,y.fb),h.bindTexture(h.TEXTURE_2D,R.tex),h.uniform2f(this.blur.loc("uStep"),0,1/m),this.quadDraw(this.blur),h.bindFramebuffer(h.FRAMEBUFFER,null),y}scratch(e,n){let o=`${e}x${n}`,r=this.scratches.get(o);return r||(r=this.target(e,n),this.scratches.set(o,r)),r}setScreen(e,n,o,r,i="content"){if(!this.ok)return;let h=this.gl,{w:u,h:l}=Va(e);this.sizePt.w=n,this.sizePt.h=o;let d=this.screens[i];d&&(d.w!==u||d.h!==l)&&(this.dropScreen(d),d=null),d?(h.bindTexture(h.TEXTURE_2D,d.sharp),h.pixelStorei(h.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),h.texImage2D(h.TEXTURE_2D,0,h.RGBA,h.RGBA,h.UNSIGNED_BYTE,e),h.generateMipmap(h.TEXTURE_2D)):d={sharp:this.texture(u,l,e,!0),near:null,far:null,w:u,h:l},d.near=this.blurred(d.sharp,d.w,d.h,Xt,d.near),d.far=this.blurred(d.sharp,d.w,d.h,Math.max(r,Xt),d.far),this.screens[i]=d,this.farBlur=r}setSize(e,n){this.sizePt.w=Math.max(e,1),this.sizePt.h=Math.max(n,1)}clearScreen(e){this.ok&&(this.dropScreen(this.screens[e]),this.screens[e]=null)}dropScreen(e){e&&(this.gl.deleteTexture(e.sharp),this.drop(e.near),this.drop(e.far))}patchScreen(e,n,o,r){if(!this.ok)return;let i=this.screens[e];if(!i)return;let{w:h,h:u}=Va(n);if(o<0||r<0||o+h>i.w||r+u>i.h)return;let l=this.gl;l.bindTexture(l.TEXTURE_2D,i.sharp),l.pixelStorei(l.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),l.texSubImage2D(l.TEXTURE_2D,0,o,r,l.RGBA,l.UNSIGNED_BYTE,n),l.generateMipmap(l.TEXTURE_2D)}reblur(e){if(!this.ok)return;let n=this.screens[e];n&&(n.near=this.blurred(n.sharp,n.w,n.h,Xt,n.near),n.far=this.blurred(n.sharp,n.w,n.h,Math.max(this.farBlur,Xt),n.far))}setBlur(e){if(!(!this.ok||e===this.farBlur)){this.farBlur=e;for(let n of[this.screens.content,this.screens.revealed])n&&(n.far=this.blurred(n.sharp,n.w,n.h,Math.max(e,Xt),n.far))}}clear(){if(!this.ok)return;let e=this.gl;e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,this.canvas.width,this.canvas.height),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT)}blankTexture(){if(!this.blank){let e=this.gl;this.blank=e.createTexture(),e.bindTexture(e.TEXTURE_2D,this.blank),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST)}return this.blank}render(e,n,o,r,i={}){if(!this.ok)return;let h=this.screens.content;if(!h&&!this.alpha)return;if(!e&&this.alpha){this.clear();return}let u=i.same?h:this.screens.revealed??h,l=this.gl,d=this.canvas.width,f=this.canvas.height;l.bindFramebuffer(l.FRAMEBUFFER,null),l.viewport(0,0,d,f),l.disable(l.BLEND);let m=this.main;l.useProgram(m.p);let y=h?null:this.blankTexture();for(let S=0;S<6;S++){let p=S<3?h:u,_=p?S%3===0?p.sharp:S%3===1?p.near.tex:p.far.tex:y;l.activeTexture(l.TEXTURE0+S),l.bindTexture(l.TEXTURE_2D,_),l.uniform1i(m.loc(eo[S]),S)}l.uniform2f(m.loc("uSize"),this.sizePt.w,this.sizePt.h),l.uniform2f(m.loc("uPx"),d,f);let R=!!e;if(l.uniform1i(m.loc("uLive"),R?1:0),!e){l.uniform1i(m.loc("uRevealed"),0),this.quadDraw(m);return}let C=h?Math.min(Math.max(i.gain??1,0),1):0,L=e.energy*C,W=e.gravity*C,P=this.field;P[0]=e.ox,P[1]=e.oy,P[2]=e.spine,P[3]=e.radius,P[4]=e.squash,P[5]=e.time,P[6]=L,P[7]=e.swell,P[8]=e.width,P[9]=e.height,P[10]=W,P[11]=e.glow,P[12]=e.clearRadius,P[13]=e.rim,P[14]=e.tilt,P[15]=e.ring?1:0,P[16]=e.hold,P[17]=e.launched?1:0,P[18]=e.hairClearRadius,l.uniform1fv(m.loc("uF"),P);let M=L>0;l.uniform1i(m.loc("uContent"),e.hasCleared?0:1),l.uniform1i(m.loc("uRevealed"),e.launched?1:0),l.uniform1i(m.loc("uLens"),M||W>0?1:0),l.uniform1i(m.loc("uSame"),i.same||u===h?1:0),l.uniform1i(m.loc("uRound"),i.round?1:0),l.uniform1f(m.loc("uFloor"),Math.min(Math.max(i.floor??(this.alpha?0:1),0),1)),l.uniform1f(m.loc("uRelease"),Math.max(i.release??0,0)),l.uniform1f(m.loc("uAmplitude"),n.amplitude),l.uniform1f(m.loc("uLensWidth"),n.lensWidth),l.uniform1f(m.loc("uAberration"),n.aberration),l.uniform1f(m.loc("uBlur"),M?Math.max(n.blur,Xt):0),l.uniform1f(m.loc("uBlurAhead"),n.blurAhead),l.uniform1f(m.loc("uBlurBehind"),n.blurBehind),l.uniform1f(m.loc("uNear"),Xt);let A=Math.min(n.palette.colors.length,9);if(this.palKey!==n.palette){this.palKey=n.palette;for(let S=0;S<A;S++)this.pal.set(Pn(n.palette.colors[S]),S*3);this.ahead.set(Pn(n.palette.ahead)),this.behind.set(Pn(n.palette.behind))}if(l.uniform3fv(m.loc("uPal"),this.pal),l.uniform1i(m.loc("uPalCount"),Math.max(A,1)),l.uniform3fv(m.loc("uAhead"),this.ahead),l.uniform3fv(m.loc("uBehind"),this.behind),l.uniform1f(m.loc("uLead"),n.lead),l.uniform1f(m.loc("uTail"),n.tail),l.uniform1f(m.loc("uStrength"),n.strength),l.uniform1f(m.loc("uRimWidth"),n.rimWidth),l.uniform1f(m.loc("uRimSoftness"),n.rimSoftness),l.uniform1f(m.loc("uCorner"),n.cornerRadius),l.uniform1f(m.loc("uUneven"),n.rimUnevenness),l.uniform1f(m.loc("uPulse"),n.rimPulse),l.uniform1f(m.loc("uHairW"),n.hairlineWidth),l.uniform1f(m.loc("uHairO"),n.hairlineOpacity),l.uniform1f(m.loc("uHairWhite"),n.hairlineWhite),l.uniform3fv(m.loc("uLumps"),o),this.quadDraw(m),r&&r.count>0){let S=this.dot;l.enable(l.BLEND),l.blendFunc(l.ONE,l.ONE_MINUS_SRC_ALPHA),l.useProgram(S.p),l.uniform2f(S.loc("uSize"),this.sizePt.w,this.sizePt.h);let p=d/this.sizePt.w;l.uniform1f(S.loc("uScale"),p),l.uniform1f(S.loc("uPoint"),Math.ceil((n.particleSize+1)*p)+2),l.bindBuffer(l.ARRAY_BUFFER,this.dots),this.dotsSize<r.data.length&&(l.bufferData(l.ARRAY_BUFFER,r.data.byteLength,l.DYNAMIC_DRAW),this.dotsSize=r.data.length),l.bufferSubData(l.ARRAY_BUFFER,0,r.data,0,r.count*3),l.enableVertexAttribArray(0),l.vertexAttribPointer(0,3,l.FLOAT,!1,0,0),l.drawArrays(l.POINTS,0,r.count),l.disable(l.BLEND)}}prime(e,n,o,r,i={}){if(!this.ok)return;let h=this.gl;h.enable(h.SCISSOR_TEST),h.scissor(0,0,1,1),this.render(e,n,o,r,i),h.disable(h.SCISSOR_TEST),this.clear()}dispose(){if(!this.ok)return;let e=this.gl;this.dropScreen(this.screens.content),this.dropScreen(this.screens.revealed),this.screens={content:null,revealed:null},this.blank&&e.deleteTexture(this.blank),this.blank=null;for(let n of this.scratches.values())this.drop(n);this.scratches.clear();for(let n of[this.main,this.blur,this.copy,this.dot])e.deleteProgram(n.p);e.deleteBuffer(this.quad),e.deleteBuffer(this.dots)}}});var ir={};fr(ir,{SWEEP:()=>dt,SWEEP_CSS:()=>Ka,pullPage:()=>mo,sweepFrom:()=>aa,sweepPage:()=>fo,warmSweep:()=>or});function Za(){if(en!==void 0)return en;en=null;let t=document.createElement("canvas"),e=t.getContext("webgl",{alpha:!0,antialias:!1,premultipliedAlpha:!0});if(!e)return null;let n=(l,d)=>{let f=e.createShader(l);return f?(e.shaderSource(f,d),e.compileShader(f),f):null},o=n(e.VERTEX_SHADER,no),r=n(e.FRAGMENT_SHADER,ao),i=e.createProgram();if(!o||!r||!i)return null;if(e.attachShader(i,o),e.attachShader(i,r),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))return console.warn("[sweep] the band shader failed to compile",e.getShaderInfoLog(r)),null;e.useProgram(i),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);let h=e.getAttribLocation(i,"a");e.enableVertexAttribArray(h),e.vertexAttribPointer(h,2,e.FLOAT,!1,0,0);let u={};for(let l of["uRes","uTime","uProgress","uAlpha","uTight","uTravel","uHue","uBrightness","uSwell","uCurve","uCenter","uFrom","uOrigin","uRingAspect","uEdge","uWake","uLine","uDots","uDpr","uLinger","uUnder","uUnderR","uUnderA","uDusk","uTones","uStops","uC0","uC1","uC2","uC3","uPalA","uPalB","uPalC","uPalD"])u[l]=e.getUniformLocation(i,l);return t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-sweep-band",""),t.style.cssText="position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0",t.addEventListener("webglcontextlost",()=>{t.remove(),en=void 0}),Ja(),en={canvas:t,gl:e,at:u,hue:Math.random()*.4,born:performance.now()},en}function Ja(){if(document.querySelector("style[data-sweep-css]"))return;let t=document.createElement("style");t.setAttribute("data-sweep-css",""),t.textContent=Ka,document.head.appendChild(t)}function zn(t){let e=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_ELEMENT),n=e.nextNode();for(;n;){let o=!0;if(!t.has(n)&&!n.hasAttribute("data-glass-gather")&&!n.hasAttribute("data-sweep-band")){let r=getComputedStyle(n),i=r.getPropertyValue("view-transition-name");i&&i!=="none"&&(n.setAttribute("data-sweep-unnamed",""),t.add(n)),o=r.display!=="none"}n=o?e.nextNode():ro(e)}}function ro(t){do if(t.nextSibling())return t.currentNode;while(t.parentNode());return null}function Qa(t){for(let e of t)e.removeAttribute("data-sweep-unnamed");t.clear()}function er(){if(fn!==void 0)return fn;fn=null;let t=document.createElement("canvas"),e=new Bn(t,{alpha:!0});if(!e.ok)return null;t.setAttribute("aria-hidden","true"),t.setAttribute("data-glass-skip",""),t.setAttribute("data-sweep-band",""),t.style.cssText="position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0";let n=()=>{let r=document.createElement("canvas");return r.setAttribute("aria-hidden","true"),r.setAttribute("data-glass-skip",""),r.style.cssText="position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none",r},o={canvas:t,renderer:e,pictures:[n(),n()],cut:null};t.addEventListener("webglcontextlost",()=>{t.remove();for(let r of o.pictures)r.remove();fn=void 0}),Ja();try{let r=document.createElement("style");r.setAttribute("data-sweep-cut",""),document.head.appendChild(r);let i=r.sheet;i&&(i.insertRule("html[data-sweep]::view-transition-old(root) {}",0),i.insertRule("html[data-sweep]::view-transition-new(sweep-lean) {}",1),o.cut=[i.cssRules[0],i.cssRules[1]])}catch{}return fn=o,o}function uo(t,e){if(t){let[o,r,i,h]=[0,1,2,3].map(u=>lo(t[u%t.length]));return{colors:[r,i,o,h,r,Dn(i,h,.5),Dn(r,o,.5)],ahead:h,behind:o}}let n=o=>[0,1,2].map(r=>z(e.a[r]+e.b[r]*Math.cos(2*Math.PI*(e.c[r]*o+e.d[r])))*255);return{colors:[0,1,2,3,4,5,6].map(o=>n(o/7)),ahead:Dn(n(.2),[255,255,255],.45),behind:Dn(n(.7),[0,0,0],.3)}}function co({point:t,keep:e,under:n,span:o,above:r,work:i,change:h,done:u,S:l,from:d,colors:f,taken:m,engine:y,w:R}){kt=!0;let C=e instanceof HTMLElement?e:null,L=C?.contains(document.activeElement)?document.activeElement:null;C&&(C.inert=!0);let W=()=>{!C||!C.inert||(C.inert=!1,L?.isConnected&&document.activeElement===document.body&&L.focus({preventScroll:!0}))},{canvas:P,renderer:M,pictures:A}=R,S=document.documentElement,p=innerWidth,_=innerHeight,J=m?.lean.canvas.isConnected?m:null,U=J?J.lean:na(t,o,e,r),O=J?.gather??0,ce=J?.haze??0,ie=rr(e,t,l.sink,O),N=()=>l.beat>0?tn(l.beat):void 0,j=d==="center",pe=j?"center":d==="left"||d==="right"?"horizontal":"vertical",ae=d==="right",Q=d==="top",H=z(Math.sqrt(p*_/oo),.6,2.2),me=p/H,V=_/H,Y=Ia(pe),ve=Y;for(let[Z,de]of Object.entries({...so,...l.wave}))typeof de=="number"&&Number.isFinite(de)&&(ve[Z]=de);Y.palette=uo(f,l.palette),Y.cornerRadius=0,Y.hairlineWidth/=Math.sqrt(H),Y.particleSize/=Math.sqrt(H);let Ne=jn(Y),I=Xa(Y),he={data:new Float32Array(I.length*3),count:0},q=Jn(),v={x:0,y:0,a:0},$=j&&n?.isConnected?n.getBoundingClientRect():null,Te=ae?p-t.x:t.x,ye=Q?_-t.y:t.y,we;if(j)we=$&&$.width>0?{x:$.left,y:$.top,w:$.width,h:$.height}:{x:Te-29*H,y:ye-29*H,w:58*H,h:58*H};else if(pe==="horizontal"){let Z=Math.min(_*.5,240*H);we={x:-20*H,y:ye-Z/2,w:40*H,h:Z}}else{let Z=Math.min(p-48*H,345*H);we={x:Te-Z/2,y:_-20*H,w:Z,h:40*H}}let Oe={x:we.x/H,y:we.y/H,w:we.w/H,h:we.h/H},Fe=Math.min(2,devicePixelRatio||1,Math.sqrt(io/(p*_))),nt=Math.max(1,Math.round(p*Fe)),Me=Math.max(1,Math.round(_*Fe)),$t=Z=>Z.hasAttribute("data-glass-skip")||Z===e,rt=(Z,de)=>{let B=A[Z];B.isConnected||document.body.appendChild(B),(B.width!==nt||B.height!==Me)&&(B.width=nt,B.height=Me);let te=B.getContext("2d");return te?(te.setTransform(ae?-Fe:Fe,0,0,Q?-Fe:Fe,ae?nt:0,Q?Me:0),te.globalAlpha=1,te.fillStyle=An(document.body),te.fillRect(0,0,p,_),Rn(te,document.body,{origin:{left:0,top:0},region:{left:0,top:0,right:p,bottom:_},skip:$t}),M.setScreen(B,me,V,Y.blur,de),!0):!1};P.width=nt,P.height=Me,P.style.width=`${p}px`,P.style.height=`${_}px`,P.style.transform=ae||Q?`scale(${ae?-1:1}, ${Q?-1:1})`:"",M.clear();let gt=(Z=0,de=0)=>{let B=q.radius-Qt;if(B<=0)return"none";let te=[],se=(ne,oe)=>te.push(`${(ne-Z).toFixed(1)}px ${(oe-de).toFixed(1)}px`);for(let[ne,oe]of[[-.02,-.02],[1.02,-.02],[1.02,1.02],[-.02,1.02],[-.02,-.02]])se(ne*p,oe*_);let ge=Math.cos(q.tilt),xe=Math.sin(q.tilt);for(let ne=0;ne<=56;ne++){let oe=ne/56*Math.PI*2,ee=((Math.cos(oe)>=0?q.spine:-q.spine)+B*Math.cos(oe))/q.squash,be=B*Math.sin(oe),Ce=(q.ox+ge*ee-xe*be)*H,Qe=(q.oy+xe*ee+ge*be)*H;se(ae?p-Ce:Ce,Q?_-Qe:Qe)}return`polygon(evenodd, ${te.join(", ")})`},Se=Qt+Y.swell+12,re="waiting",He=performance.now(),bt=0,ke=0,At=0,$e=1,vt={gather:O,haze:ce},ft=!1,Je=null,Ie=null,ot=new Set,it=()=>{for(let Z of R.cut??[])Z.style.clipPath=""},st=()=>{let Z=!!Je&&!q.hasCleared;Je?.skipTransition(),U?.end(),U=null,W(),Z&&ft&&(ft=!1,rt(1,"content"))},mt=Z=>{st(),Z instanceof PointerEvent&&Z.isPrimary&&Z.button===0&&ar(Z)},ze=()=>{Je=null,Ie?.cancel(),Ie=null,it();for(let Z of Gn)removeEventListener(Z,mt,!0);S.removeAttribute("data-sweep"),Qa(ot),e?.removeAttribute("data-sweep-kept"),re==="run"&&st()},yt=()=>{At=performance.now(),$e=vt.gather,re="run"},pt=Z=>Z.catch(()=>{}).then(()=>{st(),ft=!1,rt(0,"content"),requestAnimationFrame(yt)}),Gt=()=>{re="turn",U?.still(),rt(0,"content"),document.body.appendChild(P),zn(ot),S.setAttribute("data-sweep",""),$&&e?.setAttribute("data-sweep-kept","");let Z=Promise.resolve(),de=!1,B=document.startViewTransition(async()=>{Z=Promise.resolve().then(h),de=!await Promise.race([Z.then(()=>!0,()=>!0),tn(ja).then(()=>!1)]),de||(ft=rt(1,"revealed"),zn(ot))});Je=B,B.finished.catch(()=>{}).then(ze),B.ready.then(()=>{if(de){B.skipTransition(),pt(Z);return}if($)try{Ie=S.animate({opacity:[1,0]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:"::view-transition-old(sweep-keep)"}),Ie.pause()}catch{}for(let te of Gn)addEventListener(te,mt,{capture:!0,passive:!0});yt()},()=>{pt(Z)})},zt=()=>{U?.end(),U=null,ie.end(),Je?.skipTransition(),it(),M.lost||M.clear(),P.remove(),kt=!1,W(),u?.()};Promise.all([i,tn(l.gather)]).then(N).then(()=>{bt=performance.now(),ke=vt.gather,re="snap"},zt);let Ct=$?Math.max(...[$.left,$.right].flatMap(Z=>[$.top,$.bottom].map(de=>Math.hypot(Z-($.left+$.width/2),de-($.top+$.height/2))))):0;return y.drive(()=>{if(!kt)return!1;let Z=performance.now(),{gather:de,haze:B}=vt;if(re==="waiting"||re==="snap"){let te=z((Z-He)/(l.gather+l.beat));if(de=O+Math.max(0,l.hold-O)*ht(te)*te,B=ce,re==="snap"){let se=Math.max(l.strike,ke),ge=se>0?l.snap*(1-ke/se):0,xe=ge>0?z((Z-bt)/ge):1;if(de=ke+(se-ke)*tr(xe),B=ce+(1-ce)*ht(xe),xe>=1)return vt={gather:de,haze:B},U?.lean(de,B),ie.to(de),Gt(),!0}}else if(re==="run"){if(M.lost)return zt(),!1;let te=Z-At,se=z(te/(Ne*1e3)),ge=Math.max(0,1-te/Math.max(1,l.letGo))**2;if(de=$e*ge,B=Math.min(1,$e)*ge,se>=1)return zt(),!1;if(Oa(se,Oe,me,V,Y,null,q),Je){if(q.hasCleared)st();else if(R.cut){R.cut[0].style.clipPath=gt();let ne=U?.canvas.getBoundingClientRect();R.cut[1].style.clipPath=ne?gt(ne.left,ne.top):""}Ie&&(Ie.currentTime=ht(z((q.radius*H-Ct-24)/(.3*_)))*1e3)}let xe=0;for(let ne of I)qa(ne,q,Oe,Y,v),!(v.a<=.002)&&(he.data[xe*3]=v.x,he.data[xe*3+1]=v.y,he.data[xe*3+2]=Math.floor(ne.size*10)+Math.min(v.a,.999),xe++);he.count=xe,M.setSize(me,V),M.setBlur(Y.blur),M.render(q,Y,Ha(se*Ne,me,V,0,Y.rimPulse),he,{floor:0,gain:1,round:!0,same:!ft,release:ft?Se:0})}return vt={gather:de,haze:B},U?.lean(de,B),ie.to(de),!0}),!0}function ar(t){let e=r=>{if(o(),r.target!==document.documentElement)return;let i=document.elementFromPoint(t.clientX,t.clientY);!(i instanceof HTMLElement)||i===document.documentElement||(r.stopImmediatePropagation(),i.closest("a[href], button, input, select, textarea, summary, [tabindex]")?.focus({preventScroll:!0}),i.click())},n=setTimeout(()=>o(),1500),o=()=>{clearTimeout(n),removeEventListener("click",e,!0)};addEventListener("click",e,!0)}function ho({zone:t,along:e,lag:n,center:o,sideways:r,far:i}){let l=n+t,d=Math.ceil((l+t+1.5*e)/4),f=d*4,m=document.createElement("canvas");m.width=r?d:96,m.height=r?96:d;let y=m.getContext("2d");if(!y)return null;let R=y.createImageData(m.width,m.height);for(let W=0;W<96;W++){let P=z(((W+.5)/96-o)/.5,-1,1),M=l-n*P*P;for(let A=0;A<d;A++){let S=z(((A+.5)*4-M+t)/(2*t)),p=i?d-1-A:A;R.data[(r?W*m.width+p:p*m.width+W)*4+3]=Math.round(255*S*S*(3-2*S))}}y.putImageData(R,0,0);let C=m.toDataURL("image/png"),L=new Image;return L.src=C,L.decode?.().catch(()=>{}),{url:C,length:f,crest:l,read:L}}function rr(t,e,n,o){let r=n>0&&t instanceof HTMLElement?t:null;if(!r)return{to:u=>{},end:()=>{}};let i=r.getBoundingClientRect(),h={origin:r.style.transformOrigin,transform:r.style.transform};return r.style.transformOrigin=`${e.x-i.left}px ${e.y-i.top}px`,{to:u=>{r.style.transform=`scale(${(1/(1+n*qe.pull*Math.max(0,u-o))).toFixed(4)})`},end:()=>{r.style.transformOrigin=h.origin,r.style.transform=h.transform}}}function fo({at:t,keep:e,under:n=e,span:o,above:r,tune:i,work:h,change:u,done:l,...d}){let f={...dt,...i},m=d.from??f.from,y=d.colors!==void 0?d.colors:f.colors,R=qt;qt=null;let C=ta()&&!kt?Wt():null,L=C&&f.look==="wave"?er():null;if(C&&L)return co({point:t,keep:e,under:n,span:o,above:r,work:h,change:u,done:l,S:f,from:m,colors:y?.length?y:null,taken:R,engine:C,w:L});let W=C&&Za();if(!C||!W)return R?.lean.end(),!1;kt=!0;let P=e instanceof HTMLElement?e:null,M=P?.contains(document.activeElement)?document.activeElement:null;P&&(P.inert=!0);let{canvas:A,gl:S,at:p}=W,_=document.documentElement,J=innerWidth,U=innerHeight,O=Math.min(2,devicePixelRatio||1),ce=R?.lean.canvas.isConnected?R:null,ie=ce?ce.lean:na(t,o,e,r),N=ce?.gather??0,j=ce?.haze??0,pe=rr(e,t,f.sink,N),ae=()=>f.beat>0?tn(f.beat):void 0,Q=y?.length?y:null,H=m==="center",me=m==="left"||m==="right",V=m==="bottom"||m==="right",Y=f.wake>0&&!!Q,ve=Math.max(.2,f.linger),Ne=Y?ve:Math.max(.2,Math.sqrt(4.6/f.tight)),I=H?Math.max(.1,f.ringAspect):1,he=Math.hypot(Math.max(t.x,J-t.x)/I,Math.max(t.y,U-t.y))/U,q=H?{start:0,end:he+Ne}:{start:-.2,end:1+Ne+f.curve},v=z(me?t.y/U:t.x/J),$=(B,te)=>{let se=V?1-te:te;return me?[se*J,B*U]:[B*J,se*U]},Te=(B,te=0,se=0)=>{let ge=q.start+(q.end-q.start)*B,xe=[],ne=(oe,ee)=>xe.push(`${(oe-te).toFixed(1)}px ${(ee-se).toFixed(1)}px`);if(H){let oe=[[-.02,-.02],[1.02,-.02],[1.02,1.02],[-.02,1.02],[-.02,-.02]];for(let[ee,be]of oe)ne(ee*J,be*U);for(let ee=0;ee<=128;ee++){let be=ee/128*Math.PI*2;ne(t.x+Math.cos(be)*ge*U*I,t.y+Math.sin(be)*ge*U)}return`polygon(evenodd, ${xe.join(", ")})`}for(let oe=0;oe<=32;oe++){let ee=-.02+1.04*oe/32,be=z((ee-v)/.5,-1,1);ne(...$(ee,ge-f.curve*be*be))}return ne(...$(1.02,ge+3)),ne(...$(-.02,ge+3)),`polygon(${xe.join(", ")})`},ye=me?J:U,we=Math.max(0,f.soft)*.5*ye/Math.sqrt(f.tight),Oe=!H&&we>0?ho({zone:we,along:ye,lag:f.curve*ye,center:v,sideways:me,far:V}):null,Fe=Math.min(.18,we/ye),nt=((H?he/(1-Fe):1+f.curve+we/ye)-q.start)/(q.end-q.start);A.width=Math.round(J*O),A.height=Math.round(U*O),A.style.width=`${J}px`,A.style.height=`${U}px`,S.viewport(0,0,A.width,A.height),S.uniform2f(p.uRes,A.width,A.height),S.uniform1f(p.uTight,f.tight),S.uniform2f(p.uTravel,q.start,q.end),S.uniform1f(p.uHue,W.hue),S.uniform1f(p.uBrightness,_.getAttribute("data-theme")==="dark"?f.dim:f.brightness),S.uniform1f(p.uSwell,f.swell),S.uniform1f(p.uCurve,f.curve),S.uniform1f(p.uCenter,v),S.uniform1f(p.uFrom,to.indexOf(m)),S.uniform2f(p.uOrigin,t.x*O,t.y*O),S.uniform1f(p.uRingAspect,I),S.uniform1f(p.uEdge,f.edge*O),S.uniform1f(p.uTones,f.tones),S.uniform1f(p.uWake,f.wake*O),S.uniform1f(p.uLine,Math.max(.5,f.line)*O),S.uniform1f(p.uDots,f.dots),S.uniform1f(p.uDpr,O),S.uniform1f(p.uLinger,ve);let Me=H&&n?n.getBoundingClientRect():null,$t=()=>{let B=n?.isConnected?n.getBoundingClientRect():null;if(!n||!B||B.width<=0)return;let te=Math.min(B.width/2,B.height/2,parseFloat(getComputedStyle(n).borderTopLeftRadius)||0);S.uniform4f(p.uUnder,(B.left+B.width/2)*O,(B.top+B.height/2)*O,B.width/2*O,B.height/2*O),S.uniform1f(p.uUnderR,te*O)};S.uniform4f(p.uUnder,0,0,0,0),Me&&$t();let rt=Me?Math.max(Math.hypot(Me.left-t.x,Me.top-t.y),Math.hypot(Me.right-t.x,Me.top-t.y),Math.hypot(Me.left-t.x,Me.bottom-t.y),Math.hypot(Me.right-t.x,Me.bottom-t.y)):0,gt=[(rt+24)/(q.end*U),(rt+24)/(q.end*U)+.3/q.end].map(B=>z(B,0,.98)),Se=B=>1-ht(z((B-gt[0])/Math.max(.001,gt[1]-gt[0])));if(S.uniform1f(p.uStops,Q?1:0),Q)for(let B=0;B<4;B++)S.uniform3f(p[`uC${B}`],...nr(Q[B%Q.length]));let{a:re,b:He,c:bt,d:ke}=f.palette;S.uniform3f(p.uPalA,re[0],re[1],re[2]),S.uniform3f(p.uPalB,He[0],He[1],He[2]),S.uniform3f(p.uPalC,bt[0],bt[1],bt[2]),S.uniform3f(p.uPalD,ke[0],ke[1],ke[2]),S.clearColor(0,0,0,0),S.clear(S.COLOR_BUFFER_BIT),document.body.appendChild(A);let At=f.hold>=f.strike,$e="waiting",vt=performance.now(),ft=0,Je=0,Ie=0,ot=1,it=1,st={gather:N,haze:j,progress:0,strength:0},mt=null,ze=[],yt=new Set,pt=()=>{mt?.skipTransition(),ie?.end(),ie=null},Gt=B=>{pt(),B instanceof PointerEvent&&B.isPrimary&&B.button===0&&ar(B)},zt=()=>{mt=null;for(let B of ze)B.cancel();ze=[];for(let B of Gn)removeEventListener(B,Gt,!0);_.removeAttribute("data-sweep"),Qa(yt),e?.removeAttribute("data-sweep-kept"),$e==="run"&&pt()},Ct=()=>{Ie=performance.now(),ot=st.strength,it=st.gather,$e="run"},Z=()=>{$e="turn",ie?.still(),zn(yt),_.setAttribute("data-sweep",""),Me&&e?.setAttribute("data-sweep-kept","");let B=Promise.resolve(),te=!1,se=document.startViewTransition(async()=>{B=Promise.resolve().then(u),te=!await Promise.race([B.then(()=>!0,()=>!0),tn(ja).then(()=>!1)]),te||zn(yt)});mt=se,se.finished.catch(()=>{}).then(zt),se.ready.then(()=>{if(te){se.skipTransition(),B.catch(()=>{}).then(()=>{pt(),requestAnimationFrame(Ct)});return}let ge=(ee,be=0,Ce=0)=>{try{let Qe=_.animate({clipPath:[Te(0,be,Ce),Te(1,be,Ce)]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:ee});Qe.pause(),ze.push(Qe)}catch{}},xe=(ee,be=0,Ce=0)=>{if(H&&Fe&&CSS.supports("mask-composite","exclude")){let Qe=t.x-be,Mt=t.y-Ce,Lt=q.end*U*(1+Fe),_t=Lt*I,Ut=`linear-gradient(black, black), radial-gradient(ellipse closest-side, black ${100*(1-Fe)/(1+Fe)}%, transparent 100%)`;try{let St=_.animate({maskImage:[Ut,Ut],maskComposite:["exclude","exclude"],maskRepeat:["no-repeat","no-repeat"],maskSize:["100% 100%, 0px 0px",`100% 100%, ${2*_t}px ${2*Lt}px`],maskPosition:[`0px 0px, ${Qe}px ${Mt}px`,`0px 0px, ${Qe-_t}px ${Mt-Lt}px`]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:ee});return St.pause(),ze.push(St),!0}catch{return!1}}if(!Oe)return!1;try{let Qe=Pt=>{let Ut=(q.start+(q.end-q.start)*Pt)*ye-Oe.crest,St=V?ye-Ut-Oe.length:Ut;return me?`${(St-be).toFixed(1)}px ${-Ce}px`:`${-be}px ${(St-Ce).toFixed(1)}px`},Mt=me?`${Oe.length}px ${U}px`:`${J}px ${Oe.length}px`,Lt=`url("${Oe.url}")`,_t=_.animate({maskImage:[Lt,Lt],maskSize:[Mt,Mt],maskRepeat:["no-repeat","no-repeat"],maskPosition:[Qe(0),Qe(1)]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:ee});return _t.pause(),ze.push(_t),!0}catch{return!1}},ne=(ee,be=0,Ce=0)=>{xe(ee,be,Ce)||ge(ee,be,Ce)};ne("::view-transition-old(root)");let oe=ie?.canvas.getBoundingClientRect();if(oe&&ne("::view-transition-new(sweep-lean)",oe.left,oe.top),Me)try{let ee=_.animate({opacity:[1,1,0,0],offset:[0,gt[0],gt[1],1]},{duration:1e3,fill:"both",easing:"linear",pseudoElement:"::view-transition-old(sweep-keep)"});ee.pause(),ze.push(ee)}catch{}for(let ee of Gn)addEventListener(ee,Gt,{capture:!0,passive:!0});Ct()},()=>B.catch(()=>{}).then(()=>{pt(),Ct()}))},de=()=>{ie?.end(),ie=null,pe.end(),mt?.skipTransition(),A.remove(),kt=!1,P&&(P.inert=!1,M?.isConnected&&document.activeElement===document.body&&M.focus({preventScroll:!0})),l?.()};return Promise.all([h,tn(f.gather)]).then(ae).then(()=>{ft=performance.now(),Je=st.gather,$e="snap"},de),C.drive(()=>{if(!kt)return!1;let B=performance.now(),{gather:te,haze:se,progress:ge,strength:xe}=st,ne={along:0,ring:0};if($e==="waiting"||$e==="snap"){let oe=z((B-vt)/(f.gather+f.beat));if(te=N+Math.max(0,f.hold-N)*ht(oe)*oe,se=At?Math.max(j,Math.min(1,te)):j,xe=(At?1:.55)*ht(oe),ge=f.peek*ht(oe),$e==="snap"){let ee=Math.max(f.strike,Je),be=ee>0?f.snap*(1-Je/ee):0,Ce=be>0?z((B-ft)/be):1;te=Je+(ee-Je)*tr(Ce),se=j+(1-j)*ht(Ce),xe=Math.max(xe,ht(Ce)),Ce>=1&&Z()}}else if($e==="run"){let oe=B-Ie,ee=z(oe/f.run),be=Math.max(0,1-oe/f.release)**2;te=it*be,se=Math.min(1,it)*be;let Ce=f.rippleRun>0?z(oe/f.rippleRun):1;ne={along:qe.peek+(1-qe.peek)*(1-(1-Ce)**2.4),ring:f.ripple*(1-Ce)**1.2*ht(z(oe/f.ramp))},ge=f.peek+(1-f.peek)*(1-(1-ee)**2.4),xe=(Y?1-ht(z((ee-.7)/.3)):(1-ee)**1.2)*(ot+(1-ot)*ht(z(oe/f.ramp)));for(let Qe of ze)Qe.currentTime=z(ge)*1e3;if(mt&&ge>=nt&&pt(),ee>=1)return de(),!1}return st={gather:te,haze:se,progress:ge,strength:xe},ie?.lean(te,se),pe.to(te),ie?.ripple(ne.along,ne.ring),S.uniform1f(p.uTime,(B-W.born)/1e3),S.uniform1f(p.uProgress,ge),S.uniform1f(p.uAlpha,z(xe*f.alpha,0,1.5)),S.uniform1f(p.uUnderA,$e==="run"?Se(ge):1),S.uniform1f(p.uDusk,z(f.dusk)*z(te)),Me&&$t(),S.clear(S.COLOR_BUFFER_BIT),S.drawArrays(S.TRIANGLE_STRIP,0,4),!0}),!0}function aa(t,e=dt.from){let n=t.getBoundingClientRect(),o=e==="center"&&t.matches('[role="slider"]'),r={x:o?n.right-n.height/2:n.left+n.width/2,y:n.top+n.height/2},i=0;for(let f of document.querySelectorAll("[data-sweep-above]"))i=Math.max(i,f.getBoundingClientRect().bottom);let h=i<r.y?i:0,u=e==="top"?{x:r.x,y:h}:e==="bottom"?{x:r.x,y:innerHeight}:e==="left"?{x:0,y:r.y}:e==="right"?{x:innerWidth,y:r.y}:r,l=e==="center"&&i<r.y?(r.y-i)/qe.reach:1/0,d=o&&t.querySelector('[data-glass-slide="disc"]')||t;return{at:u,keep:t.closest("[data-sweep-keep]")??t,under:d,span:Math.min(innerWidth,innerHeight,l),above:h,from:e}}function or(t,e=dt.from){if(typeof window>"u")return()=>{};let n=0,o=0,r=!1,i=[()=>{if(!t?.isConnected)return;let{at:l,keep:d,span:f,above:m}=aa(t,e);Da(l,{span:f??Math.min(innerWidth,innerHeight),keep:d,above:m,skip:d&&(y=>y===d)})},()=>{dt.look==="wave"&&er()?null:Za()}],h=()=>{if(r)return;let l=!kt&&!qt&&ta()&&Wt()?i.shift():void 0;if(l){try{l()}catch{}i.length&&u()}},u=()=>{typeof requestIdleCallback=="function"?o=requestIdleCallback(h,{timeout:2e3}):n=window.setTimeout(h,120)};return u(),()=>{r=!0,window.clearTimeout(n),o&&typeof cancelIdleCallback=="function"&&cancelIdleCallback(o)}}function mo(t,e=dt.from){let n=!1,o=!1,r=null,i=()=>{},h=()=>{},u=typeof window<"u"&&dt.warm>0?window.setTimeout(()=>{h=or(t,e)},dt.warm):0,l=()=>{window.clearTimeout(u),h()},d=()=>{r&&qt===r&&(qt=null,r.lean.end()),r=null},f=()=>{if(r&&qt!==r)r=null;else{let L=z(Number(t.getAttribute("aria-valuenow"))/100||0);if(!r&&L>0&&dt.drag>0){let{at:W,keep:P,span:M,above:A}=aa(t,e),S=na(W,M,P,A);S?r=qt={lean:S,gather:0,haze:0}:n=!1}if(r&&(L<=0&&!n||!r.lean.canvas.isConnected)&&(d(),n=!1),r){let W=L**Math.max(.05,dt.dragCurve);return r.gather=dt.drag*W,r.haze=dt.dragHaze*W,r.lean.lean(r.gather,r.haze),!0}if(n)return!0}return o=!1},m=()=>{if(n=!0,l(),o||!ta()||kt)return;let L=Wt();L&&(o=!0,i=L.drive(f))},y=()=>{n=!1},R=["pointerdown","keydown"],C=["pointerup","pointercancel","keyup","blur"];for(let L of R)t.addEventListener(L,m);for(let L of C)t.addEventListener(L,y);return()=>{for(let L of R)t.removeEventListener(L,m);for(let L of C)t.removeEventListener(L,y);l(),i(),d()}}var to,dt,Ka,ja,Gn,no,ao,en,fn,oo,io,so,lo,Dn,ht,tr,nr,tn,kt,ta,na,qt,sr=Yt(()=>{"use strict";qn();Yn();za();Qn();Ya();to=["top","bottom","left","right","center"],dt={look:"wave",wave:{},letGo:240,from:"top",ringAspect:1,colors:null,edge:0,tones:1,soft:0,dusk:0,wake:600,line:30,dots:.5,linger:.5,drag:.2,dragCurve:3,dragHaze:1,warm:3e3,gather:1500,hold:1.35,strike:1.8,sink:0,beat:0,snap:700,ripple:1,rippleRun:900,release:1200,run:1700,ramp:140,peek:.08,tight:15,curve:.4,alpha:1.1,brightness:1.8,dim:1.8,swell:.3,palette:{a:[.3868,.4775,.9051],b:[.3987,.2431,.0931],c:[.5,.5,.5],d:[.4333,.0268,.7671]}},Ka=`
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
`,ja=200,Gn=["pointerdown","wheel","keydown"],no=`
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
uniform float uRingAspect;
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
    d = length((s * uRes - uOrigin) / vec2(uRingAspect, 1.0)) / uRes.y - pos;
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
}`;oo=393*852,io=9e6,so={anticipation:0,pull:0,inhale:0,gatherGlow:0,gatherDots:0};lo=t=>{let[e,n,o]=nr(t);return[e*255,n*255,o*255]},Dn=(t,e,n)=>[t[0]+(e[0]-t[0])*n,t[1]+(e[1]-t[1])*n,t[2]+(e[2]-t[2])*n];ht=t=>t*t*(3-2*t),tr=t=>1-(1-t)**3,nr=t=>{let e=t.replace("#",""),n=parseInt(e.length===3?e.replace(/./g,"$&$&"):e,16)||0;return[(n>>16)/255,(n>>8&255)/255,(n&255)/255]},tn=t=>new Promise(e=>setTimeout(e,t));kt=!1,ta=()=>typeof document<"u"&&!document.hidden&&typeof document.startViewTransition=="function"&&!matchMedia("(prefers-reduced-motion: reduce)").matches,na=(t,e,n,o)=>Ga(t,{span:e??Math.min(innerWidth,innerHeight),keep:n,above:o,skip:n&&(r=>r===n)});qt=null});var po={look:"band",gather:620,hold:1,strike:1,snap:440,release:220,run:2700,tight:28,curve:.12,alpha:1.1,brightness:1.15,dim:1.15,swell:.15,tones:.85,peek:.025,soft:1.2,dusk:.09},go={dark:{a:[.6845,.4668,.5485],b:[.3523,.3275,.4449],c:[.5,.5,.5],d:[.8777,.2144,.525]},light:{a:[.2145,.5587,.8347],b:[.258,.2285,.173],c:[.5,.5,.5],d:[.3511,.9302,.6401]}},lr=()=>Promise.resolve().then(()=>(sr(),ir)),Bo=()=>{lr().catch(()=>{})};function Do(t,e,n,o){let r=!1,i=()=>{r||(r=!0,o?.())};if(!e||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches){n(),i();return}lr().then(({sweepFrom:h,sweepPage:u})=>{try{let l=Math.max(1,1.45*innerWidth/innerHeight);u({...h(e,"center"),colors:null,tune:{...po,ringAspect:l,palette:go[t]},work:Promise.resolve(),change:n,done:i})||(n(),i())}catch{n(),i()}},()=>{n(),i()})}export{go as THEME_PALETTE,po as THEME_TURN,lr as loadThemeSweep,Do as turnGlassTheme,Bo as warmThemeSweep};
