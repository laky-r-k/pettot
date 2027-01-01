import React from 'react';
import Svg, { Path, Circle, Ellipse } from 'react-native-svg';
import { colors } from './theme';

const paths = {
  plus: 'M12 5v14M5 12h14', close: 'm6 6 12 12M6 18 18 6',
  arrow: 'M5 12h14m-5-5 5 5-5 5', back: 'M19 12H5m5-5-5 5 5 5',
  check: 'm5 12 4 4L19 6', more: 'M5 12h.01M12 12h.01M19 12h.01',
  camera: 'M8 6l2-3h4l2 3h4v14H4V6h4M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  file: 'M14 3H5v18h14V8l-5-5v5h5M8 12h8M8 16h6',
  video: 'M3 6h12v12H3V6m12 4 6-4v12l-6-4',
  heart: 'M12 20 4 12C-1 6 7 0 12 7c5-7 13-1 8 5l-8 8Z',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  copy: 'M8 8h12v13H8V8M16 5V2H3v14h2',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2',
  medical: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z',
  logout: 'M9 3H3v18h6M9 12h12m-5-5 5 5-5 5',
  refresh: 'M20 8a8 8 0 1 0 0 8M20 3v5h-5',
  info: 'M12 11v6M12 7h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  trash: 'M4 7h16M9 7V3h6v4M6 7l1 14h10l1-14M10 11v6M14 11v6',
  link: 'm10 14 4-4M8 16l-2 2a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l5-5a3 3 0 0 0-4-4l-2 2',
};
export default function Icon({ name, size = 22, color = colors.primary }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
    {name === 'paw' ? <>
      <Ellipse cx="5" cy="9" rx="2.3" ry="3" /><Ellipse cx="10" cy="5" rx="2.2" ry="3" />
      <Ellipse cx="16" cy="5.5" rx="2.2" ry="3" /><Ellipse cx="20" cy="10" rx="2" ry="2.8" />
      <Path d="M6 18c0-3 4-7 6-7s6 4 6 7c0 4-4 2-6 2s-6 2-6-2Z" />
    </> : <Path d={paths[name] || paths.info} />}
  </Svg>;
}
