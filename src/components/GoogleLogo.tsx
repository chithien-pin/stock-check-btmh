import { Image } from 'expo-image';

const GOOGLE_G = require('../../assets/images/google-g.svg');

export function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Image
      source={GOOGLE_G}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessible={false}
    />
  );
}
