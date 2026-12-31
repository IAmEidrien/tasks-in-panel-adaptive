// SPDX-FileCopyrightText: Eidrien
// SPDX-License-Identifier: MIT
export function visibleWindows(windows, {workspaceOnly, monitorOnly, focusedOnly, group}, workspace, monitor, focused, appKey) {
    const eligible = windows.filter(w => !w.skip_taskbar &&
        (!workspaceOnly || w.located_on_workspace(workspace)) &&
        (!monitorOnly || w.get_monitor() === monitor) &&
        (!focusedOnly || w === focused || focused?.get_transient_for() === w));
    if (!group) return eligible;
    const representatives = new Map();
    // Input is stacking order, bottom to top. Prefer the focused member.
    for (const w of eligible) {
        const key = appKey(w);
        if (representatives.get(key) !== focused) representatives.set(key, w);
    }
    return [...representatives.values()];
}

export function backgroundStyle(enabled, color, weight) {
    const valid = /^(#[\da-f]{3,8}|rgba?\([\d.,\s%]+\))$/i.test(color);
    return `${enabled && valid ? `background-color: ${color};` : ''}${weight !== 'theme' ? `font-weight: ${weight};` : ''}`;
}

// Project one real task bar per occupied inactive workspace. Pinned windows
// compete in every group but only their current button can represent them.
export function inactiveTargets(windows, options, active, monitor, focused, appKey) {
    const result = new Set();
    if (!options.workspaceOnly || options.focusedOnly) return result;
    const workspaces = new Set(windows.filter(w => !w.located_on_workspace(active)).map(w => w.get_workspace()));
    for (const workspace of workspaces) {
        if (!workspace) continue;
        for (const w of visibleWindows(windows, options, workspace, monitor, focused, appKey))
            if (!w.located_on_workspace(active)) result.add(w);
    }
    return result;
}
