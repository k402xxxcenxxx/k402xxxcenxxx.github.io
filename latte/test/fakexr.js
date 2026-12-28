// 假的 AR 鏡頭：改 H 就是在移動手
module.exports = ()=>{
   // 手：spout＝手的支點（頁面當成缸嘴）在世界的位置（公尺），lean＝往左傾、yaw＝身體面向、pitch＝螢幕往後仰（度）；鏡頭在支點的右 2.2、上 6.7、前 2 公分（實機錄影量的）
   self.H={spout:[.3,1.1,-.2],lean:0,yaw:0,pitch:0,ok:true}; const mul=(a,b)=>({w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z,x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w}), rot=(ax,d)=>{ const s=Math.sin(d/114.592); return {w:Math.cos(d/114.592),x:ax[0]*s,y:ax[1]*s,z:ax[2]*s}; };
   const pose=()=>{ if(!H.ok) return null; const q=mul(mul(rot([0,1,0],H.yaw),rot([1,0,0],H.pitch)),rot([0,0,1],H.lean)), v=[.022,.067,-.02], c=mul(mul(q,{w:0,x:v[0],y:v[1],z:v[2]}),{w:q.w,x:-q.x,y:-q.y,z:-q.z}), r=[c.x,c.y,c.z]; return {emulatedPosition:false,transform:{position:{x:H.spout[0]+r[0],y:H.spout[1]+r[1],z:H.spout[2]+r[2]},orientation:q}}; };
   self.XRWebGLLayer=class{ framebuffer=null; }; const S=new EventTarget(); Object.assign(S,{renderState:{},updateRenderState(s){Object.assign(S.renderState,s)},requestReferenceSpace:async()=>({}),requestAnimationFrame:f=>requestAnimationFrame(t=>f(t,{getViewerPose:pose})),end:async()=>S.dispatchEvent(new Event('end'))});
   Object.defineProperty(navigator,'xr',{value:{isSessionSupported:async()=>true,requestSession:async()=>S}}); };
