import * as THREE from 'three';
const tri=new THREE.BufferGeometry();tri.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));tri.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0,2,0,0,2]),2));
const cam=new THREE.Camera();
export function fsPass(frag,uniforms,opt={}){
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthTest:false,depthWrite:false,uniforms,vertexShader:'out vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:frag,...opt});
  const mesh=new THREE.Mesh(tri,m);mesh.frustumCulled=false;const sc=new THREE.Scene();sc.matrixWorldAutoUpdate=false;sc.add(mesh);
  return{material:m,render(r,rt,layer){r.setRenderTarget(rt,layer??0);const a=r.autoClear;r.autoClear=true;/* everything is drawn over: clearing first saves tile-based chips from loading the old picture */r.render(sc,cam);r.autoClear=a},dispose(){m.dispose()}}}
