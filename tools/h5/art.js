/* 新画只读原版产生的牌序、文字与手势进度。图册中的轮廓贴合牌面，天光在里面移动。 */
;(()=>{
'use strict'
const root=document.documentElement
const el=id=>document.getElementById(id), q=(r,s)=>r.querySelector(s), stage=el('cfStage'), tom=el('peekCard')
const small=matchMedia('(prefers-reduced-motion:reduce)')
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n)),slope=t=>clamp(t)**2*(3-2*clamp(t))
let bank=false,sky,atlas,rects,scales
function configure(){
rects=bank?[
 [34,51,342,305],[362,50,719,297],[721,34,1090,294],[1097,71,1432,290],
 [7,376,368,657],[394,373,694,659],[698,370,1091,646],[1095,385,1442,655],
 [24,730,354,1039],[385,710,700,1046],[754,711,1061,1041],[1083,790,1442,1008]
]:[
 [25,17,307,323],[339,4,671,342],[720,4,1079,338],[1098,17,1436,334],
 [4,361,351,712],[392,384,657,713],[673,377,1083,715],[1129,365,1398,716],
 [10,729,324,1067],[351,735,687,1072],[724,724,1030,1065],[1068,839,1441,1035]
]
scales=bank?[.84,1,.96,.92,.98,.86,1.04,.98,.9,.93,.85,.89]:[.83,.97,.95,.9,.97,.88,1.03,.94,.9,.92,.85,.9]
}
const add=(p,t,c)=>{const a=document.createElement(t);a.className=c;a.setAttribute('aria-hidden','true');p.append(a);return a}
const cv=(w,h=w)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const styles=(r,args)=>{for(const [n,v] of Object.entries(args))if(r.style.getPropertyValue('--'+n)!==String(v))r.style.setProperty('--'+n,v)}
let seed=231
function random(){seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}
const noise=cv(154),nc=noise.getContext('2d'),nd=nc.createImageData(154,154)
for(let j=0;j<nd.data.length;j+=4){const a=Math.round(255*random());nd.data.set([a,a,a,255],j)}
nc.putImageData(nd,0,0)
styles(root,{dust:'url("'+noise.toDataURL()+'")'})
const N=384,cache=[],cards=[]
function prepare(i){
 if(cache[i])return cache[i]
 const source=cv(N),cx=source.getContext('2d',{willReadFrequently:true})
 const [x,y,r,b]=rects[i],w=r-x,h=b-y,k=N*scales[i]/Math.max(w,h)
 cx.drawImage(atlas,x,y,w,h,(N-w*k)/2,(N-h*k)/2,w*k,h*k)
 const photo=cx.getImageData(0,0,N,N),m=photo.data
 const plain=cv(N),c=plain.getContext('2d'),flat=c.createImageData(N,N)
 const shine=cv(N),sc=shine.getContext('2d'),high=sc.createImageData(N,N)
 // 明暗起伏决定亮边的位置，白玉的阴面透出环境的青色。
 for(let p=0;p<m.length;p+=4){
  const a=m[p+3]/255*(bank?clamp((m[p]-10)/90):clamp((251-m[p])/230))
  const l=m[p+1]/255; m[p+3]=Math.round(a*255)
  if(!m[p+3])continue
  const g=clamp((m[p+4]-m[p-4]+m[p+4*N]-m[p-4*N])/430,-1,1)||0
  const d=bank?clamp(.02+Math.pow(l,3)*.94+Math.abs(g)*.4):clamp(Math.abs(g)*1.6)
  const grain=(random()-.5)*8
  if(bank){
    m[p]=m[p]*.93+grain
    m[p+1]=m[p+1]*.93+19+grain
    m[p+2]=m[p+2]*.88+41+grain
  }else{
    m[p]=8+g*90;m[p+1]=40+g*108;m[p+2]=65+g*127
  }
  for(let j=0;j<3;j++)flat.data[p+j]=bank?m[p+j]:[221,196,141][j]
  flat.data[p+3]=m[p+3]
  high.data[p]=255;high.data[p+1]=bank?251:210;high.data[p+2]=bank?232:138;high.data[p+3]=m[p+3]*d
 }
 cx.putImageData(photo,0,0);c.putImageData(flat,0,0);sc.putImageData(high,0,0)
 return cache[i]={source,plain,shine}
}
// 晚汀沿用无损图册，按每件玉雕的轮廓和落脚位置估计受光。
// 画上可见的凸面。用图册坐标标出头、角、肩、胯和前后肢，尺寸为半径，末项为相对起伏。
// 照片不能确定背面，也不能仅凭明暗区分一处沁色与一处低洼。
const volumes=[
 [[95,98,54,32,15],[149,88,29,28,7],[138,153,53,61,14],[193,214,65,58,23],[134,198,26,18,6]],
 [[430,119,51,31,14],[482,199,83,70,20],[569,191,106,54,19],[639,210,65,62,25],[484,231,38,34,10],[503,112,53,14,9],[461,264,53,15,7]],
 [[820,90,65,43,21],[817,174,61,56,20],[909,166,103,51,18],[977,160,55,56,23],[782,229,49,44,9],[1034,239,31,39,10]],
 [[1170,145,61,41,17],[1260,114,88,18,10],[1250,195,89,51,17],[1352,196,68,63,23],[1199,241,37,23,10]],
 [[98,446,48,28,18],[112,566,43,34,13],[224,528,59,28,13],[295,563,39,27,11],[139,588,32,27,10]],
 [[518,411,50,25,18],[571,447,22,45,13],[497,510,47,27,11],[461,552,27,40,14],[529,591,56,26,18],[597,574,37,34,21],[555,625,87,16,10]],
 [[787,429,41,32,15],[828,481,38,69,14],[815,527,32,31,12],[890,527,85,38,17],[954,526,40,40,19],[754,539,22,26,6],[1035,484,48,22,6]],
 [[1199,434,54,32,21],[1255,465,43,44,14],[1208,525,59,78,18],[1300,564,118,65,19],[1371,559,61,57,22],[1200,567,38,39,12],[1123,586,19,47,10],[1315,626,39,14,6]],
 [[168,777,39,34,15],[156,861,50,49,15],[196,923,60,60,18],[215,972,51,42,19],[133,909,20,57,11],[86,864,19,40,10]],
 [[468,770,37,39,15],[464,870,56,65,18],[535,882,60,43,16],[616,829,64,32,9],[643,881,37,63,8]],
 [[808,760,42,21,13],[844,828,34,70,16],[862,887,50,45,17],[921,954,50,44,21],[814,936,17,55,11],[1002,949,29,41,8]],
 [[1161,872,68,53,20],[1202,839,33,27,14],[1266,911,99,67,19],[1361,916,54,60,22],[1177,974,40,17,10],[1320,981,31,13,8]]
]
// 实际标定的接触区，单位亦为图册像素。远足比近足稍薄。腾空者不虚构落点。
const feet=[
 [[130,280,36,1],[219,280,47,.56],[160,287,20,.45]],[[396,274,15,.58],[470,281,55,1],[581,282,39,1],[660,280,45,.8]],
 [[753,282,25,1],[844,277,20,.6],[921,276,24,.55],[1038,282,26,1]],[[1167,276,27,.74],[1254,278,35,1],[1333,277,56,.87]],[],
 [[483,646,63,.84],[598,646,67,1]],[],[[1123,637,14,.83],[1194,639,48,1],[1318,638,42,.93],[1380,637,39,.83]],
 [[70,1022,28,.85],[166,1023,47,1],[230,1019,34,.7]],[[450,1014,26,.6],[500,1022,35,1]],
 [[799,1025,20,1],[882,1024,40,1],[932,1024,23,.8],[980,1014,22,.45]],[[1116,988,20,.48],[1175,995,37,1],[1238,988,26,.5],[1320,994,40,1],[1382,990,18,.7]]
]
let coast
const materials=[],sq=N*N,bodyWidth=[75,76,78,76,78,76,79,78,74,73,74,77]
function mount(item,seal,scene){
 const {i}=item
 const refl=add(seal,'canvas','reflection')
 refl.width=WW;refl.height=WH;item.reflection=refl
 if(coast){
  const photo=coast.cloneNode()
  photo.className='farwater';photo.alt=''
  scene.append(photo)
 }
 const geom=layout(i)
 styles(item.front,{coastline:([0,0,-2,0,4,0,3,0,0,1,0,-1][i])+'%',dim:(i===9?.60:i===4||i===6?.45:.08)})
 // 以画心内最低点定位，悬空的马和龙与水面留隙。短胖与细高者另校准。
 styles(item.front,{extent:bodyWidth[i]+'%',bottom:(-100*geom.plane/N).toFixed(3)+'%',waterline:([66,65,66,64,69,68,69,66,68,68,68,63][i])+'%'})
}
function layout(i){
 const [x,y,r,b]=rects[i],w=r-x,h=b-y,k=N*scales[i]/Math.max(w,h)
 const X=n=>(n-x-w/2)*k+N/2,Y=n=>(n-y-h/2)*k+N/2
 const contact=feet[i].map(([a,b,l,p])=>[X(a),Y(b),k*l,p])
 const plane=contact.length?Math.max(...contact.map(c=>c[1])):Y(i===4?644:632)+(i===4?39:32)
 return {x,y,w,h,k,X,Y,plane,contact}
}
// 可分离盒式滤波，只用于表面尺度估计。轮廓外不计入材质的局部均值。
function low(src,r){
 const out=new Float32Array(sq),buf=new Float32Array(sq)
 for(let y=0;y<sq;y+=N){
  let s=0
  for(let x=-r;x<N;x++){
   if(x+r<N)s+=src[y+x+r]
   if(x>r)s-=src[y+x-r-1]
   if(x>=0)buf[y+x]=s/(2*r+1)
  }
 }
 for(let x=0;x<N;x++){
  let s=0
  for(let y=-r;y<N;y++){
   if(y+r<N)s+=buf[(y+r)*N+x]
   if(y>r)s-=buf[(y-r-1)*N+x]
   if(y>=0)out[y*N+x]=s/(2*r+1)
  }
 }
 return out
}
function distanceField(mask){
 const d=new Float32Array(sq)
 for(let j=N+1;j<sq-N-1;j++)if(mask[j]>.48)
  d[j]=Math.min(d[j-1]+1,d[j-N]+1,d[j-N-1]+1.4142,d[j-N+1]+1.4142)
 for(let j=sq-N-2;j>N;j--)if(d[j])
  d[j]=Math.min(d[j],d[j+1]+1,d[j+N]+1,d[j+N-1]+1.4142,d[j+N+1]+1.4142)
 return d
}
function original(i,g){
 const raw=cv(N),ctx=raw.getContext('2d',{willReadFrequently:true})
 const {x,y,w,h,k}=g
 ctx.drawImage(atlas,x,y,w,h,(N-w*k)/2,(N-h*k)/2,w*k,h*k)
 const data=ctx.getImageData(0,0,N,N),buf=data.data,mask=new Float32Array(sq),L=new Float32Array(sq)
 // 黑底上混合的轮廓以邻域实色解预乘。保留颌下与蹄底原有的深色，不凭亮度全图透明化。
 for(let j=0;j<sq;j++){
  const p=j*4
  if(buf[p]<6||!buf[p+3])continue
  let a=1
  if(buf[p]<216){
   let hi=buf[p],lo=hi
   for(let r=-N;r<=N;r+=N)for(let k=p+4*r-4;k<=p+4*r+4;k+=4){
    hi=Math.max(hi,buf[k]||0);lo=Math.min(lo,buf[k]||0)
   }
   if(lo<65)a=clamp((buf[p]-4)/Math.max(55,hi-9))
  }
  mask[j]=a;L[j]=(buf[p+1]*.66+buf[p]*.30+buf[p+2]*.04)
 }
 for(let j=0;j<sq;j++){
  const p=4*j,a=mask[j]
  buf[p+3]=Math.round(a*255)
  if(!(a>0&&a<1))continue
  for(let c=0;c<3;c++)buf[p+c]=Math.min(252,buf[p+c]/Math.max(a,.22))
 }
 ctx.putImageData(data,0,0)
 return {raw,data,mask,L}
}
function material(i){
 if(materials[i])return materials[i]
 const g=layout(i),{raw,data,mask,L}=original(i,g),d=distanceField(mask),h=new Float32Array(sq)
 const soft=low(low(L,3),3),weight=low(low(mask,3),3),regions=volumes[i]
 for(let j=0;j<sq;j++){
  soft[j]/=Math.max(.001,weight[j])
  if(!mask[j])continue
  // 浑圆外缘与局部体块分开推算，避免一圈圈向内等距的台阶。
  h[j]=Math.sqrt(d[j]+1)*2.7
 }
 for(const [cx,cy,rx,ry,z] of regions){
  const x0=g.X(cx),y0=g.Y(cy),w=rx*g.k,h0=ry*g.k
  for(let y=Math.max(1,Math.floor(y0-h0*1.75));y<Math.min(N-1,y0+h0*1.75);y++){
   const t=((y-y0)/h0)**2
   for(let x=Math.max(1,Math.floor(x0-w*1.75));x<Math.min(N-1,x0+w*1.75);x++){
    const j=y*N+x;if(!mask[j])continue
    h[j]+=z*Math.exp(-1.65*(t+((x-x0)/w)**2))*Math.min(1,d[j]/21)
   }
  }
 }
 let field=low(low(h,4),3)
 const normal=new Float32Array(sq*4),indices=[],photo=data.data
 for(let j=N+1;j<sq-N-1;j++){
  if(!mask[j])continue
  indices.push(j)
  const p=j*4,s=soft[j],cut=clamp((L[j]-s)/28,-1,1),w=clamp(d[j]/8)
  // 宽尺度决定主反射，窄尺度让眼线、角节、鬃毛的抛光线分别接住它。
  const dx=(field[j-1]-field[j+1])*.49+w*(soft[j-1]-soft[j+1])*.039
  const dy=(field[j-N]-field[j+N])*.49+w*(soft[j-N]-soft[j+N])*.039
  const inv=1/Math.sqrt(1+dx*dx+dy*dy)
  normal[p]=dx*inv;normal[p+1]=dy*inv;normal[p+2]=inv
  normal[p+3]=cut*w
  // 分离纸和玉的表面。纹理取自原图，不额外叠噪点。
 }
 const buf=new ImageData(N,N)
 return materials[i]={g,photo,normal,field,indices:Uint32Array.from(indices),buf,
  drawn:cv(N)}
}
// 在估计的曲面上计算两个面光源。一片暖天光与一条偏冷的窗光，主亮面仍来自原画。
// 镜向反射随法线转动，保留光泽的暗端。不同高度的体块分别投影到观察面。
function illuminate(m,u,v){
 const {photo,normal:n,indices,buf,field}=m,b=buf.data
 const hx=-.22-.245*u,hy=-.38-.18*v,hz=Math.sqrt(1-hx*hx-hy*hy)
 const sx=.62-.18*u,sy=-.16-.16*v,sz=Math.sqrt(1-sx*sx-sy*sy)
 const strength=Math.min(1,Math.hypot(u,v))
 const az=1.18
 const base=m.g.plane
 const lightX=.72-.23*u,lightY=.36-.17*v
 for(let k=0;k<indices.length;k++){
  const j=indices[k],p=j*4,nx=n[p],ny=n[p+1],nz=n[p+2],cut=n[p+3]
  const key=Math.max(0,nx*hx+ny*hy+nz*hz),edge=Math.max(0,nx*sx+ny*sy+nz*sz)
  const a2=key*key,a4=a2*a2,a8=a4*a4,a16=a8*a8,a32=a16*a16
  const t2=edge*edge,t4=t2*t2,t8=t4*t4,t16=t8*t8
  const ridge=clamp((photo[p+2]-161)/85)*clamp(.22+cut*1.6)
  const white=(a16*.077+a32*a32*(.245+strength*.16)+t16*t16*.16)*(.64+.36*nz)
  const polish=white+ridge*(.15+.56*a8+.28*t8)
  const cool=(1-nz)*(.36+.54*Math.max(0,nx))+.18*Math.max(0,ny)
  const shadow=(.066*nx+.065*ny)*az
  const change=(-.094*nx*u-.084*ny*v)
  const delta=change-shadow
  const light=1+Math.min(delta,0)+Math.max(delta,0)*(.96-.62*clamp((photo[p+1]-176)/64))
  const micro=9.5*cut
  const r=(photo[p]*.99-5+micro)*light-9*cool
  const g=(photo[p+1]+1+micro)*light+6*cool
  const blue=(photo[p+2]+8+micro)*light+17*cool
  b[p]=r+(259-r)*polish;b[p+1]=g+(257-g)*polish;b[p+2]=blue+(254-blue)*polish
  // 临水的下缘受冷色漫反射，朝晚霞的一小段转折面偏金。凸起处与阴刻线各有不同。
  {
   const low=clamp(1.11-(base-(j/N|0))*.0065)
   const bounce=clamp(ny*1.5+.06)*(.32+.68*low)
   const lobe=clamp(1-3.4*((nx-lightX)**2+(ny-lightY)**2))
   const amber=lobe*lobe*(.35+low*.7)*(.65+cut*.48)
   const under=clamp(1-(base-(j/N|0))*.095)*Math.max(.12,ny)
   b[p]+=amber*42-bounce*10-under*28
   b[p+1]+=amber*24+bounce*3-under*21
   b[p+2]+=amber*4+bounce*13-under*19
  }
  b[p+3]=photo[p+3]
 }
 const ctx=m.drawn.getContext('2d')
 ctx.putImageData(buf,0,0)
 return m.drawn
}
function floorSpot(c,x,y,w,h,color){
 if(w<1||h<.1)return
 c.save();c.translate(x,y);c.scale(w,h)
 const a=c.createRadialGradient(0,0,0,0,0,1);a.addColorStop(0,color);a.addColorStop(1,'#0000')
 c.fillStyle=a;c.fillRect(-1,-1,2,2);c.restore()
}
function wave(ix,seed){let n=Math.imul(1640531513,ix+seed*301);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>13))>>>0)/4294967296}
function renderJade(card,u,v){
 const {i,node}=card, c=node.getContext('2d'),m=material(i)
 const solid=illuminate(m,u,v)
 const dx=u*.161,dy=v*.105,oblique=Math.abs(dx)+Math.abs(dy)>=.001
 c.clearRect(0,0,N,N)
 if(oblique)projectSurface(c,m,dx,dy)
 else c.drawImage(solid,0,0)
 reflect(card,m,oblique?m.projection.data:m.buf.data,u,v)
 return true
}
// 正交投影。为避免细刻线在慢拨时跳动，按相邻四个采样点重构色值。
// 底部轮廓锁在承面；角、胸、胯等沿视线的位移取自各自的高度。
function projectSurface(c,m,dx,dy){
 const {field:f,buf,indices}=m,b=buf.data,out=m.projection??=new ImageData(N,N),dst=out.data
 for(let k=0;k<indices.length;k++){
  const j=indices[k],p=j*4,h=f[j]*1.23
  let x=-dx*h,y=-dy*h
  const close=f[j+Math.round(x)+N*Math.round(y)]||0
  x=-dx*(h*.55+close*.45);y=-dy*(h*.55+close*.45)
  const ix=Math.floor(x),iy=Math.floor(y),t=4*(j+ix+N*iy)
  x-=ix;y-=iy
  const a=(1-x)*(1-y),e=x*(1-y),g=(1-x)*y,l=x*y
  const yy=t+N*4
  if(b[t+3]<192||b[yy+3]<192||b[t+7]<192||b[yy+7]<192){
   for(let n=0;n<3;n++)dst[p+n]=b[p+n]
  }else for(let n=0;n<3;n++)dst[p+n]=a*b[t+n]+e*b[t+n+4]+g*b[yy+n]+l*b[yy+n+4]
  dst[p+3]=b[p+3]
 }
 c.putImageData(out,0,0)
}

// 水面只占玉件下方。屏幕上 1 份水纹坐标始终对应 1 份玉件坐标，24 行在脚底以上。
// 靠近接触处几乎不扰动，向近处同样的斜率会打散更长一截倒影。
const WW=N*1.5,WH=218,zero=24,margin=N*.25,swells={}
function surface(){
 const T=WW*WH
 const dx=new Float32Array(T),dy=new Float32Array(T),amount=new Float32Array(T),shine=new Float32Array(T)
 for(let r=zero;r<WH;r++){
  const d=r-zero,f=d/(WH-zero),z=94*Math.log(1+d/94)
  const spread=(2+d*.36)*slope((d-6)/42)
  for(let x=-margin;x<N+margin;x++){
   const t=r*WW+x+margin
   const p=z*1.23+Math.sin(x*.042-z*.27)*.89+x*.021
   const q=z*.53-x*.044+Math.sin(x*.037+z*.126)
   const s=z*2.8+.4*Math.sin(x*.23-z)+x*.075
   const cross=.49*Math.sin(p)+.5*Math.cos(q)+.18*Math.sin(s)+.18*Math.cos(.064*x-.3*z)
   dy[t]=spread*cross
   dx[t]=spread*(.31*Math.cos(q)+.12*Math.sin(s)+.12*Math.sin(p))
   const breakup=clamp(.23+cross*.62+.22*Math.cos(s)+.29*Math.sin(p*1.8+.12*z),-.08,.86)
   amount[t]=(1-slope((f-.32)/.68))*(1-breakup*slope((d-9)/48))
   shine[t]=(.79*Math.cos(p)+.33*Math.sin(q)+.26*Math.cos(s)+.18*Math.sin(x*.15+Math.sin(z)))
  }
 }
 return {dx,dy,amount,shine}
}
// 与玉相接的水略微抬起。相邻的脚下共享一弧，边沿的光只挑出其中几笔。
function arc(c,x,y,w,h,start,end,alpha,tone){
 const g=c.createLinearGradient(x+w*Math.cos(start),y+h*Math.sin(start),x+w*Math.cos(end),y+h*Math.sin(end))
 c.beginPath();c.ellipse(x,y,w,h,0,start,end)
 c.lineWidth=.5+Math.min(.72,w/175)
 const hue=tone?'250,211,151,':'124,195,190,'
 for(const [f,v] of [[0,0],[.29,1],[.63,.81],[1,0]])g.addColorStop(f,'rgba('+hue+alpha*v+')')
 c.strokeStyle=g
 c.stroke()
}
function contactLight(c,geom){
 const {contact,plane}=geom
 c.save();c.translate(margin,zero)
 if(contact.length){
  const low=Math.min(...contact.map(([x,y,w])=>x-w)),high=Math.max(...contact.map(([x,y,w])=>x+w))
  const width=.5*(high-low),mid=(low+high)*.5
  floorSpot(c,mid,0,width+40,17,'#03201dd1')
  for(const [x,z,w,p] of contact){
   const y=z-plane
   floorSpot(c,x-3,y,w*1.48+12,10+w*.08,'rgba(0,14,16,'+.76*p+')')
   floorSpot(c,x,y+.6,w*1.29+4,6,'rgba(6,9,9,'+.92*p+')')
   floorSpot(c,x,y+.45,w*1.1,2.6,'rgba(13,8,4,'+.98*p+')')
   arc(c,x,y+.8,w*1.43+4,3.3,.04,.74,p*.58,true)
   arc(c,x,y,w*1.49+2,4.5,2.11,3.08,p*.46,false)
   arc(c,x-3,y+1,w*1.81,7.2,.48,1.83,p*.18,true)
  }
  for(let j=0;j<4;j++){
   const w=width+6+j*15+j*j*1.6,h=8+j*3.4+j*j*1.3,bright= .32*(1-j*.14)
   arc(c,mid,0,w,h,.09+j*.12,.7+j*.2,bright,true)
   arc(c,mid,0,w+7,h+2,2-j*.075,3.24-j*.11,bright*.61,false)
  }
 }
 c.restore()
}
function reflect(card,m,b,u,v){
 const flying=!m.g.contact.length
 const {dx,dy,amount,shine}=swells.ripple??=surface()
 const ctx=card.reflection.getContext('2d')
 const rest=!u&&!v
 if(rest&&card.idle){
  ctx.clearRect(0,0,WW,WH);ctx.drawImage(card.idle,0,0)
  return
 }
 const img=card.sheen??=new ImageData(WW,WH),o=img.data
 const sun=336,shineX=sun-u*49-v*11
 const height=m.g.plane,angle=.083*u
 const speed=1.28+(flying?.12:0)+v*.088
 const k=.4,drop=64
 if(!card.contact){
  card.contact=cv(WW,WH)
  contactLight(card.contact.getContext('2d'),m.g)
 }
 for(let y=zero;y<WH;y++){
  const d=y-zero
  const a=k*Math.exp(-d/drop)
  const depth=height-d*speed,shift=angle*d,spread=flying?.36+1.14*slope((d-38)/61):1
  const fade=(1-slope((d-54)/125))*slope(d/8)
  for(let x=-margin,t=y*WW;x<N+margin;x++,t++){
   const i=4*t
   const X=Math.floor(x+shift+dx[t]*spread+.5),Y=Math.floor(depth-dy[t]*spread+.5)
   const src=(X+Y*N)*4
   // 蹄与爪都离水。最靠近水面的几笔还看得清，远至腹部的倒影先散掉。
   const relief=flying?slope((Y-height+97)/48):0
   const alpha=X>=0&&X<N&&Y>=0&&Y<N?a*(amount[t]*(1+.21*relief)+.39*relief)*b[src+3]:0
   const turn=(x-shineX)/76,q=clamp(shine[t]-.68+v*.13)
   const light=251*fade*q*q/(1+turn*turn)
   if(alpha+light<.85){o[i+3]=0;continue}
   const mix=light/(alpha+light)
   o[i]=alpha>0?(b[src]*.85+1)*(1-mix)+255*mix:255
   o[i+1]=alpha>0?(b[src+1]*.90+9)*(1-mix)+212*mix:212
   o[i+2]=alpha>0?(b[src+2]*.95+17)*(1-mix)+145*mix:145
   o[i+3]=alpha+light
  }
 }
 ctx.putImageData(img,0,0)
 ctx.drawImage(card.contact,0,0)
 // 拾取一条朝向晚霞的窄亮带。光落在浪尖，水纹位置不随手指左右漂移。
 {
  for(let j=0;j<108;j++){
   const x=wave(j,86)*202+228,d=wave(j,72)**1.47*135
   const p=(x-shineX-27)/51,l=(d-22-v*32)/82
   const power=(.26+.64*wave(j,13))*(1-slope((d-45)/93))/(1+p*p+l*l)
   if(power<.05)continue
   ctx.fillStyle='rgba(255,219,153,'+power+')'
   ctx.fillRect(x+margin,zero+d,1+wave(j,6)**2*12,.44+wave(j,18)*.96)
  }
 }
 if(rest){
  const cached=card.idle=cv(WW,WH)
  cached.getContext('2d').drawImage(card.reflection,0,0)
 }
}

// 卡面远岸，水平线下的余晖在水中分成短笔。
function makeCoast(){
 const w=768,h=1120,bank=630,cell=cv(w,h),c=cell.getContext('2d')
 let j=41
 const rand=()=>wave(++j,22)
 const flow=(x,y)=>.5*Math.sin(x*.011+y)+.29*Math.sin(x*.041-3.81*y)+.21*Math.sin(x*.097+y*4)
 const g=c.createLinearGradient(0,0,0,h)
 for(const [x,t] of [[0,'#0d3034'],[.25,'#173c40'],[.41,'#26454a'],[.50,'#505753'],[.53,'#756458'],[.55,'#96785e'],[.565,'#415554'],[.57,'#213737'],[.582,'#766752'],[.61,'#3b4f4b'],[.67,'#1d383a'],[.81,'#072027'],[1,'#031518']]){g.addColorStop(x,t)}
 c.fillStyle=g;c.fillRect(0,0,w,h)
 floorSpot(c,606,613,403,128,'#ffc474bd')
 for(let t=0;t<1200;t++){
  const y=Math.pow(rand(),.36)*bank,a=rand()**1.7,b=rand()*1.4-.18
  c.globalAlpha=rand()*.032
  floorSpot(c,b*w,y,rand()*180+25,a*8+1,a>.4?'#ffdc9f':'#061c21')
 }
 c.globalAlpha=1
 function dune(start,end,y,f,a,color){
  c.fillStyle=color
  for(let x=start;x<end;x++){
   const relief=clamp(f>0?1-(x-start)/(end-start):(x-start)/(end-start))
   const n=y+Math.round(flow(x*.6,a)*3)
   const high=relief**.7*(1.2+.7*flow(x,a))*Math.abs(f)
   const d=high*(.88+.29*rand())+Math.pow(rand(),8)*relief*8
   c.fillRect(x,n-d,1.16,d+2+rand())
   if(rand()<.013&&relief>.48){
    c.save();c.translate(x,n-d*.7)
    const r=3+6*rand()
    c.fillRect(0,-r,1,r+1)
    for(let v=0;v<32;v++)c.fillRect((rand()-rand())*r*.48,-r+rand()*6,1.9,3)
    c.restore()
   }
  }
 }
 dune(0,670,613,36,1,'#20363a5c');dune(275,w,606,-27,6,'#31373563')
 dune(0,537,620,21,4,'#2334398c');dune(431,w,623,-21,5,'#222d2ad9')
 dune(0,367,638,18,7,'#1a2b2cb8');dune(602,w,643,-16,9,'#122c2ea8')
 floorSpot(c,566,609,247,25,'#ffe5ac63')
 for(let k=0;k<11500;k++){
  const x=rand()*w-28,y=rand(),dy=y*y*(h-bank),b=rand(),near=1+dy*.008
  const gold=Math.exp(-(((x-580)/(70+dy*.43))**2))
  c.globalAlpha=Math.min(1,(.039+rand()*.24)*(1-y*.8)*(1+gold*1.42))
  c.fillStyle=b<.55?'#011417':b<.89?'#8a9b86':gold>.32?'#ffe4a3':'#ebbd84'
  c.fillRect(x+flow(dy,4)*17,bank+dy,near*(1+rand()**3*23),.25+near*rand()*.54)
 }
 c.globalAlpha=1
 for(let j=0;j<370;j++){
  const d=rand()**1.7*236,m=rand()-.5
  const t=589+flow(d*.5,1.6)*49+m*(138+d*.75)
  const b=rand()**2
  c.globalAlpha=(.16+.55*b)*(.35+.65*Math.cos(m*3))*(1-d/311)
  c.fillStyle=b<.36?'#431f15':b<.69?'#db995b':'#ffdb95'
  c.fillRect(t,bank+2+d,(rand()**2*13+1)*(1+d*.005),.6+1.25*rand())
 }
 c.globalAlpha=1
 return cell.toDataURL('image/png')
}

// 取一片与静水一样随转角偏移的柔光。只叠相对正视的增减值，烟波在零度时保留原样。
const pane=cv(82,116),pen=pane.getContext('2d'),glow=pen.createImageData(pane.width,pane.height)
const spot=(x,y)=>Math.max(0,1-Math.sqrt((x/.75)**2+(y/.54)**2)/.9)
const baseLight=Float32Array.from({length:pane.width*pane.height},(_,j)=>spot((j%pane.width+.5)/pane.width-.32,((j/pane.width|0)+.5)/pane.height-.28))
pane.className='light-pane'
pane.setAttribute('aria-hidden','true')
function receive(card,u,v){
 const ground=q(card.front,'.wash')
 if(!u&&!v){
  if(ground===pane.parentNode)pane.remove()
  ground.style.removeProperty('--anglePower')
  return
 }
 if(pane.parentNode!==ground)ground.append(pane)
 const a=glow.data,w=pane.width,h=pane.height
 for(let y=0,j=0;y<h;y++){
  const t=(y+.5)/h-.28-.4*v
  for(let x=0;x<w;x++,j++){
   const d=spot((x+.5)/w-.32-.43*u,t)-baseLight[j],p=j*4
   if(d>0){a[p]=133;a[p+1]=170;a[p+2]=161;a[p+3]=d*76}
   else{a[p]=1;a[p+1]=12;a[p+2]=17;a[p+3]=-d*137}
  }
 }
 pen.putImageData(glow,0,0)
 ground.style.setProperty('--anglePower',Math.min(1,Math.hypot(u,v)).toFixed(3))
}

function draw(card,u=0,v=0){
 if(bank)return renderJade(card,u,v)
 const {node,i}=card
 const {source,shine}=prepare(i),c=node.getContext('2d')
 c.globalCompositeOperation='source-over';c.clearRect(0,0,N,N)
 c.drawImage(source,0,0);c.globalCompositeOperation='source-atop'
 if(!bank){
  const sw=sky.naturalWidth,sh=sky.naturalHeight
  // 天色自远处进入生肖，剪影和刻线不会离开牌。
  const x=clamp([.6,.54,.73,.53,.49,.6,.63,.55,.58,.59,.6,.44][i]+u*.078,.35,.73)
  const y=[.39,.374,.36,.395,.37,.44,.424,.345,.377,.40,.352,.46][i]+v*.063
  c.drawImage(sky,(x-.26)*sw,(y-.33)*sh,.52*sw,.66*sh,0,0,N,N)
  const tint=c.createLinearGradient(10,0,N,N)
  tint.addColorStop(0,'#0920418f');tint.addColorStop(.53,'#00466b29');tint.addColorStop(1,'#05233ab5')
  c.fillStyle=tint;c.fillRect(0,0,N,N)
 }
 const a=N*(.35+.42*u),b=N*(.33+.39*v)
 const light=c.createRadialGradient(a,b,0,a,b,N*.49)
 light.addColorStop(0,bank?'#fffae961':'#ffefbd58')
 light.addColorStop(.52,bank?'#fffcea22':'#b3fbff18')
 light.addColorStop(1,'#fff0')
 c.fillStyle=light;c.fillRect(0,0,N,N)
 c.drawImage(shine,0,0)
 // 明亮细线只在反射方向与刻纹相合时显现，留出安静的大色块。
 const u0=N*(.55+u*.44+v*.15)
 const sheen=c.createLinearGradient(u0-70,0,u0+50,N*.084)
 const strength=Math.min(1,Math.hypot(u,v))
 sheen.addColorStop(0,'#fff0')
 sheen.addColorStop(.43,'rgba(252,222,178,'+(.06+.13*strength)+')')
 sheen.addColorStop(.53,'rgba(255,249,228,'+(.09+.25*strength)+')')
 sheen.addColorStop(.79,'rgba(173,224,255,'+(.02+.07*strength)+')')
 sheen.addColorStop(1,'#fff0')
 c.fillStyle=sheen;c.fillRect(0,0,N,N)
 c.globalCompositeOperation='source-over'
}
function miniature(box,i,dark=false){
 if(!box||!Number.isInteger(i)||!rects[i]||box.dataset.badge===root.dataset.art+i&&q(box,'canvas'))return
 q(box,'canvas')?.remove()
 const c=cv(96);c.setAttribute('aria-hidden','true')
 const icon=prepare(i)
 c.getContext('2d').drawImage(dark||bank?icon.plain:icon.source,0,0,96,96)
 box.append(c);box.dataset.badge=root.dataset.art+i
}
function shimmer(layer,i){
 if(bank||![0,3,7,8,10].includes(i))return
 const star=add(layer,'span','glimmer')
 const [x,y]=({0:[76,22],3:[84,18],7:[77,23],8:[79,21],10:[78,19]})[i]
 star.style.left=x+'%';star.style.top=y+'%'
}
function place(p,cls){let r=add(p,'img',cls);r.src=sky.src;r.alt='';return r}
function second(face){const img=q(face,'.horizon');if(img)img.src=sky.src;else place(face,'horizon')}
let live=-1,lock=-1,ready=false
const turns=new MutationObserver(()=>{if(target?.inner.classList.contains('cf-flipped'))rest(true)})
function init(){
 if(!ready)return
 rest(true);turns.disconnect();cards.length=0
 Array.from(stage.children).forEach((base,i)=>{
  const inner=q(base,'.cf-inner'),front=q(inner,'.cf-front'),seal=q(front,'.seal')
  inner.querySelectorAll('.wash,.rim,.edge,.shade,.facet,.jewel,.glimmer,.reflection').forEach(n=>n.remove())
  const scene=add(front,'div','wash')
  if(!bank)place(scene,'')
  for(const cl of ['rim','edge','shade'])add(front,'div',cl)
  for(const side of ['left','right','top','bottom'])add(inner,'span','facet '+side)
  const node=add(seal,'canvas','jewel');node.width=node.height=N
  const item={i,front,node,inner,base,dist:-1,u:0,v:0}
  cards.push(item)
  if(bank)mount(item,seal,scene)
  shimmer(front,i)
  draw(item)
  seal.classList.add('ready')
  const back=q(inner,'.cf-back')
  miniature(q(back,'.zo-emoji'),i);second(back)
  turns.observe(inner,{attributes:true,attributeFilter:['class']})
 })
 second(tom)
 live=-1; sync();project()
 root.dataset.painted='yes'
 frame()
}
function orbit(c,u,v){
 if(!c)return
 c.u=u;c.v=v
 styles(c.base,{sx:(32+u*43).toFixed(2)+'%',sy:(28+v*40).toFixed(2)+'%',line:(42+u*51-v*27).toFixed(1)+'deg',
  rx:(-v*6).toFixed(2)+'deg',ry:(u*9.2).toFixed(2)+'deg'})
 draw(c,u,v)
 if(bank)receive(c,u,v)
}
let a=0,tx=0,ty=0,target=null
function update(){
 a=0;if(!target)return
 const c=target,x=c.u+(tx-c.u)*.27,y=c.v+(ty-c.v)*.27
 if(Math.max(Math.abs(tx-x),Math.abs(ty-y))>.009){
  orbit(c,x,y);a=requestAnimationFrame(update)
 }else{
  orbit(c,tx,ty)
  if(!tx&&!ty){c.base.classList.remove('tilting');target=null}
 }
}
function rest(instant=false){
 if(!target)return
 tx=ty=0
 if(instant||target.inner.classList.contains('cf-flipped')){
  cancelAnimationFrame(a);a=0
  target.base.classList.remove('tilting');orbit(target,0,0);target=null
 }else if(!a)a=requestAnimationFrame(update)
}
function respond(e){
 if(small.matches||live<0||p>.001)return
 let c=cards[live]
 if(!c||c.inner.classList.contains('cf-flipped'))return
 const box=c.base.getBoundingClientRect(),dx=(e.clientX-box.x)/box.width-.5,dy=(e.clientY-box.y)/box.height-.5
 if(Math.abs(dx)>.52||Math.abs(dy)>.52){rest();return}
 if(e.type==='pointerdown')lock=live
 if(lock!==-1&&lock!==live)return
 tx=clamp(dx*2,-1,1);ty=clamp(dy*2,-1,1)
 if(e.pointerType==='touch'&&e.type==='pointerdown'&&Math.hypot(tx,ty)<.2){tx=.21;ty=.31}
 target=c;c.base.classList.add('tilting')
 if(Math.abs(tx)<.016)tx=0; if(Math.abs(ty)<.016)ty=0
 if(!a)a=requestAnimationFrame(update)
}
function release(){lock=-1;rest()}
let p=0
function sync(){
 if(!ready||!cards.length)return
 let top=0,z=0
 for(const c of cards){
  let d=clamp((100-(+c.base.style.zIndex))/10)
  if(+c.base.style.zIndex>z){top=c.i;z=+c.base.style.zIndex}
  if(d===c.dist)continue
  c.dist=d
  styles(c.base,{distance:d,focus:1-slope(d)})
 }
 if(live!==top){
  rest(true)
  live=top
 }
}
function project(){
 const ty=Number((tom.style.transform.match(/translateY\(([-0-9.]+)px/)||[])[1]??480)
 p=clamp(1-ty/480)
 for(const c of cards)c.base.classList.toggle('rising',p>.001&&c.i===live)
 if(p>.001){
  rest(true)
  stage.classList.add('peeking')
  styles(stage,{rise:(-28*p)+'px',depth:1-.13*p,solid:1-slope((p-.77)/.19),today:1-slope((p-.12)/.15),glow:slope((p-.14)/.33)})
  styles(tom,{tomY:((1-p)*(tom.offsetHeight+52)).toFixed(1)+"px",tomorrow:slope((p-.48)/.36),label:slope((p-.19)/.16)})
  miniature(el('peekEmoji'),live)
 }else{
  stage.classList.remove('peeking');styles(tom,{tomorrow:0})
 }
}

function picker(){
 if(!ready)return
 el('zodiacGrid').querySelectorAll('.cell').forEach(c=>miniature(q(c,'.cell-emoji'),Number(c.dataset.b),true))
}
// 换景仅更新绘画层。牌背和明日预览仍用原来的淡纹，外景按当前布局加载。
const key='huangli.art',button=el('artSwitch'),note=el('artNote')
const artwork={
 sea:['assets/sea.webp','assets/forms.webp'],
 bank:['assets/bank.webp','assets/jade.webp']
}
const images=new Map()
function loadImage(src){
 if(images.has(src))return images.get(src)
 const image=new Image()
 image.alt=''
 image.src=src
 const loaded=image.decode().then(()=>image).catch(e=>{images.delete(src);throw e})
 images.set(src,loaded)
 return loaded
}
function label(){
 const name=bank?'晚汀':'浮天',action=ready?'切换至'+(bank?'浮天':'晚汀'):'重新载入'
 button.querySelector('span').textContent=name
 button.title=action
 button.setAttribute('aria-label',name+'，'+action)
}
let noticeTimer
function notify(message){
 clearTimeout(noticeTimer)
 note.textContent=message
 noticeTimer=setTimeout(()=>{note.textContent=''},3500)
}
const mountain=matchMedia('(min-width:900px) and (min-height:520px)')
const lakeMount=document.querySelector('.bg-img')
const lakeURL=wide=>wide?'assets/panorama.webp':'assets/portrait.webp'
// 画中横向水岸在竖幅高度的 21%。以主牌的排版位置取景，不追随翻转和拖动。
function frame(){
 if(!bank||mountain.matches)return
 const face=stage.querySelector('.cf-card')
 if(!face)return
 const top=stage.getBoundingClientRect().top+scrollY+face.offsetTop
 const last=document.querySelector('.date-sub').getBoundingClientRect().bottom+scrollY
 const edge=top+clamp(.035*Math.max(innerWidth*4/3,innerHeight*.7)+3-(top-last),-12,18)
 styles(lakeMount,{shoreY:edge.toFixed(2)+'px'})
}

function showScene(image,wide){
 image.id='world'
 lakeMount.replaceChildren(image)
 lakeMount.classList.toggle('tall',bank&&!wide)
 if(bank&&!wide){
  const water=image.cloneNode()
  water.id='water'
  lakeMount.append(water)
 }
 frame()
}
const layoutWatcher=new ResizeObserver(frame)
for(const box of [el('app'),stage,document.querySelector('.head')])layoutWatcher.observe(box)
window.addEventListener('resize',frame)
mountain.addEventListener('change',async()=>{
 if(!ready||!bank)return
 const wide=mountain.matches
 try{
  const image=await loadImage(lakeURL(wide))
  if(bank&&wide===mountain.matches)showScene(image,wide)
 }catch{
  if(bank&&wide===mountain.matches)notify('外景未能载入，暂时保留原画幅')
 }
})
async function paint(mode){
 const lake=mode==='bank'
 let wide=mountain.matches
 const items=artwork[mode].map(loadImage)
 if(lake){
  items.push(loadImage(lakeURL(wide)))
  if(!coast)items.push(loadImage(makeCoast()))
 }
 let [scene,forms,view,waterline]=await Promise.all(items)
 if(waterline)coast=waterline
 while(lake&&wide!==mountain.matches){
  wide=mountain.matches
  view=await loadImage(lakeURL(wide))
 }
 if(forms.naturalWidth!==1448||forms.naturalHeight!==1086)throw Error('请重新校准画心')
 rest(true)
 bank=mode==='bank'
 sky=scene;atlas=forms
 root.dataset.art=mode
 showScene(view||sky,wide)
 configure()
 cache.length=0
 ready=true
 init()
 picker()
}
async function select(mode,remember){
 button.disabled=true
 button.setAttribute('aria-busy','true')
 try{
  await paint(mode)
  if(remember){try{localStorage.setItem(key,mode)}catch{}}
  note.textContent=''
 }catch(e){
  if(!ready&&mode==='bank'){
   try{await paint('sea')}catch{}
  }
  notify(ready?'画面未能载入，请稍后再试':'暂时无法载入画面，点此重试')
 }finally{
  label()
  button.disabled=false
  button.removeAttribute('aria-busy')
  delete root.dataset.pending
 }
}
let initial='sea'
try{if(localStorage.getItem(key)==='bank')initial='bank'}catch{}
root.dataset.pending=''
root.dataset.art=initial
bank=initial==='bank'
label()
button.addEventListener('click',()=>select(ready?(bank?'sea':'bank'):initial,true))
window.addEventListener('DOMContentLoaded',()=>{
 select(initial,false)
 new MutationObserver(init).observe(stage,{childList:true})
 new MutationObserver(sync).observe(stage,{subtree:true,attributes:true,attributeFilter:['style']})
 new MutationObserver(project).observe(tom,{attributes:true,attributeFilter:['style']})
 new MutationObserver(picker).observe(el('zodiacGrid'),{childList:true})
 stage.addEventListener('pointerdown',e=>{
  // 鼠标拖出卡区后仍将松手交给原版结算；保留原先的点击目标。
  if(e.isTrusted&&e.target.closest('.cf-card')&&e.pointerType==='mouse')e.target.setPointerCapture(e.pointerId)
 })
 for(let type of ['pointerdown','pointermove'])stage.addEventListener(type,respond,{passive:true})
 for(let type of ['pointerleave','pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,release,{passive:true})
 window.addEventListener('blur',release)
})
})()
