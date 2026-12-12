import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mateusleite.starfrontier',
  appName: 'STAR FRONTIER',
  webDir: 'dist',
  android: {
    backgroundColor: '#050b16',
    allowMixedContent: false
  }
};

export default config;
