import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export async function run({bar, s, check, wait, click, move, key}) {
    const expect = async (predicate, label) => {
        for (let i = 0; i < 80 && !predicate(); i++) await wait(40);
        check(predicate(), label);
    };
    const [a, c] = bar.displayed.filter(t => t.window.title.startsWith('TIP A'));
    const b = bar.displayed.find(t => t.window.title === 'TIP B1');
    const wm = global.workspace_manager;
    const home = wm.get_active_workspace(), away = wm.get_workspace_by_index(1);
    const active = () => wm.get_active_workspace();
    const time = () => global.get_current_time();
    const top = () => global.display.sort_windows_by_stacking([a, b, c].map(t => t.window)
        .filter(w => !w.minimized && w.located_on_workspace(active()))).at(-1);
    const selected = t => !t.window.minimized && top() === t.window &&
        (Main.overview.visible ? bar.focusedWindow() : global.display.focus_window) === t.window;
    const press = async t => {
        const [x, y] = t.get_transformed_position();
        move(x + t.width / 2, y + t.height / 2);
        await expect(() => t.hover, 'virtual pointer reaches button');
        await click();
    };
    for (const id of JSON.parse(GLib.getenv('TEST_PEERS')))
        check(Main.extensionManager.lookup(id)?.state === 1, `${id} enabled`);
    const dock = Main.extensionManager.lookup('dash-to-dock-adaptive@eidrien.local')?.stateObj;
    const cube = Main.extensionManager.lookup('desktop-cube-adaptive@eidrien.local')?.stateObj;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    move(400, 350);
    s.set_boolean('show-active-workspace', false);
    s.set_string('hover-action', 'none');
    s.set_int('button-width', 110);
    for (const t of [a, b, c]) {
        if (t.window.maximize.length) t.window.maximize(Meta.MaximizeFlags.BOTH);
        else t.window.maximize();
    }
    await wait(350);
    await expect(() => {
        const r = a.window.get_frame_rect(), q = b.window.get_frame_rect();
        return r.x < q.x + q.width && q.x < r.x + r.width && r.y < q.y + q.height && q.y < r.y + r.height;
    }, 'clients overlap');
    a.window.activate(time());
    await expect(() => selected(a), 'desktop focus baseline');
    s.set_string('hover-action', 'raise');
    s.set_int('hover-delay', 10);
    await wait(150);
    const [x, y] = b.get_transformed_position();
    move(x + 12, y + b.height / 2);
    await expect(() => top() === b.window && global.display.focus_window === a.window, 'temporary raise preserves focus');
    await click();
    move(450, 330);
    await wait(250);
    check(selected(b), 'pointer exit cannot undo committed raise');
    c.window.minimize();
    a.window.activate(time());
    await expect(() => selected(a) && c.window.minimized && !b.hover, 'stack ready for second hover');
    await wait(300);
    const [bx, by] = b.get_transformed_position();
    move(bx + b.width / 2, by + b.height / 2);
    await expect(() => top() === b.window && b.previousTop === a.window, 'second temporary raise');
    c.handleKey(Clutter.KEY_Return);
    await expect(() => selected(c), 'keyboard restore over hovered peer');
    move(450, 330);
    await wait(250);
    check(selected(c), 'stale hover rollback cannot cover restored client');
    b.window.activate(time());
    await expect(() => selected(b), 'cycle baseline');
    s.set_string('hover-action', 'none');
    for (let i = 0; i < 3; i++) {
        await press(b);
        await expect(() => b.window.minimized, 'focused desktop click minimizes');
        a.window.activate(time());
        await press(b);
        await expect(() => selected(b), 'restored desktop window focused above overlapping peer');
    }
    b.window.change_workspace(away);
    c.window.change_workspace(away);
    b.window.minimize();
    await wait(300);
    await press(b);
    await expect(() => active() === away && selected(b), 'cross-workspace restore above peer');
    await press(a);
    await expect(() => active() === home && selected(a), 'return via task');
    b.window.stick();
    await wait(200);
    await press(b);
    await expect(() => active() === home && selected(b), 'pinned activation stays local');
    b.window.unstick();
    b.window.change_workspace(away);
    b.window.minimize();
    a.window.activate(time());
    move(450, 330);
    await wait(300);
    Main.overview.show();
    await expect(() => Main.overview.visible && !Main.overview._animationInProgress, 'Overview open');
    await wait(400);
    const focus = [];
    const overview = async t => {
        await press(t);
        focus.push(global.display.focus_window?.title?.slice(0, 8) ?? null);
        check(Main.overview.visible, 'Overview stays visible');
    };
    await overview(a);
    await expect(() => a.window.minimized, 'initial Overview focus toggles');
    await overview(a);
    await expect(() => selected(a), 'Overview restoration');
    const hasPreview = () => Main.overview._overview.controls._workspacesDisplay._workspacesViews
        .flatMap(v => v._workspaces ?? [v._workspace])
        .some(w => w?._windows?.some(p => p.metaWindow === b.window));
    if (cube) await expect(() => cube._sticky?._targets?.has(b.window) && !hasPreview(), 'cube suppresses minimized target');
    let launcher;
    if (dock) {
        const {DockManager} = await import(`file://${dock.path}/docking.js`);
        launcher = () => DockManager.allDocks[0].dash.getAppIcons().some(icon => icon.app === b.app);
        await expect(() => dock.displayedTaskWindows.has(b.window) && !launcher(), 'dock suppresses minimized target');
    }
    await overview(b);
    await expect(() => active() === away && selected(b), 'Overview workspace and stack follow restored target');
    if (cube) await expect(hasPreview, 'cube restores preview');
    if (dock) await expect(launcher, 'dock restores launcher');
    await overview(c);
    await expect(() => selected(c), 'Overview unfocused click raises');
    await overview(c);
    await expect(() => c.window.minimized, 'Overview second click minimizes');
    b.grab_key_focus();
    await key(Clutter.KEY_Return);
    await expect(() => Main.overview.visible && b.window.minimized, 'Overview keyboard minimizes');
    await overview(b);
    await expect(() => selected(b), 'repeated Overview restore');
    Main.overview.hide();
    await expect(() => !Main.overview.visible && selected(b), 'desktop regains selected client');
    b.window.make_fullscreen();
    await expect(() => b.window.is_fullscreen(), 'fullscreen fixture');
    b.activate(Clutter.BUTTON_PRIMARY);
    await expect(() => b.window.minimized, 'fullscreen minimize');
    b.activate(Clutter.BUTTON_PRIMARY);
    await expect(() => selected(b) && b.window.is_fullscreen(), 'fullscreen restore');
    return focus;
}
