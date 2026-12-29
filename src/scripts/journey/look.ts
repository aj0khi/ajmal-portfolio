// The camera and the air. Everything that makes the world read as a photograph rather than a render
// is set here once, inside three.js's own shader pieces, so every material on every machine gets it
// without another pass over the screen:
//   - film: the AgX curve, which lets bright colours pale toward white the way film does instead of
//     bending them to pure red, yellow and cyan, with a little contrast and a warm-cool split. Soft
//     colours (grass, sky, sandstone) get more help than greys or colours that are already strong
//   - air: haze that thickens with distance and thins with height, bluer far away and brighter
//     toward the sun, mixed in before the film sees it (three.js adds its fog after)
//   - pigment: real paint is either strong or bright, never both, so no surface can be
//   - contact: walls and props lose sky light where they meet the ground
//   - calm highlights: glints widen where bumps get smaller than a pixel, so nothing sparkles
// A material can opt out of the pigment limit with `accent(material)`; keep it to one or two a stop.
import * as THREE from 'three';

const swap = (chunk: keyof typeof THREE.ShaderChunk, from: string, to: string) => {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  if (!chunks[chunk].includes(from)) throw new Error(`three.js changed: ${chunk}`);
  chunks[chunk] = chunks[chunk].replace(from, to);
};

/** Lets this one keep its full colour. */
export const accent = <T extends THREE.Material>(material: T): T => { material.defines = { ...material.defines, ACCENT: 1 }; return material; };

/** The haze has two sides: `scene.fog.color` away from the light, `warm` toward it, and `side` is the way to the
 *  light along the ground. Plain numbers, not three.js colours, because three.js copies those into every
 *  material and passes plain objects along by reference, so setting them here sets them everywhere. */
export const air = { warm: { r: 1, g: 1, b: 1 }, side: { x: 1, y: 0, z: 0 } };

let done = false;
export function setLook(renderer: THREE.WebGLRenderer) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 2.0;
  if (done) return; done = true;
  Object.assign(THREE.ShaderLib.physical.uniforms, { airWarm: { value: air.warm }, airSide: { value: air.side } });
  (THREE.ShaderChunk as Record<string, string>).fog_pars_fragment += '\n#if defined( USE_FOG ) && defined( STANDARD )\n\tuniform vec3 airWarm, airSide;\n#endif\n';

  swap('tonemapping_pars_fragment', 'color = agxDefaultContrastApprox( color );', /* glsl */ `color = agxDefaultContrastApprox( color );
	{ vec3 v = pow( max( color, 0.0 ), vec3( 1.5 ) ); float l = dot( v, vec3( 0.2126, 0.7152, 0.0722 ) );
		float hi = max( v.r, max( v.g, v.b ) ); float pure = ( hi - min( v.r, min( v.g, v.b ) ) ) / max( hi, 1e-4 );
		float soft = smoothstep( 0.06, 0.2, pure ) * ( 1.0 - smoothstep( 0.42, 0.74, pure ) ) * ( 1.0 - smoothstep( 0.08, 0.26, ( v.b - max( v.r, v.g ) ) / max( hi, 1e-4 ) ) ); // a deep blue sky is strong enough
		color = max( l + ( v - l ) * ( 1.42 + 0.3 * soft ), 0.0 ); }
`);
  swap('tonemapping_pars_fragment', 'color = LINEAR_REC2020_TO_LINEAR_SRGB * color;', /* glsl */ `color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	{ float l = clamp( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.0, 1.0 ); color += mix( vec3( - 0.0015, 0.0006, 0.0052 ), vec3( 0.012, 0.004, - 0.010 ), smoothstep( 0.0, 0.42, l ) ) * ( 1.0 - l * l ); }
`);

  // `fogColor` arrives ready for the screen when that is where we're drawing, so take it back to light first.
  (THREE.ShaderChunk as Record<string, string>).tonemapping_fragment = /* glsl */ `
#ifdef USE_FOG
{
	vec3 air = fogColor;
	#ifdef TONE_MAPPING
		air = sRGBTransferEOTF( vec4( air, 1.0 ) ).rgb;
	#endif
	float span = vFogDepth; float thick = fogNear / fogFar; // fogNear is how thick the air is, about 1 on a clear day
	#ifdef STANDARD
		vec3 out_ = - vViewPosition; span = length( out_ ); vec3 ray = out_ / span; vec3 way = ( vec4( ray, 0.0 ) * viewMatrix ).xyz; float rise = way.y * 0.02;
		air = mix( air, airWarm, smoothstep( - 0.55, 0.8, dot( way.xz, airSide.xz ) / max( 1e-3, length( way.xz ) ) ) );
		thick *= exp( - max( 0.0, cameraPosition.y ) * 0.02 ); float climb = rise * span; span = abs( climb ) < 1e-3 ? span : ( 1.0 - exp( - climb ) ) / rise;
		#if NUM_DIR_LIGHTS > 0
			float toward = max( 0.0, dot( ray, directionalLights[ 0 ].direction ) ); air += directionalLights[ 0 ].color * ( pow( toward, 6.0 ) * 0.075 );
		#endif
	#endif
	float amount = max( 0.0, span * thick ); amount = amount * sqrt( amount );
	vec3 through = exp( - amount * vec3( 0.84, 0.95, 1.10 ) );
	gl_FragColor.rgb = gl_FragColor.rgb * through + air * ( 1.0 - through );
}
#endif
${THREE.ShaderChunk.tonemapping_fragment}`;
  (THREE.ShaderChunk as Record<string, string>).fog_fragment = '';

  (THREE.ShaderChunk as Record<string, string>).color_fragment += /* glsl */ `
#ifdef STANDARD
{
	vec3 raw = max( diffuseColor.rgb, vec3( 0.0 ) ); // past a triangle's edge, colours can run below zero
	float hi = max( raw.r, max( raw.g, raw.b ) ); float lo = min( raw.r, min( raw.g, raw.b ) ); float pure = clamp( ( hi - lo ) / max( hi, 1e-4 ), 0.0, 1.0 );
	#ifdef ACCENT
		float most = 0.93;
	#else
		float most = pure < 0.5 ? pure : 0.5 + 0.44 * ( 1.0 - exp( - ( pure - 0.5 ) / 0.3 ) );
	#endif
	vec3 tone = hi - ( hi - raw ) * min( 1.0, most / max( pure, 1e-4 ) ); float warm = clamp( min( raw.r, raw.g ) / max( hi, 1e-4 ), 0.0, 1.0 ); // yellows are bright even when strong
	#ifdef ACCENT
		float cap = mix( 0.88, 0.62, pure * pure );
	#else
		float cap = mix( 0.84, 0.30 + 0.42 * warm, pure * pure );
	#endif
	diffuseColor.rgb = max( tone * min( 1.0, cap / max( hi, 1e-4 ) ), vec3( 0.012 ) );
}
#endif
`;

  (THREE.ShaderChunk as Record<string, string>).aomap_fragment += /* glsl */ `
#if defined( STANDARD ) && defined( USE_FOG )
{
	float tall = cameraPosition.y - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).y; float faceUp = max( 0.0, ( vec4( normal, 0.0 ) * viewMatrix ).y );
	float open = 1.0 - ( 0.5 * exp( - max( tall, 0.0 ) * 2.6 ) + 0.14 * exp( - max( tall, 0.0 ) * 0.5 ) ) * ( 1.0 - faceUp );
	reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open;
}
#endif
`;

  swap('lights_physical_fragment', 'material.roughness += geometryRoughness;', 'material.roughness += geometryRoughness;\n{ vec3 a_ = dFdx( normal ); vec3 b_ = dFdy( normal ); material.roughness += min( 0.32, 0.5 * ( dot( a_, a_ ) + dot( b_, b_ ) ) ); }');
}
