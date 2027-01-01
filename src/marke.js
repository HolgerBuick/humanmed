// Die eine Markierung der App: Antippen, Suche, Links, Puzzle (Tipp, beim Ziehen) und Erkennen sehen gleich aus.
// Das Markierte ist türkis und schimmert durch alles hindurch, der Rest wird zu Glas; Feines wird um einige Bildpunkte verstärkt.
import * as THREE from 'three';

export const dicke = { value:0 }; // Verstärkung je Längeneinheit Abstand zur Kamera (groesse() in app.js)
export const DICKE_GLSL = 'mvPosition.xyz += normalize(transformedNormal) * uDicke * -mvPosition.z; gl_Position = projectionMatrix * mvPosition;';
export const FARBE_GLSL = 'gl_FragColor = vec4(mix(gl_FragColor.rgb, vec3(.1, .85, 1.), .7), 1.);';

// Für ein eigenes Netz (Puzzle): dieselbe Markierung, über allem gezeichnet, in sich aber räumlich richtig.
// farbe: nur für „richtig“ und „falsch“ beim Erkennen.
export function markiere(netz, farbe) {
  let erstes = true;
  netz.traverse(o => {
    if (!o.isMesh) return;
    const m = new THREE.MeshStandardMaterial({ color:farbe ?? '#e8dcc0', roughness:.62, side:THREE.DoubleSide, transparent:true });
    m.onBeforeCompile = s => {
      s.uniforms.uDicke = dicke;
      s.vertexShader = 'uniform float uDicke;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + DICKE_GLSL);
      if (!farbe) s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + FARBE_GLSL);
    };
    m.customProgramCacheKey = () => farbe ? 'marke-farbig' : 'marke';
    o.material = m; o.renderOrder = 20; o.frustumCulled = false;
    if (erstes) { o.renderOrder = 19.9; o.onBeforeRender = renderer => { renderer.state.buffers.depth.setMask(true); renderer.clearDepth(); }; erstes = false; }
  });
  return netz;
}
