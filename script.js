import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

class GlowLayer extends EffectComposer {
  constructor(renderer) {
    const target = new THREE.WebGLRenderTarget(
      window.innerWidth,
      window.innerHeight,
      {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        colorSpace: THREE.SRGBColorSpace,
        samples: 2
      }
    );
    super(renderer, target);
    const renderScene = new RenderPass(scene, camera);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.25,
      0.0,
      1
    );

    const outputPass = new OutputPass();
    this.addPass(renderScene);
    this.addPass(bloomPass);
    this.addPass(outputPass);
  }
}

class TheGrid extends THREE.InstancedMesh {
  constructor(gridWidth, gridHeight, baseColor) {
    const g = new RoundedBoxGeometry(1, 0.25, 1, 3, 0.1);
    const m = new THREE.MeshLambertMaterial({
      color: baseColor,
      onBeforeCompile: shader => {
        shader.vertexShader = `
          attribute vec4 instEmissive;
          varying vec4 vInstEmissive;
          ${shader.vertexShader}
        `.replace(
          `#include <color_vertex>`,
          `#include <color_vertex>
            vInstEmissive = instEmissive;
          `
        );
        shader.fragmentShader = `
          varying vec4 vInstEmissive;
          ${shader.fragmentShader}
        `.replace(
          `vec3 totalEmissiveRadiance = emissive;`,
          `vec3 totalEmissiveRadiance = vInstEmissive.rgb * vInstEmissive.a;`
        );
      }
    });
    super(g, m, gridWidth * gridHeight);

    this.size = new THREE.Vector2(gridWidth, gridHeight);

    this.simplex = new SimplexNoise();

    const startX = -(gridWidth - 1) * 0.5;
    const startY = -(gridHeight - 1) * 0.5;

    this.proxy = [];
    for (let y = 0; y < gridHeight; y++) {
      for (let x = 0; x < gridWidth; x++) {
        const proxyX = x + startX;
        const proxyY = y + startY;
        const proxy = new THREE.Object3D();
        proxy.col = x;
        proxy.row = y;
        proxy.x = proxyX;
        proxy.y = proxyY;
        proxy.position.set(proxyX, 0, -proxyY).multiplyScalar(1.1);
        proxy.updateMatrix();
        this.proxy.push(proxy);
      }
    }

    this.geometry.setAttribute(
      'instEmissive',
      new THREE.InstancedBufferAttribute(
        new Float32Array(Array(gridWidth * gridHeight * 4).fill(0)),
        4
      )
    );
  }

  update(t) {
    this.proxy.forEach((proxy, proxyID) => {
      proxy.position.y =
        this.simplex.noise3d(proxy.row * 0.2, proxy.col * 0.2, t * 0.25) * 0.25;
      proxy.updateMatrix();
      this.setMatrixAt(proxyID, proxy.matrix);

      // circles
      const proxyDist = Math.hypot(proxy.x, proxy.y) - t * 7;
      const circle = Math.abs((proxyDist % 15) + 7.5) < 0.5 * 1.1;
      if (circle) {
        this.setGlow(proxy.col, proxy.row, 0, 0.5, 1, 2.5);
      } else {
        this.setGlow(proxy.col, proxy.row);
      }

      // cross
      this.setGlow(9, 14, 0.1, 1, 0.1, 1.5);
      this.setGlow(10, 14, 0.1, 1, 0.1, 1.5);
      this.setGlow(11, 12, 0.1, 1, 0.1, 1.5);
      this.setGlow(11, 13, 0.1, 1, 0.1, 1.5);
      this.setGlow(11, 14, 0.1, 1, 0.1, 1.5);
      this.setGlow(11, 15, 0.1, 1, 0.1, 1.5);
      this.setGlow(11, 16, 0.1, 1, 0.1, 1.5);
      this.setGlow(12, 14, 0.1, 1, 0.1, 1.5);
      this.setGlow(13, 14, 0.1, 1, 0.1, 1.5);

      // arrow
      for (let i = 0; i < 10; i++) {
        this.setGlow(5 + i, 5, 1, 0.1, 0.1, 3.5);
      }
      this.setGlow(12, 6, 1, 0.1, 0.1, 3.5);
      this.setGlow(11, 6, 1, 0.1, 0.1, 3.5);
      this.setGlow(10, 7, 1, 0.1, 0.1, 3.5);
      this.setGlow(12, 4, 1, 0.1, 0.1, 3.5);
      this.setGlow(11, 4, 1, 0.1, 0.1, 3.5);
      this.setGlow(10, 3, 1, 0.1, 0.1, 3.5);
    });
    this.instanceMatrix.needsUpdate = true;
  }

  setGlow(x, y, r = 0, g = 0, b = 0, intensity = 2) {
    const id = y * this.size.x + x;
    this.geometry.attributes.instEmissive.setXYZW(id, r, g, b, intensity);
    this.geometry.attributes.instEmissive.needsUpdate = true;
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color('#012');
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 1, 100);
camera.position.set(-0.25, 1, 1).setLength(20);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

let glowLayer = new GlowLayer(renderer);

addEventListener('resize', event => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  glowLayer.setSize(innerWidth, innerHeight);
});

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const light = new THREE.DirectionalLight(0xffffff, Math.PI * 1);
light.position.setScalar(1);
scene.add(light, new THREE.AmbientLight(0xffffff, Math.PI * 0.5));

let grid = new TheGrid(20, 20, '#312');
scene.add(grid);

const clock = new THREE.Clock();
let t = 0;

renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  t += dt;
  controls.update();
  grid.update(t);
  glowLayer.render();
  //renderer.render(scene, camera);
});
