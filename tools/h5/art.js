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
function draw(card,u=0,v=0){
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
  inner.querySelectorAll('.wash,.rim,.edge,.shade,.facet,.jewel,.glimmer').forEach(n=>n.remove())
  const scene=add(front,'div','wash')
  place(scene,'')
  for(const cl of ['rim','edge','shade'])add(front,'div',cl)
  for(const side of ['left','right','top','bottom'])add(inner,'span','facet '+side)
  const node=add(seal,'canvas','jewel');node.width=node.height=N
  const item={i,front,node,inner,base,dist:-1,u:0,v:0}
  cards.push(item)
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
}
function orbit(c,u,v){
 if(!c)return
 c.u=u;c.v=v
 styles(c.base,{sx:(32+u*43).toFixed(2)+'%',sy:(28+v*40).toFixed(2)+'%',line:(42+u*51-v*27).toFixed(1)+'deg',
  rx:(-v*6).toFixed(2)+'deg',ry:(u*9.2).toFixed(2)+'deg'})
 draw(c,u,v)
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
// 换景仅更新绘画层。两张图就绪后一起替换，原牌序、翻面与正在阅读的内容由日运脚本管理。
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
async function paint(mode){
 const [scene,forms]=await Promise.all(artwork[mode].map(loadImage))
 if(forms.naturalWidth!==1448||forms.naturalHeight!==1086)throw Error('请重新校准画心')
 rest(true)
 bank=mode==='bank'
 sky=scene;atlas=forms;sky.id='world'
 document.querySelector('.bg-img').replaceChildren(sky)
 root.dataset.art=mode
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
