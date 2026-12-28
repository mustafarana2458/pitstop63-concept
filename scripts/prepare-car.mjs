// Turns the Khronos "Car Concept" sample into public/car/car.glb: logos and plate removed, one mesh per material, compressed.
// Source: github.com/KhronosGroup/glTF-Sample-Assets, Models/CarConcept (Eric Chadwick, Darmstadt Graphics Group GmbH, CC BY 4.0).
// Geometry is not simplified: that made the panel gaps jagged.
// Needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
// Usage: node prepare-car.mjs CarConcept.glb car.glb
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, flatten, getBounds, join, meshopt, prune, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot();
for (const n of root.listNodes()) if (/License|SteeringEmblem|Wipers$/.test(n.getName()) || /License|SteeringEmblem/.test(n.getMesh()?.getName() ?? "")) n.setMesh(null);
for (const m of root.listMaterials()) {
  m.setName(m.getName() || "Trim").setNormalTexture(["Mechanical", "Tiretread", "Disc"].includes(m.getName()) ? m.getNormalTexture() : null);
  if (m.getName() !== "Dashboard") { m.setEmissiveTexture(null); if (!/light/.test(m.getName())) m.setEmissiveFactor([0, 0, 0]); } // the shared glow map carried logos
  if (m.getName() === "Tireside") m.setBaseColorTexture(null).setBaseColorFactor([0.012, 0.011, 0.01, 1]);
}
for (const e of root.listExtensionsUsed()) if (!/quantization|meshopt/i.test(e.extensionName)) e.dispose();
// The variants kept alternative paints; prune drops whatever is no longer used.
await doc.transform(prune(), dedup(), flatten(), weld(), join({ keepNamed: false }), prune({ keepAttributes: false }),
  textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024], quality: 78 }));
const pos = getBounds(root.listScenes()[0]); console.log("bounds", JSON.stringify(pos));
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "high" }));
root.getAsset().copyright = "Car Concept by Eric Chadwick, Darmstadt Graphics Group GmbH, 2024, CC BY 4.0. Modified: logos and small parts removed, repainted.";
await io.write(out, doc);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const t = p.getIndices().getCount() / 3; tris += t; console.log(p.getMaterial().getName(), Math.round(t)); }
console.log("total triangles", tris, "textures", root.listTextures().map((t) => `${t.getName()} ${t.getMimeType()} ${t.getSize()} ${Math.round(t.getImage().byteLength / 1024)}KB`).join("; "));
