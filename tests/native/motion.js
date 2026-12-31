import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';
import Shell from 'gi://Shell';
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
    // Use a distant workspace so the direction cannot come from adjacency.
    const wm = global.workspace_manager;
    const home = wm.get_active_workspace();
    const far = wm.get_workspace_by_index(2);
    s.set_boolean('show-active-workspace', true);
    s.set_boolean('container-fill-space', true);
    s.set_int('button-width', 120);
    b.window.change_workspace(far);
    await settle();
    const span = a.width + other.width;
    const visit = ws => ws.activate(global.get_current_time());
    const middle = async direction => {
        await until(() => bar.pushDirection === direction && bar.motion?.get_progress() > 0.22);
        check(bar.pushDirection === direction && bar.motion.get_progress() < 1,
            `live push in direction ${direction}`);
        const visible = bar.box.get_children().filter(t => t.visible && t.visualWidth > 0);
        check(visible.every(t => t.reactive === snapshot.includes(t.window) && t.can_focus === t.reactive),
            'input follows visible membership during push');
        check(visible.every((t, i) => !i || visible[i-1].x + visible[i-1].width <= t.x + 1),
            'outgoing and incoming bounds do not intersect');
    };
    await screenshot('before-push');
    visit(far);
    await middle(1);
    check(snapshot.length === 1 && snapshot[0] === b.window && b.reactive &&
        !a.reactive && !other.reactive && b.x > 0 && b.x < span &&
        b.visualWidth > 0 && b.visualWidth < b.assignedWidth, 'forward edge enters from right');
    await until(() => bar.motion?.get_progress() > 0.55);
    await screenshot('forward');
    visit(home);
    await until(() => bar.pushDirection === -1);
    const boundary = b.x;
    await middle(-1);
    check(b.x > boundary && !b.reactive && snapshot.length === 2 &&
        bar.tasks.get(a.window) === a && bar.tasks.get(b.window) === b,
    'reversal keeps live actors and sends retiring group right');
    await screenshot('reverse');
    await settle();
    visit(far);
    await settle();
    visit(home);
    await middle(-1);
    check(b.x > 0 && b.x < span && [a, other].some(t => t.cut > 0),
        'backward edge reveals left group from its trailing end');
    b.window.minimize();
    b.window.unminimize();
    await settle();
    check(!bar.box.get_children().some(t => t.pushContent || t.cut), 'push constraints released');
    s.set_boolean('show-active-workspace', false);
    await settle();
    visit(far);
    await wait(150);
    check(!bar.pushDirection && snapshot.length === 3, 'unfiltered workspace switch has no push');
    bar.activateTask(a.window);
    await until(() => wm.get_active_workspace() === home);
    check(wm.get_active_workspace() === home && !bar.pushDirection, 'TIP-A navigation without membership change');
    desktop.set_boolean('enable-animations', false);
    await until(() => !st.enable_animations);
    s.set_boolean('show-active-workspace', true);
    await settle();
    visit(far);
    await settle();
    check(!bar.motion && b.member && !a.visible && b.width === b.assignedWidth,
        'disabled workspace push settles directly');
    visit(home);
    b.window.change_workspace(home);
    s.set_boolean('container-fill-space', false);
    s.set_int('button-width', -1);
    await settle();
    desktop.set_boolean('enable-animations', true);
    await until(() => st.enable_animations);

    b.window.stick();
    await wait(150);
    const workspace = global.workspace_manager.get_active_workspace();
    const away = global.workspace_manager.get_workspace_by_index(1);
    away.activate(global.get_current_time());
    await until(() => bar.motion && !a.member && a.visualWidth < a.assignedWidth);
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

// Exercise real Shell navigation paths independently of the layout fixture.
export async function navigation({bar, s, check, wait, keyboard, pointer, move}) {
    const wm = global.workspace_manager;
    const active = () => wm.get_active_workspace();
    const time = () => global.get_current_time();
    const until = async (fn, label) => {
        for (let i = 0; i < 120 && !fn(); i++) await wait(30);
        check(fn(), label);
    };
    const settle = () => until(() => !bar.motion && !bar.refreshTimer && !bar.layoutLater, 'layout idle');
    const st = St.Settings.get();
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    desktop.set_boolean('enable-hot-corners', false);
    s.set_boolean('show-active-workspace', true);
    s.set_boolean('container-fill-space', true);
    const dock = Main.extensionManager.lookup('dash-to-dock-adaptive@eidrien.local')?.stateObj;
    const cube = Main.extensionManager.lookup('desktop-cube-adaptive@eidrien.local')?.stateObj;
    const order = Main.extensionManager.lookup('adaptive-workspace-order@eidrien.local')?.stateObj;
    for (const id of JSON.parse(GLib.getenv('TEST_PEERS')))
        check(Main.extensionManager.lookup(id)?.state === 1, `${id} enabled`);
    const home = active();
    const other = wm.get_workspace_by_index(1);
    const b = bar.displayed.find(t => t.window.title === 'TIP B1');
    b.window.change_workspace(other);
    await wait(1200);
    await settle();
    const initial = home.index();
    wm.reorder_workspace(home, 2);
    await wait(200);
    check(active() === home && !bar.pushDirection, 'reindexing does not navigate');
    if (order) await until(() => home.index() !== 2, 'Adaptive Workspace Order reorders the active workspace');
    // Keep indices fixed for the input bindings after checking the peer.
    order?.getSettings().set_boolean('paused', true);
    wm.reorder_workspace(home, 0);
    wm.reorder_workspace(other, 1);
    const extra = wm.append_new_workspace(false, time());
    await wait(250);
    global.force_animations = true;
    desktop.set_boolean('enable-animations', true);
    await until(() => st.enable_animations, 'animation enabled');
    st.slow_down_factor = 3;
    const push = async (destination, sign, label) => {
        await until(() => active() === destination && bar.pushDirection === sign, label);
        await settle();
    };
    extra.activate(time());
    await push(extra, 1, 'new empty workspace pushes forward');
    check(!bar.hasTasks && !bar.opacity, 'empty after push');
    home.activate(time());
    await push(home, -1, 'return from new workspace');
    wm.remove_workspace(extra, time());
    await wait(250);
    check(active() === home && !bar.pushDirection, 'inactive removal does not animate');
    await wait(1000);
    const arrow = home.get_neighbor(Meta.MotionDirection.RIGHT) === other
        ? Clutter.KEY_Right : Clutter.KEY_Down;
    const send = (symbol, down) => keyboard.notify_keyval(GLib.get_monotonic_time(), symbol,
        down ? Clutter.KeyState.PRESSED : Clutter.KeyState.RELEASED);
    const keys = [Clutter.KEY_Control_L, Clutter.KEY_Alt_L, arrow];
    for (const symbol of keys) send(symbol, true);
    await wait(60);
    for (const symbol of keys.reverse()) send(symbol, false);
    await push(other, 1, 'native workspace shortcut pushes forward');
    home.activate(time());
    await push(home, -1, 'adjacent return');
    if (dock) {
        const {DockManager} = await import(`file://${dock.path}/docking.js`);
        dock.getSettings('org.gnome.shell.extensions.dash-to-dock').set_string('scroll-action', 'switch-workspace');
        await wait(500);
        const icon = DockManager.allDocks[0].dash.getAppIcons()[0];
        const [x, y] = icon.get_transformed_position();
        move(x + icon.width / 2, y + icon.height / 2);
        await wait(200);
        pointer.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection.DOWN, Clutter.ScrollSource.WHEEL);
        await push(other, 1, 'D2D-A wheel pushes forward');
        move(400, 300);
        home.activate(time());
        await push(home, -1, 'return from dock navigation');
    }
    if (cube) {
        st.slow_down_factor = 1;
        Main.overview.show();
        await until(() => Main.overview.visible && !Main.overview._animationInProgress && cube._leftBarrier,
            'cube overview edge handler ready');
        // Inject a pressure signal in drag action mode. This checks the
        // real cube handler, not the hardware pressure threshold.
        const grab = Main.pushModal(bar, {actionMode: Shell.ActionMode.NONE});
        try {
            cube._pressureBarrier.emit('trigger');
            await push(other, 1, 'DC-A overview edge pushes forward');
        } finally {
            Main.popModal(grab);
        }
        Main.overview.hide();
    }
    if (!order) {
        desktop.set_boolean('enable-animations', false);
        await until(() => !st.enable_animations, 'settle before dynamic workspace changes');
        const mutter = new Gio.Settings({schema_id: 'org.gnome.mutter'});
        mutter.set_boolean('dynamic-workspaces', true);
        await wait(500);
        const count = wm.get_n_workspaces();
        b.window.change_workspace(home);
        await until(() => wm.get_n_workspaces() === 2, 'Shell removes vacant workspace');
        b.window.change_workspace(wm.get_workspace_by_index(1));
        await until(() => wm.get_n_workspaces() === 3, 'Shell appends a dynamic workspace');
        check(count >= 2 && active() === home && !bar.pushDirection, 'dynamic changes preserve active workspace');
    }
    return {initial};
}
