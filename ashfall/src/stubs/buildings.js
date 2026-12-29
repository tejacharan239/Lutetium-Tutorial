import * as THREE from 'three';
export function createBuildings(ctx){const{scene,renderer,camera}=ctx,M={glass:0x31404a,concrete:0x7a756c,brick:0x6a4436,deco:0x8a7c66},mats={};
  for(const k in M)mats[k]=new THREE.MeshStandardMaterial({color:M[k],roughness:.7,metalness:k==='glass'?.6:0});const box=new THREE.BoxGeometry();
  const sun=new THREE.DirectionalLight(0xffb27a,4),hemi=new THREE.HemisphereLight(0x8aa0b8,0x40322a,1.1);scene.add(sun,sun.target,hemi);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(ctx.q.shadow);Object.assign(sun.shadow.camera,{left:-300,right:300,top:300,bottom:-300,far:1500});renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(4,4,THREE.UnsignedIntType)}),rt2=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,depthBuffer:false});
  const fs=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0,1);}',fragmentShader:'uniform sampler2D t;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}'}));fs.frustumCulled=false;const cam2=new THREE.Camera();
  return{sun,materials:mats,
    onTileAdd(c){for(const b of c.buildings)for(const t of b.tiers){const m=new THREE.Mesh(box,mats[b.style]);m.position.set(b.x+t.ox,(t.y0+t.y1)/2,b.z+t.oz);m.scale.set(t.w,t.y1-t.y0,t.d);m.castShadow=m.receiveShadow=true;c.group.add(m)}},
    update(){const w=ctx.weather;sun.intensity=w.sunI*4;hemi.intensity=w.ambient*1.3+w.flash*3;const p=ctx.jet.state.position;sun.target.position.copy(p);sun.position.copy(p).addScaledVector(ctx.uniforms.uSunDir.value,700);sun.position.y=Math.max(sun.position.y,p.y+20)},
    pipeline:{fx:{damage:0,boost:0,flash:0},rt,setSize(w,h){rt.setSize(w,h);rt2.setSize(w,h)},
      render(){renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,camera);const out=ctx.atmos.composite(rt,rt2)||rt;ctx.smoke.draw(out,rt.depthTexture);fs.material.uniforms.t.value=out.texture;renderer.setRenderTarget(null);renderer.render(fs,cam2)}}}}
