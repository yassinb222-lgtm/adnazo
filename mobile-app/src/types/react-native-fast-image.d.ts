declare module 'react-native-fast-image' {
  import { Component } from 'react';
  import { ImageStyle, StyleProp, ViewProps } from 'react-native';

  export type ResizeMode = 'contain' | 'cover' | 'stretch' | 'center';

  export interface Source {
    uri?: string;
    headers?: Record<string, string>;
    priority?: 'low' | 'normal' | 'high';
    cache?: 'immutable' | 'web' | 'cacheOnly';
  }

  export interface FastImageProps extends ViewProps {
    source: Source | number;
    style?: StyleProp<ImageStyle>;
    resizeMode?: ResizeMode;
    onLoadStart?: () => void;
    onLoad?: () => void;
    onLoadEnd?: () => void;
    onError?: () => void;
    accessibilityLabel?: string;
  }

  export default class FastImage extends Component<FastImageProps> {
    static resizeMode: Record<ResizeMode, ResizeMode>;
    static priority: Record<'low' | 'normal' | 'high', 'low' | 'normal' | 'high'>;
    static cacheControl: Record<'immutable' | 'web' | 'cacheOnly', 'immutable' | 'web' | 'cacheOnly'>;
    static preload(sources: Source[]): void;
    static clearMemoryCache(): Promise<void>;
    static clearDiskCache(): Promise<void>;
  }
}
