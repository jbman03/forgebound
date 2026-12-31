// Screens are laid out on a 480x270 grid but drawn at 3x, so text stays sharp on big monitors.
export const VIEW = { width: 480, height: 270 };
export const ZOOM = 3;

export function useView(SceneClass) {
  for (const step of ['preload', 'create']) {
    const run = SceneClass.prototype[step];
    if (!run) continue;
    SceneClass.prototype[step] = function (data) {
      this.cameras.main.setZoom(ZOOM).centerOn(VIEW.width / 2, VIEW.height / 2);
      return run.call(this, data);
    };
  }
  return SceneClass;
}
