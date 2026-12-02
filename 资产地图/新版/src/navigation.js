/* 负责：把浏览状态附在当前历史条目，并在浏览器前进或后退时读取。
   不负责：地图状态的采集与恢复、深链格式、数据加载。 */
const KEY = 'assetMapBrowse';
let saveOnLeave;

export function readBrowseState() {
  if (performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') return null;
  const saved = history.state?.[KEY];
  return saved?.version === 1 && saved.hash === location.hash && saved.camera ? saved : null;
}

export function rememberBrowseState(snapshot) {
  if (saveOnLeave) window.removeEventListener('pagehide', saveOnLeave);
  saveOnLeave = () => {
    history.replaceState({ ...history.state, [KEY]: { ...snapshot(), version: 1, hash: location.hash } }, '');
  };
  window.addEventListener('pagehide', saveOnLeave);
}
