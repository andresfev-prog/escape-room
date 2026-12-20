import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.blackoutprotocol.escaperoom',
  appName: 'Blackout Protocol',
  webDir: 'dist',
  backgroundColor: '#0b0d0f',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0b0d0f',
    allowMixedContent: false,
  },
};

export default config;
