import { Image } from 'react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

/** Reads the original pixel dimensions of a local image URI. */
function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error)
    );
  });
}

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  format?: SaveFormat;
}

export interface CompressionResult {
  uri: string;
  width: number;
  height: number;
  size: number;
}

/**
 * Compresses an image for upload.
 * Resizes to max dimensions and compresses with specified quality.
 */
export async function compressImage(
  uri: string,
  options: CompressionOptions = {}
): Promise<CompressionResult> {
  const {
    maxWidth = 1920,
    maxHeight = 1920,
    quality = 0.8,
    format = SaveFormat.JPEG,
  } = options;

  // Passing BOTH width and height to `resize` forces the image to those
  // exact dimensions, distorting it whenever the original aspect ratio
  // isn't already square (e.g. a 4:3 CNIC photo squished into 1920x1920).
  // To preserve aspect ratio we compute a single target width that scales
  // the image to fit within the maxWidth x maxHeight box, and pass only
  // that width to `resize` — expo-image-manipulator scales height to match
  // automatically when only one dimension is provided.
  const actions: { resize: { width: number } }[] = [];
  try {
    const { width: origWidth, height: origHeight } = await getImageSize(uri);
    if (origWidth > 0 && origHeight > 0) {
      const scale = Math.min(maxWidth / origWidth, maxHeight / origHeight, 1);
      if (scale < 1) {
        actions.push({ resize: { width: Math.round(origWidth * scale) } });
      }
    }
  } catch {
    // Couldn't read original dimensions — fall back to capping width only,
    // which still preserves aspect ratio (just without the height cap).
    actions.push({ resize: { width: maxWidth } });
  }

  const result = await manipulateAsync(uri, actions, {
    compress: quality,
    format,
    base64: false,
  });

  // Get file size (optional, for debugging)
  let size = 0;
  try {
    const response = await fetch(result.uri);
    const blob = await response.blob();
    size = blob.size;
  } catch {
    // Ignore size errors
  }

  return {
    uri: result.uri,
    width: result.width,
    height: result.height,
    size,
  };
}

/**
 * Preset configurations for different upload types.
 * Balances quality vs file size for each use case.
 */
export const COMPRESSION_PRESETS = {
  /** CNIC documents - need high clarity for verification.
   * STORAGE OPT: switched JPEG->WebP (~25-35% smaller at equivalent visual
   * quality) and dropped quality 85%->75%, per Phase 4.3. */
  cnic: { maxWidth: 1920, maxHeight: 1920, quality: 0.75, format: SaveFormat.WEBP },

  /** Selfie - good quality for face verification. STORAGE OPT: JPEG->WebP. */
  selfie: { maxWidth: 1080, maxHeight: 1080, quality: 0.8, format: SaveFormat.WEBP },

  /** Profile photo - smaller, circular crop in UI. STORAGE OPT: JPEG->WebP. */
  profilePhoto: { maxWidth: 512, maxHeight: 512, quality: 0.75, format: SaveFormat.WEBP },

  /** Chat images - balance quality and bandwidth. STORAGE OPT: JPEG->WebP. */
  chatImage: { maxWidth: 1280, maxHeight: 1280, quality: 0.7, format: SaveFormat.WEBP },

  /** Dispute evidence - needs clarity like CNIC. STORAGE OPT: JPEG->WebP. */
  dispute: { maxWidth: 1920, maxHeight: 1920, quality: 0.85, format: SaveFormat.WEBP },

  /** Worker portfolio/service photos. STORAGE OPT: JPEG->WebP. */
  workerPhoto: { maxWidth: 1280, maxHeight: 1280, quality: 0.8, format: SaveFormat.WEBP },
} as const;

/**
 * Safety-net ceiling for a compressed image before upload. Compression
 * presets above already target small sizes, so this should rarely trigger —
 * it exists to catch a genuinely huge/unusual source photo that compression
 * couldn't shrink enough, so we can show a clear error instead of kicking
 * off a very slow (or failing) upload.
 */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8MB

/**
 * Helper to compress with a preset
 */
export async function compressWithPreset(
  uri: string,
  preset: keyof typeof COMPRESSION_PRESETS
): Promise<CompressionResult> {
  return compressImage(uri, COMPRESSION_PRESETS[preset]);
}