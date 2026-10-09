import * as THREE from './vendor/three.module.js';
import { createBlockData, createSimulation } from './physics.js?v=red-crescent';

const $ = (selector) => document.querySelector(selector);
const container = $('#scene');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
container.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#181b18');
scene.fog = new THREE.FogExp2('#181b18', 0.045);
const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 80);
let yaw = 0.2, elevation = 0.67, distance = 13.8;
let targetYaw = yaw, targetElevation = elevation, targetDistance = distance;
const target = new THREE.Vector3(0, 0.15, 0);
const hemi = new THREE.HemisphereLight('#e6ddc3', '#393e30', 2.2);
scene.add(hemi);
const key = new THREE.SpotLight('#ffe0ab', 145, 30, Math.PI / 5, 0.8, 1.5);
key.position.set(-3, 10, 3); key.target.position.set(0, 0, 0);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0003; key.shadow.normalBias = 0.025;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight('#f5b474', 2.6);
rim.position.set(3, 4, -5); scene.add(rim);

function mesh(geometry, material, x=0, y=0, z=0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x,y,z); scene.add(object); return object;
}
function texture(kind) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const data = ctx.createImageData(512,512);
  for (let y=0; y<512; y++) for(let x=0; x<512; x++) {
    const index=(y*512+x)*4;
    const noise=Math.random()*(kind==='paint'?2:9);
    const grain=kind==='paint' ? Math.sin(y*.4+Math.sin(x/80))*0.7 : 0;
    const color=kind==='paint' ? [140,140,140] : [102,99,82];
    for(let c=0;c<3;c++) data.data[index+c]=color[c]+noise+grain;
    data.data[index+3]=255;
  }
  ctx.putImageData(data,0,0);
  const map=new THREE.CanvasTexture(canvas); map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  if(kind==='stone') map.repeat.set(4,4);
  map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
  return map;
}
const stoneMap=texture('stone');
const stone=new THREE.MeshStandardMaterial({map:stoneMap,color:'#d5c7ab',roughness:0.94});
const darkStone=new THREE.MeshStandardMaterial({color:'#30352b',roughness:0.94});
const ground=mesh(new THREE.PlaneGeometry(100,100),darkStone,0,-0.3,0);
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true;
const plinth=mesh(new THREE.CylinderGeometry(5.7,5.83,.3,128),stone,0,-.155,0);
plinth.receiveShadow=true;
const gold=new THREE.MeshStandardMaterial({color:'#998362',roughness:.7,metalness:.45});
for(const radius of [5.26,5.36]){
  const ring=mesh(new THREE.TorusGeometry(radius,.012,6,160),gold,0,.006,0);
  ring.rotation.x=Math.PI/2;
}
// Fine radial divisions create a quiet stone dial around the throwing area.
for(let i=0;i<48;i++) {
  const theta=i/48*Math.PI*2, length=i%4===0 ? .18 : .075;
  const mark=mesh(new THREE.BoxGeometry(.012,.005,length),gold,Math.sin(theta)*5.12,.008,Math.cos(theta)*5.12);
  mark.rotation.y=theta;
}
const timber=new THREE.MeshStandardMaterial({color:'#262920',roughness:.85});
for (const x of [-7.6,7.6]) {
  mesh(new THREE.CylinderGeometry(.3,.4,12,24),timber,x,4,-5);
  mesh(new THREE.CylinderGeometry(.68,.72,.5,32),darkStone,x,-.02,-5);
}
for(let i=-11;i<=11;i++) mesh(new THREE.BoxGeometry(.065,8,.12),timber,i*.7,2.7,-8);
mesh(new THREE.BoxGeometry(17,.09,.15),timber,0,2.5,-8);
mesh(new THREE.BoxGeometry(17,.09,.15),timber,0,4,-8);
const bronze=new THREE.MeshStandardMaterial({color:'#6a6245',roughness:.6,metalness:.65});
const lampLight=new THREE.MeshBasicMaterial({color:'#ebbc78'});
for(const x of [-4.2,4.2]){
  mesh(new THREE.CylinderGeometry(.45,.55,.15,32),bronze,x,-.04,-2.5);
  mesh(new THREE.CylinderGeometry(.08,.1,.85,16),bronze,x,.38,-2.5);
  mesh(new THREE.CylinderGeometry(.34,.22,.12,32),bronze,x,.81,-2.5);
  mesh(new THREE.CylinderGeometry(.21,.16,.48,32),new THREE.MeshStandardMaterial({color:'#e5cf99',emissive:'#c97929',emissiveIntensity:.75,roughness:.9}),x,1.08,-2.5);
  const flame=mesh(new THREE.SphereGeometry(.075,16,12),lampLight,x,1.38,-2.5); flame.scale.set(.65,1.9,.65);
  const glow=new THREE.PointLight('#ffc47e',3.5,5,2); glow.position.set(x,1.5,-2.5); scene.add(glow);
}
// Small incense vessel, kept behind the main casting surface.
mesh(new THREE.SphereGeometry(.38,32,16,0,Math.PI*2,0,Math.PI/2),bronze,0,.02,-4.25).rotation.x=Math.PI;
mesh(new THREE.TorusGeometry(.37,.035,8,40),bronze,0,.02,-4.25).rotation.x=Math.PI/2;
for(const x of [-.1,0,.1]){
  mesh(new THREE.CylinderGeometry(.009,.009,.76,6),new THREE.MeshBasicMaterial({color:'#967752'}),x,.42,-4.25);
  mesh(new THREE.SphereGeometry(.014,8,8),new THREE.MeshBasicMaterial({color:'#db8750'}),x,.81,-4.25);
}
const particlePositions=new Float32Array(90*3);
for(let i=0;i<90;i++){particlePositions[i*3]=(Math.random()-.5)*14;particlePositions[i*3+1]=Math.random()*7;particlePositions[i*3+2]=(Math.random()-.5)*12;}
const particleGeometry=new THREE.BufferGeometry();particleGeometry.setAttribute('position',new THREE.BufferAttribute(particlePositions,3));
const dust=new THREE.Points(particleGeometry,new THREE.PointsMaterial({color:'#d5c59b',size:.018,transparent:true,opacity:.32,depthWrite:false}));
scene.add(dust); dust.visible=!reducedMotion;

const blockData=createBlockData(40);
const vertices=blockData.vertices.flatMap((vertex)=>vertex.map((value,i)=>value-blockData.centerOfMass[i]));
const flatFaces=new Set(blockData.flatFaces);
const uvs=blockData.vertices.flatMap(([x,,z])=>[x/2.8+.5,z/1.2+.5]);
function blockGeometry(flat) {
  const indices=[];
  blockData.faces.forEach((face,index)=>{
    if(flatFaces.has(index)!==flat)return;
    for(let i=1;i<face.length-1;i++)indices.push(face[0],face[i],face[i+1]);
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
const domeGeometry=blockGeometry(false);
const flatGeometry=blockGeometry(true);
// Two soft studio reflections reveal the rounded red lacquer without
// baking highlights into the surface: they move naturally as a cup tumbles.
const reflectionCanvas=document.createElement('canvas');
reflectionCanvas.width=1024;reflectionCanvas.height=512;
const reflectionContext=reflectionCanvas.getContext('2d');
reflectionContext.fillStyle='#17191b';reflectionContext.fillRect(0,0,1024,512);
for(const [x,y,radius] of [[270,150,100],[770,180,70]]){
  const gradient=reflectionContext.createRadialGradient(x,y,0,x,y,radius);
  gradient.addColorStop(0,'#ffffff');gradient.addColorStop(.4,'#ededeb');gradient.addColorStop(1,'#17191b');
  reflectionContext.fillStyle=gradient;reflectionContext.fillRect(x-radius,y-radius,radius*2,radius*2);
}
const reflectionTexture=new THREE.CanvasTexture(reflectionCanvas);
reflectionTexture.mapping=THREE.EquirectangularReflectionMapping;
reflectionTexture.colorSpace=THREE.SRGBColorSpace;
const pmrem=new THREE.PMREMGenerator(renderer);
const lacquerEnvironment=pmrem.fromEquirectangular(reflectionTexture).texture;
pmrem.dispose();reflectionTexture.dispose();
const paintBump=texture('paint');paintBump.colorSpace=THREE.NoColorSpace;
const domeMaterial=new THREE.MeshPhysicalMaterial({
  color:'#bd0822',toneMapped:false,roughness:.27,clearcoat:1,clearcoatRoughness:.16,
  bumpMap:paintBump,bumpScale:.008,envMap:lacquerEnvironment,envMapIntensity:1.2,
});
const capMaterial=new THREE.MeshPhysicalMaterial({
  color:'#b40a25',toneMapped:false,roughness:.48,clearcoat:.35,clearcoatRoughness:.35,
  bumpMap:paintBump,bumpScale:.012,envMap:lacquerEnvironment,envMapIntensity:.55,
});
const blocks=[0,1].map(()=>{
  const group=new THREE.Group();
  const dome=new THREE.Mesh(domeGeometry,domeMaterial);dome.castShadow=true;dome.receiveShadow=true;
  const cap=new THREE.Mesh(flatGeometry,capMaterial);cap.castShadow=true;cap.receiveShadow=true;
  group.add(dome,cap);scene.add(group);return group;
});

let audioContext, soundEnabled=false, lastImpact=0;
function audioReady(){
  if(!audioContext) audioContext=new (window.AudioContext||window.webkitAudioContext)();
  if(audioContext.state==='suspended') audioContext.resume().catch(()=>{});
}
function impact(speed){
  if(!soundEnabled||!audioContext||speed<.5||performance.now()-lastImpact<65)return;
  lastImpact=performance.now();
  const now=audioContext.currentTime, oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
  oscillator.type='triangle';oscillator.frequency.setValueAtTime(310+Math.random()*110,now);oscillator.frequency.exponentialRampToValueAtTime(95,now+.1);
  gain.gain.setValueAtTime(Math.min(speed*.027,.16),now);gain.gain.exponentialRampToValueAtTime(.001,now+.19);
  oscillator.connect(gain).connect(audioContext.destination);oscillator.start(now);oscillator.stop(now+.2);
}
$('#sound').addEventListener('click',()=>{
  try{audioReady();soundEnabled=!soundEnabled;}catch{soundEnabled=false;$('#status').textContent='目前瀏覽器無法播放聲音';}
  $('#sound').setAttribute('aria-pressed',String(soundEnabled));
  $('#sound').setAttribute('aria-label',soundEnabled?'關閉聲音':'開啟聲音');
  $('#sound').title=soundEnabled?'關閉聲音':'開啟聲音';
  $('#sound span').textContent=soundEnabled?'聲音開啟':'聲音關閉';
  if(soundEnabled)impact(1.8);
});
const simulation=createSimulation({onImpact:impact});
const throwButton=$('#throw');
let contextLost=false;
let casting=false, charging=false, chargeStart=0, charge=0, lastThrow=0;
const readings={
  sheng:{name:'聖筊',note:'一平一凸 · 心意獲允',text:'傳統上象徵同意。帶著清楚的心意，踏出下一步。'},
  xiao:{name:'笑筊',note:'兩面皆平 · 笑而未答',text:'把問題再想清楚一些，安定心念後，可以重新請示。'},
  yin:{name:'陰筊',note:'兩面皆凸 · 暫緩其行',text:'傳統上象徵未獲同意。不妨換個角度，給事情一點時間。'},
  edge:{name:'未定筊',note:'筊象未明 · 請再擲一次',text:'筊杯立起、重疊或尚未安定。稍作停頓，再誠心一擲。'}
};
function setStep(step){['one','two','three'].forEach((name,i)=>$('#step-'+name).classList.toggle('active',i===step));}
function beginCharge(){
  if(contextLost||casting||throwButton.disabled||$('#guide').open||charging)return;
  charging=true;chargeStart=performance.now();throwButton.classList.add('charging');
  $('#throw-label').textContent='凝聚心意';$('#status').textContent='放開，讓筊杯自然落下';setStep(1);
  if(soundEnabled)audioReady();
}
function cancelCharge(){
  charging=false;charge=0;throwButton.style.setProperty('--charge',0);throwButton.classList.remove('charging');
  if(!casting){$('#throw-label').textContent='誠心擲筊';$('#status').textContent='慢慢來，心意比力道更重要';setStep(0);}
}
function release(){
  if(!charging||casting)return;
  const power=Math.max(.15,Math.min((performance.now()-chargeStart)/1400,1));
  cancelCharge();casting=true;lastThrow=performance.now();throwButton.disabled=true;
  $('#throw-label').textContent='靜候筊落';$('#status').textContent='聽一聲木響，等一個回應';
  $('#reading').classList.remove('has-result');$('#reading-kicker').textContent='此刻 · 靜候';$('#reading-title').textContent='心意已落，靜候回響。';$('#reading-text').textContent='讓筊杯自然翻轉、落下。';$('#face-result').hidden=true;
  simulation.toss(power);setStep(2);
}
throwButton.addEventListener('pointerdown',(event)=>{if(event.button!==0)return;event.preventDefault();throwButton.setPointerCapture(event.pointerId);beginCharge();});
throwButton.addEventListener('pointerup',release);
throwButton.addEventListener('pointercancel',cancelCharge);
throwButton.addEventListener('click',()=>{if(performance.now()-lastThrow>400&&!charging&&!casting){beginCharge();release();}});
window.addEventListener('keydown',(event)=>{
  if(event.code!=='Space'||event.repeat||$('#guide').open)return;
  if(event.target.closest('button,a,input,textarea,select')&&event.target!==throwButton)return;
  event.preventDefault();beginCharge();
});
window.addEventListener('keyup',(event)=>{if(event.code==='Space'&&charging){event.preventDefault();release();}});
window.addEventListener('blur',()=>{if(charging)cancelCharge();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&charging)cancelCharge();});

function showResult(state){
  casting=false;throwButton.disabled=contextLost;$('#throw-label').textContent='再擲一回';
  const reading=readings[state.result];$('#reading').classList.add('has-result');
  $('#reading-kicker').textContent=reading.note;$('#reading-title').textContent=reading.name;$('#reading-text').textContent=reading.text;
  const faceResult=$('#face-result');faceResult.replaceChildren();
  state.faces.forEach((up,i)=>{const span=document.createElement('span'),icon=document.createElement('i');icon.className=up===false?'round':'';span.append(icon,document.createTextNode(`筊 ${i+1} · ${up===null?'未定':up?'平面朝上':'凸面朝上'}`));faceResult.append(span);});
  faceResult.hidden=false;$('#status').textContent=state.result==='edge'?'筊象未明，可以再擲一次':'這一擲已落定，留一刻給心中的答案';setStep(2);
}

let dragging=null;
container.addEventListener('pointerdown',(event)=>{dragging={x:event.clientX,y:event.clientY};container.setPointerCapture(event.pointerId);});
container.addEventListener('pointermove',(event)=>{if(!dragging)return;targetYaw-=(event.clientX-dragging.x)*.004;if(container.clientHeight<=innerHeight)targetElevation=Math.max(.4,Math.min(1.2,targetElevation+(event.clientY-dragging.y)*.003));dragging={x:event.clientX,y:event.clientY};});
container.addEventListener('pointerup',()=>dragging=null);container.addEventListener('pointercancel',()=>dragging=null);
container.addEventListener('wheel',(event)=>{event.preventDefault();targetDistance=Math.max(10,Math.min(19,targetDistance+event.deltaY*.008));},{passive:false});
function resetView(){targetYaw=.2;targetElevation=.67;targetDistance=innerWidth<=680?14.7:13.8;}
$('#reset-view').addEventListener('click',resetView);
$('#fullscreen').hidden=!document.fullscreenEnabled;
$('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('#experience').requestFullscreen();}catch{$('#status').textContent='此瀏覽器目前無法切換全螢幕';}});
document.addEventListener('fullscreenchange',()=>$('#fullscreen').setAttribute('aria-label',document.fullscreenElement?'離開全螢幕':'進入全螢幕'));
const guide=$('#guide');
$('#guide-open').addEventListener('click',()=>{cancelCharge();guide.showModal();});$('#guide-done').addEventListener('click',()=>guide.close());
guide.addEventListener('click',(event)=>{if(event.target===guide){const box=guide.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)guide.close();}});
function resize(){
  const width=container.clientWidth,height=container.clientHeight,mobile=width<=680;
  renderer.setSize(width,height);camera.aspect=width/height;
  camera.setViewOffset(width,height,mobile?0:-width*.08,mobile?height*.04:0,width,height);
  // A narrower field of view would crop the throwing area on phones.
  camera.fov=mobile?54:39;camera.updateProjectionMatrix();
}
window.addEventListener('resize',resize);resize();resetView();
renderer.domElement.addEventListener('webglcontextlost',(event)=>{event.preventDefault();contextLost=true;cancelCharge();throwButton.disabled=true;$('#error').hidden=false;$('#error').textContent='3D 畫面已中斷，請重新整理頁面恢復體驗。';});
throwButton.disabled=false;$('#throw-label').textContent='誠心擲筊';$('#status').textContent='慢慢來，心意比力道更重要';
let previous=performance.now(), slowFrames=0;
function animate(now){
  requestAnimationFrame(animate);
  const frameTime=(now-previous)/1000;
  const dt=Math.min(frameTime,.25);previous=now;
  slowFrames=frameTime>.06 ? slowFrames+1 : Math.max(0,slowFrames-1);
  if(slowFrames>=8&&renderer.getPixelRatio()>.65){
    renderer.setPixelRatio(Math.max(.65,renderer.getPixelRatio()*.75));resize();slowFrames=0;
  }
  if(document.hidden||contextLost)return;
  if(charging){charge=Math.min((now-chargeStart)/1400,1);throwButton.style.setProperty('--charge',charge);}
  const state=simulation.step(dt);
  blocks.forEach((block,i)=>{block.position.copy(simulation.bodies[i].position);block.quaternion.copy(simulation.bodies[i].quaternion);});
  if(casting&&state.settled)showResult(state);
  yaw+=(targetYaw-yaw)*.07;elevation+=(targetElevation-elevation)*.07;distance+=(targetDistance-distance)*.07;
  camera.position.set(Math.sin(yaw)*Math.cos(elevation)*distance,Math.sin(elevation)*distance,Math.cos(yaw)*Math.cos(elevation)*distance);camera.lookAt(target);
  if(!reducedMotion)dust.rotation.y=now*.000007;
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);
