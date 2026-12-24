// Packs the parts of three.js this app uses into one local file, so the car works with no signal.
import { build } from 'esbuild'
const entry = `export * from 'three'
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
export { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
export { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js'
export { Reflector } from 'three/addons/objects/Reflector.js'
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js'`
await build({ stdin: { contents: entry, resolveDir: process.cwd() }, bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'vendor/three.js', legalComments: 'eof' })
console.log('vendor/three.js written')
