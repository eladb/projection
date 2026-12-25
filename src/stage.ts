/** /stage — fullscreen, chrome-free output for the projector. Pure follower of /control. */
import { Renderer } from './renderer';
import { loadState, onMessage, send } from './state';
import { addLocal, enableAudioOnGesture, forgetLocal, loadSavedFiles } from './media';

const root = document.getElementById('stage')!;
const renderer = new Renderer(root, { markers: true, audio: true });
enableAudioOnGesture();
loadSavedFiles();
renderer.setState(loadState()); // works standalone from the last saved layout

onMessage((m) => {
  if (m.type === 'state') renderer.setState(m.state);
  if (m.type === 'hello') reportInfo();
  if (m.type === 'media-blob') addLocal(m.id, m.name, m.blob);
  if (m.type === 'media-forget') forgetLocal(m.id);
});

function reportInfo() {
  send({
    type: 'stage-info',
    w: window.innerWidth,
    h: window.innerHeight,
    dpr: window.devicePixelRatio,
    fullscreen: !!document.fullscreenElement,
  });
}

function enterFullscreen() {
  return document.documentElement.requestFullscreen({ navigationUI: 'hide' });
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else enterFullscreen().catch(() => {});
}

// Control hands its click over with postMessage({ delegate: 'fullscreen' }).
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.type !== 'go-fullscreen') return;
  window.focus();
  if (document.fullscreenElement) return;
  enterFullscreen().catch(() => send({ type: 'stage-fullscreen-failed' }));
});

window.addEventListener('resize', reportInfo);
document.addEventListener('fullscreenchange', () => {
  document.body.classList.toggle('fs', !!document.fullscreenElement);
  reportInfo();
});
window.addEventListener('click', toggleFullscreen);
window.addEventListener('keydown', (e) => {
  if (e.key === 'f' || e.key === 'F') toggleFullscreen();
});
window.addEventListener('beforeunload', () => send({ type: 'stage-bye' }));

send({ type: 'hello' }); // ask control for fresh state
reportInfo();
setInterval(reportInfo, 2000); // heartbeat so control knows we're alive
