
/* ---------- Laibercity multiplayer ----------
   Server: Cloudflare Worker + Durable Object (free plan), one city room,
   max 24 players. See multiplayer/worker.js in the Laibercity repo. */
var MP_URL='wss://laibercity-multiplayer.laiber-connect.workers.dev/';
var mp={ws:null,id:null,remotes:{},connected:false,joined:false,lastSend:0,lastCustomHash:'',lastShopHash:'',retry:0,buyTarget:null};
function mpName(){
 if(custom.name)return custom.name;
 if(account.username)return account.username;
 try{
  var n=localStorage.getItem('laibercity-name');
  if(!n){n='Khách '+Math.floor(1000+Math.random()*9000);localStorage.setItem('laibercity-name',n);}
  return n;
 }catch(e){return 'Khách';}
}
function mpShopState(){
 if(!shop)return null;
 return {plotIdx:shop.plotIdx,type:shop.type,name:shop.name,color:shop.color,
  umbrella:shop.umbrella,tables:shop.tables,led:shop.led,price:shop.price,
  stock:shop.stock,open:shop.open};
}
function mpSend(obj){
 if(mp.ws&&mp.ws.readyState===1){try{mp.ws.send(JSON.stringify(obj));}catch(e){}}
}
/* --- UI: online badge + chat + buy button --- */
var mpBadge=document.createElement('div');
mpBadge.style.cssText='position:fixed;left:12px;top:118px;z-index:40;background:rgba(20,16,28,.72);color:#ffe9c9;'+
 'font:700 13px "Segoe UI",Arial,sans-serif;padding:7px 12px;border-radius:999px;border:1px solid rgba(255,210,150,.35);display:none';
mpBadge.textContent='🌐 Đang kết nối…';
document.body.appendChild(mpBadge);
var mpChat=document.createElement('div');
mpChat.style.cssText='position:fixed;left:12px;bottom:150px;z-index:40;width:min(320px,72vw);display:none;flex-direction:column;gap:6px';
mpChat.innerHTML='<div id="mpMsgs" style="max-height:132px;overflow:hidden;display:flex;flex-direction:column;gap:4px"></div>'+
 '<div style="display:flex;gap:6px"><input id="mpInput" maxlength="120" placeholder="Chat với mọi người… (Enter)" '+
 'style="flex:1;min-width:0;padding:9px 12px;border-radius:999px;border:1px solid rgba(255,210,150,.4);'+
 'background:rgba(20,16,28,.78);color:#fff3d9;font:600 14px \'Segoe UI\',Arial,sans-serif;outline:none">'+
 '<button id="mpSendBtn" style="padding:9px 14px;border-radius:999px;border:0;background:#e86a2c;color:#fff;font:800 14px \'Segoe UI\',Arial,sans-serif;cursor:pointer">Gửi</button></div>';
document.body.appendChild(mpChat);
var mpBuyBtn=document.createElement('button');
mpBuyBtn.style.cssText='position:fixed;left:50%;bottom:210px;transform:translateX(-50%);z-index:41;display:none;'+
 'padding:12px 20px;border-radius:999px;border:0;background:#1d9e6e;color:#fff;font:800 15px "Segoe UI",Arial,sans-serif;'+
 'box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer';
document.body.appendChild(mpBuyBtn);
function mpChatLine(name,text,self){
 var box=el('mpMsgs');if(!box)return;
 var d=document.createElement('div');
 d.style.cssText='background:rgba(20,16,28,.66);color:#fff3d9;padding:6px 10px;border-radius:12px;'+
  'font:600 13px "Segoe UI",Arial,sans-serif;align-self:flex-start;max-width:100%;word-break:break-word';
 d.textContent=(self?'Bạn':name)+': '+text;
 box.appendChild(d);
 while(box.children.length>5)box.removeChild(box.firstChild);
 setTimeout(function(){if(d.parentNode)d.parentNode.removeChild(d);},9000);
}
function mpSubmitChat(){
 var inp=el('mpInput'),text=inp.value.trim();
 if(!text)return;
 inp.value='';
 mpSend({t:'chat',text:text});
}
el('mpSendBtn').addEventListener('click',mpSubmitChat);
el('mpInput').addEventListener('keydown',function(e){
 e.stopPropagation();
 if(e.code==='Enter'){mpSubmitChat();e.target.blur();}
 if(e.code==='Escape')e.target.blur();
});
el('mpInput').addEventListener('focus',function(){for(var k in keys)keys[k]=false;});
mpBuyBtn.addEventListener('click',function(){
 if(!mp.buyTarget)return;
 var r=mp.remotes[mp.buyTarget];
 if(!r||!r.shop)return;
 if(money<r.shop.price){toast('Chưa đủ tiền — cần '+fmtMoney(r.shop.price)+', đang có '+fmtMoney(money));return;}
 mpSend({t:'buy',targetId:mp.buyTarget});
});
/* --- remote avatars --- */
function mpNameSprite(name){
 var c=document.createElement('canvas');c.width=512;c.height=128;
 var g=c.getContext('2d');
 g.font='900 56px "Segoe UI",Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';
 var w=Math.min(500,g.measureText(name).width+56);
 g.fillStyle='rgba(20,16,28,.72)';
 g.beginPath();g.roundRect(256-w/2,18,w,92,46);g.fill();
 g.fillStyle='#ffe9c9';g.fillText(name,256,66);
 var tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
 sp.scale.set(2.6,0.65,1);sp.position.y=2.55;
 return sp;
}
function mpBuildRemote(p){
 var gltf=MODELS[p.custom&&p.custom.gender==='female'?'female':'male'];
 if(!gltf)return null;
 var ch=makeCharacter(gltf,2.45);
 ch.root.traverse(function(o){if(o.isMesh)o.geometry=o.geometry.clone();});
 var saved=custom;custom=Object.assign({},saved,p.custom||{});
 try{applyBuild(ch,custom.build);recolorPlayer(ch);buildAccessories(ch);}catch(e){}
 custom=saved;
 var group=new THREE.Group();
 group.add(ch.root);
 var plate=mpNameSprite(p.name||'Khách');
 group.add(plate);
 var bike=null;
 try{bike=buildScooter();bike.visible=false;group.add(bike);}catch(e){}
 group.position.set(p.x||0,0,p.z||0);
 scene.add(group);
 return {id:p.id,name:p.name,custom:p.custom,group:group,ch:ch,plate:plate,bike:bike,
  tx:p.x||0,tz:p.z||0,th:p.h||0,anim:p.anim||'idle',driving:!!p.driving,shop:null,shopRefs:null,bubbleUntil:0};
}
function mpSetRemoteShop(r,shopState){
 r.shop=shopState;
 if(r.shopRefs){disposeGroup(r.shopRefs.group);r.shopRefs=null;}
 if(!shopState)return;
 var plot=SHOP_PLOTS[shopState.plotIdx];if(!plot)return;
 r.shopRefs=buildStallMesh({type:shopState.type,name:shopState.name,color:shopState.color,
  umbrella:shopState.umbrella,tables:shopState.tables,led:shopState.led,price:shopState.price});
 r.shopRefs.group.position.set(plot.x,0,plot.z);
 r.shopRefs.group.rotation.y=plot.ry;
 scene.add(r.shopRefs.group);
}
function mpAddRemote(p){
 if(!p||p.id===mp.id||mp.remotes[p.id])return;
 var r=mpBuildRemote(p);
 if(!r)return;
 mp.remotes[p.id]=r;
 if(p.shop)mpSetRemoteShop(r,p.shop);
 mpUpdateBadge();
}
function mpRemoveRemote(id){
 var r=mp.remotes[id];if(!r)return;
 scene.remove(r.group);
 if(r.shopRefs)disposeGroup(r.shopRefs.group);
 delete mp.remotes[id];
 mpUpdateBadge();
}
function mpUpdateBadge(){
 var n=Object.keys(mp.remotes).length+(mp.joined?1:0);
 mpBadge.textContent=mp.connected?('🌐 Laibercity online · '+n+' người'):'🌐 Mất kết nối, đang nối lại…';
}
function mpConnect(){
 var ws;
 try{ws=new WebSocket(MP_URL);}catch(e){setTimeout(mpConnect,4000);return;}
 mp.ws=ws;
 ws.onopen=function(){
  mp.connected=true;mp.retry=0;
  var pp=driving?scooterState:playerPos;
  mpSend({t:'join',name:mpName(),custom:custom,x:pp.x,z:pp.z,h:pp.heading,shop:mpShopState()});
  mpUpdateBadge();
 };
 ws.onmessage=function(ev){
  var m;try{m=JSON.parse(ev.data);}catch(e){return;}
  if(m.t==='welcome'){
   mp.id=m.id;mp.joined=true;
   (m.players||[]).forEach(mpAddRemote);
   mpUpdateBadge();
   toast('Đã vào Laibercity online — thấy người chơi khác trong phố rồi!',3200);
  }else if(m.t==='join'){
   mpAddRemote(m.player);
   toast((m.player.name||'Ai đó')+' vừa vào thành phố',2200);
  }else if(m.t==='leave'){
   mpRemoveRemote(m.id);
  }else if(m.t==='state'){
   var r=mp.remotes[m.id];if(!r)return;
   r.tx=m.x;r.tz=m.z;r.th=m.h;r.anim=m.anim;r.driving=m.driving;
  }else if(m.t==='custom'){
   var r2=mp.remotes[m.id];if(!r2)return;
   var pos=r2.group.position.clone();
   mpRemoveRemote(m.id);
   mpAddRemote({id:m.id,name:m.name,custom:m.custom,x:pos.x,z:pos.z,h:r2.th,anim:r2.anim,driving:r2.driving,shop:r2.shop});
  }else if(m.t==='chat'){
   mpChatLine(m.name,m.text,m.id===mp.id);
   var r3=mp.remotes[m.id];
   if(r3){ /* bubble over head */
    if(r3.bubble)r3.group.remove(r3.bubble);
    r3.bubble=mpNameSprite(m.text.slice(0,26));
    r3.bubble.position.y=3.25;r3.bubble.scale.set(3.2,0.8,1);
    r3.group.add(r3.bubble);
    r3.bubbleUntil=performance.now()+4200;
   }
  }else if(m.t==='shop'){
   var r4=mp.remotes[m.id];if(r4)mpSetRemoteShop(r4,m.shop);
  }else if(m.t==='buyResult'){
   if(m.ok){
    money=Math.max(0,money-m.price);
    var item=SHOP_TYPES[m.type]?SHOP_TYPES[m.type].item:'món ngon';
    toast('Đã mua '+item+' ở '+m.shopName+' · -'+fmtMoney(m.price)+' · Ngon quá!',3400);
    coinSound();
   }else toast(m.reason||'Không mua được.',2600);
  }else if(m.t==='sold'){
   if(shop){
    money+=m.amount;shop.stock=m.stock;shop.revenue+=m.amount;shop.customers++;
    toast(m.buyerName+' vừa mua hàng ở quán của bạn · +'+fmtMoney(m.amount),3400);
    coinSound();
   }
  }
 };
 ws.onclose=function(){
  mp.connected=false;mp.joined=false;mp.id=null;
  Object.keys(mp.remotes).slice().forEach(mpRemoveRemote);
  mpUpdateBadge();
  mp.retry=Math.min(mp.retry+1,6);
  setTimeout(mpConnect,1500*mp.retry);
 };
 ws.onerror=function(){try{ws.close();}catch(e){}};
}
/* --- per-frame sync (own rAF so the main loop stays untouched) --- */
var mpLastFrame=performance.now();
function mpFrame(now){
 requestAnimationFrame(mpFrame);
 var dt=Math.min(0.05,(now-mpLastFrame)/1000);mpLastFrame=now;
 var showUI=started&&!finished;
 mpBadge.style.display=showUI?'block':'none';
 mpChat.style.display=showUI?'flex':'none';
 /* send own state at 10 Hz */
 if(mp.joined&&started&&now-mp.lastSend>100){
  mp.lastSend=now;
  var pp=driving?scooterState:playerPos;
  var anim=driving?'drive':(playerPos.speed>5.2?'sprint':(playerPos.speed>0.3?'walk':'idle'));
  mpSend({t:'state',x:+pp.x.toFixed(2),z:+pp.z.toFixed(2),h:+pp.heading.toFixed(3),anim:anim,driving:driving});
  var ch2=JSON.stringify(custom)+'|'+mpName();
  if(ch2!==mp.lastCustomHash){mp.lastCustomHash=ch2;mpSend({t:'custom',name:mpName(),custom:custom});}
  var sh=JSON.stringify(mpShopState());
  if(sh!==mp.lastShopHash){mp.lastShopHash=sh;mpSend({t:'shop',shop:mpShopState()});}
 }
 /* interpolate remotes + nearest remote shop buy prompt */
 var nearest=null,nearestD=5.2;
 for(var id in mp.remotes){
  var r=mp.remotes[id];
  var k=1-Math.exp(-dt*9);
  r.group.position.x+=(r.tx-r.group.position.x)*k;
  r.group.position.z+=(r.tz-r.group.position.z)*k;
  r.group.rotation.y=angLerp(r.group.rotation.y,r.th,k);
  if(r.bike)r.bike.visible=r.driving;
  r.ch.root.position.y=r.driving?0.62:0;
  playAnim(r.ch,r.anim);
  r.ch.mixer.timeScale=r.anim==='sprint'?1.4:(r.anim==='walk'?1.05:1);
  r.ch.mixer.update(dt);
  if(r.bubble&&now>r.bubbleUntil){r.group.remove(r.bubble);r.bubble=null;}
  if(r.shop&&r.shop.open&&r.shop.stock>0&&started&&!driving){
   var plot=SHOP_PLOTS[r.shop.plotIdx];
   var f=plotFront(plot,1.6);
   var d=Math.hypot(playerPos.x-f.x,playerPos.z-f.z);
   if(d<nearestD){nearestD=d;nearest=r;}
  }
 }
 if(nearest&&showUI){
  mp.buyTarget=nearest.id;
  var lbl='Mua '+SHOP_TYPES[nearest.shop.type].item+' · '+fmtMoney(nearest.shop.price)+' — '+nearest.shop.name;
  if(mpBuyBtn.textContent!==lbl)mpBuyBtn.textContent=lbl;
  mpBuyBtn.style.display='block';
 }else{
  mp.buyTarget=null;
  mpBuyBtn.style.display='none';
 }
}
setInterval(function(){if(mp.ws&&mp.ws.readyState===1)mp.ws.send('ping');},25000);
authInit().then(function(){mpConnect();},function(){mpConnect();});
requestAnimationFrame(mpFrame);

