import * as THREE from 'three';
export function createAtmos(ctx){ctx.scene.background=new THREE.Color(.42,.3,.24);
  const mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{c:{value:null},d:{value:null},f:{value:new THREE.Color(.42,.3,.24)}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0,1);}',
    fragmentShader:'uniform sampler2D c,d;uniform vec3 f;varying vec2 v;void main(){float z=texture2D(d,v).r*2.-1.;float n=.5,F=9000.;float l=2.*n*F/(F+n-z*(F-n));float a=1.-exp(-l*.0006);gl_FragColor=vec4(mix(texture2D(c,v).rgb,f,a),1.);}'});
  const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);q.frustumCulled=false;const cam=new THREE.Camera();
  return{composite(src,dst){mat.uniforms.c.value=src.texture;mat.uniforms.d.value=src.depthTexture;ctx.renderer.setRenderTarget(dst);ctx.renderer.render(q,cam);return dst},update(){},addFire(){return{remove(){}}}}}
