import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export async function run({bar, ext, s, check, wait, screenshot, uuid, key, pointer, move, rightClick}) {
    const until = async predicate => {
        for (let i = 0; i < 150 && !predicate(); i++) await wait(20);
    };
    const idle = () => !bar.motion && !bar.refreshTimer && !bar.layoutLater;
    const settle = async () => {
        await wait(100);
        const allocated = () => idle() && bar.displayed.every(t => t.has_allocation() &&
            t.width === t.assignedWidth && !t.translation_x && t.opacity === 255);
        await until(allocated);
        check(allocated(), 'settled actors match policy widths and positions');
    };
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    // V-Shell can restore hot corners at startup. Start the virtual
    // pointer away from the edge before moving it into the panel.
    desktop.set_boolean('enable-hot-corners', false);
    move(450, 350);
    await wait(150);
    move(460, 360);
    await wait(150);
    Main.overview.hide();
    const st = St.Settings.get();
    const [a, other] = bar.displayed.filter(t => t.window.title.startsWith('TIP A'));
    const b = bar.displayed.find(t => t.window.title === 'TIP B1');
    const dock = Main.extensionManager.lookup('dash-to-dock-adaptive@eidrien.local')?.stateObj;
    for (const id of JSON.parse(GLib.getenv('TEST_PEERS')))
        check(Main.extensionManager.lookup(id)?.state === 1, `${id} active`);
    if (GLib.getenv('TEST_DOCK')) check(dock?.displayedTaskWindows?.size === 3, 'dock watches live targets');
    let snapshot;
    const unwatch = ext.watchDisplayedWindows(windows => { snapshot = windows; });
    s.set_boolean('group-windows', true);
    await settle();
    check(!bar.motion && bar.displayed.length === 2, 'disabled animations settle grouped tasks');
    // Permit animations in this disposable software-rendered Shell.
    global.force_animations = true;
    desktop.set_boolean('enable-animations', true);
    await until(() => st.enable_animations);
    check(st.enable_animations, 'system animations enabled');
    st.slow_down_factor = 5;
    const expanding = a.member ? other : a;
    await screenshot('grouped');
    s.set_boolean('group-windows', false);
    await until(() => bar.motion && expanding.opacity > 0);
    check(bar.motion?.duration === 875 && expanding.opacity < 255 && expanding.width < expanding.assignedWidth &&
        snapshot.length === 3, 'entry interpolates and publishes all targets at five times duration');
    await screenshot('expanding');
    await settle();
    await screenshot('expanded');
    const original = [...bar.displayed];
    bar.overviewOrder = new Map([...original].reverse().map((t, i) => [t.window, i]));
    bar.queueRefresh();
    await until(() => original[0].translation_x);
    check(original[0].translation_x && snapshot[0] === original.at(-1).window, 'reorder inverts live actor positions');
    await wait(100);
    bar.overviewOrder.clear();
    bar.queueRefresh();
    await settle();
    check(bar.displayed.every((t, i) => original[i] === t), 'reversal retains actors');
    s.set_boolean('show-active-workspace', true);
    b.window.stick();
    await wait(150);
    const workspace = global.workspace_manager.get_active_workspace();
    const away = global.workspace_manager.get_workspace_by_index(1);
    away.activate(global.get_current_time());
    await until(() => bar.motion && !a.member && a.opacity < 255);
    check(!a.reactive && !a.can_focus && a.visible && b.member && b.opacity === 255 &&
        snapshot.length === 1 && snapshot[0] === b.window, 'workspace exits inert while sticky task persists');
    if (dock) check(dock.displayedTaskWindows.size === 1 && dock.displayedTaskWindows.has(b.window), 'dock excludes departures');
    await screenshot('contracting');
    workspace.activate(global.get_current_time());
    await settle();
    b.window.unstick();
    st.slow_down_factor = 1;
    const frames = [];
    const id = global.stage.connect('after-paint', () => frames.push(GLib.get_monotonic_time()));
    for (let i = 0; i < 24; i++) {
        s.set_int('button-width', i % 2 ? 140 : 48);
        await wait(65);
    }
    global.stage.disconnect(id);
    await settle();
    check(bar.tasks.size === 3 && bar.box.get_n_children() === 3, 'rapid width changes retain exactly three actors');
    const gaps = frames.slice(1).map((t, i) => (t - frames[i]) / 1000).sort((x, y) => x - y);
    const timing = {frames: frames.length, median: gaps[Math.floor(gaps.length / 2)], p95: gaps[Math.floor(gaps.length * 0.95)]};
    st.slow_down_factor = 3;
    s.set_boolean('group-windows', true);
    await until(() => bar.motion);
    desktop.set_boolean('enable-animations', false);
    await until(() => !st.enable_animations && !bar.motion);
    check(!st.enable_animations && !bar.motion && bar.displayed.length === 2, 'disabling animations finishes an active transition');
    s.set_boolean('group-windows', false);
    await settle();
    desktop.set_boolean('enable-animations', true);
    await until(() => st.enable_animations);
    s.set_boolean('dynamic-task-display', false);
    s.set_boolean('show-window-title', false);
    await until(() => bar.motion);
    a.grab_key_focus();
    await key(Clutter.KEY_Return);
    await settle();
    check(global.display.focus_window === a.window || a.window.minimized, 'keyboard action during contraction');
    s.set_string('hover-action', 'none');
    await settle();
    const first = bar.displayed[0];
    const [x, y] = first.get_transformed_position();
    move(x + first.width / 2, y + 100);
    await wait(150);
    move(x + first.width / 2, y + first.height / 2);
    await until(() => first.hover);
    if (!first.hover) {
        await screenshot('pick-failure');
        const [px, py] = global.get_pointer();
        const picked = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, px, py);
        throw Error(`Expected ${first} at ${x},${y}, pointer ${px},${py} picked ${picked}, modal count ${Main.modalCount}`);
    }
    s.set_boolean('dynamic-task-display', true);
    await until(() => bar.motion);
    check(bar.motion && first.hover, 'pointer stays on target as width changes');
    await rightClick();
    await until(() => first.windowMenu?.isOpen);
    if (!first.windowMenu?.isOpen) await screenshot('menu-failure');
    check(first.windowMenu?.isOpen, 'menu opens against moving button');
    await key(Clutter.KEY_Escape);
    await settle();
    st.slow_down_factor = 1;
    b.window.minimize();
    await wait(450);
    if (dock) {
        const {DockManager} = await import(`file://${dock.path}/docking.js`);
        const launcher = () => DockManager.allDocks[0].dash.getAppIcons().some(icon => icon.app === b.app);
        await until(() => !launcher());
        check(b.window.minimized && dock.displayedTaskWindows.has(b.window) && !launcher(), 'represented minimized app has no launcher');
        Main.activateWindow(b.window);
        await until(launcher);
        check(launcher(), 'restored application regains launcher');
    }
    b.window.unminimize();
    await wait(300);
    for (let i = 0; i < 6; i++) {
        (i % 2 ? workspace : away).activate(global.get_current_time());
        await wait(65);
    }
    await settle();
    check(bar.displayed.length === 3, 'rapid workspace changes restore original membership');
    away.activate(global.get_current_time());
    await settle();
    check(!bar.opacity && !snapshot.length && !bar.reactive, 'empty after last exit');
    workspace.activate(global.get_current_time());
    await settle();
    check(bar.opacity === 255 && snapshot.length === 3, 'refilled after empty workspace');
    if (Main.layoutManager.monitors.length > 1) {
        s.set_boolean('show-panel-monitor-only', true);
        b.window.move_to_monitor(1);
        await until(() => !b.member);
        check(!b.reactive && !snapshot.includes(b.window), 'monitor departure immediately excluded');
        s.set_boolean('show-panel-monitor-only', false);
        await settle();
        check(b.member && bar.tasks.get(b.window) === b, 'monitor filter reuses actor');
        b.window.move_to_monitor(0);
        await settle();
    }
    st.slow_down_factor = 4;
    for (const t of [a, other]) t.window.delete(global.get_current_time());
    await until(() => snapshot.length === 1 && bar.motion);
    check(!a.reactive && !other.reactive && snapshot[0] === b.window, 'bulk close drops targets immediately');
    await settle();
    check(a.dead && other.dead && bar.box.get_n_children() === 1, 'retired actors destroyed');
    unwatch();
    // Exercise picking on the live allocation, including a preview while
    // the last task is expanding from its icon-only width.
    move(600, 400);
    s.set_string('hover-action', 'preview');
    s.set_int('hover-delay', 0);
    await wait(200);
    st.slow_down_factor = 6;
    s.set_boolean('dynamic-task-display', false);
    s.set_boolean('show-window-title', true);
    await until(() => bar.motion);
    const [bx, by] = b.get_transformed_position();
    move(bx + 15, by + b.height / 2);
    await until(() => bar.preview.visible);
    check(b.hover && bar.preview.visible, 'hover preview on expanding task');
    for (const state of [Clutter.ButtonState.PRESSED, Clutter.ButtonState.RELEASED]) {
        pointer.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_MIDDLE, state);
        await wait(40);
    }
    await until(() => b.closing && bar.motion);
    check(b.closing && bar.motion, 'disable during final contraction');
    Main.extensionManager.disableExtension(uuid);
    await wait(300);
    check(!bar.motion && b.dead && !bar.tasks.size, 'disable drains timeline and departures');
    Main.extensionManager.enableExtension(uuid);
    await wait(450);
    check(Main.extensionManager.lookup(uuid).stateObj._bar.tasks.size === 0, 'clean re-enable');
    return timing;
}
