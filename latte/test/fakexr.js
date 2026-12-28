// 假的 AR 鏡頭：改 H 就是在移動手
module.exports = ()=>{
   // 手：spout＝缸嘴在世界的位置（公尺），lean＝往左傾、yaw＝身體面向、pitch＝螢幕往後仰（度）；鏡頭在缸嘴右邊 5 公分
   self.H={spout:[.3,1.1,-.2],lean:0,yaw:0,pitch:0,ok:true}; const mul=(a,b)=>({w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z,x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w}), rot=(ax,d)=>{ const s=Math.sin(d/114.592); return {w:Math.cos(d/114.592),x:ax[0]*s,y:ax[1]*s,z:ax[2]*s}; };
   const pose=()=>{ if(!H.ok) return null; const q=mul(mul(rot([0,1,0],H.yaw),rot([1,0,0],H.pitch)),rot([0,0,1],H.lean)), r=[1-2*(q.y*q.y+q.z*q.z),2*(q.x*q.y+q.w*q.z),2*(q.x*q.z-q.w*q.y)]; return {emulatedPosition:false,transform:{position:{x:H.spout[0]+.05*r[0],y:H.spout[1]+.05*r[1],z:H.spout[2]+.05*r[2]},orientation:q}}; };
   self.XRWebGLLayer=class{ framebuffer=null; }; const S=new EventTarget(); Object.assign(S,{renderState:{},updateRenderState(s){Object.assign(S.renderState,s)},requestReferenceSpace:async()=>({}),requestAnimationFrame:f=>requestAnimationFrame(t=>f(t,{getViewerPose:pose})),end:async()=>S.dispatchEvent(new Event('end'))});
   Object.defineProperty(navigator,'xr',{value:{isSessionSupported:async()=>true,requestSession:async()=>S}}); };
