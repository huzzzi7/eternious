import{t as e}from"./Base.astro_astro_type_script_index_0_lang.Dr6yVfUw.js";import{A as t,L as n,M as r,N as i,T as a,V as o,j as s,k as c,r as l}from"./three.module.CXFykI6m.js";var u=`
  uniform vec2 uViewport;     // viewport size in px
  uniform float uBend;        // 0 = flat, 1 = full drum curl
  uniform float uDrumRadius;  // cylinder radius in px
  uniform float uHover;       // 0..1
  uniform float uVelocity;    // smoothed scroll velocity
  uniform float uProgress;    // 0..1 expand-to-fullscreen

  varying vec2 vUv;
  varying float vDepth;
  varying float vExpand;

  const float PI = 3.14159265;

  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);

    // Drum: wrap the plane around a horizontal cylinder centred on the viewport,
    // so cards curl away as they approach the top and bottom of the screen
    float angle = clamp(world.y / uDrumRadius, -PI * 0.5, PI * 0.5);
    vec3 drum = vec3(world.x, sin(angle) * uDrumRadius, (cos(angle) - 1.0) * uDrumRadius);
    world.xyz = mix(world.xyz, drum, uBend);

    // Scroll velocity bows the card, hover pushes it gently towards the viewer
    float bow = sin(uv.x * PI);
    world.y -= bow * uVelocity * 0.6;
    world.z += sin(uv.x * PI) * sin(uv.y * PI) * uHover * 40.0;

    // Expand: each vertex sweeps to its full-screen position, left edge first
    float t = smoothstep(0.0, 1.0, uProgress * 1.6 - uv.x * 0.6);
    vec3 full = vec3((uv - 0.5) * uViewport, 0.0);
    world.xyz = mix(world.xyz, full, t);
    vExpand = t;

    vDepth = world.z;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`,d=`
  uniform sampler2D uTexture;
  uniform vec2 uPlaneSize;    // plane size in px (before expanding)
  uniform vec2 uViewport;
  uniform vec2 uImageSize;    // texture size in px
  uniform float uRadius;      // corner radius in px
  uniform float uHover;
  uniform float uDrumRadius;
  uniform float uBend;
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vDepth;
  varying float vExpand;

  // object-fit: cover
  vec2 coverUv(vec2 uv, vec2 box, vec2 image) {
    vec2 ratio = vec2(
      min((box.x / box.y) / (image.x / image.y), 1.0),
      min((box.y / box.x) / (image.y / image.x), 1.0)
    );
    return uv * ratio + (1.0 - ratio) * 0.5;
  }

  // signed distance to a rounded box, in px
  float roundedBox(vec2 p, vec2 halfSize, float r) {
    vec2 q = abs(p) - halfSize + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 box = mix(uPlaneSize, uViewport, vExpand);
    vec2 uv = coverUv(vUv, box, uImageSize);

    // a slight RGB split on hover
    float shift = uHover * 0.006;
    vec3 color = vec3(
      texture2D(uTexture, uv + vec2(shift, 0.0)).r,
      texture2D(uTexture, uv).g,
      texture2D(uTexture, uv - vec2(shift, 0.0)).b
    );

    // muted at rest, full colour on hover or while expanding
    float grey = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(grey), color, max(0.35 + 0.65 * uHover, vExpand));

    float radius = uRadius * (1.0 - vExpand);
    float d = roundedBox((vUv - 0.5) * box, box * 0.5, radius);
    float alpha = 1.0 - smoothstep(-1.0, 0.5, d);

    // fade the parts of the drum that curl away from the viewer
    alpha *= mix(1.0, smoothstep(-uDrumRadius * 0.95, -uDrumRadius * 0.35, vDepth), uBend * (1.0 - vExpand));

    gl_FragColor = vec4(color, alpha * uOpacity);
  }
`,f=45,p=32,m=class{canvas;renderer=null;scene=new r;camera=new c(f,1,1,2e3);loader=new n;geometry=new t(1,1,p,p);planes=[];viewport=new o;velocity=0;lastScroll=-1;dirtyFrames=0;boxesStale=!0;layoutObserver=new ResizeObserver(()=>this.invalidate());textureObserver=new IntersectionObserver(e=>this.onVisible(e),{rootMargin:`100% 0px`});constructor(e){this.canvas=e,this.onResize(),window.addEventListener(`resize`,this.onResize)}mount(e){let t=e.querySelectorAll(`[data-webgl-media][data-src]`);t.length&&(this.ensureRenderer(),t.forEach(e=>this.addPlane(e)),this.layoutObserver.observe(document.body),this.invalidate())}invalidate(){this.boxesStale=!0,this.dirtyFrames=Math.max(this.dirtyFrames,2)}unmount(){this.layoutObserver.disconnect(),this.textureObserver.disconnect();for(let t of this.planes)t.hoverTarget.removeEventListener(`pointerenter`,t.onEnter),t.hoverTarget.removeEventListener(`pointerleave`,t.onLeave),e.killTweensOf(t.mesh.material.uniforms.uHover),this.scene.remove(t.mesh),t.mesh.material.uniforms.uTexture.value?.dispose(),t.mesh.material.dispose();this.planes=[],this.renderer?.clear()}render(t=0){if(!this.renderer||!this.planes.length)return;this.velocity+=(e.utils.clamp(-60,60,t)-this.velocity)*.12;let n=window.scrollY,r=this.planes.some(t=>e.isTweening(t.mesh.material.uniforms.uHover)||e.isTweening(t.mesh.material.uniforms.uProgress)||e.isTweening(t.mesh.material.uniforms.uOpacity));if(!(!(n!==this.lastScroll||Math.abs(this.velocity)>.05)&&!r&&this.dirtyFrames<=0)){this.lastScroll=n,this.dirtyFrames--,this.boxesStale&&this.measure();for(let e of this.planes)this.sync(e,n);this.renderer.render(this.scene,this.camera)}}expand(t){let n=this.planes.find(e=>e.el===t||e.hoverTarget.contains(t)||t.contains(e.el));return n?(n.mesh.renderOrder=10,new Promise(t=>{let r=e.timeline({onComplete:()=>t()});for(let e of this.planes)e!==n&&r.to(e.mesh.material.uniforms.uOpacity,{value:0,duration:.4,ease:`power2.out`},0);r.to(n.mesh.material.uniforms.uProgress,{value:1,duration:1,ease:`expo.inOut`},0)})):Promise.resolve()}ensureRenderer(){this.renderer||(this.renderer=new l({canvas:this.canvas,alpha:!0,antialias:!1,powerPreference:`high-performance`}),this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5)),this.canvas.addEventListener(`webglcontextlost`,()=>window.location.reload()),this.onResize())}addPlane(t){let n=(e,n)=>{let r=t.closest(`[data-webgl-${e}]`),i=r?Number(r.dataset[`webgl${e[0].toUpperCase()}${e.slice(1)}`]):NaN;return Number.isFinite(i)?i:n},r=new i({vertexShader:u,fragmentShader:d,transparent:!0,uniforms:{uTexture:{value:null},uImageSize:{value:new o(1,1)},uPlaneSize:{value:new o(1,1)},uViewport:{value:this.viewport},uRadius:{value:n(`radius`,12)},uBend:{value:n(`bend`,0)},uDrumRadius:{value:this.drumRadius()},uHover:{value:0},uVelocity:{value:0},uProgress:{value:0},uOpacity:{value:0}}}),s=new a(this.geometry,r);this.scene.add(s);let c=t.closest(`a, [data-webgl-hover]`)??t,l=t=>e.to(r.uniforms.uHover,{value:t,duration:.6,ease:`power3.out`,overwrite:!0}),f={el:t,box:{top:0,left:0,width:0,height:0},hoverTarget:c,mesh:s,onEnter:()=>l(1),onLeave:()=>l(0)};c.addEventListener(`pointerenter`,f.onEnter),c.addEventListener(`pointerleave`,f.onLeave),this.planes.push(f),this.textureObserver.observe(t)}onVisible(e){for(let t of e){if(!t.isIntersecting)continue;this.textureObserver.unobserve(t.target);let e=this.planes.find(e=>e.el===t.target);e&&this.loadTexture(e)}}loadTexture(t){this.loader.load(t.el.dataset.src,n=>{if(!this.planes.includes(t))return n.dispose();n.colorSpace=s;let r=n.image;t.mesh.material.uniforms.uTexture.value=n,t.mesh.material.uniforms.uImageSize.value.set(r.naturalWidth||r.width,r.naturalHeight||r.height),e.to(t.mesh.material.uniforms.uOpacity,{value:1,duration:.8,ease:`power2.out`}),t.el.classList.add(`is-webgl`),this.dirtyFrames=Math.max(this.dirtyFrames,2)})}measure(){let e=window.scrollY;for(let t of this.planes){let n=t.el.getBoundingClientRect();t.box={top:n.top+e,left:n.left,width:n.width,height:n.height}}this.boxesStale=!1}sync({box:e,mesh:t},n){let r={left:e.left,top:e.top-n,width:e.width,height:e.height};t.scale.set(r.width,r.height,1),t.position.set(r.left+r.width/2-this.viewport.x/2,-(r.top+r.height/2-this.viewport.y/2),0),t.updateMatrixWorld();let i=t.material.uniforms;i.uPlaneSize.value.set(r.width,r.height),i.uVelocity.value=this.velocity}drumRadius(){return Math.max(this.viewport.y*.75,420)}onResize=()=>{this.viewport.set(window.innerWidth,window.innerHeight),this.camera.aspect=this.viewport.x/this.viewport.y,this.camera.position.z=this.viewport.y/2/Math.tan(f*Math.PI/360),this.camera.far=this.camera.position.z*3,this.camera.updateProjectionMatrix(),this.renderer?.setSize(this.viewport.x,this.viewport.y,!1);for(let e of this.planes)e.mesh.material.uniforms.uDrumRadius.value=this.drumRadius();this.invalidate()}};export{m as Stage};