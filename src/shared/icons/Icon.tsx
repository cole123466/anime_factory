import type { SVGProps } from 'react';
/** 24 网格、1.5–2px 圆头描边语义图标库（同语义重绘占位，逐个按原站语义校准）。
 *  fill 仅 play/send/selected/points 等语义；禁用态由调用方 opacity .35。 */
export type IconName = 'plus'|'check'|'arrow-right'|'arrow-down'|'close'|'search'|'folder'|'text'|'image'|'video'|'audio'|'agent'|'director'|'workshop'|'materials'|'history'|'editing'|'play'|'send'|'points'|'pencil'|'swap'|'tidy'|'bundle'|'settings'|'timeline'|'camera'|'light'|'person'|'model';
const paths: Record<IconName, React.ReactNode> = {
  plus:<path d="M12 5v14M5 12h14"/>, check:<path d="M5 12.5l4.5 4.5L19 7.5"/>,
  'arrow-right':<path d="M4 12h15M13 6l6 6-6 6"/>, 'arrow-down':<path d="M12 4v15M6 13l6 6 6-6"/>,
  close:<path d="M6 6l12 12M18 6L6 18"/>, search:<><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></>,
  folder:<path d="M3.5 7a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2V17a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>,
  text:<path d="M5 6h14M12 6v13M9 19h6"/>, image:<><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4 3.5 3L16 13l4 3.5"/></>,
  video:<><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3"/></>,
  audio:<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/>,
  agent:<><rect x="5" y="8" width="14" height="10" rx="3"/><path d="M12 8V4.5M9 13h.01M15 13h.01"/></>,
  director:<><rect x="3.5" y="7" width="12" height="10" rx="2"/><path d="M15.5 10.5L20.5 7v10l-5-3.5"/></>,
  workshop:<path d="M14.5 6.5a4 4 0 015.2-3.8l-2.6 2.6 1 2.4 3.4-.4a4 4 0 01-5.3 4.9L8 20.4a2.1 2.1 0 01-3-3l8.2-8.2a4 4 0 011.3-2.7z"/>,
  materials:<><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></>,
  history:<><path d="M4.5 12a7.5 7.5 0 117.5 7.5"/><path d="M4.5 12H3m1.5 0L6 10.5M12 8v4.5l3 2"/></>,
  editing:<><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9.5h17M8 5v4.5M16 5v4.5"/></>,
  play:<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>,
  send:<path d="M4 12L20 4l-4.5 16-3-6.5z" fill="currentColor" stroke="none"/>,
  points:<path d="M13 3L5 13.5h5L10.5 21 19 10h-5.5z" fill="currentColor" stroke="none"/>,
  pencil:<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19zM14.5 6.5l3 3"/>,
  swap:<path d="M7 4L3.5 7.5 7 11M3.5 7.5H17M17 13l3.5 3.5L17 20M20.5 16.5H7"/>,
  tidy:<path d="M4 6h16M4 12h10M4 18h13"/>, bundle:<><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V6a3 3 0 016 0v2"/></>,
  settings:<><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/></>,
  timeline:<path d="M4 7h16M4 12h16M4 17h16M9 5v4M15 10v4M7 15v4"/>,
  camera:<><rect x="3" y="7" width="13" height="11" rx="2"/><path d="M16 11l5-2.5v8L16 14"/><circle cx="9.5" cy="12.5" r="2.5"/></>,
  light:<><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 013.5 10.9c-.7.5-1 1.2-1 2.1h-5c0-.9-.3-1.6-1-2.1A6 6 0 0112 3z"/></>,
  person:<><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5"/></>,
  model:<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12L4 7.5M12 12v9"/>,
};
export function Icon({name,size=18,...rest}:{name:IconName;size?:number}&SVGProps<SVGSVGElement>){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>{paths[name]}</svg>;
}
