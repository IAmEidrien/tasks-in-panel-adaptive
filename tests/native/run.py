#!/usr/bin/env python3
"""Run the real tip probe in a disposable, isolated GNOME test runtime."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import time

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--suite', choices=['interactions', 'crowding', 'window-menu', 'motion', 'activation', 'navigation'], default='interactions')
p.add_argument('--timeout', type=int, default=240)
p.add_argument('--scale', choices=['1','2'], default='1')
p.add_argument('--version', choices=['46', '47', '48', '49', '50', '51'], default='46')
p.add_argument('--output', type=Path, required=True)
p.add_argument('--dock', type=Path)
p.add_argument('--peer', action='append', type=Path, default=[])
p.add_argument('--vshell', type=Path)
p.add_argument('--xorg', action='store_true')
p.add_argument('--multi-monitor', action='store_true')
args = p.parse_args()
source = Path(__file__).resolve().parent
root = args.output.resolve()
root.mkdir(parents=True, exist_ok=False)
for part in ['data', 'config', 'cache', 'runtime']:
    (root / part).mkdir(mode=0o700)
extensions = root / 'data/gnome-shell/extensions'
extensions.mkdir(parents=True)
target = extensions / 'tasks-in-panel-adaptive@eidrien.local'
shutil.copytree(source.parents[1], target,
                ignore=shutil.ignore_patterns('.git', 'tests', '*.zip', '__pycache__'))
subprocess.run(['glib-compile-schemas', '--strict', str(target / 'schemas')], check=True)
enabled = ['tip-test@eidrien.local']
for path in [args.vshell, args.dock, *args.peer]:
    if not path:
        continue
    uuid = json.loads((path / 'metadata.json').read_text())['uuid']
    if not uuid or Path(uuid).name != uuid or uuid == '..':
        raise ValueError('Expected an extension UUID')
    peer = extensions / uuid
    shutil.copytree(path, peer, ignore=shutil.ignore_patterns('.git', 'tests', 'docs', 'screenshots', 'assets'))
    if (peer / 'schemas').is_dir():
        subprocess.run(['glib-compile-schemas', '--strict', str(peer / 'schemas')], check=True)
    enabled.insert(-1, peer.name)
probe = extensions / 'tip-test@eidrien.local'
probe.mkdir()
(probe / 'metadata.json').write_text(json.dumps({
    'uuid': probe.name, 'name': 'TIP-A native test', 'description': 'Isolated test',
    'shell-version': [args.version],
}))
shutil.copy(source / 'probe.js', probe / 'extension.js')
shutil.copy(source / 'motion.js', probe / 'motion.js')
shutil.copy(source / 'activation.js', probe / 'activation.js')
shutil.copy(source / 'crowding.js', probe / 'crowding.js')
shutil.copy(source / 'client.js', root / 'client.js')
apps = root / 'data/applications'
apps.mkdir()
for app in ['org.eidrien.TipTestA', 'org.eidrien.TipTestB', 'org.eidrien.TipTestC']:
    (apps / (app+'.desktop')).write_text(f'[Desktop Entry]\nType=Application\nName={app}\nExec=true\nIcon={"utilities-terminal" if not app.endswith("B") else "alarm-symbolic"}\nStartupWMClass={app}\n')
env = dict(os.environ, MUTTER_DEBUG_DUMMY_MODE_SPECS='1920x1200' if args.scale == '2' else '1024x768', TEST_SUITE=args.suite, TEST_UI_SCALE=args.scale, REVIEW_ROOT=str(root), XDG_DATA_HOME=str(root / 'data'),
           XDG_CONFIG_HOME=str(root / 'config'), XDG_CACHE_HOME=str(root / 'cache'),
           XDG_RUNTIME_DIR=str(root / 'runtime'), XDG_SESSION_TYPE='wayland',
           XDG_CURRENT_DESKTOP='GNOME', GSETTINGS_BACKEND='dconf', GTK_A11Y='none',
           TEST_PEERS=json.dumps(enabled[:-1]), TEST_DOCK='1' if args.dock else '',
           TEST_VSHELL='1' if args.vshell else '', LIBGL_ALWAYS_SOFTWARE='1', GALLIUM_DRIVER='llvmpipe', LP_NUM_THREADS='2',
           DBUS_SYSTEM_BUS_ADDRESS=f'unix:path={root}/runtime/system-bus')
mode = '1920x1200' if args.scale == '2' else '1024x768'
flags = '--nested --wayland --no-x11 --sm-disable' if int(args.version) < 50 else \
        f'--headless --virtual-monitor={mode} --no-x11'
if args.xorg:
    flags = '--x11 --replace --sm-disable'
    env['XDG_SESSION_TYPE'] = 'x11'
if args.multi_monitor and int(args.version) >= 50:
    flags += f' --virtual-monitor={mode}'
(root / 'session.sh').write_text('''set -eu
gsettings set org.gnome.desktop.interface enable-animations false
gsettings set org.gnome.desktop.interface enable-hot-corners false
gsettings set org.gnome.shell enabled-extensions 'ENABLED_EXTENSIONS'
gsettings set org.gnome.shell disabled-extensions '[]'
gsettings set org.gnome.shell disable-extension-version-validation true
gsettings set org.gnome.shell welcome-dialog-last-shown-version 999
gsettings set org.gnome.desktop.notifications show-banners false
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 3
exec gnome-shell '''.replace('ENABLED_EXTENSIONS', json.dumps(enabled)) + flags + '\n')
script = '''set -eu
dbus-daemon --session --address="$DBUS_SYSTEM_BUS_ADDRESS" --nofork > "$REVIEW_ROOT/system-bus.log" 2>&1 &
trap 'kill $! 2>/dev/null || true' EXIT
dbus-run-session -- xvfb-run -a -s '-screen 0 1920x1200x24 +extension GLX' bash "$REVIEW_ROOT/session.sh"
'''
with (root / 'shell.log').open('w') as log:
    process = subprocess.Popen(['bash', '-c', script], env=env, stdout=log,
                               stderr=subprocess.STDOUT, start_new_session=True)
    try:
        for _ in range(args.timeout):
            if (root / 'result.json').exists():
                result = json.loads((root / 'result.json').read_text())
                print(json.dumps(result))
                if not result.get('pass'):
                    raise RuntimeError(f'Probe failed: {root}')
                break
            if process.poll() is not None:
                raise RuntimeError(f'Shell exited: {root}')
            time.sleep(1)
        else:
            raise TimeoutError(str(root))
    finally:
        try:
            os.killpg(process.pid, signal.SIGTERM)
            process.wait(timeout=5)
        except ProcessLookupError:
            pass
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
