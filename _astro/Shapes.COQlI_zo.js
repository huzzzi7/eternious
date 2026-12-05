import{A as e,B as t,C as n,E as r,F as i,H as a,M as o,N as s,O as c,P as l,S as u,T as d,U as f,V as p,W as m,a as h,c as g,d as _,g as v,h as y,i as b,k as x,m as ee,n as S,p as te,r as ne,t as C,u as re,v as ie,w as ae,x as w,y as T}from"./three.module.CXFykI6m.js";S.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new p},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},C.line={uniforms:t.merge([S.common,S.fog,S.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = normalize( mix( start.xyz, end.xyz, 0.5 ) );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;
				clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				// Find the closest points on the view ray and the line segment
				vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
				vec3 lineDir = worldEnd - worldStart;
				vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

				vec3 p1 = worldStart + lineDir * params.x;
				vec3 p2 = rayEnd * params.y;
				vec3 delta = p1 - p2;
				float len = length( delta );
				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};var E=class extends s{constructor(e){super({type:`LineMaterial`,uniforms:t.clone(C.line.uniforms),vertexShader:C.line.vertexShader,fragmentShader:C.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},D=new b,O=new a,k=class extends ie{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new y([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new y([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new T(t,6,1);return this.setAttribute(`instanceStart`,new w(n,3,0)),this.setAttribute(`instanceEnd`,new w(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new T(t,6,1);return this.setAttribute(`instanceColorStart`,new w(n,3,0)),this.setAttribute(`instanceColorEnd`,new w(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new m(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new b);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),D.setFromBufferAttribute(t),this.boundingBox.union(D))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new i),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)O.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(O)),O.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(O));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}},A=new f,oe=new a,se=new a,j=new f,M=new f,N=new f,P=new a,F=new ae,I=new u,L=new a,R=new b,z=new i,B=new f,V,H;function U(e,t,n){return B.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),B.multiplyScalar(1/B.w),B.x=H/n.width,B.y=H/n.height,B.applyMatrix4(e.projectionMatrixInverse),B.multiplyScalar(1/B.w),Math.abs(Math.max(B.x,B.y))}function ce(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,o=r.attributes.instanceEnd,s=Math.min(r.instanceCount,i.count);for(let r=0,c=s;r<c;r++){I.start.fromBufferAttribute(i,r),I.end.fromBufferAttribute(o,r),I.applyMatrix4(n);let s=new a,c=new a;V.distanceSqToSegment(I.start,I.end,c,s),c.distanceTo(s)<H*.5&&t.push({point:c,pointOnLine:s,distance:V.origin.distanceTo(c),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function le(e,t,r){let i=t.projectionMatrix,o=e.material.resolution,s=e.matrixWorld,c=e.geometry,l=c.attributes.instanceStart,u=c.attributes.instanceEnd,d=Math.min(c.instanceCount,l.count),f=-t.near;V.at(1,N),N.w=1,N.applyMatrix4(t.matrixWorldInverse),N.applyMatrix4(i),N.multiplyScalar(1/N.w),N.x*=o.x/2,N.y*=o.y/2,N.z=0,P.copy(N),F.multiplyMatrices(t.matrixWorldInverse,s);for(let t=0,c=d;t<c;t++){if(j.fromBufferAttribute(l,t),M.fromBufferAttribute(u,t),j.w=1,M.w=1,j.applyMatrix4(F),M.applyMatrix4(F),j.z>f&&M.z>f)continue;if(j.z>f){let e=j.z-M.z,t=(j.z-f)/e;j.lerp(M,t)}else if(M.z>f){let e=M.z-j.z,t=(M.z-f)/e;M.lerp(j,t)}j.applyMatrix4(i),M.applyMatrix4(i),j.multiplyScalar(1/j.w),M.multiplyScalar(1/M.w),j.x*=o.x/2,j.y*=o.y/2,M.x*=o.x/2,M.y*=o.y/2,I.start.copy(j),I.start.z=0,I.end.copy(M),I.end.z=0;let c=I.closestPointToPointParameter(P,!0);I.at(c,L);let d=n.lerp(j.z,M.z,c),p=d>=-1&&d<=1,m=P.distanceTo(L)<H*.5;if(p&&m){I.start.fromBufferAttribute(l,t),I.end.fromBufferAttribute(u,t),I.start.applyMatrix4(s),I.end.applyMatrix4(s);let n=new a,i=new a;V.distanceSqToSegment(I.start,I.end,i,n),r.push({point:i,pointOnLine:n,distance:V.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var W=class extends d{constructor(e=new k,t=new E({color:Math.random()*16777215})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)oe.fromBufferAttribute(t,e),se.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+oe.distanceTo(se);let i=new T(r,2,1);return e.setAttribute(`instanceDistanceStart`,new w(i,1,0)),e.setAttribute(`instanceDistanceEnd`,new w(i,1,1)),this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;V=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material;H=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),z.copy(o.boundingSphere).applyMatrix4(a);let c;if(c=n?H*.5:U(r,Math.max(r.near,z.distanceToPoint(V.origin)),s.resolution),z.radius+=c,V.intersectsSphere(z)===!1)return;o.boundingBox===null&&o.computeBoundingBox(),R.copy(o.boundingBox).applyMatrix4(a);let l;l=n?H*.5:U(r,Math.max(r.near,R.distanceToPoint(V.origin)),s.resolution),R.expandByScalar(l),V.intersectsBox(R)!==!1&&(n?ce(this,t):le(this,r,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(A),this.material.uniforms.resolution.value.set(A.z,A.w))}},G=class extends k{constructor(){super(),this.isLineGeometry=!0,this.type=`LineGeometry`}setPositions(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setPositions(n),this}setColors(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setColors(n),this}setFromPoints(e){let t=e.length-1,n=new Float32Array(6*t);for(let r=0;r<t;r++)n[6*r]=e[r].x,n[6*r+1]=e[r].y,n[6*r+2]=e[r].z||0,n[6*r+3]=e[r+1].x,n[6*r+4]=e[r+1].y,n[6*r+5]=e[r+1].z||0;return super.setPositions(n),this}fromLine(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}},ue=class extends W{constructor(e=new G,t=new E({color:Math.random()*16777215})){super(e,t),this.isLine2=!0,this.type=`Line2`}},K=35,q=`#c1121f`,J=(e,t,n=0)=>new a(e,t,n),Y=e=>Math.min(1,Math.max(0,e)),X=(e,t,n)=>{let r=Y((n-e)/(t-e));return r*r*(3-2*r)},Z=e=>e<=0?0:e>=1?1:1+2.7*(e-1)**3+1.7*(e-1)**2,Q=e=>Math.max(1e-4,e),de=class{disposables=[];dim;accent;fg;faint;solid;occluder;constructor(e=1){this.dim=e,this.accent=this.lineMat(1.8,1),this.fg=this.lineMat(1.1,.55),this.faint=this.fill(q,.07),this.solid=this.fill(q,1),this.occluder=this.fill(`#0a0a0b`,1)}lineMat(e,t){let n=t*this.dim;return this.keep(new E({color:16777215,linewidth:e,transparent:n<1,opacity:n,worldUnits:!1}))}fill(e,t){let n=t>=1?1:t*this.dim;return this.keep(new r({color:e,transparent:n<1,opacity:n,depthWrite:n>=1}))}keep(e){return this.disposables.push(e),e}mesh(e,t){return new d(this.keep(e),t)}edges(e,t=this.accent,n=20){let r=new te(this.keep(e),n),i=this.keep(new k().fromEdgesGeometry(r));return r.dispose(),$(new W(i,t))}path(e,t=this.accent,n=!1){let r=n?[...e,e[0]]:e,i=this.keep(new G);return i.setPositions(r.flatMap(e=>[e.x,e.y,e.z])),$(new ue(i,t))}circle(e,t=this.accent,n=32){return this.path(Array.from({length:n},(t,r)=>J(Math.cos(r/n*Math.PI*2)*e,Math.sin(r/n*Math.PI*2)*e)),t,!0)}bar(e,t=this.fg){let n=new v;return n.add(this.path([J(0,0),J(e,0)],t)),n}};function $(e){let t=e.geometry.attributes.instanceStart;return e.userData.full=t?t.count:0,e}function fe(e,t){let n=t*(e.userData.reveal??1);e.userData.full!==void 0&&(e.geometry.instanceCount=Math.round(e.userData.full*n));for(let t of e.children)fe(t,n)}function pe(e){return e.path([J(.03,.12),J(-.07,-.01),J(0,-.01),J(-.03,-.12),J(.07,.02),J(0,.02)].map(e=>e.multiplyScalar(1.3)),e.accent,!0)}function me(e){let t=new v;t.add(e.edges(new h(.16,.16,.03)));let n=[];for(let e of[-.05,0,.05])n.push(J(e,.08),J(e,.12),J(e,-.08),J(e,-.12),J(.08,e),J(.12,e),J(-.08,e),J(-.12,e));let r=e.keep(new k);return r.setPositions(n.flatMap(e=>[e.x,e.y,e.z])),t.add($(new W(r,e.fg))),t}function he(e){let t=new v;t.add(e.edges(new _(.08,.08,.18,20,1,!0),e.accent,40));let n=e.circle(.08,e.fg,20);return n.rotation.x=Math.PI/2,t.add(n),t.rotation.x=.35,t}function ge(e,t=.22,n=.15,r=e.accent){let i=new v;return i.add(e.path([J(-t/2,-n/2),J(t/2,-n/2),J(t/2,n/2),J(-t/2,n/2)],r,!0)),i.add(e.path([J(-t/2,n/2),J(0,-n*.05),J(t/2,n/2)],r)),i}function _e(e){let t=new v,n=[-.3,.3,-.3,.3],r=[.8,.27,-.27,-.8],i=[pe,me,he,e=>ge(e)],o=n.map((n,a)=>{let o=new v;o.position.set(n,r[a],0);let s=e.fill(q,.06),c=new h(1,.34,.14);o.add(e.mesh(c,s),e.edges(c.clone()));let l=i[a](e);l.position.set(-.33,0,.09);let u=e.path([J(-.12,.05,.08),J(.34,.05,.08)],e.fg),d=e.path([J(-.12,-.05,.08),J(.16,-.05,.08)],e.fg);return o.add(l,u,d),t.add(o),{node:o,fill:s}}),s=[0,1,2].map(n=>{let r=o[n].node.position,i=o[n+1].node.position,a=i.x>r.x?1:-1,s=new re(J(r.x+a*.22,r.y-.17,0),J(r.x+a*.22,r.y-.36,.25),J(i.x-a*.22,i.y+.36,.25),J(i.x-a*.22,i.y+.17,0)),l=e.path(s.getPoints(40)),u=e.mesh(new c(.05,0),e.solid),d=e.mesh(new c(.03,0),e.solid);return t.add(l,u,d),{curve:s,line:l,packet:u,trail:d}}),l=new a;return{group:t,update(n,r){o.forEach(({node:e},t)=>{let r=X(t*.18,t*.18+.14,n);e.scale.setScalar(Q(Z(r))),e.userData.reveal=r});let i=[];s.forEach((e,t)=>{let a=X(t*.18+.1,t*.18+.24,n);e.line.userData.reveal=a;let o=(r*.45+n*2.5+t*.31)%1;i.push(o);let s=a>=.999;e.packet.visible=e.trail.visible=s,s&&(e.packet.position.copy(e.curve.getPointAt(o,l)),e.packet.rotation.set(r*3,r*2,0),e.trail.position.copy(e.curve.getPointAt((o+.82)%1,l)))}),o.forEach(({fill:t},n)=>{t.opacity=(.06+.5*(n===0?1-X(0,.2,i[0]):X(.78,1,i[n-1]))*!!s[Math.max(0,n-1)].packet.visible)*e.dim}),t.rotation.set(.12,-.45+n*.9,0)}}}function ve(t){let n=new v,r=1.3,i=.85,o=new h(r,i,.06);n.add(t.mesh(o,t.faint),t.edges(o.clone()));let s=t.mesh(new e(1.29,.84),t.occluder);s.position.z=.031,n.add(s),n.add(t.path([J(-1.3/2,-.85/2,.033),J(0,.02,.033),J(r/2,-.85/2,.033)],t.fg));let c=new v;c.position.set(0,i/2,.034),c.add(t.path([J(-1.3/2,0),J(r/2,0),J(0,-.47)],t.accent,!0)),n.add(c);let l=new v;l.add(t.mesh(new e(1.1,.72),t.occluder),t.edges(new h(1.1,.72,.005),t.fg));let u=[.9,.75,.82,.5].map((e,n)=>{let r=t.bar(e,n===0?t.accent:t.fg);return r.position.set(-.45,.22-n*.13,.006),l.add(r),r});n.add(l);let d=[0,1,2].map(e=>{let r=ge(t,.36,.24,e===0?t.accent:t.fg),i=new re(J(1.6,1.2-e*.35,.5),J(1.1,.9-e*.2,.7),J(.5,.6,.4),J(0,.15,.1));return n.add(r),{m:r,curve:i}}),f=new v;f.position.set(r/2-.02,i/2-.02,.07),f.add(t.mesh(new g(.1,24),t.solid),t.circle(.13,t.accent)),n.add(f);let p=new a;return{group:n,update(e,t){d.forEach(({m:t,curve:n},r)=>{let i=X(.02+r*.07,.2+r*.07,e);t.visible=i>.001&&i<.999,t.visible&&(n.getPointAt(i,p),t.position.copy(p),t.scale.setScalar(1-i*.6),t.rotation.set(0,0,(1-i)*.6))}),f.scale.setScalar(Q(Z(X(.24,.34,e)))),c.rotation.x=X(.3,.5,e)*Math.PI*.9;let r=X(.45,.7,e);l.position.y=r*.62,u.forEach((t,n)=>t.scale.set(Q(X(.66+n*.05,.76+n*.05,e)),1,1)),n.position.y=-.12+Math.sin(t*.8)*.025,n.rotation.set(-.08+Math.sin(t*.6)*.04,-.35+e*.6,0)}}}var ye=`AUTOMATE THE BORING WORK`,be=[`QWERTYUIOP`,`ASDFGHJKL`,`ZXCVBNM`];function xe(t){let n=new v,r=new v,i=new v;r.add(i),n.add(r);let a=new h(1.92,.07,.78);i.add(t.mesh(a,t.faint),t.edges(a.clone(),t.fg));let o=[],s=(e,n,r,a=.15)=>{let s=new v,c=t.fill(q,.05),l=new h(a,.06,.15);s.add(t.mesh(l,c),t.edges(l.clone())),s.position.set(n,.07,r),i.add(s),o.push({key:s,fill:c,char:e})};be.forEach((e,t)=>{[...e].forEach((e,n)=>s(e,-.765+t*.085+n*.17,-.25+t*.17))}),s(` `,0,.26,.9),i.rotation.x=.85,r.position.set(0,-.62,.2);let c=new v,l=new h(1.6,.9,.04);c.add(t.mesh(new e(1.59,.89),t.occluder),t.edges(l)),c.add(t.path([J(0,-.45,0),J(0,-.62,-.05)],t.fg)),c.add(t.path([J(-.25,-.62,-.05),J(.25,-.62,-.05)],t.fg));let u=[0,1,2,3].map(e=>{let n=t.bar(1.2,e===0?t.accent:t.fg);return n.position.set(-.62,.27-e*.16,.025),c.add(n),n}),d=t.mesh(new h(.04,.1,.01),t.solid);c.add(d),c.position.set(0,.42,-.25),n.add(c);let f=-1,p=-10,m=0;return{group:n,update(e,i){let a=Z(X(0,.28,e));r.position.x=-3.2*(1-a),c.position.x=3.2*(1-a),r.rotation.z=-.25*(1-a),c.rotation.z=.2*(1-a);let s=Y((e-.22)/.78)*24,l=new Map;for(let e=0;e<24;e++){let t=s-e;t>0&&t<1.3&&l.set(ye[e],Math.max(l.get(ye[e])??0,Math.sin(t/1.3*Math.PI)))}i>m&&(f=Math.floor(Math.random()*o.length),p=i,m=i+.2+Math.random()*.3),o.forEach(({key:e,fill:n,char:r},a)=>{let o=a===f?Math.exp(-(i-p)*9)*.6:0,s=Math.max(l.get(r)??0,o);e.position.y=.07-.04*s,n.opacity=(.05+.85*s)*t.dim});let h=0;u.forEach((e,t)=>{let n=Y((s-t*7)/7);e.scale.set(Q(n),1,1),n>0&&(h=t)});let g=Y((s-h*7)/7);d.position.set(-.62+g*1.2+.04,.27-h*.16,.025),d.visible=i%1<.6,n.rotation.set(.05,-.18+e*.36,0),n.position.y=Math.sin(i*.7)*.02}}}function Se(t){let n=new v,r=new v;r.position.set(-.45,0,0);let i=new l,a=.62,o=.3;i.moveTo(-.010000000000000009,-1/2),i.lineTo(a/2-o,-1/2),i.quadraticCurveTo(a/2,-1/2,a/2,-.2),i.lineTo(a/2,1/2-o),i.quadraticCurveTo(a/2,1/2,a/2-o,1/2),i.lineTo(-.010000000000000009,1/2),i.quadraticCurveTo(-.62/2,1/2,-.62/2,1/2-o),i.lineTo(-.62/2,-.2),i.quadraticCurveTo(-.62/2,-1/2,-.010000000000000009,-1/2);let s=new ee(i,{depth:.12,bevelEnabled:!0,bevelThickness:.05,bevelSize:.05,bevelSegments:2,curveSegments:14});r.add(t.mesh(s,t.faint),t.edges(s.clone(),t.accent,35));let c=.18;r.add(t.path([J(0,.53,c),J(0,.1,c)],t.fg)),r.add(t.path([J(-.62/2-.02,.1,.16),J(.33,.1,.16)],t.fg));let u=new v;u.position.set(0,.3,.19999999999999998);let d=new _(.075,.075,.07,16);d.rotateZ(Math.PI/2),u.add(t.edges(d,t.accent,30));let f=[];for(let e=0;e<8;e++){let t=e/8*Math.PI*2;f.push(J(-.035,Math.cos(t)*.078,Math.sin(t)*.078),J(.035,Math.cos(t)*.078,Math.sin(t)*.078))}let p=t.keep(new k);p.setPositions(f.flatMap(e=>[e.x,e.y,e.z])),u.add($(new W(p,t.accent))),r.add(u);let m=[1,-1].map(e=>{let n=t.path([J(-.06,0),J(0,e*.06),J(.06,0)],t.accent);return n.position.set(0,.3+e*.19,.19999999999999998),r.add(n),n});n.add(r);let g=new v;g.position.set(.5,.02,0);let y=new h(.8,1.12,.02);g.add(t.mesh(new e(.79,1.11),t.occluder),t.edges(y,t.fg));let b=Array.from({length:8},(e,n)=>{let r=t.bar(n%3==0?.5:.62,n%3==0?t.accent:t.fg);return g.add(r),{bar:r,offset:n/8}});g.add(t.path([J(.34,.5,.02),J(.34,-.5,.02)],t.fg));let x=t.mesh(new h(.03,.2,.01),t.solid);g.add(x),n.add(g);let S=0;return{group:n,update(e,t,r,i){S+=i*r*.6,u.rotation.x=-(e*16+S+t*.6),m[1].userData.reveal=.4+.6*(.5+.5*Math.sin(t*4)),m[0].userData.reveal=.4+.6*(.5+.5*Math.sin(t*4+Math.PI));let a=e*2.2+t*.04;b.forEach(({bar:e,offset:t})=>{let n=1-(t+a)%1;e.position.set(-.3,-.48+n*.96,.015),e.scale.set(Q(Math.min(X(0,.12,n),1-X(.88,1,n))),1,1)}),x.position.set(.34,.4-e*.8,.025),n.position.y=Math.sin(t*.8)*.02,n.rotation.set(-.55+e*.2,-.25+e*.5,0),g.rotation.set(.45,.2,0)}}}var Ce={flow:_e,mail:ve,keys:xe,mouse:Se},we=class{canvas;reduced;renderer;three=new o;camera=new x(K,1,1,4e3);stages=[];visible=!1;width=0;height=0;pointer={x:0,y:0,tx:0,ty:0};time=0;last=performance.now();velocity=0;resizeObserver;viewObserver;constructor(e,t){this.canvas=e,this.reduced=t,this.renderer=new ne({canvas:e,alpha:!0,antialias:!0}),this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5)),e.closest(`[data-shapes-root]`)?.querySelectorAll(`[data-shape]`).forEach(e=>{let t=Ce[e.dataset.shape??``],n=e.closest(`section`);if(!t||!n)return;let r=new de(e.hasAttribute(`data-shape-dim`)?.45:1),i=t(r),a=new v;a.add(i.group),this.three.add(a),this.stages.push({kit:r,scale:Number(e.dataset.shapeScale)||1,anchor:e,section:n,holder:a,scene:i,q:0})}),this.applyTheme(),this.resizeObserver=new ResizeObserver(()=>this.resize()),this.resizeObserver.observe(e),this.viewObserver=new IntersectionObserver(([e])=>{this.visible=e.isIntersecting,this.last=performance.now()}),this.viewObserver.observe(e),window.addEventListener(`pointermove`,this.onPointer,{passive:!0}),this.resize()}applyTheme(){let e=getComputedStyle(document.documentElement),t=(t,n)=>e.getPropertyValue(t).trim()||n;for(let{kit:e}of this.stages)e.accent.color.set(t(`--c-accent`,`#ef4350`)),e.fg.color.set(t(`--c-paper`,`#fafaf9`)),e.occluder.color.set(t(`--c-ink`,`#0a0a0b`))}render(e=0){let t=performance.now(),n=Math.min((t-this.last)/1e3,.05);if(this.last=t,!this.visible||document.hidden||!this.width)return;this.reduced||(this.time+=n,this.velocity+=(Math.max(-60,Math.min(60,e))-this.velocity)*.1,this.pointer.x+=(this.pointer.tx-this.pointer.x)*.06,this.pointer.y+=(this.pointer.ty-this.pointer.y)*.06);let r=window.innerHeight,i=this.canvas.getBoundingClientRect();for(let e of this.stages){let t=e.section.getBoundingClientRect(),a=Y((r-t.top)/(t.height+r)),o=this.reduced?1:X(.04,.17,a)*(1-X(.86,.99,a)),s=e.anchor.getBoundingClientRect(),c=s.bottom>i.top&&s.top<i.bottom&&s.width>0;if(e.holder.visible=c&&o>.001,!e.holder.visible)continue;let l=this.reduced?1:Y((a-.12)/.52);e.q=this.reduced?l:e.q+(l-e.q)*Math.min(1,n*5),e.scene.update(e.q,this.time,n,this.velocity);let u=Math.min(s.width,s.height)/2;e.holder.scale.setScalar(Q(u*.9*e.scale*(.82+.18*o))),e.holder.position.set(s.left+s.width/2-this.width/2,-(s.top-i.top+s.height/2-this.height/2),0),e.holder.rotation.set(this.pointer.y*.18,this.pointer.x*.25,0),fe(e.holder,o)}this.renderer.render(this.three,this.camera)}destroy(){window.removeEventListener(`pointermove`,this.onPointer),this.resizeObserver.disconnect(),this.viewObserver.disconnect();for(let{kit:e}of this.stages)e.disposables.forEach(e=>e.dispose());this.renderer.dispose(),this.renderer.forceContextLoss()}resize(){if(this.width=this.canvas.clientWidth,this.height=this.canvas.clientHeight,this.width&&this.height){this.renderer.setSize(this.width,this.height,!1),this.camera.aspect=this.width/this.height,this.camera.position.z=this.height/2/Math.tan(K*Math.PI/360),this.camera.near=this.camera.position.z*.1,this.camera.far=this.camera.position.z*3,this.camera.updateProjectionMatrix();for(let{kit:e}of this.stages)for(let t of[e.accent,e.fg])t.resolution.set(this.width,this.height)}}onPointer=e=>{this.pointer.tx=e.clientX/window.innerWidth*2-1,this.pointer.ty=e.clientY/window.innerHeight*2-1}};export{we as Shapes};