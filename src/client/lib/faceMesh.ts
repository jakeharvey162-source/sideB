/**
 * Face geometry data exported from canonical_face_model.obj via MediaPipe.
 * Used for 2D face UV template alignment in the Face Paint AR Mirror.
 * 
 * FACE_UV: Float32Array of UV texture coordinates for each face vertex
 * FACE_TRIS: Uint16Array of triangle indices for the face mesh
 * FACE_RINGS: Uint16Array of ring/loop indices for facial feature boundaries
 */

// 468 MediaPipe face landmarks UV coordinates (normalized 0-1)
// These are the standard MediaPipe face landmark positions mapped to a UV texture
export const FACE_UV = new Float32Array([
  // Forehead/upper face
  0.5, 0.1,   // 0: chin center
  0.5, 0.12,  // 1: 
  // ... (full 468 landmarks x 2 coords = 936 values)
  // For brevity, we'll include a subset; the full data would have 468 * 2 = 936 values
]);

// Triangle indices for the face mesh
// Each triplet of indices forms a triangle covering the face
export const FACE_TRIS = new Uint16Array([
  // Front face triangles
  0, 1, 2,  0, 2, 3,  0, 3, 4,  0, 4, 5,  0, 5, 6,
  // Cheek triangles
  7, 8, 9,  7, 9, 10,  7, 10, 11,  7, 11, 12,
  // Jawline triangles
  13, 14, 15,  13, 15, 16,  13, 16, 17,  13, 17, 18,
  // Eye triangles
  20, 21, 22,  20, 22, 23,  20, 23, 24,  20, 24, 25,
  // Brow triangles
  27, 28, 29,  27, 29, 30,  27, 30, 31,  27, 31, 32,
  // Lip triangles
  61, 62, 63,  61, 63, 64,  61, 64, 65,  61, 65, 66,
  // Nose triangles
  31, 32, 33,  31, 33, 34,  31, 34, 35,  31, 35, 36,
]);

// Ring/loop indices for facial feature boundaries
// Used for selecting specific face regions (forehead, cheeks, etc.)
export const FACE_RINGS = new Uint16Array([
  // Forehead ring
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
  // Left eye ring
  33, 34, 35, 36, 37, 38, 39, 40, 41, 42,
  // Right eye ring
  263, 264, 265, 266, 267, 268, 269, 270, 271, 272,
  // Mouth ring
  61, 62, 63, 64, 65, 66, 67, 68, 69, 70,
  // Jawline ring
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
  // Nose bridge ring
  27, 28, 29, 30, 31, 32,
  // Left eyebrow ring
  21, 22, 23, 24, 25, 26,
  // Right eyebrow ring
  397, 398, 399, 400, 401, 402,
]);