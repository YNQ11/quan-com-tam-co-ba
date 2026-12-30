// Thế giới quanh quán: nhà phố, vỉa hè, xe chạy ngang, chim sẻ, vũng nước sau mưa, bầu trời theo ca.
// Chỉ để nhìn, không có va chạm và không ảnh hưởng luật chơi.
import * as THREE from 'three';
import {mergeGeometries} from './vendor/jsm/utils/BufferGeometryUtils.js';

const SKY=[['#6fb7ee','#ffe3bd','#f3dcc0'],['#4aa3ea','#cfeaff','#d6e6ee'],['#0b1130','#4a2f63','#2a2140']]; // đỉnh trời, chân trời, sương
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

export function createWorld({scene,envMats,isLite}){
 let night=false,shift=0,time=0;
 // gộp mọi khối tĩnh vào một lưới, màu nằm ở đỉnh: cả dãy phố chỉ tốn một lệnh vẽ
 const lot=[],lit=[];
 function put(geo,color,x,y,z,to=lot,ry=0){const g=geo.index?geo.toNonIndexed():geo.clone();if(ry)g.rotateY(ry);g.translate(x,y,z);g.deleteAttribute('uv');
  const c=new THREE.Color(color),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}g.setAttribute('color',new THREE.BufferAttribute(a,3));to.push(g)}
 const box=(c,w,h,d,x,y,z,to)=>put(new THREE.BoxGeometry(w,h,d),c,x,y,z,to);
 let birds=null,bikes=[],signs=[],winMat=null,streaks=null;

 function sign(txt,bg,fg,w,h,x,y,z){const c=document.createElement('canvas');c.width=512;c.height=Math.round(512*h/w);const k=c.getContext('2d');k.fillStyle=bg;k.fillRect(0,0,c.width,c.height);k.strokeStyle=fg;k.lineWidth=10;k.strokeRect(12,12,c.width-24,c.height-24);
  k.fillStyle=fg;k.textAlign='center';k.textBaseline='middle';let s=c.height*.52;do{k.font=`800 ${s}px "Baloo 2",sans-serif`;s-=4}while(k.measureText(txt).width>c.width*.84&&s>12);k.fillText(txt,c.width/2,c.height*.54);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;const m=new THREE.MeshStandardMaterial({map:t,emissiveMap:t,emissive:'#ffffff',emissiveIntensity:0,roughness:.6});envMats.set(m,.3);signs.push(m);
  const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,.1),m);o.position.set(x,y,z);scene.add(o)}

 // một căn nhà ống: tầng trệt có cửa cuốn + bạt sọc, tầng trên cửa sổ và ban công
 function house(x0,w,h,wall,trim,awn){const x=x0+w/2,zf=-4.3;
  box(wall,w-.06,h,3.4,x,h/2,zf-1.7);box(trim,w,.16,3.6,x,h+.06,zf-1.7);box(trim,w,.14,.24,x,3.05,zf+.06);
  for(let i=0;i<9;i++)box('#7d878d',w*.72,.2,.08,x,.25+i*.27,zf+.04);
  const n=Math.max(4,Math.round(w/.42)),sw=w*.86/n;for(let i=0;i<n;i++){const g=new THREE.BoxGeometry(sw,.05,1.25);g.rotateX(.34);put(g,i%2?'#f6efe0':awn,x-w*.43+sw*(i+.5),2.72,zf+.62)}
  if(w>4.3){const cl=['#d8574a','#f4efe2','#4f86b8','#e6b84a','#6fa58a'];for(let i=0;i<5;i++)box(cl[Math.floor(rnd()*5)],.3,.42+rnd()*.2,.03,x-.9+i*.44,3.98,zf+.74);box('#e9e4d8',2.4,.02,.02,x,4.24,zf+.74)}
  for(let f=0;f*2.4+3.6<h-1;f++){const y=4.35+f*2.4;box(trim,w*.8,.09,.7,x,y-.98,zf+.32);
   for(let i=0;i<Math.round(w*1.6);i++)box('#3b4348',.04,.7,.04,x-w*.38+i*(w*.76/(Math.round(w*1.6)-1)),y-.6,zf+.64);box('#3b4348',w*.8,.05,.06,x,y-.24,zf+.64);
   for(const s of [-1,1]){box(trim,w*.27,1.35,.1,x+s*w*.2,y,zf+.03);box(rnd()<.72?'#ffc978':'#45566a',w*.22,1.18,.06,x+s*w*.2,y,zf+.07,lit)}}}

 function tree(x,z,s){put(new THREE.CylinderGeometry(.13*s,.2*s,3*s,8),'#5d4636',x,1.5*s,z);
  for(const[dx,dy,dz,r]of[[0,3.5,0,1.15],[.8,3.2,.3,.85],[-.8,3.25,-.2,.9],[.2,4.2,.1,.85],[-.3,3.3,.8,.8]])put(new THREE.IcosahedronGeometry(r*s,2),dy>4?'#5fa646':dx>0?'#4c9440':'#3f8238',x+dx*s,dy*s,z+dz*s);
  put(new THREE.CylinderGeometry(.62*s,.62*s,.12,20),'#8b8478',x,.03,z)}

 // nước đọng: vùng nhiễu nào vượt ngưỡng thì tối lại và bóng như gương
 const wet={value:.3},sky={value:new THREE.Color('#bcd9ee')};
 const NOISE='uniform float uWet;uniform vec3 uSky;float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5),b=fract(sin(dot(i+vec2(1,0),vec2(127.1,311.7)))*43758.5),c=fract(sin(dot(i+vec2(0,1),vec2(127.1,311.7)))*43758.5),d=fract(sin(dot(i+vec2(1,1),vec2(127.1,311.7)))*43758.5);return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}\nfloat puddle(vec2 p){float n=n2(p*.55)*.65+n2(p*1.7+7.)*.35;return smoothstep(.86-.30*uWet,.93-.30*uWet,n)*step(.01,uWet);}\n';
 // gọi từ dohoa.js cho gạch vỉa hè và nhựa đường
 function wetten(m){const old=m.onBeforeCompile,key=m.customProgramCacheKey();const has=/^(gach|tuong)$/.test(key);
  m.onBeforeCompile=(s,r)=>{if(has)old.call(m,s,r);s.uniforms.uWet=wet;s.uniforms.uSky=sky;
   if(!has){s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;')}
   s.fragmentShader=s.fragmentShader.replace('varying vec3 vWp;','varying vec3 vWp;\n'+NOISE).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nfloat pud=puddle(vWp.xz);roughnessFactor=mix(roughnessFactor*(1.-.35*uWet),.06,pud);diffuseColor.rgb*=(1.-.16*uWet)*(1.-.5*pud);').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float fr=.22+.78*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.5);totalEmissiveRadiance+=uSky*pud*fr*(.8+.35*n2(vWp.xz*.9+3.));}')};
  m.customProgramCacheKey=()=>(has?key:'')+'uot'}

 function build(quan,M,mats,bulbs){
  // vỉa hè kéo dài hai bên + đường dài thêm
  const san=quan.getObjectByName('San'),duong=quan.getObjectByName('Duong'),le=quan.getObjectByName('LeDuong');
  for(const[x,w]of[[-16.5,17],[17.5,17]]){const s=new THREE.Mesh(san.geometry,san.material);s.scale.set(w,.1,9.4);s.position.set(x,-.05,.4);s.receiveShadow=true;scene.add(s)
   const l=new THREE.Mesh(le.geometry,le.material);l.scale.set(w,.2,.3);l.position.set(x,.05,5.25);scene.add(l)}
  duong.scale.x=60;
  house(-12.4,4.2,8.2,'#7fc4b8','#f3ead6','#c8463a');house(-17.2,4.7,6.4,'#e9b7a4','#fff4e2','#2f7d6b');house(-22.4,5.1,9.4,'#e8d38a','#ffffff','#355f9e');
  house(9.2,4.4,7,'#8fb3dc','#fbf3e3','#e08a2c');house(13.8,4.8,9.6,'#e6c0c9','#fffaf0','#3c7d47');house(18.8,5,6.2,'#cfe0b4','#ffffff','#b8433b');
  box('#e3c57c',17,3.2,3.2,.5,6.6,-6.1);box('#fff4dc',17.2,.18,3.4,.5,8.25,-6.1);for(const x of[-5.5,-1.5,2.5,6.5]){box('#fff4dc',1.7,1.6,.1,x,6.6,-4.48);box(x===2.5?'#45566a':'#ffc978',1.4,1.36,.06,x,6.6,-4.44,lit)}
  sign('TẠP HOÁ','#1d5fa8','#fff3c4',3,.62,-10.3,3.4,-4.06);sign('CÀ PHÊ VÕNG','#5a2f1a','#ffd27a',3.3,.62,11.4,3.4,-4.06);sign('HỚT TÓC','#b3261e','#ffffff',2.8,.6,-14.9,3.4,-4.06);sign('SỬA XE','#f2c230','#7a1410',2.8,.6,16.2,3.4,-4.06);
  tree(-10.4,2.6,1);tree(11.6,2.2,1.1);tree(-18,3,1.15);tree(19,3.2,1);
  // cột điện và chùm dây chạy trước mặt nhà
  for(const x of[-13,13.4]){put(new THREE.CylinderGeometry(.11,.15,7.4,8),'#8f8b84',x,3.7,-3.3);box('#6d6962',1.1,.1,.1,x,6.9,-3.3);box('#5b6166',.4,.55,.32,x,5.7,-3.1)}
  for(let i=0;i<5;i++){const y=6.95-i*.13,z=-3.45+i*.08,p=[];for(let k=0;k<=12;k++){const u=k/12;p.push(new THREE.Vector3(-13+26.4*u,y-(.55+i*.12)*4*u*(1-u),z))}put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p),24,.018,4),'#1d1d20',0,0,0)}
  // thành phố xa, chìm trong sương
  for(let i=0;i<26;i++){const w=2+rnd()*3,h=7+rnd()*13,x=-40+i*3.2+rnd()*2,z=-20-rnd()*16;box(['#a9b7c4','#c4bfb6','#b2a7a0'][i%3],w,h,w,x,h/2,z);for(let k=0;k<5;k++)box('#ffc978',.35,.35,.05,x-w*.35+rnd()*w*.7,2+rnd()*(h-3),z+w/2+.03,lit)}
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82});mat.name='PhoXa';envMats.set(mat,.35);
  const city=new THREE.Mesh(mergeGeometries(lot),mat);city.castShadow=city.receiveShadow=true;city.name='DayPho';scene.add(city);
  winMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.2,metalness:.1});winMat.onBeforeCompile=s=>{s.uniforms.uGlow=winMat.userData.glow;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor*uGlow*step(.6,vColor.r);diffuseColor.rgb=mix(vec3(.16,.26,.34),diffuseColor.rgb,min(1.,uGlow));')};winMat.userData.glow={value:0};envMats.set(winMat,1);
  scene.add(new THREE.Mesh(mergeGeometries(lit),winMat));
  // vệt đèn dây loang trên nền ướt
  {const g=[],pl=new THREE.PlaneGeometry(.42,2).rotateX(-Math.PI/2);for(const b of bulbs){const q=pl.toNonIndexed();q.translate(b.p.x,.02,b.p.z-1.35);const n=q.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=b.c.r;a[i*3+1]=b.c.g;a[i*3+2]=b.c.b}q.setAttribute('color',new THREE.BufferAttribute(a,3));g.push(q)}
   const c=document.createElement('canvas');c.width=32;c.height=128;const k=c.getContext('2d');for(let y=0;y<128;y++){const u=y/127,e=Math.pow(Math.sin(Math.PI*u),1.4);const h=k.createLinearGradient(0,0,32,0);h.addColorStop(0,'rgba(255,255,255,0)');h.addColorStop(.5,`rgba(255,255,255,${Math.max(0,e)})`);h.addColorStop(1,'rgba(255,255,255,0)');k.fillStyle=h;k.fillRect(0,y,32,1)}
   streaks=new THREE.Mesh(mergeGeometries(g),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),vertexColors:true,transparent:true,opacity:.3,depthWrite:false,blending:THREE.AdditiveBlending}));streaks.renderOrder=1;streaks.visible=false;scene.add(streaks)}
  traffic(quan);flock()}

 const beam=()=>{const c=document.createElement('canvas');c.width=64;c.height=128;const k=c.getContext('2d'),im=k.createImageData(64,128);for(let y=0;y<128;y++)for(let x=0;x<64;x++){const v=y/127,u=Math.abs(x/63-.5)*2/(.28+.72*(1-v)),a=Math.max(0,1-u*u)*Math.pow(v,1.1)*Math.min(1,(1-v)*9);im.data.set([255,255,255,a*255],(y*64+x)*4)}k.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);return t};
 // xe máy chạy ngang, người lái đội nón bảo hiểm
 function traffic(quan){const src=quan.getObjectByName('Circle');if(!src)return;const mr=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6});envMats.set(mr,.4);
  const lamp=new THREE.MeshBasicMaterial({color:'#fff1c4',transparent:true,map:beam(),opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
  const mk=(shirt,hat,lane,dir,v)=>{const g=new THREE.Group(),b=src.clone(true);b.position.set(0,.02,0);b.rotation.set(0,0,0);b.visible=true;b.traverse(o=>{o.castShadow=true});g.add(b);
   const keep=lot.splice(0);const torso=new THREE.CapsuleGeometry(.17,.36,4,10);torso.rotateX(.12);put(torso,shirt,0,1.12,-.08);put(new THREE.SphereGeometry(.17,14,10),hat,0,1.62,0);put(new THREE.SphereGeometry(.13,12,8),'#d9a27c',0,1.53,.05);
   for(const s of[-1,1]){const l=new THREE.CapsuleGeometry(.075,.36,3,8);l.rotateX(1.25);put(l,'#2f3b52',s*.13,.82,.14);const f=new THREE.CapsuleGeometry(.065,.3,3,8);put(f,'#2f3b52',s*.15,.55,.36);const a=new THREE.CapsuleGeometry(.05,.4,3,8);a.rotateX(1.15);put(a,shirt,s*.22,1.14,.2)}
   const r=new THREE.Mesh(mergeGeometries(lot.splice(0)),mr);r.castShadow=true;g.add(r);lot.push(...keep);
   const c=new THREE.Mesh(new THREE.PlaneGeometry(1.7,3.4).rotateX(-Math.PI/2).rotateY(Math.PI),lamp);c.position.set(0,.03,2.7);g.add(c);
   g.rotation.y=dir>0?Math.PI/2:-Math.PI/2;g.position.set(-dir*30,0,lane);g.visible=false;scene.add(g);bikes.push({g,b,r,dir,v,wait:2+bikes.length*4,lane})};
  mk('#e9e2d0','#c0392b',7.1,1,7.5);mk('#3f7fb8','#f0c23a',8.6,-1,6.4);mk('#d9688f','#3a8f74',7.1,1,5.6);
  traffic.lamp=lamp}

 // đàn chim sẻ nhặt cơm rơi, có người tới gần là bay vụt lên
 const SPOTS=[[-6.1,1.9],[0,2.3],[.2,3.8],[5.9,2.2],[6.4,3.7],[-1.2,4.2],[-6.2,3],[5,4.2]];
 function flock(){const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide});envMats.set(m,.3);const keep=lot.splice(0);
  const s=new THREE.SphereGeometry(.075,10,8);s.scale(.85,.85,1.35);put(s,'#8a5f3c',0,.1,0);put(new THREE.SphereGeometry(.05,10,8),'#6b4528',0,.17,.085);const bk=new THREE.ConeGeometry(.014,.045,6);bk.rotateX(Math.PI/2);put(bk,'#2d2622',0,.165,.15);const t=new THREE.BoxGeometry(.05,.012,.11);t.rotateX(.25);put(t,'#4d3422',0,.12,-.14);const bl=new THREE.SphereGeometry(.06,8,6);bl.scale(.8,.7,1.1);put(bl,'#e6d6bd',0,.08,.02);
  const body=mergeGeometries(lot.splice(0));const wg=new THREE.BoxGeometry(.15,.01,.1);wg.translate(.075,0,0);put(wg,'#5b3d27',0,0,0);const wing=mergeGeometries(lot.splice(0));lot.push(...keep);
  birds={at:0,mode:'an',t:3,list:[]};
  for(let i=0;i<6;i++){const g=new THREE.Group(),b=new THREE.Mesh(body,m),l=new THREE.Mesh(wing,m),r=new THREE.Mesh(wing,m);b.castShadow=true;l.position.set(.05,.13,0);r.position.set(-.05,.13,0);r.scale.x=-1;g.add(b,l,r);g.position.set(0,60,0);g.scale.setScalar(1.35);scene.add(g);
   birds.list.push({g,l,r,b,off:new THREE.Vector3(Math.cos(i*2.4)*(.2+.09*i),0,Math.sin(i*2.4)*(.2+.09*i)),hop:rnd()*2,ph:rnd()*6,vel:new THREE.Vector3(),d:i*.045})}}
 const people=[];const near=p=>{if(people.length<16)people.push(p)};
 function stepBirds(dt){if(!birds)return;const F=birds,s=SPOTS[F.at];F.t-=dt;
  if(F.mode==='an'&&F.t<=0){F.mode='dap';F.t=1.5;F.at=Math.floor(rnd()*SPOTS.length);for(const b of F.list){b.g.visible=!isLite();b.g.position.set(SPOTS[F.at][0]-5+b.off.x*3,5+b.off.z,SPOTS[F.at][1]-3)}}
  else if(F.mode==='dap'&&F.t<=0){F.mode='mo';for(const b of F.list){b.g.position.y=0;b.g.rotation.set(0,rnd()*6.28,0)}}
  else if(F.mode==='mo'){for(const p of people)if(Math.hypot(p.x-s[0],p.z-s[1])<1.75){F.mode='bay';F.t=2.4;for(const b of F.list){const a=Math.atan2(b.g.position.z-p.z,b.g.position.x-p.x)+(rnd()-.5)*.9;b.vel.set(Math.cos(a)*(2.4+rnd()*1.6),2.6+rnd()*1.4,Math.sin(a)*2-1.2);b.wait=b.d+rnd()*.06}break}}
  else if(F.mode==='bay'&&F.t<=0){F.mode='an';F.t=7+rnd()*7;for(const b of F.list)b.g.visible=false}
  for(const b of F.list){const p=b.g.position;let flap=0;
   if(F.mode==='dap'){const u=1-Math.max(0,F.t)/1.5,e=1-(1-u)*(1-u),x=s[0]+b.off.x,z=s[1]+b.off.z;const k=Math.min(1,dt*4);p.x+=(x-p.x)*k;p.z+=(z-p.z)*k;p.y=Math.max(0,5*(1-e));if(u>.97){p.x=x;p.z=z}b.g.rotation.set(-.25*(1-u),Math.PI/3,0);flap=1}
   else if(F.mode==='mo'){b.hop-=dt;const peck=Math.max(0,Math.sin(time*7+b.ph)-.55)*1.6;b.b.rotation.x=peck*.8;if(b.hop<=0){b.hop=.7+rnd()*1.8;b.g.rotation.y+=(rnd()-.5)*2;b.jy=.22}if(b.jy>0){b.jy-=dt;const q=Math.max(0,b.jy)/.22;p.y=Math.sin(q*Math.PI)*.09;p.x+=Math.sin(b.g.rotation.y)*dt*.45;p.z+=Math.cos(b.g.rotation.y)*dt*.45}else p.y=0}
   else if(F.mode==='bay'){b.wait-=dt;if(b.wait<=0){b.b.rotation.x=0;b.vel.y+=dt*1.2;p.addScaledVector(b.vel,dt);b.g.rotation.set(-.35,Math.atan2(b.vel.x,b.vel.z),0);flap=1}}
   const w=flap?Math.sin(time*46+b.ph)*1.05:0;b.l.rotation.set(0,0,w);b.r.rotation.set(0,0,-w);b.l.visible=b.r.visible=!!flap}}

 const skyTex=SKY.map(([a,b])=>{const c=document.createElement('canvas');c.width=4;c.height=256;const k=c.getContext('2d'),g=k.createLinearGradient(0,0,0,256);g.addColorStop(0,a);g.addColorStop(.75,b);g.addColorStop(1,b);k.fillStyle=g;k.fillRect(0,0,4,256);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t});
 function look(i){shift=i;night=i===2;scene.background=skyTex[i];if(!scene.fog)scene.fog=new THREE.Fog(SKY[i][2],24,62);scene.fog.color.set(SKY[i][2]);
  wet.value=[.62,0,.9][i];sky.value.set(['#b9dcf5','#ffffff','#48466f'][i]);if(winMat)winMat.userData.glow.value=night?1.15:0;for(const m of signs)m.emissiveIntensity=night?.75:0;if(streaks)streaks.visible=night;if(traffic.lamp)traffic.lamp.opacity=night?.5:0}
 function update(dt){time+=dt;
  for(const k of bikes){if(isLite()){k.g.visible=false;continue}if(k.wait>0){k.wait-=dt;if(k.wait<=0){k.g.visible=true;k.g.position.x=-k.dir*24}continue}
   k.g.position.x+=k.dir*k.v*dt;k.g.position.y=Math.abs(Math.sin(time*9+k.lane))*.018;k.r.rotation.x=Math.sin(time*5+k.lane)*.02;if(k.g.position.x*k.dir>24){k.g.visible=false;k.wait=(shift===1?5:3)+rnd()*7}}
  stepBirds(dt);people.length=0}
 return{build,look,update,near,wetten}}
