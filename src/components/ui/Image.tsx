import { Image as ExpoImage } from 'expo-image';
import { StyleProp, ImageStyle } from 'react-native';
import { colors } from '../../theme/tokens';

export interface ImageProps {
  source: string | { uri: string };
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  placeholder?: 'blur' | 'color';
  onLoad?: () => void;
  onError?: () => void;
  testID?: string;
}

/**
 * Image - Wrapper around expo-image for consistent usage across the app.
 * Provides blur placeholder, transition, and consistent error handling.
 */
export function Image({
  source,
  style,
  resizeMode = 'cover',
  placeholder = 'blur',
  onLoad,
  onError,
  testID,
}: ImageProps) {
  const uri = typeof source === 'string' ? source : source.uri;

  // Map resizeMode to expo-image contentFit
  const contentFitMap: Record<string, 'cover' | 'contain' | 'fill' | 'scale-down' | 'none'> = {
    cover: 'cover',
    contain: 'contain',
    stretch: 'fill',
    center: 'none',
  };

  return (
    <ExpoImage
      source={{ uri }}
      style={style}
      contentFit={contentFitMap[resizeMode] || 'cover'}
      placeholder={placeholder === 'blur' ? 'blur' : colors.surface.border}
      transition={300}
      onLoad={onLoad}
      onError={onError}
      testID={testID}
    />
  );
}