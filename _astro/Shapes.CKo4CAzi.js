import{A as e,C as t,D as n,E as r,F as i,G as a,H as o,I as s,N as c,P as l,S as u,T as d,U as f,V as p,W as m,_ as h,a as g,b as _,c as v,d as y,f as ee,g as b,h as te,i as x,j as S,k as ne,l as re,m as ie,n as C,r as ae,t as w,w as oe,y as se}from"./three.module.9aDT5iY-.js";C.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new o},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},w.line={uniforms:p.merge([C.common,C.fog,C.line]),vertexShader:`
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
		`};var T=class extends l{constructor(e){super({type:`LineMaterial`,uniforms:p.clone(w.line.uniforms),vertexShader:w.line.vertexShader,fragmentShader:w.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},ce=new x,E=new f,D=class extends se{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new b([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new b([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new _(t,6,1);return this.setAttribute(`instanceStart`,new u(n,3,0)),this.setAttribute(`instanceEnd`,new u(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new _(t,6,1);return this.setAttribute(`instanceColorStart`,new u(n,3,0)),this.setAttribute(`instanceColorEnd`,new u(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new a(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new x);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),ce.setFromBufferAttribute(t),this.boundingBox.union(ce))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new s),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)E.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(E)),E.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(E));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}},O=new m,le=new f,k=new f,A=new m,j=new m,M=new m,N=new f,P=new d,F=new t,ue=new f,I=new x,L=new s,R=new m,z,B;function V(e,t,n){return R.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),R.multiplyScalar(1/R.w),R.x=B/n.width,R.y=B/n.height,R.applyMatrix4(e.projectionMatrixInverse),R.multiplyScalar(1/R.w),Math.abs(Math.max(R.x,R.y))}function de(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,a=r.attributes.instanceEnd,o=Math.min(r.instanceCount,i.count);for(let r=0,s=o;r<s;r++){F.start.fromBufferAttribute(i,r),F.end.fromBufferAttribute(a,r),F.applyMatrix4(n);let o=new f,s=new f;z.distanceSqToSegment(F.start,F.end,s,o),s.distanceTo(o)<B*.5&&t.push({point:s,pointOnLine:o,distance:z.origin.distanceTo(s),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function fe(e,t,n){let r=t.projectionMatrix,i=e.material.resolution,a=e.matrixWorld,o=e.geometry,s=o.attributes.instanceStart,c=o.attributes.instanceEnd,l=Math.min(o.instanceCount,s.count),u=-t.near;z.at(1,M),M.w=1,M.applyMatrix4(t.matrixWorldInverse),M.applyMatrix4(r),M.multiplyScalar(1/M.w),M.x*=i.x/2,M.y*=i.y/2,M.z=0,N.copy(M),P.multiplyMatrices(t.matrixWorldInverse,a);for(let t=0,o=l;t<o;t++){if(A.fromBufferAttribute(s,t),j.fromBufferAttribute(c,t),A.w=1,j.w=1,A.applyMatrix4(P),j.applyMatrix4(P),A.z>u&&j.z>u)continue;if(A.z>u){let e=A.z-j.z,t=(A.z-u)/e;A.lerp(j,t)}else if(j.z>u){let e=j.z-A.z,t=(j.z-u)/e;j.lerp(A,t)}A.applyMatrix4(r),j.applyMatrix4(r),A.multiplyScalar(1/A.w),j.multiplyScalar(1/j.w),A.x*=i.x/2,A.y*=i.y/2,j.x*=i.x/2,j.y*=i.y/2,F.start.copy(A),F.start.z=0,F.end.copy(j),F.end.z=0;let o=F.closestPointToPointParameter(N,!0);F.at(o,ue);let l=oe.lerp(A.z,j.z,o),d=l>=-1&&l<=1,p=N.distanceTo(ue)<B*.5;if(d&&p){F.start.fromBufferAttribute(s,t),F.end.fromBufferAttribute(c,t),F.start.applyMatrix4(a),F.end.applyMatrix4(a);let r=new f,i=new f;z.distanceSqToSegment(F.start,F.end,i,r),n.push({point:i,pointOnLine:r,distance:z.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var H=class extends r{constructor(e=new D,t=new T({color:Math.random()*16777215})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)le.fromBufferAttribute(t,e),k.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+le.distanceTo(k);let i=new _(r,2,1);return e.setAttribute(`instanceDistanceStart`,new u(i,1,0)),e.setAttribute(`instanceDistanceEnd`,new u(i,1,1)),this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;z=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material;B=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),L.copy(o.boundingSphere).applyMatrix4(a);let c;if(c=n?B*.5:V(r,Math.max(r.near,L.distanceToPoint(z.origin)),s.resolution),L.radius+=c,z.intersectsSphere(L)===!1)return;o.boundingBox===null&&o.computeBoundingBox(),I.copy(o.boundingBox).applyMatrix4(a);let l;l=n?B*.5:V(r,Math.max(r.near,I.distanceToPoint(z.origin)),s.resolution),I.expandByScalar(l),z.intersectsBox(I)!==!1&&(n?de(this,t):fe(this,r,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(O),this.material.uniforms.resolution.value.set(O.z,O.w))}},U=class extends D{constructor(){super(),this.isLineGeometry=!0,this.type=`LineGeometry`}setPositions(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setPositions(n),this}setColors(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setColors(n),this}setFromPoints(e){let t=e.length-1,n=new Float32Array(6*t);for(let r=0;r<t;r++)n[6*r]=e[r].x,n[6*r+1]=e[r].y,n[6*r+2]=e[r].z||0,n[6*r+3]=e[r+1].x,n[6*r+4]=e[r+1].y,n[6*r+5]=e[r+1].z||0;return super.setPositions(n),this}fromLine(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}},pe=class extends H{constructor(e=new U,t=new T({color:Math.random()*16777215})){super(e,t),this.isLine2=!0,this.type=`Line2`}},me=35,W=`#c1121f`,G=(e,t,n=0)=>new f(e,t,n),K=e=>Math.min(1,Math.max(0,e)),q=(e,t,n)=>{let r=K((n-e)/(t-e));return r*r*(3-2*r)},J=e=>e<=0?0:e>=1?1:1+2.7*(e-1)**3+1.7*(e-1)**2,Y=e=>Math.max(1e-4,e),he=`#3b3b41`,X=G(.35,.85,.55).normalize();function Z(e){e.attributes.normal||e.computeVertexNormals();let t=e.attributes.normal,n=[];for(let e=0;e<t.count;e++){let r=.5+.5*Math.max(0,t.getX(e)*X.x+t.getY(e)*X.y+t.getZ(e)*X.z);n.push(r,r,r)}return e.setAttribute(`color`,new b(n,3)),e}var ge=class{disposables=[];dim;accent;fg;faint;solid;occluder;constructor(e=1){this.dim=e,this.accent=this.lineMat(1.8,1),this.fg=this.lineMat(1.1,.55),this.faint=this.fill(W,.07),this.solid=this.fill(W,1),this.occluder=this.fill(`#0a0a0b`,1)}lineMat(e,t){let n=t*this.dim;return this.keep(new T({color:16777215,linewidth:e,transparent:n<1,opacity:n,worldUnits:!1}))}fill(e,t){let r=t>=1?1:t*this.dim;return this.keep(new n({color:e,transparent:r<1,opacity:r,depthWrite:r>=1}))}matte(e){return this.keep(new n({color:e,vertexColors:!0}))}keep(e){return this.disposables.push(e),e}mesh(e,t){return new r(this.keep(e),t)}edges(e,t=this.accent,n=20){let r=new ie(this.keep(e),n),i=this.keep(new D().fromEdgesGeometry(r));return r.dispose(),Q(new H(i,t))}path(e,t=this.accent,n=!1){let r=n?[...e,e[0]]:e,i=this.keep(new U);return i.setPositions(r.flatMap(e=>[e.x,e.y,e.z])),Q(new pe(i,t))}circle(e,t=this.accent,n=32){return this.path(Array.from({length:n},(t,r)=>G(Math.cos(r/n*Math.PI*2)*e,Math.sin(r/n*Math.PI*2)*e)),t,!0)}bar(e,t=this.fg){let n=new h;return n.add(this.path([G(0,0),G(e,0)],t)),n}};function Q(e){let t=e.geometry.attributes.instanceStart;return e.userData.full=t?t.count:0,e}function _e(e,t){let n=t*(e.userData.reveal??1);e.userData.full!==void 0&&(e.geometry.instanceCount=Math.round(e.userData.full*n));for(let t of e.children)_e(t,n)}function ve(e){return e.path([G(.03,.12),G(-.07,-.01),G(0,-.01),G(-.03,-.12),G(.07,.02),G(0,.02)].map(e=>e.multiplyScalar(1.3)),e.accent,!0)}function ye(e){let t=new h;t.add(e.edges(new g(.16,.16,.03)));let n=[];for(let e of[-.05,0,.05])n.push(G(e,.08),G(e,.12),G(e,-.08),G(e,-.12),G(.08,e),G(.12,e),G(-.08,e),G(-.12,e));let r=e.keep(new D);return r.setPositions(n.flatMap(e=>[e.x,e.y,e.z])),t.add(Q(new H(r,e.fg))),t}function be(e){let t=new h;t.add(e.edges(new ee(.08,.08,.18,20,1,!0),e.accent,40));let n=e.circle(.08,e.fg,20);return n.rotation.x=Math.PI/2,t.add(n),t.rotation.x=.35,t}function xe(e,t=.22,n=.15,r=e.accent){let i=new h;return i.add(e.path([G(-t/2,-n/2),G(t/2,-n/2),G(t/2,n/2),G(-t/2,n/2)],r,!0)),i.add(e.path([G(-t/2,n/2),G(0,-n*.05),G(t/2,n/2)],r)),i}function Se(e){let t=new h,n=[-.3,.3,-.3,.3],r=[.8,.27,-.27,-.8],i=[ve,ye,be,e=>xe(e)],a=n.map((n,a)=>{let o=new h;o.position.set(n,r[a],0);let s=e.fill(W,.06),c=new g(1,.34,.14);o.add(e.mesh(c,s),e.edges(c.clone()));let l=i[a](e);l.position.set(-.33,0,.09);let u=e.path([G(-.12,.05,.08),G(.34,.05,.08)],e.fg),d=e.path([G(-.12,-.05,.08),G(.16,-.05,.08)],e.fg);return o.add(l,u,d),t.add(o),{node:o,fill:s}}),o=[0,1,2].map(n=>{let r=a[n].node.position,i=a[n+1].node.position,o=i.x>r.x?1:-1,s=new y(G(r.x+o*.22,r.y-.17,0),G(r.x+o*.22,r.y-.36,.25),G(i.x-o*.22,i.y+.36,.25),G(i.x-o*.22,i.y+.17,0)),c=e.path(s.getPoints(40)),l=e.mesh(new ne(.05,0),e.solid),u=e.mesh(new ne(.03,0),e.solid);return t.add(c,l,u),{curve:s,line:c,packet:l,trail:u}}),s=new f;return{group:t,update(n,r){a.forEach(({node:e},t)=>{let r=q(t*.18,t*.18+.14,n);e.scale.setScalar(Y(J(r))),e.userData.reveal=r});let i=[];o.forEach((e,t)=>{let a=q(t*.18+.1,t*.18+.24,n);e.line.userData.reveal=a;let o=(r*.45+n*2.5+t*.31)%1;i.push(o);let c=a>=.999;e.packet.visible=e.trail.visible=c,c&&(e.packet.position.copy(e.curve.getPointAt(o,s)),e.packet.rotation.set(r*3,r*2,0),e.trail.position.copy(e.curve.getPointAt((o+.82)%1,s)))}),a.forEach(({fill:t},n)=>{t.opacity=(.06+.5*(n===0?1-q(0,.2,i[0]):q(.78,1,i[n-1]))*!!o[Math.max(0,n-1)].packet.visible)*e.dim}),t.rotation.set(.12,-.45+n*.9,0)}}}function Ce(e){let t=new h,n=1.3,r=.85,i=new g(n,r,.06);t.add(e.mesh(i,e.faint),e.edges(i.clone()));let a=e.mesh(new S(1.29,.84),e.occluder);a.position.z=.031,t.add(a),t.add(e.path([G(-1.3/2,-.85/2,.033),G(0,.02,.033),G(n/2,-.85/2,.033)],e.fg));let o=new h;o.position.set(0,r/2,.034),o.add(e.path([G(-1.3/2,0),G(n/2,0),G(0,-.47)],e.accent,!0)),t.add(o);let s=new h;s.add(e.mesh(new S(1.1,.72),e.occluder),e.edges(new g(1.1,.72,.005),e.fg));let c=[.9,.75,.82,.5].map((t,n)=>{let r=e.bar(t,n===0?e.accent:e.fg);return r.position.set(-.45,.22-n*.13,.006),s.add(r),r});t.add(s);let l=[0,1,2].map(n=>{let r=xe(e,.36,.24,n===0?e.accent:e.fg),i=new y(G(1.6,1.2-n*.35,.5),G(1.1,.9-n*.2,.7),G(.5,.6,.4),G(0,.15,.1));return t.add(r),{m:r,curve:i}}),u=new h;u.position.set(n/2-.02,r/2-.02,.07),u.add(e.mesh(new v(.1,24),e.solid),e.circle(.13,e.accent)),t.add(u);let d=new f;return{group:t,update(e,n){l.forEach(({m:t,curve:n},r)=>{let i=q(.02+r*.07,.2+r*.07,e);t.visible=i>.001&&i<.999,t.visible&&(n.getPointAt(i,d),t.position.copy(d),t.scale.setScalar(1-i*.6),t.rotation.set(0,0,(1-i)*.6))}),u.scale.setScalar(Y(J(q(.24,.34,e)))),o.rotation.x=q(.3,.5,e)*Math.PI*.9;let r=q(.45,.7,e);s.position.y=r*.62,c.forEach((t,n)=>t.scale.set(Y(q(.66+n*.05,.76+n*.05,e)),1,1)),t.position.y=-.12+Math.sin(n*.8)*.025,t.rotation.set(-.08+Math.sin(n*.6)*.04,-.35+e*.6,0)}}}var $=`AUTOMATE THE BORING WORK`,we=[`QWERTYUIOP`,`ASDFGHJKL`,`ZXCVBNM`],Te=`#141416`,Ee=new re(Te),De=new re(`#6b6b73`);function Oe(e){let t=new h,n=new h,r=new h;n.add(r),t.add(n);let i=Z(new g(1.92,.07,.78));r.add(e.mesh(i,e.matte(W)));let a=[],o=(t,n,i,o=.15)=>{let s=new h,c=e.matte(Te),l=Z(new g(o,.06,.15));s.add(e.mesh(l,c)),s.position.set(n,.07,i),r.add(s),a.push({key:s,fill:c,char:t})};we.forEach((e,t)=>{[...e].forEach((e,n)=>o(e,-.765+t*.085+n*.17,-.25+t*.17))}),o(` `,0,.26,.9),r.rotation.x=.85,n.position.set(0,-.62,.2);let s=new h,c=e.matte(W);s.add(e.mesh(Z(new g(1.6,.9,.05)),c));let l=e.mesh(new S(1.48,.78),e.occluder);l.position.z=.027,s.add(l);let u=e.mesh(Z(new g(.08,.2,.05)),c);u.position.set(0,-.54,-.04);let d=e.mesh(Z(new g(.5,.03,.22)),c);d.position.set(0,-.64,-.04),s.add(u,d);let f=e.mesh(new g(.04,.12,.01),e.fill(`#fafaf9`,1));f.position.set(-.6,.26,.03),s.add(f),s.position.set(0,.42,-.25),t.add(s);let p=-1,m=-10,_=0;return{group:t,update(e,r){let i=J(q(0,.28,e));n.position.x=-3.2*(1-i),s.position.x=3.2*(1-i),n.rotation.z=-.25*(1-i),s.rotation.z=.2*(1-i);let o=K((e-.22)/.78)*24,c=new Map;for(let e=0;e<24;e++){let t=o-e;t>0&&t<1.3&&c.set($[e],Math.max(c.get($[e])??0,Math.sin(t/1.3*Math.PI)))}r>_&&(p=Math.floor(Math.random()*a.length),m=r,_=r+.2+Math.random()*.3),a.forEach(({key:e,fill:t,char:n},i)=>{let a=i===p?Math.exp(-(r-m)*9)*.6:0,o=Math.max(c.get(n)??0,a);e.position.y=.07-.04*o,t.color.copy(Ee).lerp(De,o)}),f.visible=r%1<.6,t.rotation.set(.05,-.18+e*.36,0),t.position.y=Math.sin(r*.7)*.02}}}function ke(e){let t=new h,n=new h;n.position.set(-.45,0,0);let r=new i,a=.62,o=.3;r.moveTo(-.010000000000000009,-1/2),r.lineTo(a/2-o,-1/2),r.quadraticCurveTo(a/2,-1/2,a/2,-.2),r.lineTo(a/2,1/2-o),r.quadraticCurveTo(a/2,1/2,a/2-o,1/2),r.lineTo(-.010000000000000009,1/2),r.quadraticCurveTo(-.62/2,1/2,-.62/2,1/2-o),r.lineTo(-.62/2,-.2),r.quadraticCurveTo(-.62/2,-1/2,-.010000000000000009,-1/2);let s=new te(r,{depth:.12,bevelEnabled:!0,bevelThickness:.05,bevelSize:.05,bevelSegments:2,curveSegments:14});n.add(e.mesh(Z(s),e.matte(he)));let c=.18,l=e.lineMat(1.4,1);l.color.set(`#0a0a0b`),n.add(e.path([G(0,.53,c),G(0,.1,c)],l)),n.add(e.path([G(-.62/2-.02,.1,.16),G(.33,.1,.16)],l));let u=new h;u.position.set(0,.3,.19999999999999998);let d=new ee(.075,.075,.07,16);d.rotateZ(Math.PI/2),u.add(e.mesh(Z(d),e.matte(W)));let f=[];for(let e=0;e<8;e++){let t=e/8*Math.PI*2;f.push(G(-.035,Math.cos(t)*.078,Math.sin(t)*.078),G(.035,Math.cos(t)*.078,Math.sin(t)*.078))}let p=e.keep(new D);p.setPositions(f.flatMap(e=>[e.x,e.y,e.z])),u.add(Q(new H(p,e.accent))),n.add(u);let m=[1,-1].map(t=>{let r=e.path([G(-.06,0),G(0,t*.06),G(.06,0)],e.accent);return r.position.set(0,.3+t*.19,.19999999999999998),n.add(r),r});t.add(n);let _=new h;_.position.set(.5,.02,0);let v=new g(.8,1.12,.02);_.add(e.mesh(new S(.79,1.11),e.occluder),e.edges(v,e.fg));let y=Array.from({length:8},(t,n)=>{let r=e.bar(n%3==0?.5:.62,n%3==0?e.accent:e.fg);return _.add(r),{bar:r,offset:n/8}});_.add(e.path([G(.34,.5,.02),G(.34,-.5,.02)],e.fg));let b=e.mesh(new g(.03,.2,.01),e.solid);_.add(b),t.add(_);let x=0;return{group:t,update(e,n,r,i){x+=i*r*.6,u.rotation.x=-(e*16+x+n*.6),m[1].userData.reveal=.4+.6*(.5+.5*Math.sin(n*4)),m[0].userData.reveal=.4+.6*(.5+.5*Math.sin(n*4+Math.PI));let a=e*2.2+n*.04;y.forEach(({bar:e,offset:t})=>{let n=1-(t+a)%1;e.position.set(-.3,-.48+n*.96,.015),e.scale.set(Y(Math.min(q(0,.12,n),1-q(.88,1,n))),1,1)}),b.position.set(.34,.4-e*.8,.025),t.position.y=Math.sin(n*.8)*.02,t.rotation.set(-.55+e*.2,-.25+e*.5,0),_.rotation.set(.45,.2,0)}}}var Ae={flow:Se,mail:Ce,keys:Oe,mouse:ke},je=class{canvas;reduced;renderer;three=new c;camera=new e(me,1,1,4e3);stages=[];visible=!1;width=0;height=0;pointer={x:0,y:0,tx:0,ty:0};time=0;last=performance.now();velocity=0;resizeObserver;viewObserver;constructor(e,t){this.canvas=e,this.reduced=t,this.renderer=new ae({canvas:e,alpha:!0,antialias:!0}),this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5)),e.closest(`[data-shapes-root]`)?.querySelectorAll(`[data-shape]`).forEach(e=>{let t=Ae[e.dataset.shape??``],n=e.closest(`section`);if(!t||!n)return;let r=new ge(e.hasAttribute(`data-shape-dim`)?.45:1),i=t(r),a=new h;a.add(i.group),this.three.add(a),this.stages.push({kit:r,scale:Number(e.dataset.shapeScale)||1,anchor:e,section:n,holder:a,scene:i,q:0,list:n.querySelector(`[data-snap-scroll]`)})}),this.applyTheme(),this.resizeObserver=new ResizeObserver(()=>this.resize()),this.resizeObserver.observe(e),this.viewObserver=new IntersectionObserver(([e])=>{this.visible=e.isIntersecting,this.last=performance.now()}),this.viewObserver.observe(e),window.addEventListener(`pointermove`,this.onPointer,{passive:!0}),this.resize()}applyTheme(){let e=getComputedStyle(document.documentElement),t=(t,n)=>e.getPropertyValue(t).trim()||n;for(let{kit:e}of this.stages)e.accent.color.set(t(`--c-accent`,`#ef4350`)),e.fg.color.set(t(`--c-paper`,`#fafaf9`)),e.occluder.color.set(t(`--c-ink`,`#0a0a0b`))}render(e=0){let t=performance.now(),n=Math.min((t-this.last)/1e3,.05);if(this.last=t,!this.visible||document.hidden||!this.width)return;this.reduced||(this.time+=n,this.velocity+=(Math.max(-60,Math.min(60,e))-this.velocity)*.1,this.pointer.x+=(this.pointer.tx-this.pointer.x)*.06,this.pointer.y+=(this.pointer.ty-this.pointer.y)*.06);let r=window.innerHeight,i=this.canvas.getBoundingClientRect();for(let e of this.stages){let t=e.section.getBoundingClientRect(),a=K((r-t.top)/(t.height+r)),o=this.reduced?1:q(.04,.17,a)*(1-q(.86,.99,a)),s=e.anchor.getBoundingClientRect(),c=s.bottom>i.top&&s.top<i.bottom&&s.width>0;if(e.holder.visible=c&&o>.001,!e.holder.visible)continue;let l=this.reduced?1:K((a-.12)/.52);if(e.list&&!this.reduced){let n=K((r-t.top)/t.height),i=e.list.scrollHeight-e.list.clientHeight;l=n*(.35+.65*(i>0?e.list.scrollTop/i:1))}e.q=this.reduced?l:e.q+(l-e.q)*Math.min(1,n*5),e.scene.update(e.q,this.time,n,this.velocity);let u=Math.min(s.width,s.height)/2;e.holder.scale.setScalar(Y(u*.9*e.scale*(.82+.18*o))),e.holder.position.set(s.left+s.width/2-this.width/2,-(s.top-i.top+s.height/2-this.height/2),0),e.holder.rotation.set(this.pointer.y*.18,this.pointer.x*.25,0),_e(e.holder,o)}this.renderer.render(this.three,this.camera)}destroy(){window.removeEventListener(`pointermove`,this.onPointer),this.resizeObserver.disconnect(),this.viewObserver.disconnect();for(let{kit:e}of this.stages)e.disposables.forEach(e=>e.dispose());this.renderer.dispose(),this.renderer.forceContextLoss()}resize(){if(this.width=this.canvas.clientWidth,this.height=this.canvas.clientHeight,this.width&&this.height){this.renderer.setSize(this.width,this.height,!1),this.camera.aspect=this.width/this.height,this.camera.position.z=this.height/2/Math.tan(me*Math.PI/360),this.camera.near=this.camera.position.z*.1,this.camera.far=this.camera.position.z*3,this.camera.updateProjectionMatrix();for(let{kit:e}of this.stages)for(let t of e.disposables)t instanceof T&&t.resolution.set(this.width,this.height)}}onPointer=e=>{this.pointer.tx=e.clientX/window.innerWidth*2-1,this.pointer.ty=e.clientY/window.innerHeight*2-1}};export{je as Shapes};