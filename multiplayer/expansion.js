/* ---------- Laibercity expansion: interiors, NPC interaction, history,
   story chapters and light hand-written physics ----------
   Embedded into index.html inside boot(); this file is the readable source.
   Physics is custom (AABB collision + velocity/friction/gravity) because it
   is far lighter than a physics library on phones and reuses the existing
   collider list, so nothing can tunnel through walls. */
var lc={inside:null,returnPos:null,sitting:null,affinity:{},history:[],ach:{},
 flags:{},story:{chapter:0,step:0,done:false},buffUntil:0,jumpY:0,jumpV:0,
 crates:[],ball:null,rooms:[],doors:[],pollT:0,lastCustomers:0,lastDeliveries:0,
 lastMoney:0,hadShop:false,lastUser:null,bumpCd:0,ownDoor:null,remoteDoor:null,
 remoteShopId:null,fanBlades:[],steamT:0,loggedInOnce:false};
function lcNow(){return Date.now();}
function lcSaveLocal(){try{localStorage.setItem('laibercity-expansion',JSON.stringify(
 {affinity:lc.affinity,history:lc.history.slice(-120),ach:lc.ach,flags:lc.flags,story:lc.story}));}catch(e){}}
function lcLoadLocal(){try{var d=JSON.parse(localStorage.getItem('laibercity-expansion')||'null');
 if(d){lc.affinity=d.affinity||{};lc.history=d.history||[];lc.ach=d.ach||{};
  lc.flags=d.flags||{};if(d.story)lc.story=d.story;}}catch(e){}}
lcLoadLocal();
function lcLog(kind,text){
 var last=lc.history[lc.history.length-1];
 if(last&&last.text===text&&lcNow()-last.t<4000)return;
 lc.history.push({t:lcNow(),kind:String(kind||'game').slice(0,24),text:String(text).slice(0,160)});
 if(lc.history.length>120)lc.history=lc.history.slice(-120);
 lcSaveLocal();
}
function lcAch(id,text){
 if(lc.ach[id])return;lc.ach[id]=lcNow();
 banner('THÀNH TỰU MỚI',text,3000);successSound();
 lcLog('achievement','Thành tựu: '+text);lcSaveLocal();
}
function lcAffinityTotal(){var s=0;for(var k in lc.affinity)s+=Math.max(0,lc.affinity[k]||0);return s;}
function lcAddAffinity(name,n){
 lc.affinity[name]=clamp((lc.affinity[name]||0)+n,-5,30);lcSaveLocal();
 if(lc.affinity[name]>=5)lcAch('friend5','Thân thiết với '+name+' (thiện cảm 5)');
 return lc.affinity[name];
}

/* ---------- UI: story + history buttons/panels ---------- */
var lcStyle=document.createElement('style');
lcStyle.textContent=
'#storyBtn{top:calc(300px + env(safe-area-inset-top,0px))}'+
'#histBtn{top:calc(342px + env(safe-area-inset-top,0px))}'+
'.lcOverlay{position:fixed;inset:0;z-index:32;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(10,6,16,.55)}'+
'.lcPanel{width:min(460px,94vw);max-height:88dvh;overflow-y:auto;touch-action:pan-y;background:rgba(18,12,24,.95);border:1px solid rgba(255,196,130,.55);border-radius:18px;padding:18px;box-shadow:0 18px 50px rgba(0,0,0,.6);color:#fff4e2}'+
'.lcPanel h2{margin:0 36px 4px 0;font-size:22px;font-weight:900}'+
'.lcPanel .hint{font-size:12.5px;color:#ffd9ae;line-height:1.5}'+
'.lcClose{float:right;width:36px;height:36px;border-radius:50%;cursor:pointer;border:1px solid rgba(255,196,130,.5);background:rgba(40,26,34,.92);color:#ffe9c9;font-size:16px;font-weight:900}'+
'.lcItem{border:1px solid rgba(255,196,130,.28);background:rgba(255,255,255,.05);border-radius:12px;padding:10px 12px;margin:8px 0;font-size:13.5px;line-height:1.5}'+
'.lcItem b{color:#ffd76b}.lcItem.done{opacity:.62}.lcItem.cur{border-color:#ffc46b;background:rgba(255,150,60,.16)}'+
'.lcTime{color:#ffc98f;font-size:11px;font-weight:800;letter-spacing:.06em}'+
'#dlgChoices{display:flex;gap:7px;flex-wrap:wrap;margin-top:4px}'+
'.lcChoice{cursor:pointer;border:1px solid rgba(255,196,130,.5);background:rgba(255,255,255,.1);color:#ffe9c9;border-radius:999px;padding:9px 14px;font-size:13px;font-weight:800;min-height:40px}'+
'.lcChoice:active{background:rgba(255,150,60,.75)}'+
'@media (max-width:640px){#storyBtn{top:calc(268px + env(safe-area-inset-top,0px))}#histBtn{top:calc(308px + env(safe-area-inset-top,0px))}}';
document.head.appendChild(lcStyle);
function lcMakeBtn(id,label,fn){
 var b=document.createElement('button');b.className='hudbtn';b.id=id;b.textContent=label;
 b.addEventListener('click',fn);el('hud').appendChild(b);return b;
}
function lcMakePanel(id,title){
 var o=document.createElement('div');o.className='lcOverlay';o.id=id;
 o.innerHTML='<div class="lcPanel"><button class="lcClose" aria-label="Đóng">✕</button><h2></h2><div class="lcBody"></div></div>';
 o.querySelector('h2').textContent=title;
 o.querySelector('.lcClose').addEventListener('click',function(){o.style.display='none';});
 o.addEventListener('click',function(e){if(e.target===o)o.style.display='none';});
 document.body.appendChild(o);return o;
}
var lcStoryUI=lcMakePanel('storyUI','📖 Cốt truyện Laibercity');
var lcHistUI=lcMakePanel('histUI','🕘 Nhật kí chơi');
lcMakeBtn('storyBtn','📖 Cốt truyện',function(){lcRenderStory();lcStoryUI.style.display='flex';});
lcMakeBtn('histBtn','🕘 Nhật kí',function(){lcRenderHistory();lcHistUI.style.display='flex';});
function lcRenderHistory(){
 var body=lcHistUI.querySelector('.lcBody');
 var head='<div class="hint">'+(account.username
   ?'Lịch sử của tài khoản <b>'+escHtml(account.username)+'</b> — lưu trên máy chủ, đăng nhập máy khác vẫn xem được.'
   :'Bạn đang chơi khách: nhật kí lưu trên máy này. Tạo tài khoản để lưu theo tài khoản.')+'</div>';
 if(!lc.history.length){body.innerHTML=head+'<div class="lcItem">Chưa có hoạt động nào. Giao đơn đầu tiên, mở quán hoặc nói chuyện với hàng xóm nhé!</div>';return;}
 body.innerHTML=head+lc.history.slice().reverse().map(function(h){
  var d=new Date(h.t);
  var when=d.toLocaleDateString('vi-VN')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  return '<div class="lcItem"><span class="lcTime">'+when+'</span><br>'+escHtml(h.text)+'</div>';
 }).join('');
}

/* ---------- story chapters ---------- */
var LC_STORY=[
 {title:'Chương 1 · Lên phố lập nghiệp',guide:'Bà Tư bán phở',
  intro:'Bạn mới lên thành phố với chiếc xe máy cũ. Bà Tư quán phở đầu phố là người đầu tiên chìa tay giúp.',
  steps:[
   {text:'Nói chuyện với Bà Tư bán phở ở đầu phố',check:function(){return !!lc.flags.talk_BaTu;}},
   {text:'Giao thành công 1 đơn hàng',check:function(){return deliveries>=1;}},
   {text:'Kiếm đủ 250.000₫ để có vốn mở quán trà đá',check:function(){return money>=250000||!!shop;}},
   {text:'Mở hàng quán đầu tiên của bạn (nút Mở hàng quán / phím Q)',check:function(){return !!shop;}}],
  reward:100000,end:'Bà Tư cười: "Có quán rồi đó cháu. Giờ giữ khách cho tốt, phố này thương người chăm chỉ."'},
 {title:'Chương 2 · Quán đầu tiên',guide:'Bà Tư bán phở',
  intro:'Quán nhỏ mở ra giữa phố đông. Khách ghé rồi đi, làm sao để họ quay lại?',
  steps:[
   {text:'Bước vào trong quán của bạn qua cửa "VÀO QUÁN"',check:function(){return !!lc.flags.entered_own;}},
   {text:'Bán cho 5 lượt khách ở quán',check:function(){return !!shop&&shop.customers>=5;}},
   {text:'Làm thân với hàng xóm (tổng thiện cảm đạt 3)',check:function(){return lcAffinityTotal()>=3;}}],
  reward:150000,end:'Cô Lan ghé quán: "Quán cháu bắt đầu có khách quen rồi đó. Chị Mai ở phố đi bộ cũng muốn gặp cháu." Mở khóa: vào được Cà Phê Chị Mai.'},
 {title:'Chương 3 · Hàng xóm tối lửa tắt đèn',guide:'Cô Lan',
  intro:'Thành phố này không chỉ có tiền — có những người sẵn sàng giúp nhau lúc khó.',
  steps:[
   {text:'Vào Cà Phê Chị Mai ở phố đi bộ và gọi một món',check:function(){return !!lc.flags.bought_cafe;}},
   {text:'Giao thành công tổng cộng 5 đơn hàng',check:function(){return deliveries>=5;}},
   {text:'Tổng thiện cảm với hàng xóm đạt 6',check:function(){return lcAffinityTotal()>=6;}}],
  reward:200000,end:'Chú Ba vỗ vai: "Cháu thành người của phố này rồi." Mở khóa: vào được Tạp Hóa Chợ Trung Tâm.'},
 {title:'Chương 4 · Mở rộng làm ăn',guide:'Chú Ba sửa xe',
  intro:'Quán đã có tiếng. Đây là lúc đầu tư: thêm bàn, biển LED, thuê người phụ — hoặc tích vốn lớn.',
  steps:[
   {text:'Nâng cấp quán (bàn ghế / biển LED / thuê người phụ) hoặc có 1.000.000₫',check:function(){return money>=1000000||(!!shop&&(shop.tables>0||shop.led||shop.helper));}},
   {text:'Bán cho tổng cộng 25 lượt khách',check:function(){return !!shop&&shop.customers>=25;}},
   {text:'Tặng quà cho một hàng xóm hoặc chào một người chơi online',check:function(){return !!(lc.flags.gifted||lc.flags.greeted);}}],
  reward:300000,end:'Cô Sáu ở chợ nói nhỏ: "Quán cháu đông khách nhất khu này rồi. Giữ cái tâm như ngày đầu nhé."'},
 {title:'Chương 5 · Thương hiệu của phố',guide:'Cô Sáu tạp hóa',
  intro:'Từ chiếc xe máy cũ tới quán ăn được cả phố nhắc tên — chặng cuối của hành trình lập nghiệp.',
  steps:[
   {text:'Vào Tạp Hóa Chợ Trung Tâm',check:function(){return !!lc.flags.entered_market;}},
   {text:'Bán cho tổng cộng 60 lượt khách hoặc doanh thu quán đạt 3.000.000₫',check:function(){return !!shop&&(shop.customers>=60||shop.revenue>=3000000);}},
   {text:'Tổng thiện cảm với hàng xóm đạt 12',check:function(){return lcAffinityTotal()>=12;}}],
  reward:500000,end:'Chiều buông, đèn lồng sáng, quán của bạn đông kín bàn. Bà Tư nâng ly trà đá: "Thấy chưa cháu — thành phố này là nhà, nếu mình sống tử tế với nó." 🏆 Bạn đã hoàn thành cốt truyện Laibercity!'}
];
function lcStoryStep(){
 if(lc.story.done)return null;
 var ch=LC_STORY[lc.story.chapter];if(!ch)return null;
 return ch.steps[lc.story.step]||null;
}
function lcRenderStory(){
 var body=lcStoryUI.querySelector('.lcBody');
 var html='<div class="hint">Hành trình lập nghiệp mở quán ở thành phố — làm nhiệm vụ, làm thân hàng xóm, mở khóa quán mới. Tiến trình lưu theo tài khoản.</div>';
 LC_STORY.forEach(function(ch,i){
  var cls=i<lc.story.chapter||lc.story.done?'done':(i===lc.story.chapter?'cur':'');
  html+='<div class="lcItem '+cls+'"><b>'+escHtml(ch.title)+'</b> · dẫn truyện: '+escHtml(ch.guide)+'<br>'+escHtml(ch.intro);
  if(i===lc.story.chapter&&!lc.story.done){
   ch.steps.forEach(function(s,j){
    html+='<br>'+(j<lc.story.step?'✅':(j===lc.story.step?'➡️':'⬜'))+' '+escHtml(s.text);});
  }else if(i<lc.story.chapter||lc.story.done)html+='<br>✅ Đã hoàn thành · thưởng '+fmtMoney(ch.reward);
  else html+='<br>🔒 Hoàn thành chương trước để mở · thưởng '+fmtMoney(ch.reward);
  html+='</div>';
 });
 if(lc.story.done)html+='<div class="lcItem cur">🏆 Đã hoàn thành toàn bộ cốt truyện. Cứ chơi tự do: mở rộng quán, giúp hàng xóm, gặp gỡ mọi người online!</div>';
 body.innerHTML=html;
}
function lcCheckStory(){
 if(!started||lc.story.done)return;
 var ch=LC_STORY[lc.story.chapter];if(!ch){lc.story.done=true;return;}
 var step=ch.steps[lc.story.step];if(!step)return;
 if(!step.check())return;
 lcLog('story','Cốt truyện: '+step.text);
 lc.story.step++;
 if(lc.story.step>=ch.steps.length){
  money+=ch.reward;
  banner(ch.title.toUpperCase()+' — XONG! +'+fmtMoney(ch.reward),ch.end,5200);
  questSound();burstConfetti(playerPos.x,playerPos.z);
  lcLog('story','Hoàn thành '+ch.title+' · thưởng '+fmtMoney(ch.reward));
  lcAch('story'+lc.story.chapter,'Hoàn thành '+ch.title);
  lc.story.chapter++;lc.story.step=0;
  if(lc.story.chapter>=LC_STORY.length){lc.story.done=true;lcAch('storyAll','Hoàn thành toàn bộ cốt truyện Laibercity');}
 }else{
  var next=ch.steps[lc.story.step];
  toast('📖 Cốt truyện: '+next.text,4200);questSound();
 }
 lcSaveLocal();if(account.username)saveNow(true);
}

/* ---------- interiors (enterable shops with indoor furniture) ---------- */
function lcMat(hex,rough,extra){
 var m=new THREE.MeshStandardMaterial({color:hex,roughness:rough===undefined?0.8:rough});
 if(extra)for(var k in extra)m[k]=extra[k];return m;
}
function lcBox(parent,w,h,d,mat,x,y,z,ry){
 var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
 m.position.set(x,y,z);if(ry)m.rotation.y=ry;
 m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function lcCyl(parent,r1,r2,h,mat,x,y,z,seg){
 var m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,seg||12),mat);
 m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function lcSignMesh(text,sub,bg,w,h){
 var c=document.createElement('canvas');c.width=640;c.height=160;
 var g=c.getContext('2d');
 g.fillStyle=bg;g.fillRect(0,0,640,160);
 g.strokeStyle='rgba(255,243,217,.92)';g.lineWidth=6;g.strokeRect(9,9,622,142);
 g.fillStyle='#fff3d9';g.textAlign='center';g.textBaseline='middle';
 var fs=58;g.font='900 '+fs+'px "Segoe UI",Arial,sans-serif';
 while(g.measureText(text).width>580&&fs>24){fs-=4;g.font='900 '+fs+'px "Segoe UI",Arial,sans-serif';}
 g.fillText(text,320,sub?58:80);
 if(sub){g.font='800 30px "Segoe UI",Arial,sans-serif';g.fillText(sub,320,118);}
 var tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
 var mesh=new THREE.Mesh(new THREE.BoxGeometry(w||4.6,h||1.15,0.14),
  new THREE.MeshStandardMaterial({map:tex,roughness:0.55,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.5}));
 mesh.castShadow=true;
 return {mesh:mesh,canvas:c,tex:tex,redraw:function(t2,s2,bg2){
  g.fillStyle=bg2||bg;g.fillRect(0,0,640,160);
  g.strokeStyle='rgba(255,243,217,.92)';g.lineWidth=6;g.strokeRect(9,9,622,142);
  g.fillStyle='#fff3d9';g.textAlign='center';g.textBaseline='middle';
  var f2=58;g.font='900 '+f2+'px "Segoe UI",Arial,sans-serif';
  while(g.measureText(t2).width>580&&f2>24){f2-=4;g.font='900 '+f2+'px "Segoe UI",Arial,sans-serif';}
  g.fillText(t2,320,s2?58:80);
  if(s2){g.font='800 30px "Segoe UI",Arial,sans-serif';g.fillText(s2,320,118);}
  tex.needsUpdate=true;}};
}
var LC_ROOM_DEFS=[
 {id:'cafe',name:'Cà Phê Chị Mai',cx:-60,cz:-179,color:0x1d7a5a,css:'#1d7a5a',
  owner:'Chị Mai',item:'ly cà phê sữa đá',price:30000,unlock:1,
  door:{x:-53.2,z:-49.5},female:true,wall:0xf3e2c2,floor:0x8a6a4a},
 {id:'market',name:'Tạp Hóa Cô Sáu',cx:-20,cz:-179,color:0xe8a020,css:'#b97a10',
  owner:'Cô Sáu tạp hóa',item:'bánh mì + nước ngọt',price:35000,unlock:2,
  door:{x:-20,z:22.8},female:true,wall:0xf6ead2,floor:0x9c7a52},
 {id:'pho',name:'Quán Phở Bà Tư',cx:20,cz:-179,color:0xc62f22,css:'#c62f22',
  owner:'Bà Tư bán phở',item:'tô phở bò',price:45000,unlock:0,
  door:{x:6.9,z:23.5},female:true,wall:0xf7e8ce,floor:0xa8763e},
 {id:'own',name:'Quán của bạn',cx:60,cz:-179,color:0x2456a8,css:'#2456a8',
  owner:null,item:null,price:0,unlock:0,door:null,female:false,wall:0xeef0e2,floor:0x8a6a4a},
 {id:'remote',name:'Quán người chơi',cx:100,cz:-179,color:0x7a2c6e,css:'#7a2c6e',
  owner:null,item:null,price:0,unlock:0,door:null,female:false,wall:0xf2e6ee,floor:0x8a6a4a}
];
function lcBuildRoom(def){
 var g=new THREE.Group();scene.add(g);
 var W=14,D=10,H=3.6,cx=def.cx,cz=def.cz;
 var wallMat=lcMat(def.wall,0.95),trimMat=lcMat(def.color,0.7);
 /* floor + rug */
 lcBox(g,W,0.12,D,lcMat(def.floor,0.9),cx,0.06,cz);
 lcBox(g,6.5,0.05,4.2,lcMat(def.color,0.98),cx,0.14,cz+0.6);
 /* walls: back/sides full, front (north, +z) with a door gap in the middle */
 lcBox(g,W,H,0.35,wallMat,cx,H/2,cz-D/2);
 lcBox(g,0.35,H,D,wallMat,cx-W/2,H/2,cz);
 lcBox(g,0.35,H,D,wallMat,cx+W/2,H/2,cz);
 var seg=(W-2.2)/2;
 var frontL=lcBox(g,seg,H,0.35,wallMat,cx-1.1-seg/2,H/2,cz+D/2);
 var frontR=lcBox(g,seg,H,0.35,wallMat,cx+1.1+seg/2,H/2,cz+D/2);
 lcBox(g,2.2,0.9,0.35,wallMat,cx,H-0.45,cz+D/2); /* lintel over door */
 /* windows on front wall (glowing) */
 [-4.4,4.4].forEach(function(off){
  var win=lcBox(g,2.6,1.5,0.1,lcMat(0xffd98a,0.25,{emissive:0xffb36b,emissiveIntensity:0.85}),
   cx+off,1.95,cz+D/2+0.14);win.castShadow=false;
  lcBox(g,2.8,0.12,0.16,trimMat,cx+off,2.76,cz+D/2+0.14);
  lcBox(g,2.8,0.12,0.16,trimMat,cx+off,1.14,cz+D/2+0.14);
 });
 /* roof (fades when the player is inside) + awning + sign */
 var roofMat=lcMat(0x8c3a26,0.9,{transparent:true});
 var roof=lcBox(g,W+1.2,0.28,D+1.2,roofMat,cx,H+0.35,cz);
 lcBox(g,W+0.6,0.5,0.3,trimMat,cx,H+0.05,cz+D/2+0.35);
 var awn=lcBox(g,7.5,0.08,2.0,trimMat,cx,2.95,cz+D/2+1.0);awn.rotation.x=0.28;
 var sign=lcSignMesh(def.name.toUpperCase(),'MỜI VÀO · VÀO ĐƯỢC',def.css,6.4,1.5);
 sign.mesh.position.set(cx,H+1.05,cz+D/2+0.3);g.add(sign.mesh);
 /* door frame + open door leaf */
 lcBox(g,0.16,2.7,0.44,lcMat(0x5f4630,0.85),cx-1.12,1.35,cz+D/2);
 lcBox(g,0.16,2.7,0.44,lcMat(0x5f4630,0.85),cx+1.12,1.35,cz+D/2);
 var leaf=lcBox(g,1.05,2.6,0.09,lcMat(0x7a4a2c,0.8),cx-1.55,1.3,cz+D/2-0.55,0.9);
 /* --- interior furniture (đồ trong nhà) --- */
 var wood=lcMat(0x8a6a42,0.9),darkWood=lcMat(0x5f4630,0.9);
 /* counter with glass case + goods */
 lcBox(g,5.6,1.05,1.1,darkWood,cx-2.6,0.55,cz-3.4);
 lcBox(g,5.8,0.1,1.3,wood,cx-2.6,1.12,cz-3.4);
 var glass=lcBox(g,3.6,0.62,0.8,lcMat(0xbfe3ea,0.12,{transparent:true,opacity:0.38,metalness:0.2}),
  cx-3.4,1.48,cz-3.4);glass.castShadow=false;
 for(var gi=0;gi<6;gi++)
  lcCyl(g,0.16,0.16,0.3,lcMat([0xe84a6e,0x3a7bd5,0xffc93c,0x4caf7d,0xff7a3c,0xf2f2f2][gi],0.55),
   cx-4.8+gi*0.56,1.32,cz-3.4,10);
 /* big soup pot / kettle on counter */
 lcCyl(g,0.42,0.38,0.55,lcMat(0xc9d2d8,0.3,{metalness:0.75}),cx-0.6,1.45,cz-3.4,16);
 lcCyl(g,0.44,0.44,0.07,lcMat(0x9aa6ae,0.35,{metalness:0.7}),cx-0.6,1.76,cz-3.4,16);
 /* back shelves with jars/cans */
 [1.7,2.35].forEach(function(sy){
  lcBox(g,7.5,0.09,0.55,wood,cx-2.4,sy,cz-4.55);
  for(var ji=0;ji<9;ji++)
   lcCyl(g,0.13,0.13,0.42,lcMat([0xc62f22,0xe8a020,0x1d9e6e,0x2456c8,0xd4608c][ji%5],0.5),
    cx-5.7+ji*0.82,sy+0.26,cz-4.55,10);
 });
 /* fridge with drinks */
 lcBox(g,1.3,2.3,0.95,lcMat(0xdfe6ea,0.35,{metalness:0.35}),cx+5.6,1.15,cz-4.2);
 var fridgeGlass=lcBox(g,1.05,1.7,0.08,lcMat(0x9fd4e8,0.15,{transparent:true,opacity:0.55,emissive:0x6fb7d9,emissiveIntensity:0.35}),
  cx+5.6,1.35,cz-3.7);fridgeGlass.castShadow=false;
 for(var fi=0;fi<4;fi++)
  lcCyl(g,0.09,0.09,0.34,lcMat([0xc62f22,0x1d9e6e,0xe8a020,0x2456c8][fi],0.45),
   cx+5.25+fi*0.24,1.05,cz-3.78,8);
 /* stove + kettle corner */
 lcBox(g,1.5,0.9,1.0,lcMat(0x3a3f46,0.6,{metalness:0.4}),cx+3.6,0.45,cz-4.25);
 lcCyl(g,0.3,0.34,0.42,lcMat(0xc9d2d8,0.3,{metalness:0.75}),cx+3.35,1.12,cz-4.25,14);
 lcCyl(g,0.22,0.26,0.34,lcMat(0x8c2c1e,0.55),cx+3.95,1.08,cz-4.25,12);
 /* menu board + pictures on back wall */
 var menu=lcSignMesh('THỰC ĐƠN',def.item?def.item+' · '+fmtMoney(def.price):'Hỏi chủ quán nhé','#33241a',3.4,0.95);
 menu.mesh.position.set(cx+2.6,2.55,cz-4.78);g.add(menu.mesh);
 [[-5.6,0xd4608c],[-3.9,0x3a7bd5]].forEach(function(pic){
  lcBox(g,1.15,0.9,0.07,lcMat(0x5f4630,0.8),cx+pic[0],2.75,cz-4.8);
  lcBox(g,0.98,0.74,0.09,lcMat(pic[1],0.85),cx+pic[0],2.75,cz-4.79);
 });
 /* tables + plastic stools (sit-able) */
 var seats=[];
 [[-4.3,0.6],[-0.6,1.1],[3.1,0.6],[-2.4,-1.7],[1.6,-1.7]].forEach(function(tp,ti){
  var tx=cx+tp[0],tz=cz+tp[1];
  lcCyl(g,0.62,0.62,0.08,lcMat(0xf2ead8,0.7),tx,0.78,tz,18);
  lcCyl(g,0.07,0.09,0.78,lcMat(0x6e5a42,0.8),tx,0.39,tz,10);
  lcCyl(g,0.16,0.13,0.22,lcMat(def.color,0.55),tx+0.25,0.93,tz-0.15,10); /* cup/bowl */
  [[0,-1.05],[0,1.05],[-1.05,0],[1.05,0]].forEach(function(off,si){
   if(ti%2===0&&si===3)return;
   var sx=tx+off[0],sz=tz+off[1];
   lcBox(g,0.44,0.1,0.44,lcMat([0x2456c8,0xc62f22,0x1d9e6e][(ti+si)%3],0.6),sx,0.46,sz);
   lcBox(g,0.36,0.42,0.36,lcMat([0x2456c8,0xc62f22,0x1d9e6e][(ti+si)%3],0.7),sx,0.21,sz);
   seats.push({x:sx,z:sz,face:Math.atan2(tx-sx,tz-sz)});
  });
  colliders.push({minX:tx-0.62,maxX:tx+0.62,minZ:tz-0.62,maxZ:tz+0.62});
 });
 /* potted plants + hanging lamps + ceiling fan */
 [[-6.2,3.9],[6.2,3.9],[-6.2,-4.2]].forEach(function(pp){
  lcCyl(g,0.34,0.26,0.55,lcMat(0x9c5a3c,0.9),cx+pp[0],0.28,cz+pp[1],12);
  var bush=new THREE.Mesh(new THREE.SphereGeometry(0.55,12,10),lcMat(0x2e8b3e,0.95));
  bush.position.set(cx+pp[0],1.05,cz+pp[1]);bush.castShadow=true;g.add(bush);
 });
 var lampMat=lcMat(0xffc46b,0.4,{emissive:0xffa63c,emissiveIntensity:2.0});
 [-4,0,4].forEach(function(off){
  lcCyl(g,0.03,0.03,0.7,lcMat(0x333333,0.7),cx+off,3.25,cz,6);
  var bulb=new THREE.Mesh(new THREE.SphereGeometry(0.21,14,10),lampMat);
  bulb.position.set(cx+off,2.82,cz);g.add(bulb);
  lcCyl(g,0.34,0.16,0.24,trimMat,cx+off,3.02,cz,14);
 });
 var fan=new THREE.Group();fan.position.set(cx,3.42,cz+0.4);g.add(fan);
 for(var fb=0;fb<3;fb++){
  var blade=lcBox(fan,1.5,0.04,0.34,lcMat(0xd8cfc0,0.7),0.85,0,0);
  var holder=new THREE.Group();holder.rotation.y=fb*Math.PI*2/3;
  fan.remove(blade);holder.add(blade);fan.add(holder);
 }
 lc.fanBlades.push(fan);
 var light=new THREE.PointLight(0xffc98f,14,17,1.6);
 light.position.set(cx,2.7,cz);g.add(light);
 /* colliders: walls (front split around door), counter, fridge, stove */
 colliders.push({minX:cx-W/2,maxX:cx+W/2,minZ:cz-D/2-0.2,maxZ:cz-D/2+0.2});
 colliders.push({minX:cx-W/2-0.2,maxX:cx-W/2+0.2,minZ:cz-D/2,maxZ:cz+D/2});
 colliders.push({minX:cx+W/2-0.2,maxX:cx+W/2+0.2,minZ:cz-D/2,maxZ:cz+D/2});
 colliders.push({minX:cx-W/2,maxX:cx-1.1,minZ:cz+D/2-0.2,maxZ:cz+D/2+0.2});
 colliders.push({minX:cx+1.1,maxX:cx+W/2,minZ:cz+D/2-0.2,maxZ:cz+D/2+0.2});
 colliders.push({minX:cx-5.4,maxX:cx+0.2,minZ:cz-3.95,maxZ:cz-2.85});
 colliders.push({minX:cx+4.9,maxX:cx+6.3,minZ:cz-4.7,maxZ:cz-3.65});
 colliders.push({minX:cx+2.85,maxX:cx+4.35,minZ:cz-4.75,maxZ:cz-3.75});
 var room={def:def,group:g,sign:sign,menu:menu,roof:roof,roofMat:roofMat,
  frontMats:[frontL.material,frontR.material],seats:seats,ownerCh:null,ownerSpawned:false,
  counter:{x:cx-2.6,z:cz-2.1},doorIn:{x:cx,z:cz+D/2-1.2},doorOut:{x:cx,z:cz+D/2+2.2}};
 frontL.material=frontL.material.clone();frontR.material=frontR.material.clone();
 frontL.material.transparent=true;frontR.material.transparent=true;
 room.frontMats=[frontL.material,frontR.material];
 lc.rooms.push(room);
 return room;
}
LC_ROOM_DEFS.forEach(lcBuildRoom);
function lcRoom(id){for(var i=0;i<lc.rooms.length;i++)if(lc.rooms[i].def.id===id)return lc.rooms[i];return null;}
/* door markers in the city (portal doors at NPC shops / own shop / remote shop) */
function lcDoorMarker(label){
 var g=new THREE.Group();
 var ring=new THREE.Mesh(new THREE.TorusGeometry(0.85,0.09,10,32),
  lcMat(0xffc46b,0.4,{emissive:0xff8a3c,emissiveIntensity:1.6}));
 ring.rotation.x=Math.PI/2;ring.position.y=0.12;g.add(ring);
 lcCyl(g,0.05,0.05,2.3,lcMat(0x5f4630,0.85),0,1.15,0,8);
 var s=lcSignMesh(label,'BẤM E VÀO QUÁN','#8c3a10',2.5,0.72);
 s.mesh.position.y=2.45;g.add(s.mesh);
 g.visible=false;scene.add(g);
 return {group:g,sign:s,x:0,z:0,roomId:null,label:label};
}
LC_ROOM_DEFS.forEach(function(def){
 if(!def.door)return;
 var m=lcDoorMarker('VÀO QUÁN');
 m.x=def.door.x;m.z=def.door.z;m.roomId=def.id;
 m.group.position.set(m.x,0,m.z);m.group.visible=true;
 lc.doors.push(m);
});
lc.ownDoor=lcDoorMarker('VÀO QUÁN CỦA BẠN');lc.ownDoor.roomId='own';lc.doors.push(lc.ownDoor);
lc.remoteDoor=lcDoorMarker('VÀO QUÁN');lc.remoteDoor.roomId='remote';lc.doors.push(lc.remoteDoor);
function lcEnterRoom(room,fromDoor){
 if(driving){toast('Xuống xe rồi mới vào quán được nhé');return;}
 var def=room.def;
 if(lc.story.chapter<def.unlock&&!lc.story.done){
  toast('🔒 '+def.name+' mở khóa ở Chương '+(def.unlock+1)+' cốt truyện — bấm nút 📖 Cốt truyện để xem',4200);
  return;
 }
 lc.returnPos=fromDoor?{x:fromDoor.x,z:fromDoor.z+1.6,heading:playerPos.heading}
                      :{x:room.doorOut.x,z:room.doorOut.z,heading:Math.PI};
 lc.inside=room;lc.sitting=null;
 playerPos.x=room.doorIn.x;playerPos.z=room.doorIn.z;playerPos.heading=Math.PI;playerPos.speed=0;
 camYaw=0;camPitch=0.32;
 room.roofMat.opacity=0.16;
 room.frontMats.forEach(function(m){m.opacity=0.25;});
 banner(def.name.toUpperCase(),'Vào trong rồi — lại quầy gọi món, ngồi bàn, nói chuyện chủ quán. Ra cửa bấm E.',3400);
 talkSound();
 lc.flags['entered_'+def.id]=true;
 if(def.id==='own')lcAch('enterOwn','Lần đầu bước vào quán của mình');
 lcAch('enterShop','Lần đầu vào trong một hàng quán');
 lcLog('visit','Vào '+def.name);
 lcSaveLocal();lcCheckStory();
}
function lcExitRoom(){
 if(!lc.inside)return;
 var room=lc.inside;
 room.roofMat.opacity=1;
 room.frontMats.forEach(function(m){m.opacity=1;});
 lc.inside=null;lc.sitting=null;
 if(lc.returnPos){playerPos.x=lc.returnPos.x;playerPos.z=lc.returnPos.z;
  playerPos.heading=lc.returnPos.heading||Math.PI;}
 playerPos.speed=0;camYaw=playerPos.heading+Math.PI;
 toast('Đã ra khỏi '+room.def.name,1800);
}
function lcNearestDoor(){
 if(driving||lc.inside)return null;
 var best=null,bestD=3.0;
 lc.doors.forEach(function(d){
  if(!d.group.visible)return;
  var dist=Math.hypot(playerPos.x-d.x,playerPos.z-d.z);
  if(dist<bestD){bestD=dist;best=d;}});
 return best;
}
function lcNearestSeat(){
 if(!lc.inside)return null;
 var best=null,bestD=1.7;
 lc.inside.seats.forEach(function(s){
  var d=Math.hypot(playerPos.x-s.x,playerPos.z-s.z);
  if(d<bestD){bestD=d;best=s;}});
 return best;
}
function lcBuyMeal(room){
 var def=room.def;
 if(def.id==='own'){
  if(!shop){toast('Bạn chưa mở quán');return;}
  if(shop.stock<=0){toast('Quán của bạn hết hàng — mở bảng quán nhập thêm nhé');return;}
  shop.stock--;lc.flags.bought_own=true;
  toast('Ăn một phần '+SHOP_TYPES[shop.type].item+' của chính quán mình — ngon! (kho còn '+shop.stock+')',3400);
 }else if(def.id==='remote'){
  var r=lc.remoteShopId&&mp.remotes[lc.remoteShopId];
  if(!r||!r.shop){toast('Chủ quán vừa rời phố rồi');return;}
  if(r.shop.stock<=0){toast('Quán '+r.shop.name+' hết hàng rồi');return;}
  if(money<r.shop.price){toast('Chưa đủ tiền — cần '+fmtMoney(r.shop.price));return;}
  mpSend({t:'buy',targetId:lc.remoteShopId});
  lc.flags.bought_remote=true;
  lcLog('buy','Mua hàng ở quán '+r.shop.name+' của người chơi '+r.name);
  toast('Đã gọi '+SHOP_TYPES[r.shop.type].item+' ở quán '+r.shop.name,3200);
 }else{
  if(money<def.price){toast('Chưa đủ tiền — '+def.item+' giá '+fmtMoney(def.price)+', bạn có '+fmtMoney(money));return;}
  money-=def.price;
  lc.flags['bought_'+def.id]=true;
  lcAddAffinity(def.owner,1);
  lcLog('buy','Ăn '+def.item+' ở '+def.name+' · -'+fmtMoney(def.price));
  toast(def.owner+': "Ngon không cháu? Ăn no rồi hẵng chạy tiếp nhé!" (+1 thiện cảm)',3800);
 }
 lc.buffUntil=lcNow()+90000; /* ăn no chạy nhanh hơn 90 giây */
 coinSound();lcSaveLocal();lcCheckStory();
 if(account.username)saveNow(true);
}

/* ---------- NPC dialogue with choices + affinity ---------- */
var lcOrigOpenDialogue=openDialogue,lcOrigCloseDialogue=closeDialogue;
function lcChoiceBtn(label,fn){
 var b=document.createElement('button');b.className='lcChoice';b.textContent=label;
 b.addEventListener('click',fn);return b;
}
function lcSetLine(npc,text){
 el('dlgLine').textContent=text;
 var hearts='❤️'.repeat(clamp(Math.floor((lc.affinity[npc.name]||0)/2),0,5));
 el('dlgWho').textContent=npc.name.toUpperCase()+(hearts?'  '+hearts:'')+
  '  · thiện cảm '+(lc.affinity[npc.name]||0);
}
openDialogue=function(npc){
 dialogueOpen=true;dialogueNPC=npc;talkSound();
 if(npc.ch)npc.ch.root.rotation.y=Math.atan2(playerPos.x-npc.x,playerPos.z-npc.z);
 if(npc.name==='Bà Tư bán phở')lc.flags.talk_BaTu=true;
 lc.flags['talk_'+npc.name]=true;
 var q=SIDE_QUESTS[sideStage];
 var canOffer=q&&!sideActive&&q.giver===npc.name;
 lcSetLine(npc,canOffer?npc.line:npc.idle);
 el('dlgAccept').style.display=canOffer?'block':'none';
 var row=el('dialogue').querySelector('.row');
 var old=el('dlgChoices');if(old)old.remove();
 var choices=document.createElement('div');choices.id='dlgChoices';
 var smallTalk={
  'Bà Tư bán phở':['Phở ngon là nhờ nước dùng ninh từ 4 giờ sáng đó cháu.','Cháu mở quán thì nhớ: khách quen quý hơn khách đông một bữa.','Hồi trẻ bà cũng gánh phở khắp phố này, giờ mới có quán.'],
  'Chú Ba sửa xe':['Xe kêu lạ là do sên khô, tra dầu là êm ngay.','Làm ăn ở phố này, chữ tín quý hơn tiền cháu ạ.','Chú sửa xe cho cả phố ba mươi năm rồi đó.'],
  'Cô Lan':['Sen Hồ Sen sắp nở, sáng sớm ra chụp là đẹp nhất.','Phố mình chiều nào cũng đông vui, cô thích lắm.','Cháu chăm chỉ thế này, sau này khá lắm đó.'],
  'Chị Mai':['Cà phê của chị pha phin chậm, khách quen chờ được mới ngon.','Phố đi bộ tối lên đèn lồng, em ở lại ngắm nhé.','Mở quán rồi thì ghé chị học cách giữ khách quen.'],
  'Anh Tuấn bến sông':['Thuyền về là cá tươi, chợ đêm đông nhất lúc đó.','Sông này nuôi cả phố mình mấy đời rồi em.','Chạy xe nhớ cẩn thận, đường ven sông trơn lắm.'],
  'Cô Sáu tạp hóa':['Tạp hóa của cô cái gì cũng có, thiếu thì cứ hỏi.','Bán hàng phải nhớ mặt khách, đó là cái duyên.','Chợ Trung Tâm sáng nào cũng rộn ràng từ 5 giờ.']
 };
 choices.appendChild(lcChoiceBtn('💬 Hỏi thăm',function(){
  var lines=smallTalk[npc.name]||['Phố mình dạo này đông vui lắm.','Cháu/em chạy xe cẩn thận nhé.'];
  lcSetLine(npc,pick(lines));talkSound();
 }));
 choices.appendChild(lcChoiceBtn('😊 Khen một câu',function(){
  var a=lcAddAffinity(npc.name,1);
  lcSetLine(npc,a>=6?'Cảm ơn cháu/em nhiều, nghe mà ấm lòng. Người nhà cả rồi!':
   'Ôi cảm ơn cháu/em, khéo miệng ghê! (+1 thiện cảm)');
  talkSound();lcCheckStory();
 }));
 choices.appendChild(lcChoiceBtn('🧋 Tặng ly trà sữa 30.000₫',function(){
  if(money<30000){lcSetLine(npc,'Thôi cháu/em giữ tiền làm vốn, tấm lòng là quý rồi.');return;}
  money-=30000;lc.flags.gifted=true;
  var a=lcAddAffinity(npc.name,3);
  lcSetLine(npc,'Trời ơi cảm ơn cháu/em! Trà sữa ngon quá. (+3 thiện cảm, nay '+a+')');
  coinSound();lcLog('gift','Tặng trà sữa cho '+npc.name);
  lcCheckStory();if(account.username)saveNow(true);
 }));
 var step=lcStoryStep();
 if(step)choices.appendChild(lcChoiceBtn('📖 Hỏi đường làm ăn',function(){
  lcSetLine(npc,'Việc đang cần làm: '+step.text+'. Cố lên cháu/em! (Chương '+(lc.story.chapter+1)+' cốt truyện)');
  talkSound();
 }));
 row.parentNode.insertBefore(choices,row);
 el('dialogue').style.display='block';
 lcSaveLocal();lcCheckStory();
};
closeDialogue=function(){
 lcOrigCloseDialogue();
 var old=el('dlgChoices');if(old)old.remove();
};

/* ---------- interact: doors, counter, seats, remote greeting ---------- */
var lcOrigInteract=interact;
interact=function(){
 if(lcHistUI.style.display==='flex'){lcHistUI.style.display='none';return;}
 if(lcStoryUI.style.display==='flex'){lcStoryUI.style.display='none';return;}
 if(dialogueOpen||shopPanelOpen){lcOrigInteract();return;}
 if(!driving&&started){
  if(lc.sitting){lc.sitting=null;toast('Đứng dậy rồi — ăn uống xong xuôi!',1600);return;}
  if(lc.inside){
   var room=lc.inside;
   if(Math.hypot(playerPos.x-room.doorIn.x,playerPos.z-room.doorIn.z)<2.4){lcExitRoom();return;}
   var seat0=lcNearestSeat();
   var counterD=Math.hypot(playerPos.x-room.counter.x,playerPos.z-room.counter.z);
   var seatD=seat0?Math.hypot(playerPos.x-seat0.x,playerPos.z-seat0.z):99;
   if(counterD<2.6&&counterD<=seatD){lcBuyMeal(room);return;}
   var seat=seat0;
   if(seat){
    lc.sitting=seat;playerPos.x=seat.x;playerPos.z=seat.z;playerPos.heading=seat.face;playerPos.speed=0;
    lc.flags.sat=true;toast('Ngồi xuống bàn rồi — nghỉ chân ngắm quán. Bấm E để đứng dậy.',3000);
    lcAch('sit','Ngồi bàn trong một hàng quán');lcCheckStory();return;
   }
  }else{
   var door=lcNearestDoor();
   if(door){
    var room2=lcRoom(door.roomId);
    if(room2){lcEnterRoom(room2,door);return;}
   }
   /* greet a nearby online player */
   var bestR=null,bestRD=3.6;
   for(var id in mp.remotes){
    var r=mp.remotes[id];
    var d=Math.hypot(playerPos.x-r.group.position.x,playerPos.z-r.group.position.z);
    if(d<bestRD){bestRD=d;bestR=r;}
   }
   var dScooter=Math.hypot(playerPos.x-scooterState.x,playerPos.z-scooterState.z);
   if(bestR&&dScooter>=3.4&&!nearestTalkNPC()){
    mpSend({t:'chat',text:'👋 Chào '+bestR.name+'! Ghé quán mình chơi nhé!'});
    mpChatLine(mpName(),'👋 Chào '+bestR.name+'!',true);
    lc.flags.greeted=true;talkSound();
    toast('Đã chào '+bestR.name+' 👋',2200);
    lcLog('social','Chào người chơi '+bestR.name);
    lcSaveLocal();lcCheckStory();return;
   }
  }
 }
 lcOrigInteract();
};

/* ---------- physics: pushable crates, ball, jump, bumps ---------- */
function lcMakeCrate(x,z,color){
 var g=new THREE.Group();
 lcBox(g,0.85,0.85,0.85,lcMat(color||0x8a6a42,0.95),0,0.43,0);
 lcBox(g,0.92,0.12,0.92,lcMat(0x6e5232,0.95),0,0.85,0);
 lcBox(g,0.92,0.12,0.2,lcMat(0x6e5232,0.95),0,0.43,0.36);
 lcBox(g,0.92,0.12,0.2,lcMat(0x6e5232,0.95),0,0.43,-0.36);
 g.position.set(x,0,z);scene.add(g);
 var c={g:g,x:x,z:z,vx:0,vz:0,rot:rand(0,6.28),spin:0};
 lc.crates.push(c);return c;
}
[[-16,24.5],[-14.8,24.5],[-15.4,25.6],[8.6,17.5],[8.6,16.3],[-49,-45.5],
 [64,42],[66,94.5],[14,92],[-28,-12]].forEach(function(p,i){
 lcMakeCrate(p[0],p[1],[0x8a6a42,0x9c7a4a,0x7a5a38][i%3]);
});
(function(){
 var ball=new THREE.Mesh(new THREE.SphereGeometry(0.42,20,16),
  lcMat(0xf2f2f2,0.45));
 ball.castShadow=true;
 var stripe=new THREE.Mesh(new THREE.TorusGeometry(0.42,0.07,10,28),lcMat(0xc62f22,0.5));
 ball.add(stripe);
 ball.position.set(60,0.42,52);scene.add(ball);
 lc.ball={g:ball,x:60,z:52,y:0.42,vx:0,vz:0,vy:0};
})();
addEventListener('keydown',function(e){
 if(e.code==='Space'&&started&&!finished&&!driving&&!dialogueOpen&&!shopPanelOpen&&
    !creatorOpen&&lc.jumpY<=0&&!lc.sitting&&
    !(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName))){
  lc.jumpV=4.9;lc.jumpY=0.01;
 }
 if(e.code==='KeyJ'&&started){lcRenderStory();lcStoryUI.style.display='flex';}
 if(e.code==='KeyH'&&started){lcRenderHistory();lcHistUI.style.display='flex';}
});
function lcPhysics(dt){
 var pp=driving?scooterState:playerPos;
 var pSpeed=driving?Math.abs(scooterState.speed):playerPos.speed;
 /* crates: push, friction, wall bounce, tumble */
 lc.crates.forEach(function(c){
  var dx=c.x-pp.x,dz=c.z-pp.z,d=Math.hypot(dx,dz);
  var reach=driving?1.35:0.95;
  if(d<reach&&d>0.01&&pSpeed>0.4){
   var push=(driving?2.2+pSpeed*0.55:1.6+pSpeed*0.7);
   c.vx+=dx/d*push*dt*8;c.vz+=dz/d*push*dt*8;
   c.spin=(dx*pp.z-dz*pp.x)>0?2.2:-2.2;
   if(driving&&pSpeed>10){scooterState.speed*=0.82;shake=Math.min(1,shake+0.35);crashSound();}
   if(!lc.flags.pushedCrate){lc.flags.pushedCrate=true;
    toast('Đẩy được thùng hàng luôn — vật lý đó! 📦',2600);lcSaveLocal();}
  }
  var fr=Math.exp(-dt*2.6);c.vx*=fr;c.vz*=fr;
  if(Math.abs(c.vx)>0.02||Math.abs(c.vz)>0.02){
   var ox=c.x,oz=c.z;
   c.x+=c.vx*dt;c.z+=c.vz*dt;
   var probe={x:c.x,z:c.z};
   if(collide(probe,0.48)){
    /* bounce off whatever stopped the crate */
    if(Math.abs(probe.x-c.x)>Math.abs(probe.z-c.z))c.vx*=-0.42;else c.vz*=-0.42;
    c.x=probe.x;c.z=probe.z;
   }
   c.rot+=c.spin*Math.hypot(c.vx,c.vz)*dt*0.6;
   c.g.rotation.z=clamp((c.x-ox)*1.4,-0.5,0.5);
   c.g.rotation.x=clamp(-(c.z-oz)*1.4,-0.5,0.5);
  }
  c.g.position.set(c.x,0,c.z);c.g.rotation.y=c.rot;
 });
 /* ball: kick, gravity bounce, friction, wall bounce */
 var b=lc.ball;
 if(b){
  var bdx=b.x-pp.x,bdz=b.z-pp.z,bd=Math.hypot(bdx,bdz);
  if(bd<1.05&&bd>0.01&&pSpeed>0.4){
   var kick=driving?6+pSpeed*0.8:3.5+pSpeed*1.1;
   b.vx=bdx/bd*kick;b.vz=bdz/bd*kick;b.vy=driving?3.2:2.4;
   beep(300,0.12,'sine',0.08);
   if(!lc.flags.kickedBall){lc.flags.kickedBall=true;
    toast('Đá bóng được luôn! ⚽ Ở công viên Hồ Sen đó.',2800);lcSaveLocal();}
  }
  b.vy-=13.5*dt;b.y+=b.vy*dt;
  if(b.y<0.42){b.y=0.42;if(Math.abs(b.vy)>1.2){b.vy*=-0.55;beep(210,0.08,'sine',0.05);}else b.vy=0;}
  var bfr=Math.exp(-dt*(b.y>0.45?0.25:1.4));b.vx*=bfr;b.vz*=bfr;
  b.x+=b.vx*dt;b.z+=b.vz*dt;
  var bp={x:b.x,z:b.z};
  if(collide(bp,0.42)){
   if(Math.abs(bp.x-b.x)>Math.abs(bp.z-b.z))b.vx*=-0.62;else b.vz*=-0.62;
   b.x=bp.x;b.z=bp.z;
  }
  b.g.position.set(b.x,b.y,b.z);
  b.g.rotation.x+=b.vz*dt/0.42;b.g.rotation.z-=b.vx*dt/0.42;
 }
 /* jump + gravity (Space on foot) */
 if(lc.jumpY>0||lc.jumpV!==0){
  lc.jumpV-=13.5*dt;lc.jumpY+=lc.jumpV*dt;
  if(lc.jumpY<=0){lc.jumpY=0;lc.jumpV=0;shake=Math.min(1,shake+0.12);}
 }
 if(player&&!driving&&!creatorOpen)player.root.position.y=lc.jumpY;
 /* eaten buff: run a bit faster */
 if(!driving&&playerPos.speed>0.3&&lcNow()<lc.buffUntil){
  playerPos.x+=Math.sin(playerPos.heading)*1.15*dt;
  playerPos.z+=Math.cos(playerPos.heading)*1.15*dt;
  collide(playerPos,0.45);
 }
 /* vehicle drift: sharp turn at speed scrubs speed + smoke */
 if(driving&&Math.abs(scooterState.steer)>0.72&&Math.abs(scooterState.speed)>13){
  scooterState.speed-=scooterState.speed*0.55*dt;
  if(Math.random()<0.6)puffSmoke(scooterState.x,0.3,scooterState.z,true);
 }
 /* bumped by AI traffic while on foot: knockback + shake */
 lc.bumpCd-=dt;
 if(!driving&&started&&lc.bumpCd<=0&&!lc.inside){
  var hit=null;
  aiCars.concat(aiScooters).forEach(function(v){
   if(hit||v.speed<4)return;
   var vp=vehiclePos(v);
   if(Math.hypot(playerPos.x-vp.x,playerPos.z-vp.z)<1.5)hit={x:vp.x,z:vp.z,speed:v.speed};
  });
  if(hit){
   var hx=playerPos.x-hit.x,hz=playerPos.z-hit.z,hd=Math.max(0.3,Math.hypot(hx,hz));
   playerPos.x+=hx/hd*2.2;playerPos.z+=hz/hd*2.2;
   collide(playerPos,0.45);
   lc.jumpV=3.4;lc.jumpY=Math.max(lc.jumpY,0.05);
   shake=Math.min(1,shake+0.8);crashSound();lc.bumpCd=2.5;
   toast('Bị xe quẹt rồi! Đi trên vỉa hè cho an toàn nhé',2600);
  }
 }
 /* sitting: stay put */
 if(lc.sitting){playerPos.x=lc.sitting.x;playerPos.z=lc.sitting.z;playerPos.speed=0;}
}

/* ---------- save / restore expansion state with the account ---------- */
var lcOrigCollectSave=collectSave,lcOrigApplySave=applySave;
collectSave=function(){
 var s=lcOrigCollectSave();
 s.story={chapter:lc.story.chapter,step:lc.story.step,done:!!lc.story.done};
 s.affinity=Object.assign({},lc.affinity);
 s.history=lc.history.slice(-120);
 s.achievements=Object.keys(lc.ach);
 s.flags=Object.assign({},lc.flags);
 return s;
};
applySave=function(save){
 lcOrigApplySave(save);
 if(save){
  if(save.story)lc.story={chapter:save.story.chapter||0,step:save.story.step||0,done:!!save.story.done};
  if(save.affinity)lc.affinity=save.affinity;
  if(Array.isArray(save.history)&&save.history.length)lc.history=save.history.slice(-120);
  if(Array.isArray(save.achievements))save.achievements.forEach(function(id){lc.ach[id]=lc.ach[id]||1;});
  if(save.flags)lc.flags=Object.assign({},lc.flags,save.flags);
  lc.lastCustomers=shop?shop.customers:0;
  lc.lastDeliveries=deliveries;lc.hadShop=!!shop;
  lcSaveLocal();
 }
};

/* ---------- per-frame expansion update (called inside animate) ---------- */
function lcSpawnOwners(){
 lc.rooms.forEach(function(room){
  if(room.ownerSpawned||!room.def.owner)return;
  var gltf=MODELS[room.def.female?'female':'male'];if(!gltf)return;
  room.ownerSpawned=true;
  var ch=makeCharacter(gltf,2.45,pick([[1,1,1],[1.06,0.92,0.86],[0.9,0.96,1.08]]));
  var ox=room.def.cx-2.6,oz=room.def.cz-4.15;
  ch.root.position.set(ox,0,oz);ch.root.rotation.y=0;
  scene.add(ch.root);playAnim(ch,'idle');
  room.ownerCh=ch;
  npcs.push({ch:ch,state:'stand',ph:rand(0,6),speed:0,along:0,road:0,side:1,vertical:true,dir:1,waitT:0});
  var idle={
   'Bà Tư bán phở':'Vào trong ngồi đi cháu, phở nóng hổi đây. Quầy kia, gọi một tô nhé!',
   'Chị Mai':'Quán chị đó em, ngồi bàn gần cửa sổ là đẹp nhất. Gọi cà phê ở quầy nhé!',
   'Cô Sáu tạp hóa':'Tạp hóa cô đủ thứ: bánh mì, nước ngọt, đồ khô. Lại quầy cô tính cho!'
  }[room.def.owner]||'Mời vào quán!';
  talkNPCs.push({name:room.def.owner,x:ox,z:oz+0.9,line:idle,idle:idle,ch:ch});
 });
}
function lcSyncDoors(){
 /* own-shop door follows the player's plot */
 if(shop){
  var plot=shop.plot;
  var side={x:Math.cos(plot.ry),z:-Math.sin(plot.ry)};
  var f=plotFront(plot,2.2);
  lc.ownDoor.x=f.x+side.x*3.1;lc.ownDoor.z=f.z+side.z*3.1;
  lc.ownDoor.group.position.set(lc.ownDoor.x,0,lc.ownDoor.z);
  lc.ownDoor.group.rotation.y=plot.ry;
  lc.ownDoor.group.visible=true;
  var own=lcRoom('own');
  var label=shop.name.toUpperCase();
  if(own._signLabel!==label){
   own._signLabel=label;
   own.sign.redraw(label,SHOP_TYPES[shop.type].name.toUpperCase()+' · QUÁN CỦA BẠN',SHOP_COLORS[shop.color].css);
   own.menu.redraw('THỰC ĐƠN',SHOP_TYPES[shop.type].item+' · '+fmtMoney(shop.price),'#33241a');
  }
 }else lc.ownDoor.group.visible=false;
 /* remote-shop door at the nearest online player's plot */
 var best=null,bestD=1e9;
 for(var id in mp.remotes){
  var r=mp.remotes[id];if(!r.shop)continue;
  var pl=SHOP_PLOTS[r.shop.plotIdx];if(!pl)continue;
  var fr=plotFront(pl,2.2);
  var d=Math.hypot(playerPos.x-fr.x,playerPos.z-fr.z);
  if(d<bestD){bestD=d;best={r:r,plot:pl,front:fr};}
 }
 if(best){
  var sd={x:Math.cos(best.plot.ry),z:-Math.sin(best.plot.ry)};
  lc.remoteDoor.x=best.front.x+sd.x*3.1;lc.remoteDoor.z=best.front.z+sd.z*3.1;
  lc.remoteDoor.group.position.set(lc.remoteDoor.x,0,lc.remoteDoor.z);
  lc.remoteDoor.group.rotation.y=best.plot.ry;
  lc.remoteDoor.group.visible=true;
  lc.remoteShopId=best.r.id;
  var rr=lcRoom('remote');
  var rl=best.r.shop.name.toUpperCase();
  if(rr._signLabel!==rl){
   rr._signLabel=rl;
   rr.sign.redraw(rl,'QUÁN CỦA '+String(best.r.name).toUpperCase(),SHOP_COLORS[best.r.shop.color].css);
   rr.menu.redraw('THỰC ĐƠN',SHOP_TYPES[best.r.shop.type].item+' · '+fmtMoney(best.r.shop.price),'#33241a');
  }
 }else{lc.remoteDoor.group.visible=false;lc.remoteShopId=null;}
}
function lcPollEvents(){
 /* login / logout history */
 if(account.username&&account.username!==lc.lastUser){
  lc.lastUser=account.username;
  lcLog('login','Đăng nhập tài khoản '+account.username);
 }
 if(!account.username)lc.lastUser=null;
 /* shop opened / sales / deliveries */
 if(shop&&!lc.hadShop){
  lc.hadShop=true;lc.lastCustomers=shop.customers;
  lcLog('shop','Mở quán '+shop.name+' ('+SHOP_TYPES[shop.type].name+') tại '+shop.plot.name);
  lcAch('firstShop','Mở hàng quán đầu tiên');
 }
 if(!shop)lc.hadShop=false;
 if(shop&&shop.customers>lc.lastCustomers){
  var gained=shop.customers-lc.lastCustomers;
  lc.lastCustomers=shop.customers;
  lcLog('sale','Quán '+shop.name+' bán thêm '+gained+' lượt khách (tổng '+shop.customers+')');
  if(shop.customers>=10)lcAch('cust10','Quán đón 10 lượt khách');
  if(shop.customers>=50)lcAch('cust50','Quán đón 50 lượt khách');
 }
 if(deliveries>lc.lastDeliveries){
  lc.lastDeliveries=deliveries;
  lcLog('mission','Hoàn thành đơn giao hàng thứ '+deliveries);
  if(deliveries>=1)lcAch('firstDelivery','Giao thành công đơn đầu tiên');
  if(deliveries>=10)lcAch('del10','Giao thành công 10 đơn hàng');
 }
 if(money>=1000000)lcAch('rich1m','Có 1.000.000₫ trong túi');
 if(lcAffinityTotal()>=10)lcAch('beloved','Được cả phố yêu quý (thiện cảm 10)');
 lcCheckStory();
}
function lcFrame(dt,t){
 try{
  lc.fanBlades.forEach(function(f){f.rotation.y+=dt*7;});
  lc.doors.forEach(function(d){
   if(d.group.visible)d.group.children[0].rotation.z+=dt*1.6;
  });
  if(!started)return;
  lcSpawnOwners();
  /* walking in/out through the real door gap (rooms sit south of the
     boulevard, so they are also reachable on foot) */
  if(!driving&&!lc.inside){
   for(var ri=0;ri<lc.rooms.length;ri++){
    var rm0=lc.rooms[ri];
    if(Math.abs(playerPos.x-rm0.def.cx)<6.6&&playerPos.z<rm0.def.cz+4.6&&playerPos.z>rm0.def.cz-4.6){
     lc.inside=rm0;lc.returnPos={x:rm0.doorOut.x,z:rm0.doorOut.z,heading:0};
     rm0.roofMat.opacity=0.16;rm0.frontMats.forEach(function(m){m.opacity=0.25;});
     lc.flags['entered_'+rm0.def.id]=true;lcSaveLocal();
     toast('Trong '+rm0.def.name+' — lại quầy gọi món, ngồi bàn, ra cửa khi xong.',3400);
     break;
    }
   }
  }else if(lc.inside&&playerPos.z>lc.inside.def.cz+6.2){
   var rm1=lc.inside;lc.inside=null;lc.sitting=null;
   rm1.roofMat.opacity=1;rm1.frontMats.forEach(function(m){m.opacity=1;});
  }
  lcPhysics(dt);
  lc.pollT-=dt;
  if(lc.pollT<=0){lc.pollT=0.5;lcSyncDoors();lcPollEvents();}
  /* interior camera: closer + higher, roof/front wall already faded */
  if(lc.inside&&!creatorOpen){
   var room=lc.inside;
   var dist=lc.sitting?3.4:4.6;
   var desired=new THREE.Vector3(
    clamp(playerPos.x+Math.sin(camYaw)*dist,room.def.cx-6.2,room.def.cx+6.2),
    3.1,
    clamp(playerPos.z+Math.cos(camYaw)*dist,room.def.cz-4.2,room.def.cz+6.5));
   camPos.lerp(desired,1-Math.exp(-dt*8));
   camera.position.copy(camPos);
   camera.lookAt(playerPos.x,1.35,playerPos.z);
  }
  /* contextual prompt for expansion interactions */
  if(started&&!finished&&!dialogueOpen&&!shopPanelOpen){
   var prompt=el('prompt'),txt='';
   if(lc.sitting)txt=IS_TOUCH?'Bấm <b>ĐỨNG DẬY</b> khi nghỉ xong':'Bấm <b>E</b> đứng dậy';
   else if(lc.inside){
    var rm=lc.inside;
    if(Math.hypot(playerPos.x-rm.doorIn.x,playerPos.z-rm.doorIn.z)<2.4)
     txt=IS_TOUCH?'Bấm <b>RA NGOÀI</b>':'Bấm <b>E</b> ra ngoài phố';
    else if(Math.hypot(playerPos.x-rm.counter.x,playerPos.z-rm.counter.z)<2.6)
     txt=rm.def.id==='own'?'Bấm <b>E</b> ăn một phần của quán mình'
       :(IS_TOUCH?'Bấm <b>GỌI MÓN</b> ở quầy':'Bấm <b>E</b> gọi món ở quầy');
    else if(lcNearestSeat())txt=IS_TOUCH?'Bấm <b>NGỒI BÀN</b>':'Bấm <b>E</b> ngồi bàn nghỉ chân';
    else txt='Trong '+rm.def.name+' · quầy gọi món ở cuối quán · cửa ra sau lưng bạn';
   }else{
    var door=lcNearestDoor();
    if(door){
     var r2=lcRoom(door.roomId);
     txt=(IS_TOUCH?'Bấm <b>VÀO QUÁN</b> — ':'Bấm <b>E</b> vào trong — ')+(r2?r2.def.name:'quán');
    }
   }
   if(txt){
    if(prompt.innerHTML!==txt)prompt.innerHTML=txt;
    prompt.style.display='block';
    if(lc.sitting)el('btnAct').textContent='ĐỨNG DẬY';
    else if(lc.inside)el('btnAct').textContent=
     Math.hypot(playerPos.x-lc.inside.doorIn.x,playerPos.z-lc.inside.doorIn.z)<2.4?'RA NGOÀI':'GỌI MÓN';
    else if(lcNearestDoor())el('btnAct').textContent='VÀO QUÁN';
   }
  }
 }catch(err){
  if(!lc._errShown){lc._errShown=true;console.warn('expansion',err);}
 }
}


/* ---------- lessons from other games, applied ----------
   GTA: clear objective chip + beacon, fast travel points (Genshin),
   Play Together/Roblox: emotes, daily reward, minigame, decorate own shop,
   Animal Crossing/Stardew: day cycle, shop hours, happy hour, NPC schedule,
   Genshin: story guidance chip with distance, achievements (already above).
   No assets/music/characters copied from any other game. */
var lc2={start:Date.now(),hour:16.2,danceUntil:0,goalCd:0,lastBallZ:52,
 onboardRewarded:!!lc.flags.onboardDone,decor:0,tick:0};
['decor1','decor2','decor3'].forEach(function(k,i){if(lc.flags[k])lc2.decor=i+1;});
function lc2Hour(){
 /* 6 real minutes = 16:00 -> 22:00 sunset loop, then a new afternoon */
 return 16+((Date.now()-lc2.start)/60000)%6;
}
function lc2ClockText(){
 var h=lc2.hour,hh=Math.floor(h),mm=Math.floor((h-hh)*60);
 return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
/* --- story guidance chip + beacon (GTA/Genshin style) --- */
var lcStoryChip=document.createElement('button');
lcStoryChip.style.cssText='position:fixed;left:12px;top:'+(innerWidth<=640?214:158)+'px;z-index:40;max-width:min(320px,58vw);'+
 'text-align:left;background:rgba(20,16,28,.78);color:#fff3d9;font:700 12.5px "Segoe UI",Arial,sans-serif;'+
 'padding:8px 12px;border-radius:12px;border:1px solid rgba(255,210,150,.45);cursor:pointer;display:none;line-height:1.4';
document.body.appendChild(lcStoryChip);
lcStoryChip.addEventListener('click',function(){lcRenderStory();lcStoryUI.style.display='flex';});
var lcBeacon=new THREE.Group();
var lcBeaconRing=new THREE.Mesh(new THREE.TorusGeometry(1.5,0.12,10,36),
 lcMat(0xffd76b,0.4,{emissive:0xffa63c,emissiveIntensity:2.0}));
lcBeaconRing.rotation.x=Math.PI/2;lcBeaconRing.position.y=0.15;lcBeacon.add(lcBeaconRing);
var lcBeaconBeam=new THREE.Mesh(new THREE.CylinderGeometry(0.5,1.0,18,16,1,true),
 new THREE.MeshBasicMaterial({color:0xffc46b,transparent:true,opacity:0.28,depthWrite:false,side:THREE.DoubleSide}));
lcBeaconBeam.position.y=9;lcBeacon.add(lcBeaconBeam);
lcBeacon.visible=false;scene.add(lcBeacon);
function lcStoryTarget(){
 if(lc.story.done)return null;
 var ch=lc.story.chapter,st=lc.story.step;
 if(ch===0&&st===0)return{x:4.7,z:20.6};
 if(ch===0&&st===3)return{x:6.6,z:12};
 if(ch===1&&st===0&&lc.ownDoor.group.visible)return{x:lc.ownDoor.x,z:lc.ownDoor.z};
 if(ch===2&&st===0)return{x:-53.2,z:-49.5};
 if(ch===4&&st===0)return{x:-20,z:22.8};
 return null;
}
/* --- onboarding: first minute checklist --- */
var lcOnboard=document.createElement('div');
lcOnboard.style.cssText='position:fixed;left:50%;top:calc(64px + env(safe-area-inset-top,0px));transform:translateX(-50%);'+
 'z-index:39;background:rgba(20,16,28,.82);color:#fff3d9;font:700 12.5px "Segoe UI",Arial,sans-serif;'+
 'padding:9px 14px;border-radius:14px;border:1px solid rgba(255,210,150,.5);display:none;max-width:94vw;line-height:1.55;text-align:left';
document.body.appendChild(lcOnboard);
function lcOnboardSteps(){
 return [
  {t:'Di chuyển quanh phố (WASD / joystick)',done:!!lc.flags.moved},
  {t:'Nói chuyện với Bà Tư bán phở (cột sáng vàng)',done:!!lc.flags.talk_BaTu},
  {t:'Giao thành công 1 đơn hàng',done:deliveries>=1},
  {t:'Mở hàng quán đầu tiên (nút Mở hàng quán)',done:!!shop}];
}
/* --- emotes (Play Together style) --- */
var lcEmoteRow=document.createElement('div');
lcEmoteRow.style.cssText='position:fixed;left:50%;bottom:calc(70px + var(--bottom-padding,0px));transform:translateX(-50%);'+
 'z-index:41;display:none;gap:8px';
document.body.appendChild(lcEmoteRow);
function lcEmote(kind){
 if(!started||driving)return;
 if(kind==='wave'){
  mpSend({t:'chat',text:'👋 Xin chào mọi người!'});
  mpChatLine(mpName(),'👋 Xin chào mọi người!',true);
  lc.flags.greeted=true;lc.jumpV=3.6;lc.jumpY=Math.max(lc.jumpY,0.05);
  toast('👋 Vẫy chào mọi người!',1500);
 }else if(kind==='dance'){
  lc2.danceUntil=Date.now()+3600;lc.jumpV=4.2;lc.jumpY=Math.max(lc.jumpY,0.05);
  mpSend({t:'chat',text:'💃 Nhảy một điệu nào!'});
  toast('💃 Nhảy nào!',1800);
 }else if(kind==='heart'){
  mpSend({t:'chat',text:'❤️'});
  mpChatLine(mpName(),'❤️',true);
  lc.jumpV=3.2;lc.jumpY=Math.max(lc.jumpY,0.05);
  toast('❤️ Thả tim!',1500);
 }else if(kind==='decor'){
  lcDecorate();return;
 }
 talkSound();lcSaveLocal();lcCheckStory();
}
[['👋','wave','Vẫy chào'],['💃','dance','Nhảy'],['❤️','heart','Thả tim'],['🎨','decor','Trang trí quán']]
.forEach(function(e){
 var b=document.createElement('button');b.textContent=e[0];b.title=e[2];
 b.style.cssText='width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,210,160,.55);'+
  'background:rgba(20,16,28,.66);font-size:21px;cursor:pointer;touch-action:manipulation';
 b.addEventListener('click',function(){lcEmote(e[1]);});
 lcEmoteRow.appendChild(b);
});
addEventListener('keydown',function(e){
 if(!started||(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName)))return;
 if(e.code==='Digit1')lcEmote('wave');
 if(e.code==='Digit2')lcEmote('dance');
 if(e.code==='Digit3')lcEmote('heart');
});
/* --- decorate own interior (Animal Crossing style) --- */
var lcDecorGroup=new THREE.Group();scene.add(lcDecorGroup);
(function(){
 var cx=60,cz=-179;
 /* level 1: fairy lights */
 var l1=new THREE.Group();
 for(var i=0;i<11;i++){
  var bulb=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),
   lcMat([0xff6b5e,0xffc46b,0x7ee8c9,0xd4608c][i%4],0.4,
    {emissive:[0xff6b5e,0xffc46b,0x7ee8c9,0xd4608c][i%4],emissiveIntensity:1.8}));
  bulb.position.set(cx-5.5+i*1.1,3.05-Math.sin(i/10*Math.PI)*0.35,cz+4.55);l1.add(bulb);
 }
 lcDecorGroup.add(l1);
 /* level 2: poster + extra plants */
 var l2=new THREE.Group();
 var poster=lcSignMesh('LAIBERCITY','QUÁN NHỎ · ƯỚC MƠ LỚN','#2456a8',3.6,1.0);
 poster.mesh.position.set(cx+3.4,2.6,cz-4.78);l2.add(poster.mesh);
 [[-6.2,1.5],[6.2,1.5]].forEach(function(pp){
  lcCyl(l2,0.32,0.24,0.5,lcMat(0x2456a8,0.9),cx+pp[0],0.25,cz+pp[1],12);
  var bush=new THREE.Mesh(new THREE.SphereGeometry(0.52,12,10),lcMat(0x3a9e4e,0.95));
  bush.position.set(cx+pp[0],0.98,cz+pp[1]);bush.castShadow=true;l2.add(bush);
 });
 lcDecorGroup.add(l2);
 /* level 3: lantern row + red carpet */
 var l3=new THREE.Group();
 for(var j=0;j<5;j++){
  var lan=new THREE.Mesh(new THREE.SphereGeometry(0.3,14,10),
   lcMat(0xff3b1f,0.55,{emissive:0xd92c14,emissiveIntensity:1.1}));
  lan.scale.y=0.82;lan.position.set(cx-4.4+j*2.2,2.95,cz+1.8);l3.add(lan);
 }
 lcBox(l3,2.4,0.06,7.5,lcMat(0xb02020,0.98),cx,0.16,cz+0.8);
 lcDecorGroup.add(l3);
 lcDecorGroup.children.forEach(function(g,i){g.visible=lc2.decor>i;});
})();
function lcDecorate(){
 if(!lc.inside||lc.inside.def.id!=='own'){
  toast('🎨 Vào trong quán của bạn rồi bấm 🎨 để trang trí nội thất nhé',3400);return;
 }
 if(lc2.decor>=3){toast('Quán đã trang trí tối đa: đèn dây, tranh, cây, lồng đèn, thảm đỏ ✨',3400);return;}
 var cost=20000*(lc2.decor+1);
 if(money<cost){toast('Trang trí cấp '+(lc2.decor+1)+' cần '+fmtMoney(cost)+', bạn có '+fmtMoney(money));return;}
 money-=cost;lc2.decor++;lc.flags['decor'+lc2.decor]=true;
 lcDecorGroup.children.forEach(function(g,i){g.visible=lc2.decor>i;});
 burstConfetti(playerPos.x,playerPos.z);successSound();
 toast('🎨 Trang trí cấp '+lc2.decor+' xong! -'+fmtMoney(cost),3200);
 lcLog('decor','Trang trí nội thất quán cấp '+lc2.decor);
 lcAch('decor','Trang trí nội thất quán của mình');
 lcSaveLocal();if(account.username)saveNow(true);
}
/* --- fast travel (Genshin teleport points), small fee, brings the bike --- */
var lcTravelUI=lcMakePanel('travelUI','🌀 Điểm dịch chuyển');
var LC_TRAVEL=[
 {name:'Phố chính · Quán Phở Bà Tư',x:2,z:27},
 {name:'Chợ Trung Tâm',x:-20,z:26},
 {name:'Công viên Hồ Sen',x:60,z:47},
 {name:'Phố đi bộ',x:-60,z:-47},
 {name:'Bến sông · Chợ đêm',x:2,z:96},
 {name:'Đại lộ phía Đông',x:158,z:-20},
 {name:'Khu phố mới phía Bắc',x:-14,z:-158}];
function lcRenderTravel(){
 var body=lcTravelUI.querySelector('.lcBody');
 body.innerHTML='<div class="hint">Dịch chuyển nhanh khắp thành phố · phí 10.000₫/lượt, xe máy đi theo bạn. Đang có '+fmtMoney(money)+'.</div>'+
  LC_TRAVEL.map(function(p,i){
   return '<div class="lcItem"><b>'+escHtml(p.name)+'</b> '+
    '<button class="lcChoice" data-travel="'+i+'" style="float:right">Đi · 10.000₫</button><div style="clear:both"></div></div>';
  }).join('');
 body.querySelectorAll('[data-travel]').forEach(function(b){
  b.addEventListener('click',function(){
   var p=LC_TRAVEL[Number(b.getAttribute('data-travel'))];
   if(driving){toast('Xuống xe rồi mới dịch chuyển được');return;}
   if(lc.inside){toast('Ra khỏi quán rồi mới dịch chuyển được');return;}
   if(money<10000){toast('Cần 10.000₫ phí dịch chuyển');return;}
   money-=10000;
   playerPos.x=p.x;playerPos.z=p.z;playerPos.speed=0;
   scooterState.x=p.x+1.6;scooterState.z=p.z;scooterState.speed=0;
   camYaw=playerPos.heading+Math.PI;
   lcTravelUI.style.display='none';
   banner('🌀 '+p.name.toUpperCase(),'Dịch chuyển xong · -10.000₫',2200);
   lcLog('travel','Dịch chuyển tới '+p.name);
   lcAch('travel','Dùng điểm dịch chuyển lần đầu');
   if(account.username)saveNow(true);
  });
 });
}
var lcTravelBtn=lcMakeBtn('travelBtn','🌀 Dịch chuyển',function(){
 lcRenderTravel();lcTravelUI.style.display='flex';});
lcTravelBtn.style.top='calc('+(innerWidth<=640?348:384)+'px + env(safe-area-inset-top,0px))';
/* --- football minigame goal at Ho Sen park (Play Together style) --- */
(function(){
 var postMat=lcMat(0xf2f2f2,0.5);
 lcCyl(scene,0.09,0.09,2.2,postMat,57,1.1,44,10);
 lcCyl(scene,0.09,0.09,2.2,postMat,63,1.1,44,10);
 var bar=lcCyl(scene,0.09,0.09,6.2,postMat,60,2.2,44,10);
 bar.rotation.z=Math.PI/2;
 var s=lcSignMesh('⚽ SÚT VÀO GÔN','THƯỞNG 20.000₫','#1d7a3a',3.4,0.85);
 s.mesh.position.set(60,3.1,44);scene.add(s.mesh);
})();
/* --- shop hours + happy hour (Stardew style) --- */
var lcOrigEnterRoom=lcEnterRoom,lcOrigBuyMeal=lcBuyMeal;
lcEnterRoom=function(room,fromDoor){
 lc2.hour=lc2Hour();
 if(room.def.owner&&lc2.hour>=21.5){
  toast('🌙 '+room.def.name+' đóng cửa rồi ('+lc2ClockText()+') — mở lại lúc 16:00, chờ một lát nhé',4200);
  return;
 }
 lcOrigEnterRoom(room,fromDoor);
};
lcBuyMeal=function(room){
 lc2.hour=lc2Hour();
 var happy=lc2.hour>=17&&lc2.hour<18&&room.def.owner;
 if(happy){
  var old=room.def.price;room.def.price=Math.round(old*0.8);
  toast('🎉 Giờ vàng 17–18h: giảm 20%!',2200);
  lcOrigBuyMeal(room);room.def.price=old;return;
 }
 lcOrigBuyMeal(room);
};
/* --- NPC daily schedule: neighbours move by in-game hour --- */
var LC_SCHEDULE=[
 {name:'Cô Lan',spots:[{until:18,x:24.5,z:-13.5},{until:22,x:-53,z:-45}]},
 {name:'Anh Tuấn bến sông',spots:[{until:18.5,x:3.2,z:100.5},{until:22,x:-16,z:25}]},
 {name:'Chú Ba sửa xe',spots:[{until:19,x:-4.7,z:26.5},{until:22,x:10,z:16}]}];
function lcScheduleNPCs(){
 LC_SCHEDULE.forEach(function(sch){
  var npc=null;
  for(var i=0;i<talkNPCs.length;i++)if(talkNPCs[i].name===sch.name){npc=talkNPCs[i];break;}
  if(!npc||!npc.ch)return;
  var spot=sch.spots[sch.spots.length-1];
  for(var j=0;j<sch.spots.length;j++)if(lc2.hour<sch.spots[j].until){spot=sch.spots[j];break;}
  var d=Math.hypot(npc.x-spot.x,npc.z-spot.z);
  if(d>28){npc.x=spot.x;npc.z=spot.z;} /* họ đi xe buýt qua khu khác */
  else if(d>0.4){
   npc.x+=(spot.x-npc.x)*0.08;npc.z+=(spot.z-npc.z)*0.08;
   playAnim(npc.ch,'walk');
  }else playAnim(npc.ch,'idle');
  npc.ch.root.position.set(npc.x,0,npc.z);
 });
}
/* --- daily login reward (once per real day, tracked in history) --- */
function lcDailyReward(){
 if(!started)return;
 var today=new Date().toLocaleDateString('vi-VN');
 var got=lc.history.some(function(h){return h.kind==='daily'&&h.text.indexOf(today)>=0;});
 if(got)return;
 money+=50000;
 banner('🎁 QUÀ ĐĂNG NHẬP HẰNG NGÀY +50.000₫','Chào buổi chiều mới ở Laibercity! Mai vào lại nhận tiếp nhé.',4200);
 coinSound();
 lcLog('daily','Nhận quà đăng nhập hằng ngày '+today+' · +50.000₫');
 if(account.username)saveNow(true);
}
/* --- module tick --- */
setInterval(function(){
 lc2.tick++;
 lc2.hour=lc2Hour();
 var show=started&&!finished;
 lcEmoteRow.style.display=show?'flex':'none';
 lcTravelBtn.style.display=show?'block':'none';
 if(!show){lcStoryChip.style.display='none';lcOnboard.style.display='none';lcBeacon.visible=false;return;}
 /* day cycle lighting: warm sunset -> deeper dusk, never too dark */
 var dusk=clamp((lc2.hour-16)/6,0,1);
 sun.intensity=3.35-dusk*1.15;
 renderer.toneMappingExposure=1.07-dusk*0.14;
 scene.fog.color.setHSL(0.05-dusk*0.03,0.55,0.52-dusk*0.14);
 /* dance spin */
 if(Date.now()<lc2.danceUntil&&!driving){
  playerPos.heading+=0.32;
  if(lc.jumpY<=0){lc.jumpV=3.8;lc.jumpY=0.05;}
 }
 /* football goal detection */
 if(lc.ball){
  var b=lc.ball;
  if(lc2.lastBallZ>=44.4&&b.z<44.4&&Math.abs(b.x-60)<3&&b.y<2.3&&Date.now()>lc2.goalCd){
   lc2.goalCd=Date.now()+60000;money+=20000;
   banner('⚽ VÀO GÔN! +20.000₫','Sút đẹp lắm! Chờ 1 phút rồi sút tiếp nhận thưởng nhé.',3200);
   successSound();burstConfetti(60,44);
   lcLog('minigame','Đá bóng vào khung thành công viên Hồ Sen · +20.000₫');
   lcAch('goal','Đá bóng vào khung thành');
   if(account.username)saveNow(true);
  }
  lc2.lastBallZ=b.z;
 }
 if(lc2.tick%10!==0)return; /* below: twice a second */
 if(playerPos.speed>0.5||driving)lc.flags.moved=true;
 lcDailyReward();
 lcScheduleNPCs();
 /* onboarding checklist */
 var steps=lcOnboardSteps();
 var allDone=steps.every(function(s){return s.done;});
 if(!lc.flags.onboardDone){
  lcOnboard.style.display='block';
  lcOnboard.innerHTML='<b>🌇 1 phút đầu ở Laibercity</b><br>'+steps.map(function(s){
   return (s.done?'✅':'⬜')+' '+escHtml(s.t);}).join('<br>');
  if(allDone){
   lc.flags.onboardDone=true;money+=30000;
   banner('🎉 XONG HƯỚNG DẪN +30.000₫','Giờ tự do lập nghiệp: cốt truyện 📖, mở quán, vào quán hàng xóm, gặp mọi người online!',4600);
   lcLog('onboard','Hoàn thành hướng dẫn người mới · +30.000₫');
   lcSaveLocal();if(account.username)saveNow(true);
   setTimeout(function(){lcOnboard.style.display='none';},4000);
  }
 }else lcOnboard.style.display='none';
 /* story chip + beacon */
 var step=lcStoryStep();
 if(step){
  var target=lcStoryTarget();
  var distTxt='';
  if(target&&!lc.inside){
   var dd=Math.round(Math.hypot(playerPos.x-target.x,playerPos.z-target.z));
   distTxt=' · còn '+dd+' m (cột sáng vàng)';
   lcBeacon.position.set(target.x,0,target.z);lcBeacon.visible=true;
   lcBeaconRing.rotation.z+=0.4;
  }else lcBeacon.visible=false;
  lcStoryChip.style.display='block';
  lcStoryChip.innerHTML='📖 <b>Chương '+(lc.story.chapter+1)+'</b> · '+escHtml(step.text)+distTxt+
   '<br>🕐 '+lc2ClockText()+(lc2.hour>=17&&lc2.hour<18?' · 🎉 Giờ vàng giảm 20% quán NPC':'')+
   (lc2.hour>=21.5?' · 🌙 Quán NPC sắp đóng':'');
 }else{
  lcBeacon.visible=false;
  lcStoryChip.style.display='block';
  lcStoryChip.innerHTML='🏆 Đã xong cốt truyện · 🕐 '+lc2ClockText()+'<br>Chơi tự do: mở rộng quán, giúp hàng xóm, online cùng bạn bè!';
 }
},50);
