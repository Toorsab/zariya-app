import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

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

  const result = await manipulateAsync(
    uri,
    [{ resize: { width: maxWidth, height: maxHeight } }],
    {
      compress: quality,
      format,
      base64: false,
    }
  );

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
  /** CNIC documents - need high clarity for verification */
  cnic: { maxWidth: 1920, maxHeight: 1920, quality: 0.85, format: SaveFormat.JPEG },

  /** Selfie - good quality for face verification */
  selfie: { maxWidth: 1080, maxHeight: 1080, quality: 0.8, format: SaveFormat.JPEG },

  /** Profile photo - smaller, circular crop in UI */
  profilePhoto: { maxWidth: 512, maxHeight: 512, quality: 0.75, format: SaveFormat.JPEG },

  /** Chat images - balance quality and bandwidth */
  chatImage: { maxWidth: 1280, maxHeight: 1280, quality: 0.7, format: SaveFormat.JPEG },

  /** Dispute evidence - needs clarity like CNIC */
  dispute: { maxWidth: 1920, maxHeight: 1920, quality: 0.85, format: SaveFormat.JPEG },

  /** Worker portfolio/service photos */
  workerPhoto: { maxWidth: 1280, maxHeight: 1280, quality: 0.8, format: SaveFormat.JPEG },
} as const;

/**
 * Helper to compress with a preset
 */
export async function compressWithPreset(
  uri: string,
  preset: keyof typeof COMPRESSION_PRESETS
): Promise<CompressionResult> {
  return compressImage(uri, COMPRESSION_PRESETS[preset]);
}