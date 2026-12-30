// Đồ hoạ nâng cao cho Quán Cơm Tấm Cô Ba. Chỉ lo phần nhìn, không đụng luật chơi hay đồng bộ mạng.
import * as THREE from 'three';
import {createWorld} from './thegioi.js';
import {RoomEnvironment} from './vendor/jsm/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from './vendor/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from './vendor/jsm/utils/BufferGeometryUtils.js';
import {EffectComposer} from './vendor/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from './vendor/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from './vendor/jsm/postprocessing/OutputPass.js';

// ---------- mức đồ hoạ
const TIER={
 cao:{pr:2,shadow:2048,bloom:true,dust:true},
 vua:{pr:1.5,shadow:1024,bloom:false,dust:true},
 nhe:{pr:1,shadow:0,bloom:false,dust:false}};
const ORDER=['cao','vua','nhe'];
const LABEL={auto:'Tự động',cao:'Cao',vua:'Vừa',nhe:'Nhẹ'};
const KEY='comtam_dohoa';

// ---------- công thức vật liệu theo tên đặt trong Blender. cc = clearcoat (lớp bóng), ccr = độ nhám lớp bóng
const MAT={
 Inox:{metalness:.75,roughness:.36,env:1.1},Khay:{metalness:.8,roughness:.3,env:1.1},
 'Material.001':{metalness:.7,roughness:.32,env:1.1},CuaCuon:{metalness:.5,roughness:.45},
 Dia:{roughness:.35,cc:1,ccr:.06},ChenNM:{roughness:.35,cc:1,ccr:.06},TuTrang:{roughness:.45,cc:.6,ccr:.2},MayLanh:{roughness:.5,cc:.4,ccr:.3},
 NapXanh:{roughness:.4,cc:.8,ccr:.12},BangDo:{roughness:.5,cc:.5,ccr:.25},
 Wood:{metalness:0,roughness:.42,cc:.5,ccr:.25},WoodLight:{metalness:0,roughness:.42,cc:.5,ccr:.25},
 ThungGH:{roughness:.5,cc:.4,ccr:.3},ThungRac:{roughness:.5,cc:.3,ccr:.3},ThungRacNap:{roughness:.5,cc:.3,ccr:.3},
 BepGas:{metalness:.3,roughness:.3,cc:.6,ccr:.15},Kinh:{metalness:.2,roughness:.08,env:1.6},
 brownDark:{roughness:.5,cc:.9,ccr:.22},brownLight:{roughness:.5,cc:.9,ccr:.22},
 Song_brownDark:{roughness:.5,cc:.5,ccr:.3},Song_brownLight:{roughness:.5,cc:.5,ccr:.3},
 Chay_brownDark:{roughness:1},Chay_brownLight:{roughness:1},
 ChaTrung:{roughness:.45,cc:.8,ccr:.2},NuocMam:{roughness:.15,cc:1,ccr:.04},
 LaCay:{roughness:.6,cc:.25,ccr:.4},NonLa:{roughness:.7}};

export function createGfx({renderer,scene,camera,sun,hemi,isTouch}){
 const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const qs=new URLSearchParams(location.search).get('dohoa');
 let pref='auto';try{pref=localStorage.getItem(KEY)||'auto'}catch(e){}
 if(qs&&(TIER[qs]||qs==='auto'))pref=qs;if(!LABEL[pref])pref='auto';
 let tier=pref==='auto'?(isTouch?'vua':'cao'):pref,night=false,rain=false,time=0,composer=null,bloom=null;

 // phản chiếu môi trường: inox, đĩa sứ, mỡ bóng đều cần có gì đó để soi
 const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;pm.dispose();
 const envMats=new Map();
 const world=createWorld({scene,envMats,isLite:()=>tier==='nhe'});
 const setEnv=k=>{for(const[m,b] of envMats)m.envMapIntensity=b*k};

 // ---------- vật liệu
 const cache=new Map();
 function upgrade(m){
  if(!m||!m.isMeshStandardMaterial)return m;if(cache.has(m))return cache.get(m);
  const r=MAT[m.name];let o=m;
  if(r&&r.cc){o=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(o,m);o.defines={STANDARD:'',PHYSICAL:''};o.clearcoat=r.cc;o.clearcoatRoughness=r.ccr}
  if(r){if(r.roughness!==undefined)o.roughness=r.roughness;if(r.metalness!==undefined)o.metalness=r.metalness}
  if(m.name==='GachVia')tileFloor(o);
  if(m.name==='TuongVang')wallShade(o);
  if(m.name==='GachVia'||m.name==='NhuaDuong')world.wetten(o);
  envMats.set(o,(r&&r.env)||.45);cache.set(m,o);cache.set(o,o);return o}
 function upgradeTree(root){root.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(upgrade):upgrade(o.material)})}
 function worldPosShader(m,key,body){
  m.onBeforeCompile=s=>{
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}').replace('#include <color_fragment>','#include <color_fragment>\n'+body)};
  m.customProgramCacheKey=()=>key}
 // mỗi viên gạch lệch màu một chút, mép viên tối hơn: nền hết cảm giác phẳng lì
 const tileFloor=m=>{m.roughness=.62;worldPosShader(m,'gach','vec2 tc=floor(vWp.xz),tf=abs(fract(vWp.xz)-.5);float te=smoothstep(.40,.5,max(tf.x,tf.y));diffuseColor.rgb*=(.93+.13*h21(tc))*(1.-.16*te);')};
 const wallShade=m=>worldPosShader(m,'tuong','float wy=clamp(vWp.y/4.6,0.,1.);diffuseColor.rgb*=mix(.74,1.04,smoothstep(0.,.55,wy));');

 // ---------- bóng tiếp đất
 const blobTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const g=x.createRadialGradient(64,64,4,64,64,64);
  g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.35,'rgba(0,0,0,.62)');g.addColorStop(.7,'rgba(0,0,0,.16)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
 const blobGeo=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const blobMats={};
 function blob(w,d,op){const k=op.toFixed(2);const m=blobMats[k]||(blobMats[k]=new THREE.MeshBasicMaterial({map:blobTex,color:'#1a0d05',transparent:true,opacity:op,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  const b=new THREE.Mesh(blobGeo,m);b.scale.set(w,1,d);b.renderOrder=1;b.name='BongTiepDat';return b}

 // ---------- dựng thêm chi tiết cho quán
 const bulbs=[];let halo=null,grillLight=null,lampL=null,lampR=null,coals=null,signMat=null,bulbMats=[];
 const add=(geo,mat,x,y,z,cast=true)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=true;scene.add(m);return m};
 function std(name,color,roughness,metalness=0,env=.45){const m=new THREE.MeshStandardMaterial({color,roughness,metalness});m.name=name;envMats.set(m,env);return m}

 function shop(quan,monan,M,food,chars,walker){
  dress(chars[3]);
  upgradeTree(quan);upgradeTree(monan);chars.forEach(upgradeTree);
  const boxes=[],ge=new THREE.Box3(),sz=new THREE.Vector3(),ce=new THREE.Vector3();
  quan.traverse(o=>{if(!o.isMesh)return;const n=o.name;
   if(/^(Ron_|San|Duong|VachDuong|LeDuong|Tuong|Chu|Bi\d|Cha\d|BepGas_lua)/.test(n))o.castShadow=false;
   if(/^BongDen/.test(n)){o.castShadow=false;const p=new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);bulbs.push({p,c:o.material.color.clone(),o});if(!bulbMats.includes(o.material))bulbMats.push(o.material)}
   if(o.material.name==='ChuVang')signMat=o.material;
   if(/^(Quay|BanTopping|BepGas$|XeCom|TuThit$)/.test(n)&&!/_/.test(n))boxes.push(o)});
  bulbs.sort((a,b)=>a.p.x-b.p.x);
  counters(boxes,ge,sz,ce);wire();
  // đèn: số lượng cố định cho mọi ca để không phải biên dịch lại shader giữa chừng
  const g=M.GRILL_SLOT_1.clone().lerp(M.GRILL_SLOT_4,.5);
  grillLight=new THREE.PointLight('#ff6a1f',0,4.5,1.6);grillLight.position.set(g.x,g.y+.45,g.z+.35);scene.add(grillLight);
  lampL=new THREE.PointLight('#ffb765',0,11,1.5);lampL.position.set(-3.4,3.1,.6);scene.add(lampL);
  lampR=new THREE.PointLight('#ffb765',0,11,1.5);lampR.position.set(4.2,3.1,.6);scene.add(lampR);
  const lo=quan.getObjectByName('Barbecue'),lb=new THREE.Box3();if(lo)lb.setFromObject(lo);else lb.setFromCenterAndSize(g,new THREE.Vector3(.8,.1,.4));
  const x0=Math.max(lb.min.x+.07,g.x-.43),x1=Math.min(lb.max.x-.07,g.x+.43),tm=emberTex();
  coals=new THREE.Mesh(new THREE.BoxGeometry(x1-x0,.02,.26),new THREE.MeshStandardMaterial({color:'#1c0d08',emissive:'#ffffff',emissiveMap:tm,emissiveIntensity:1,roughness:1}));coals.position.set((x0+x1)/2,g.y-.03,g.z);scene.add(coals);
  // bàn: ly trà đá + bóng tiếp đất (đặt trong vùng bàn để ẩn/hiện theo bàn)
  const ly=new THREE.CylinderGeometry(.062,.048,.17,18,1,true),tra=new THREE.CylinderGeometry(.056,.045,.125,18),da=new THREE.BoxGeometry(.045,.045,.045);
  const kinh=new THREE.MeshPhysicalMaterial({color:'#eaf6ff',transparent:true,opacity:.34,roughness:.04,clearcoat:1,clearcoatRoughness:.02,side:THREE.DoubleSide,depthWrite:false});envMats.set(kinh,2);
  const mTra=new THREE.MeshPhysicalMaterial({color:'#b5651d',roughness:.12,clearcoat:1,clearcoatRoughness:.03,emissive:'#5a2a05',emissiveIntensity:.35});envMats.set(mTra,.8);
  const mDa=new THREE.MeshPhysicalMaterial({color:'#ffffff',transparent:true,opacity:.75,roughness:.1,clearcoat:1});envMats.set(mDa,1.2);
  for(let i=1;i<=6;i++){const t=M['TABLE_'+i],y=t.y+.055;
   const x=t.x+.4,z=t.z-.08;
   const l=add(ly,kinh,x,y+.085,z,false);l.renderOrder=3;add(tra,mTra,x,y+.066,z,false);
   const d1=add(da,mDa,x-.015,y+.13,z+.012,false),d2=add(da,mDa,x+.02,y+.128,z-.016,false);d1.rotation.set(.4,.6,.2);d2.rotation.set(.1,1.1,.5);
   const nm=food('nuocmam');nm.scale.multiplyScalar(1.5);nm.position.set(t.x-.42,y,t.z-.1);scene.add(nm);
   const b=blob(1.75,1.2,.42);b.position.set(t.x,.012,t.z);scene.add(b);
   const s=M['SEAT_'+i],b2=blob(.75,.7,.5);b2.position.set(s.x,.013,Math.min(s.z,t.z+1));scene.add(b2)}
  for(const[x,z,w] of [[-7.6,-3.6,1.5],[8.4,-3.6,1.5],[-7.6,4.3,1.5],[5.4,-3.2,1.1]]){const b=blob(w,w,.5);b.position.set(x,.012,z);scene.add(b)}
  const row=blob(12.6,2.3,.55);row.position.set(-.6,.011,-3.1);scene.add(row);
  world.build(quan,M,walker,bulbs,blob);
  setQuality(tier);look(0)}

 // quầy: khối hộp -> thân bo góc + mặt bàn nhô ra + chân lùi vào + khe cửa thật + tay nắm
 function counters(list,bx,sz,ce){
  // gộp các mảnh cùng vật liệu thành một lưới để giảm số lệnh vẽ
  const lots=new Map();const add=(geo,mat,x,y,z,cast=true)=>{const k=mat.uuid+cast;if(!lots.has(k))lots.set(k,{mat,cast,g:[]});const q=geo.index?geo.toNonIndexed():geo;q.translate(x,y,z);lots.get(k).g.push(q)};
  const mq=std('MatQuay','#c4ccd2',.28,.8,1.2);
  const toe=std('ChanQuay','#1b1b1d',.8),gap=std('KheCua','#17181a',.9),tay=std('TayNam','#c9ced3',.25,.9,1.2);
  for(const o of list){bx.setFromObject(o);bx.getSize(sz);bx.getCenter(ce);const top=bx.max.y,front=bx.max.z,mat=o.material,cooler=/TuThit/.test(o.name);
   o.visible=false;const h=top-.1;
   add(new RoundedBoxGeometry(sz.x-.012,h-(cooler?0:.05),sz.z-.03,3,.03),mat,ce.x,.1+(h-(cooler?0:.05))/2,ce.z);
   add(new THREE.BoxGeometry(sz.x-.08,.1,sz.z-.14),toe,ce.x,.05,ce.z,false);
   if(cooler)continue;
   add(new RoundedBoxGeometry(sz.x+.004,.055,sz.z+.07,3,.018),mat.name==='GoXeCom'?mat:mq,ce.x,top-.0275,ce.z+.02);
   const n=sz.x>.85?2:1,pw=(sz.x-.09)/n,ph=h-.19;
   add(new THREE.BoxGeometry(sz.x-.07,ph+.03,.01),gap,ce.x,.14+ph/2,front-.014,false);
   for(let i=0;i<n;i++){const x=ce.x-(sz.x-.09)/2+pw*(i+.5);
    add(new RoundedBoxGeometry(pw-.028,ph,.035,3,.014),mat,x,.14+ph/2,front-.002);
    const side=n===2?(i?-1:1):1;add(new THREE.CapsuleGeometry(.011,.15,4,8),tay,x+side*(pw/2-.075),.14+ph*.72,front+.034,false)}}
  for(const l of lots.values()){const m=new THREE.Mesh(mergeGeometries(l.g),l.mat);m.castShadow=l.cast;m.receiveShadow=true;m.name='QuayGop';scene.add(m)}}

 // than hồng: đốm sáng tối xen kẽ, có thanh vỉ
 function emberTex(){const c=document.createElement('canvas');c.width=256;c.height=96;const x=c.getContext('2d');x.fillStyle='#3a0d02';x.fillRect(0,0,256,96);
  for(let i=0;i<90;i++){const a=(i*67.3)%256,b=(i*41.9)%96,r=6+(i*7)%11,g=x.createRadialGradient(a,b,0,a,b,r);g.addColorStop(0,i%3?'rgba(255,92,18,.75)':'rgba(255,170,60,.8)');g.addColorStop(1,'rgba(120,20,0,0)');x.fillStyle=g;x.fillRect(a-r,b-r,2*r,2*r)}
  x.fillStyle='#070302';for(let i=0;i<256;i+=16)x.fillRect(i,0,5,96);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}

 function wire(){if(bulbs.length<2)return;const pts=bulbs.map(b=>b.p.clone().add(new THREE.Vector3(0,.13,0)));
  const w=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),120,.012,5),std('DayDien','#1c1c1e',.7));scene.add(w);
  const cap=new THREE.InstancedMesh(new THREE.CylinderGeometry(.034,.042,.07,10),std('DuiDen','#26262a',.5),bulbs.length),mx=new THREE.Matrix4();
  bulbs.forEach((b,i)=>cap.setMatrixAt(i,mx.makeTranslation(b.p.x,b.p.y+.105,b.p.z)));scene.add(cap);
  const pos=[],col=[];for(const b of bulbs){pos.push(b.p.x,b.p.y,b.p.z);col.push(b.c.r,b.c.g,b.c.b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,.9)');r.addColorStop(.25,'rgba(255,255,255,.35)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,64,64);
  halo=new THREE.Points(g,new THREE.PointsMaterial({map:new THREE.CanvasTexture(c),size:.95,vertexColors:true,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));halo.renderOrder=4;scene.add(halo)}

 // ---------- ánh sáng theo ca
 function look(i){night=i===3;rain=i===2;const dusk=rain?.35:0;
  hemi.intensity=night?.6:rain?.5:.62;hemi.color.set(night?'#93a4e0':rain?'#b9c9dc':'#ffffff');hemi.groundColor.set(night?'#5a3a28':'#b08a60');
  if(night){sun.color.set('#8fa6ff');sun.intensity=1.1}
  sun.position.set(...[[-13,10.5,8],[-5,18,7],[-4,18,9],[-8,16,10]][i]);
  world.look(i);
  sun.shadow.radius=night?5:2.5;setEnv(night?.5:rain?.55:.85);
  if(lampL){lampL.intensity=lampR.intensity=night?14:rain?8:0}
  for(const m of bulbMats)m.emissiveIntensity=night?1.9:rain?1.4:.35;
  if(halo){halo.material.opacity=night?.55:dusk;halo.visible=night||rain}
  if(signMat){signMat.emissive.set('#ffb21a');signMat.emissiveIntensity=night?.9:rain?.45:.12}}

 // ---------- chuyển động: người nghiêng theo quán tính bằng lò xo có giảm chấn
 function rig(holder,o){const tilt=new THREE.Group();tilt.add(o);holder.add(tilt);holder.add(blob(1.05,.95,.6));holder.children[1].position.y=.016;
  return{tilt,px:null,pz:0,pry:0,v:0,pitch:0,vp:0,roll:0,vr:0,yaw:0,dust:0}}
 // ---------- trang phục
 // shipper: mô hình gốc chỉ có một màu, tô lại theo xương: áo khoác cam, quần jean, giày, da, vạch phản quang
 function dress(root){root.traverse(o=>{if(!o.isSkinnedMesh)return;const g=o.geometry,P=g.attributes.position,J=g.attributes.skinIndex,W=g.attributes.skinWeight,a=new Float32Array(P.count*3),c=new THREE.Color();
   const C={ao:'#e8651a',quan:'#2c3f63',giay:'#23211f',da:'#d49a74',soc:'#f4f1dc',co:'#b84c10'};
   for(let i=0;i<P.count;i++){let b=0,w=-1;for(let k=0;k<4;k++)if(W.getComponent(i,k)>w){w=W.getComponent(i,k);b=J.getComponent(i,k)}
    const n=o.skeleton.bones[b].name,y=P.getY(i),z=Math.abs(P.getZ(i));let k='ao';
    if(/Toe|Foot/.test(n)||y<.1)k='giay';else if(/Leg/.test(n)||(/Hips/.test(n)&&y<.98))k='quan';else if(/Hand/.test(n))k='da';else if(/Head|Neck/.test(n))k=y>1.47?'da':'co';
    else if((y>1.12&&y<1.18&&z<.24)||(z>.42&&z<.48))k='soc';
    c.set(C[k]);a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}
   g.setAttribute('color',new THREE.BufferAttribute(a,3));const m=o.material.clone();m.name='ShipperAo';m.vertexColors=true;m.color.set('#ffffff');m.metalness=0;m.roughness=.7;o.material=m})}
 const UMB=['#d8433b','#2f7fb8','#e9b32f','#3f9a6b','#8c5bb0','#e77aa0'];let umbN=0,umbGeo=null,bagGeo=null,coatGeo=null;
 const nem=(geo,color)=>{const n=geo.attributes.position.count,c=new THREE.Color(color),a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}geo.setAttribute('color',new THREE.BufferAttribute(a,3));return geo};
 const umbMats=UMB.map(c=>new THREE.MeshStandardMaterial({color:c,vertexColors:true,roughness:.4,side:THREE.DoubleSide,flatShading:true}));
 const coatMat=new THREE.MeshPhysicalMaterial({color:'#4a9fd8',transparent:true,opacity:.86,roughness:.35,clearcoat:.7,clearcoatRoughness:.2,side:THREE.DoubleSide});coatMat.envMapIntensity=.6;
 const bagMat=new THREE.MeshPhysicalMaterial({color:'#2f8f5b',roughness:.55,clearcoat:.4,clearcoatRoughness:.3});bagMat.envMapIntensity=.5;
 function coat(){if(!coatGeo)coatGeo=new THREE.LatheGeometry([[.1,1.5],[.2,1.44],[.29,1.32],[.36,1.02],[.45,.66]].map(p=>new THREE.Vector2(...p)),18);const m=new THREE.Mesh(coatGeo,coatMat);m.castShadow=true;return m}
 function outfit(key,r){
  if(/^khach/.test(key)){if(!umbGeo){const top=nem(new THREE.ConeGeometry(.72,.3,8,1,true).toNonIndexed(),'#ffffff').translate(0,2.28,0),pole=nem(new THREE.CylinderGeometry(.013,.013,1.05,6).toNonIndexed(),'#555555').translate(0,1.85,0);umbGeo=mergeGeometries([top,pole])}
   r.umb=new THREE.Mesh(umbGeo,umbMats[umbN++%UMB.length]);r.umb.castShadow=true;r.umb.position.set(.12,0,.05);r.umb.visible=false;r.u=0;r.tilt.add(r.umb)}
  if(key==='shipper'){if(!bagGeo)bagGeo=new RoundedBoxGeometry(.4,.42,.26,3,.04);const b=new THREE.Mesh(bagGeo,bagMat);b.position.set(0,1.2,-.3);b.castShadow=true;r.tilt.add(b);r.coat=coat();r.coat.visible=false;r.tilt.add(r.coat)}}
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 function move(holder,r,dt){if(!r||dt<=0)return;const p=holder.position,ry=holder.rotation.y;world.near(p);
  if(r.px===null){r.px=p.x;r.pz=p.z;r.pry=ry}
  const dx=p.x-r.px,dz=p.z-r.pz,dist=Math.hypot(dx,dz);r.px=p.x;r.pz=p.z;
  const sp=dist>1?0:Math.min(6,dist/dt),dy=wrap(ry-r.pry);r.pry=ry;
  if(r.umb){const on=rain&&sp>.2?1:0;r.u+=(on-r.u)*Math.min(1,dt*(on?9:4));r.umb.visible=r.u>.03;r.umb.scale.set(Math.max(.12,r.u),1,Math.max(.12,r.u))}
  if(r.coat)r.coat.visible=rain;
  if(reduce)return;
  const acc=(sp-r.v)/dt;r.v+=(sp-r.v)*Math.min(1,dt*14);
  r.yaw=Math.max(-2.4,Math.min(2.4,wrap(r.yaw-dy)));r.yaw*=Math.exp(-13*dt);
  // lấy đà thì chúi, dừng thì ngả ngược lại, quẹo thì nghiêng
  const tp=Math.max(-.2,Math.min(.26,r.v*.03+Math.max(-60,Math.min(60,acc))*.0022)),tr=Math.max(-.2,Math.min(.2,r.yaw*.2*Math.min(1,r.v/2)));
  const K=170,C=15;r.vp+=((tp-r.pitch)*K-r.vp*C)*dt;r.pitch+=r.vp*dt;r.vr+=((tr-r.roll)*K-r.vr*C)*dt;r.roll+=r.vr*dt;
  r.tilt.rotation.set(r.pitch,r.yaw,r.roll);
  if(TIER[tier].dust&&r.v>2.6){r.dust-=dt;if(r.dust<=0){r.dust=.13;puffDust(p)}}}

 const dust=[];
 function puffDust(p){let d=dust.find(d=>d.life<=0);if(!d){if(dust.length>=16)return;d={m:new THREE.Mesh(blobGeo,new THREE.MeshBasicMaterial({map:blobTex,color:'#fff3dc',transparent:true,opacity:0,depthWrite:false})),life:0};d.m.renderOrder=2;scene.add(d.m);dust.push(d)}
  d.life=.45;d.m.position.set(p.x+(Math.random()-.5)*.2,.03,p.z+(Math.random()-.5)*.2)}

 // món vừa đặt xuống nảy nhẹ một cái
 const pops=[];
 function pop(m){if(!m||reduce)return m;pops.push({m,s:m.scale.clone(),t:0});return m}

 // ---------- mức đồ hoạ
 function setQuality(t){tier=t;const q=TIER[t];renderer.setPixelRatio(Math.min(devicePixelRatio,q.pr));renderer.setSize(innerWidth,innerHeight);
  sun.castShadow=q.shadow>0;if(q.shadow&&sun.shadow.mapSize.x!==q.shadow){sun.shadow.mapSize.set(q.shadow,q.shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}}
  if(q.bloom&&!composer){const rt=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});composer=new EffectComposer(renderer,rt);composer.addPass(new RenderPass(scene,camera));bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.38,.55,1);composer.addPass(bloom);composer.addPass(new OutputPass())}
  if(!q.bloom&&composer){composer.dispose();bloom.dispose();composer=null;bloom=null}
  resize()}
 function resize(){if(composer){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight)}}
 // tự hạ mức khi máy đuối: trung bình dưới 38 khung/giây trong 3 giây
 let fN=0,fT=0,warm=0;
 function watch(raw){if(pref!=='auto'||raw>.25){fN=fT=0;return}warm+=raw;if(warm<2)return;fN++;fT+=raw;if(fT<3)return;const fps=fN/fT;fN=fT=0;const i=ORDER.indexOf(tier);if(fps<38&&i<2){setQuality(ORDER[i+1]);warm=0}}
 function cycle(){const L=['auto',...ORDER];pref=L[(L.indexOf(pref)+1)%4];try{localStorage.setItem(KEY,pref)}catch(e){}warm=0;setQuality(pref==='auto'?(isTouch?'vua':'cao'):pref);return LABEL[pref]}

 function update(dt,cooking,prog){time+=dt;world.update(dt,prog||0);
  if(grillLight){const f=.82+.12*Math.sin(time*11)+.08*Math.sin(time*23.7+1.3),k=.45+.55*Math.min(1,cooking/2);grillLight.intensity=f*k*(night?6:1.6);coals.material.emissiveIntensity=f*k*(night?1.5:.55)}
  for(const d of dust)if(d.life>0){d.life-=dt;const k=Math.max(0,d.life/.45);d.m.scale.setScalar(.25+(1-k)*.4);d.m.material.opacity=k*.5}
  for(let i=pops.length-1;i>=0;i--){const q=pops[i];q.t+=dt;const u=Math.min(1,q.t/.28),e=1+.32*Math.sin(u*Math.PI*2.2)*(1-u)*(u<.25?-1:1)*.6;q.m.scale.set(q.s.x*(2-e),q.s.y*e,q.s.z*(2-e));if(u>=1){q.m.scale.copy(q.s);pops.splice(i,1)}}}
 function render(){if(composer&&night)composer.render();else renderer.render(scene,camera)}
 const api={shop,look,rig,outfit,move,pop,update,render,resize,watch,cycle,label:()=>LABEL[pref],info:()=>({tier,pref,night,bloom:!!composer,calls:renderer.info.render.calls,tris:renderer.info.render.triangles,programs:renderer.info.programs.length})};
 window.__gfx=api;return api}
