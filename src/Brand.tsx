import { Image, useWindowDimensions } from 'react-native';
import { useTheme } from './ui';

const artwork = {
  Around: require('../assets/brand/around.png'),
  Circle: require('../assets/brand/circle.png'),
  Train: require('../assets/brand/train.png'),
  Progress: require('../assets/brand/progress.png'),
};

export function Miniature({ scene }: { scene: keyof typeof artwork }) {
  const { height, width } = useWindowDimensions();
  const maxHeight = scene === 'Around' ? (width < 360 ? 80 : 104) : scene === 'Circle' ? 150 : 96;
  return (
    <Image
      source={artwork[scene]}
      accessible={false}
      resizeMode="contain"
      style={{ width: '100%', height: Math.min(height * 0.19, maxHeight) }}
    />
  );
}

export function Wordmark({ welcome = false }: { welcome?: boolean }) {
  const { ink } = useTheme();
  return (
    <Image
      accessibilityRole="header"
      accessibilityLabel={welcome ? 'Gym & Tonic' : 'Gym & Tonic · Around'}
      source={require('../assets/brand/wordmark.png')}
      resizeMode="contain"
      style={{ width: welcome ? 224 : 160, maxWidth: '100%', height: 36, tintColor: ink }}
    />
  );
}
