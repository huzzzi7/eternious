import{A as e,B as t,C as n,D as r,E as i,F as a,G as o,H as s,I as c,L as l,N as u,P as d,S as f,T as p,U as m,V as h,W as g,_,a as v,b as y,c as b,d as x,f as S,g as C,h as w,i as T,j as E,k as ee,l as te,m as ne,n as D,r as re,s as ie,t as O,w as ae,y as oe}from"./three.module.9aDT5iY-.js";D.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new s},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},O.line={uniforms:h.merge([D.common,D.fog,D.line]),vertexShader:`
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
		`};var k=class extends d{constructor(e){super({type:`LineMaterial`,uniforms:h.clone(O.line.uniforms),vertexShader:O.line.vertexShader,fragmentShader:O.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},se=new T,A=new m,j=class extends oe{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new C([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new C([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new y(t,6,1);return this.setAttribute(`instanceStart`,new f(n,3,0)),this.setAttribute(`instanceEnd`,new f(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new y(t,6,1);return this.setAttribute(`instanceColorStart`,new f(n,3,0)),this.setAttribute(`instanceColorEnd`,new f(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new o(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new T);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),se.setFromBufferAttribute(t),this.boundingBox.union(se))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new c),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)A.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(A)),A.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(A));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}},M=new g,ce=new m,le=new m,N=new g,P=new g,F=new g,I=new m,L=new p,R=new n,ue=new m,z=new T,B=new c,V=new g,H,U;function de(e,t,n){return V.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),V.multiplyScalar(1/V.w),V.x=U/n.width,V.y=U/n.height,V.applyMatrix4(e.projectionMatrixInverse),V.multiplyScalar(1/V.w),Math.abs(Math.max(V.x,V.y))}function fe(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,a=r.attributes.instanceEnd,o=Math.min(r.instanceCount,i.count);for(let r=0,s=o;r<s;r++){R.start.fromBufferAttribute(i,r),R.end.fromBufferAttribute(a,r),R.applyMatrix4(n);let o=new m,s=new m;H.distanceSqToSegment(R.start,R.end,s,o),s.distanceTo(o)<U*.5&&t.push({point:s,pointOnLine:o,distance:H.origin.distanceTo(s),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function pe(e,t,n){let r=t.projectionMatrix,i=e.material.resolution,a=e.matrixWorld,o=e.geometry,s=o.attributes.instanceStart,c=o.attributes.instanceEnd,l=Math.min(o.instanceCount,s.count),u=-t.near;H.at(1,F),F.w=1,F.applyMatrix4(t.matrixWorldInverse),F.applyMatrix4(r),F.multiplyScalar(1/F.w),F.x*=i.x/2,F.y*=i.y/2,F.z=0,I.copy(F),L.multiplyMatrices(t.matrixWorldInverse,a);for(let t=0,o=l;t<o;t++){if(N.fromBufferAttribute(s,t),P.fromBufferAttribute(c,t),N.w=1,P.w=1,N.applyMatrix4(L),P.applyMatrix4(L),N.z>u&&P.z>u)continue;if(N.z>u){let e=N.z-P.z,t=(N.z-u)/e;N.lerp(P,t)}else if(P.z>u){let e=P.z-N.z,t=(P.z-u)/e;P.lerp(N,t)}N.applyMatrix4(r),P.applyMatrix4(r),N.multiplyScalar(1/N.w),P.multiplyScalar(1/P.w),N.x*=i.x/2,N.y*=i.y/2,P.x*=i.x/2,P.y*=i.y/2,R.start.copy(N),R.start.z=0,R.end.copy(P),R.end.z=0;let o=R.closestPointToPointParameter(I,!0);R.at(o,ue);let l=ae.lerp(N.z,P.z,o),d=l>=-1&&l<=1,f=I.distanceTo(ue)<U*.5;if(d&&f){R.start.fromBufferAttribute(s,t),R.end.fromBufferAttribute(c,t),R.start.applyMatrix4(a),R.end.applyMatrix4(a);let r=new m,i=new m;H.distanceSqToSegment(R.start,R.end,i,r),n.push({point:i,pointOnLine:r,distance:H.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var W=class extends i{constructor(e=new j,t=new k({color:Math.random()*16777215})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)ce.fromBufferAttribute(t,e),le.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+ce.distanceTo(le);let i=new y(r,2,1);return e.setAttribute(`instanceDistanceStart`,new f(i,1,0)),e.setAttribute(`instanceDistanceEnd`,new f(i,1,1)),this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;H=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material;U=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),B.copy(o.boundingSphere).applyMatrix4(a);let c;if(c=n?U*.5:de(r,Math.max(r.near,B.distanceToPoint(H.origin)),s.resolution),B.radius+=c,H.intersectsSphere(B)===!1)return;o.boundingBox===null&&o.computeBoundingBox(),z.copy(o.boundingBox).applyMatrix4(a);let l;l=n?U*.5:de(r,Math.max(r.near,z.distanceToPoint(H.origin)),s.resolution),z.expandByScalar(l),H.intersectsBox(z)!==!1&&(n?fe(this,t):pe(this,r,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(M),this.material.uniforms.resolution.value.set(M.z,M.w))}},me=class extends j{constructor(){super(),this.isLineGeometry=!0,this.type=`LineGeometry`}setPositions(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setPositions(n),this}setColors(e){let t=e.length-3,n=new Float32Array(2*t);for(let r=0;r<t;r+=3)n[2*r]=e[r],n[2*r+1]=e[r+1],n[2*r+2]=e[r+2],n[2*r+3]=e[r+3],n[2*r+4]=e[r+4],n[2*r+5]=e[r+5];return super.setColors(n),this}setFromPoints(e){let t=e.length-1,n=new Float32Array(6*t);for(let r=0;r<t;r++)n[6*r]=e[r].x,n[6*r+1]=e[r].y,n[6*r+2]=e[r].z||0,n[6*r+3]=e[r+1].x,n[6*r+4]=e[r+1].y,n[6*r+5]=e[r+1].z||0;return super.setPositions(n),this}fromLine(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}},he=class extends W{constructor(e=new me,t=new k({color:Math.random()*16777215})){super(e,t),this.isLine2=!0,this.type=`Line2`}},ge=35,G=`#c1121f`,K=(e,t,n=0)=>new m(e,t,n),q=e=>Math.min(1,Math.max(0,e)),J=(e,t,n)=>{let r=q((n-e)/(t-e));return r*r*(3-2*r)},Y=e=>e<=0?0:e>=1?1:1+2.7*(e-1)**3+1.7*(e-1)**2,X=e=>Math.max(1e-4,e),_e=`#3b3b41`,Z=K(.35,.85,.55).normalize();function Q(e){e.attributes.normal||e.computeVertexNormals();let t=e.attributes.normal,n=[];for(let e=0;e<t.count;e++){let r=.5+.5*Math.max(0,t.getX(e)*Z.x+t.getY(e)*Z.y+t.getZ(e)*Z.z);n.push(r,r,r)}return e.setAttribute(`color`,new C(n,3)),e}var ve=class{disposables=[];dim;accent;fg;faint;solid;occluder;constructor(e=1){this.dim=e,this.accent=this.lineMat(1.8,1),this.fg=this.lineMat(1.1,.55),this.faint=this.fill(G,.07),this.solid=this.fill(G,1),this.occluder=this.fill(`#0a0a0b`,1)}lineMat(e,t){let n=t*this.dim;return this.keep(new k({color:16777215,linewidth:e,transparent:n<1,opacity:n,worldUnits:!1}))}fill(e,t){let n=t>=1?1:t*this.dim;return this.keep(new r({color:e,transparent:n<1,opacity:n,depthWrite:n>=1}))}matte(e){return this.keep(new r({color:e,vertexColors:!0}))}keep(e){return this.disposables.push(e),e}mesh(e,t){return new i(this.keep(e),t)}edges(e,t=this.accent,n=20){let r=new ne(this.keep(e),n),i=this.keep(new j().fromEdgesGeometry(r));return r.dispose(),$(new W(i,t))}path(e,t=this.accent,n=!1){let r=n?[...e,e[0]]:e,i=this.keep(new me);return i.setPositions(r.flatMap(e=>[e.x,e.y,e.z])),$(new he(i,t))}circle(e,t=this.accent,n=32){return this.path(Array.from({length:n},(t,r)=>K(Math.cos(r/n*Math.PI*2)*e,Math.sin(r/n*Math.PI*2)*e)),t,!0)}bar(e,t=this.fg){let n=new _;return n.add(this.path([K(0,0),K(e,0)],t)),n}};function $(e){let t=e.geometry.attributes.instanceStart;return e.userData.full=t?t.count:0,e}function ye(e,t){let n=t*(e.userData.reveal??1);e.userData.full!==void 0&&(e.geometry.instanceCount=Math.round(e.userData.full*n));for(let t of e.children)ye(t,n)}function be(e){return e.path([K(.03,.12),K(-.07,-.01),K(0,-.01),K(-.03,-.12),K(.07,.02),K(0,.02)].map(e=>e.multiplyScalar(1.3)),e.accent,!0)}function xe(e){let t=new _;t.add(e.edges(new v(.16,.16,.03)));let n=[];for(let e of[-.05,0,.05])n.push(K(e,.08),K(e,.12),K(e,-.08),K(e,-.12),K(.08,e),K(.12,e),K(-.08,e),K(-.12,e));let r=e.keep(new j);return r.setPositions(n.flatMap(e=>[e.x,e.y,e.z])),t.add($(new W(r,e.fg))),t}function Se(e){let t=new _;t.add(e.edges(new S(.08,.08,.18,20,1,!0),e.accent,40));let n=e.circle(.08,e.fg,20);return n.rotation.x=Math.PI/2,t.add(n),t.rotation.x=.35,t}function Ce(e,t=.22,n=.15,r=e.accent){let i=new _;return i.add(e.path([K(-t/2,-n/2),K(t/2,-n/2),K(t/2,n/2),K(-t/2,n/2)],r,!0)),i.add(e.path([K(-t/2,n/2),K(0,-n*.05),K(t/2,n/2)],r)),i}function we(e){let t=new _,n=[-.3,.3,-.3,.3],r=[.8,.27,-.27,-.8],i=[be,xe,Se,e=>Ce(e)],a=n.map((n,a)=>{let o=new _;o.position.set(n,r[a],0);let s=e.fill(G,.06),c=new v(1,.34,.14);o.add(e.mesh(c,s),e.edges(c.clone()));let l=i[a](e);l.position.set(-.33,0,.09);let u=e.path([K(-.12,.05,.08),K(.34,.05,.08)],e.fg),d=e.path([K(-.12,-.05,.08),K(.16,-.05,.08)],e.fg);return o.add(l,u,d),t.add(o),{node:o,fill:s}}),o=[0,1,2].map(n=>{let r=a[n].node.position,i=a[n+1].node.position,o=i.x>r.x?1:-1,s=new x(K(r.x+o*.22,r.y-.17,0),K(r.x+o*.22,r.y-.36,.25),K(i.x-o*.22,i.y+.36,.25),K(i.x-o*.22,i.y+.17,0)),c=e.path(s.getPoints(40)),l=e.mesh(new ee(.05,0),e.solid),u=e.mesh(new ee(.03,0),e.solid);return t.add(c,l,u),{curve:s,line:c,packet:l,trail:u}}),s=new m;return{group:t,update(n,r){a.forEach(({node:e},t)=>{let r=J(t*.18,t*.18+.14,n);e.scale.setScalar(X(Y(r))),e.userData.reveal=r});let i=[];o.forEach((e,t)=>{let a=J(t*.18+.1,t*.18+.24,n);e.line.userData.reveal=a;let o=(r*.45+n*2.5+t*.31)%1;i.push(o);let c=a>=.999;e.packet.visible=e.trail.visible=c,c&&(e.packet.position.copy(e.curve.getPointAt(o,s)),e.packet.rotation.set(r*3,r*2,0),e.trail.position.copy(e.curve.getPointAt((o+.82)%1,s)))}),a.forEach(({fill:t},n)=>{t.opacity=(.06+.5*(n===0?1-J(0,.2,i[0]):J(.78,1,i[n-1]))*!!o[Math.max(0,n-1)].packet.visible)*e.dim}),t.rotation.set(.12,-.45+n*.9,0)}}}function Te(e){let t=new _,n=1.3,r=.85,i=new v(n,r,.06);t.add(e.mesh(i,e.faint),e.edges(i.clone()));let a=e.mesh(new E(1.29,.84),e.occluder);a.position.z=.031,t.add(a),t.add(e.path([K(-1.3/2,-.85/2,.033),K(0,.02,.033),K(n/2,-.85/2,.033)],e.fg));let o=new _;o.position.set(0,r/2,.034),o.add(e.path([K(-1.3/2,0),K(n/2,0),K(0,-.47)],e.accent,!0)),t.add(o);let s=new _;s.add(e.mesh(new E(1.1,.72),e.occluder),e.edges(new v(1.1,.72,.005),e.fg));let c=[.9,.75,.82,.5].map((t,n)=>{let r=e.bar(t,n===0?e.accent:e.fg);return r.position.set(-.45,.22-n*.13,.006),s.add(r),r});t.add(s);let l=[0,1,2].map(n=>{let r=Ce(e,.36,.24,n===0?e.accent:e.fg),i=new x(K(1.6,1.2-n*.35,.5),K(1.1,.9-n*.2,.7),K(.5,.6,.4),K(0,.15,.1));return t.add(r),{m:r,curve:i}}),u=new _;u.position.set(n/2-.02,r/2-.02,.07),u.add(e.mesh(new b(.1,24),e.solid),e.circle(.13,e.accent)),t.add(u);let d=new m;return{group:t,update(e,n){l.forEach(({m:t,curve:n},r)=>{let i=J(.02+r*.07,.2+r*.07,e);t.visible=i>.001&&i<.999,t.visible&&(n.getPointAt(i,d),t.position.copy(d),t.scale.setScalar(1-i*.6),t.rotation.set(0,0,(1-i)*.6))}),u.scale.setScalar(X(Y(J(.24,.34,e)))),o.rotation.x=J(.3,.5,e)*Math.PI*.9;let r=J(.45,.7,e);s.position.y=r*.62,c.forEach((t,n)=>t.scale.set(X(J(.66+n*.05,.76+n*.05,e)),1,1)),t.position.y=-.12+Math.sin(n*.8)*.025,t.rotation.set(-.08+Math.sin(n*.6)*.04,-.35+e*.6,0)}}}var Ee=`AUTOMATE THE BORING WORK`,De=[`QWERTYUIOP`,`ASDFGHJKL`,`ZXCVBNM`],Oe=`#141416`,ke=new te(Oe),Ae=new te(`#6b6b73`);function je(e){let t=new _,n=new _,r=new _;n.add(r),t.add(n);let i=Q(new v(1.92,.07,.78));r.add(e.mesh(i,e.matte(G)));let a=[],o=(t,n,i,o=.15)=>{let s=new _,c=e.matte(Oe),l=Q(new v(o,.06,.15));s.add(e.mesh(l,c)),s.position.set(n,.07,i),r.add(s),a.push({key:s,fill:c,char:t})};De.forEach((e,t)=>{[...e].forEach((e,n)=>o(e,-.765+t*.085+n*.17,-.25+t*.17))}),o(` `,0,.26,.9),r.rotation.x=.85,n.position.set(0,-.62,.2);let s=new _,c=e.matte(G);s.add(e.mesh(Q(new v(1.6,.9,.05)),c));let l=e.mesh(new E(1.48,.78),e.occluder);l.position.z=.027,s.add(l);let u=e.mesh(Q(new v(.08,.2,.05)),c);u.position.set(0,-.54,-.04);let d=e.mesh(Q(new v(.5,.03,.22)),c);d.position.set(0,-.64,-.04),s.add(u,d);let f=e.mesh(new v(.04,.12,.01),e.fill(`#fafaf9`,1));f.position.set(-.6,.26,.03),s.add(f),s.position.set(0,.42,-.25),t.add(s);let p=-1,m=-10,h=0;return{group:t,update(e,r){let i=Y(J(0,.28,e));n.position.x=-3.2*(1-i),s.position.x=3.2*(1-i),n.rotation.z=-.25*(1-i),s.rotation.z=.2*(1-i);let o=q((e-.22)/.78)*24,c=new Map;for(let e=0;e<24;e++){let t=o-e;t>0&&t<1.3&&c.set(Ee[e],Math.max(c.get(Ee[e])??0,Math.sin(t/1.3*Math.PI)))}r>h&&(p=Math.floor(Math.random()*a.length),m=r,h=r+.2+Math.random()*.3),a.forEach(({key:e,fill:t,char:n},i)=>{let a=i===p?Math.exp(-(r-m)*9)*.6:0,o=Math.max(c.get(n)??0,a);e.position.y=.07-.04*o,t.color.copy(ke).lerp(Ae,o)}),f.visible=r%1<.6,t.rotation.set(.05,-.18+e*.36,0),t.position.y=Math.sin(r*.7)*.02}}}function Me(e){let t=new _,n=new _;n.position.set(-.45,0,0);let r=new a,i=.62,o=.3;r.moveTo(-.010000000000000009,-1/2),r.lineTo(i/2-o,-1/2),r.quadraticCurveTo(i/2,-1/2,i/2,-.2),r.lineTo(i/2,1/2-o),r.quadraticCurveTo(i/2,1/2,i/2-o,1/2),r.lineTo(-.010000000000000009,1/2),r.quadraticCurveTo(-.62/2,1/2,-.62/2,1/2-o),r.lineTo(-.62/2,-.2),r.quadraticCurveTo(-.62/2,-1/2,-.010000000000000009,-1/2);let s=new w(r,{depth:.12,bevelEnabled:!0,bevelThickness:.05,bevelSize:.05,bevelSegments:2,curveSegments:14});n.add(e.mesh(Q(s),e.matte(_e)));let c=.18,l=e.lineMat(1.4,1);l.color.set(`#0a0a0b`),n.add(e.path([K(0,.53,c),K(0,.1,c)],l)),n.add(e.path([K(-.62/2-.02,.1,.16),K(.33,.1,.16)],l));let u=new _;u.position.set(0,.3,.19999999999999998);let d=new S(.075,.075,.07,16);d.rotateZ(Math.PI/2),u.add(e.mesh(Q(d),e.matte(G)));let f=[];for(let e=0;e<8;e++){let t=e/8*Math.PI*2;f.push(K(-.035,Math.cos(t)*.078,Math.sin(t)*.078),K(.035,Math.cos(t)*.078,Math.sin(t)*.078))}let p=e.keep(new j);p.setPositions(f.flatMap(e=>[e.x,e.y,e.z])),u.add($(new W(p,e.accent))),n.add(u);let m=[1,-1].map(t=>{let r=e.path([K(-.06,0),K(0,t*.06),K(.06,0)],e.accent);return r.position.set(0,.3+t*.19,.19999999999999998),n.add(r),r});t.add(n);let h=new _;h.position.set(.5,.02,0);let g=new v(.8,1.12,.02);h.add(e.mesh(new E(.79,1.11),e.occluder),e.edges(g,e.fg));let y=Array.from({length:8},(t,n)=>{let r=e.bar(n%3==0?.5:.62,n%3==0?e.accent:e.fg);return h.add(r),{bar:r,offset:n/8}});h.add(e.path([K(.34,.5,.02),K(.34,-.5,.02)],e.fg));let b=e.mesh(new v(.03,.2,.01),e.solid);h.add(b),t.add(h);let x=0;return{group:t,update(e,n,r,i){x+=i*r*.6,u.rotation.x=-(e*16+x+n*.6),m[1].userData.reveal=.4+.6*(.5+.5*Math.sin(n*4)),m[0].userData.reveal=.4+.6*(.5+.5*Math.sin(n*4+Math.PI));let a=e*2.2+n*.04;y.forEach(({bar:e,offset:t})=>{let n=1-(t+a)%1;e.position.set(-.3,-.48+n*.96,.015),e.scale.set(X(Math.min(J(0,.12,n),1-J(.88,1,n))),1,1)}),b.position.set(.34,.4-e*.8,.025),t.position.y=Math.sin(n*.8)*.02,t.rotation.set(-.55+e*.2,-.25+e*.5,0),h.rotation.set(.45,.2,0)}}}function Ne(e,t,n,r){let i=new a;return i.moveTo(-e/2+n,-t/2),r&&(i.lineTo(-e/2+n+.08,-t/2),i.lineTo(-e/2+.06,-t/2-.26),i.lineTo(-e/2+n+.3,-t/2)),i.lineTo(e/2-n,-t/2),i.quadraticCurveTo(e/2,-t/2,e/2,-t/2+n),i.lineTo(e/2,t/2-n),i.quadraticCurveTo(e/2,t/2,e/2-n,t/2),i.lineTo(-e/2+n,t/2),i.quadraticCurveTo(-e/2,t/2,-e/2,t/2-n),i.lineTo(-e/2,-t/2+n),i.quadraticCurveTo(-e/2,-t/2,-e/2+n,-t/2),i}var Pe=e=>1-(1-q(e))**3;function Fe(e){let n=new _,r=new _,i=new w(Ne(1.3,1.05,.26,!0),{depth:.16,bevelEnabled:!0,bevelThickness:.04,bevelSize:.04,bevelSegments:2,curveSegments:12});i.translate(0,0,-.1),r.add(e.mesh(Q(i),e.matte(_e))),n.add(r);let a=new _;a.position.set(0,.06,.14);let o=new ie([...[170,135,95,55,15,-25,-60].map(e=>{let t=e*Math.PI/180;return K(Math.cos(t)*.2,.2+Math.sin(t)*.2,0)}),K(.03,-.06,0),K(0,-.14,0)]),s=Q(new t(o,64,.055,10,!1)),c=e.mesh(s,e.matte(G)),u=e.mesh(Q(new l(.068,16,12)),e.matte(G));u.position.set(0,-.3,0),a.add(c,u),r.add(a);let d=s.index?s.index.count:0,f=new _;f.position.set(.62,-.62,.32);let p=new w(Ne(.66,.36,.14,!1),{depth:.08,bevelEnabled:!0,bevelThickness:.025,bevelSize:.025,bevelSegments:2,curveSegments:10});f.add(e.mesh(Q(p),e.matte(G)));let m=e.fill(`#fafaf9`,1),h=[-.17,0,.17].map(t=>{let n=e.mesh(new l(.045,12,10),m);return n.position.set(t,0,.12),f.add(n),n});n.add(f);let g=-10,v=!1,y=!0,b=0;return{group:n,poke(e){v=!0,y=e},update(e,t,i){v&&=(g=t,!1);let o=t-g,l=Y(J(0,.3,e));r.scale.setScalar(X(l));let p=J(.12,.55,e),m=Math.round(p*64);s.setDrawRange(0,m*10*6||0),c.visible=m>0&&d>0,u.scale.setScalar(X(Y(J(.52,.66,e)))),n.rotation.set(.08,-.6+e*1.1,0);let _=Pe(o/.9);a.rotation.y=o<.9?_*Math.PI*2:0,a.position.y=.06+Math.sin(Math.PI*q(o/.6))*.16;let x=Math.sin(Math.PI*q(o/.35))*.1;r.scale.set(X(l*(1+x)),X(l*(1-x)),X(l));let S=y?J(.55,.75,e):0;b+=(S-b)*Math.min(1,i*7);let C=y&&o<.5?Y(o/.5):1;f.scale.setScalar(X(b*C)),f.visible=b>.01;let w=o<1.6?1:.25;h.forEach((e,n)=>{e.position.y=Math.max(0,Math.sin(t*9-n*.9))*.06*w}),n.position.y=Math.sin(t*.8)*.03}}}var Ie={flow:we,mail:Te,keys:je,mouse:Me,faq:Fe},Le=class{canvas;reduced;renderer;three=new u;camera=new e(ge,1,1,4e3);stages=[];visible=!1;width=0;height=0;pointer={x:0,y:0,tx:0,ty:0};time=0;last=performance.now();velocity=0;cleanups=[];resizeObserver;viewObserver;constructor(e,t){this.canvas=e,this.reduced=t,this.renderer=new re({canvas:e,alpha:!0,antialias:!0}),this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5)),e.closest(`[data-shapes-root]`)?.querySelectorAll(`[data-shape]`).forEach(e=>{let t=Ie[e.dataset.shape??``],n=e.closest(`section`);if(!t||!n)return;let r=new ve(e.hasAttribute(`data-shape-dim`)?.45:1),i=t(r),a=new _;if(a.add(i.group),this.three.add(a),this.stages.push({kit:r,scale:Number(e.dataset.shapeScale)||1,anchor:e,section:n,holder:a,scene:i,q:0,list:n.querySelector(`[data-snap-scroll]`)}),i.poke){let e=e=>{let t=e.target;t.tagName===`DETAILS`&&i.poke(t.open)};n.addEventListener(`toggle`,e,!0),this.cleanups.push(()=>n.removeEventListener(`toggle`,e,!0))}}),this.applyTheme(),this.resizeObserver=new ResizeObserver(()=>this.resize()),this.resizeObserver.observe(e),this.viewObserver=new IntersectionObserver(([e])=>{this.visible=e.isIntersecting,this.last=performance.now()}),this.viewObserver.observe(e),window.addEventListener(`pointermove`,this.onPointer,{passive:!0}),this.resize()}applyTheme(){let e=getComputedStyle(document.documentElement),t=(t,n)=>e.getPropertyValue(t).trim()||n;for(let{kit:e}of this.stages)e.accent.color.set(t(`--c-accent`,`#ef4350`)),e.fg.color.set(t(`--c-paper`,`#fafaf9`)),e.occluder.color.set(t(`--c-ink`,`#0a0a0b`))}render(e=0){let t=performance.now(),n=Math.min((t-this.last)/1e3,.05);if(this.last=t,!this.visible||document.hidden||!this.width)return;this.reduced||(this.time+=n,this.velocity+=(Math.max(-60,Math.min(60,e))-this.velocity)*.1,this.pointer.x+=(this.pointer.tx-this.pointer.x)*.06,this.pointer.y+=(this.pointer.ty-this.pointer.y)*.06);let r=window.innerHeight,i=this.canvas.getBoundingClientRect();for(let e of this.stages){let t=e.section.getBoundingClientRect(),a=q((r-t.top)/(t.height+r)),o=this.reduced?1:J(.04,.17,a)*(1-J(.86,.99,a)),s=e.anchor.getBoundingClientRect(),c=s.bottom>i.top&&s.top<i.bottom&&s.width>0;if(e.holder.visible=c&&o>.001,!e.holder.visible)continue;let l=this.reduced?1:q((a-.12)/.52);if(e.list&&!this.reduced){let n=q((r-t.top)/t.height),i=e.list.scrollHeight-e.list.clientHeight;l=n*(.35+.65*(i>0?e.list.scrollTop/i:1))}e.q=this.reduced?l:e.q+(l-e.q)*Math.min(1,n*5),e.scene.update(e.q,this.time,n,this.velocity);let u=Math.min(s.width,s.height)/2;e.holder.scale.setScalar(X(u*.9*e.scale*(.82+.18*o))),e.holder.position.set(s.left+s.width/2-this.width/2,-(s.top-i.top+s.height/2-this.height/2),0),e.holder.rotation.set(this.pointer.y*.18,this.pointer.x*.25,0),ye(e.holder,o)}this.renderer.render(this.three,this.camera)}destroy(){window.removeEventListener(`pointermove`,this.onPointer),this.cleanups.forEach(e=>e()),this.resizeObserver.disconnect(),this.viewObserver.disconnect();for(let{kit:e}of this.stages)e.disposables.forEach(e=>e.dispose());this.renderer.dispose(),this.renderer.forceContextLoss()}resize(){if(this.width=this.canvas.clientWidth,this.height=this.canvas.clientHeight,this.width&&this.height){this.renderer.setSize(this.width,this.height,!1),this.camera.aspect=this.width/this.height,this.camera.position.z=this.height/2/Math.tan(ge*Math.PI/360),this.camera.near=this.camera.position.z*.1,this.camera.far=this.camera.position.z*3,this.camera.updateProjectionMatrix();for(let{kit:e}of this.stages)for(let t of e.disposables)t instanceof k&&t.resolution.set(this.width,this.height)}}onPointer=e=>{this.pointer.tx=e.clientX/window.innerWidth*2-1,this.pointer.ty=e.clientY/window.innerHeight*2-1}};export{Le as Shapes};