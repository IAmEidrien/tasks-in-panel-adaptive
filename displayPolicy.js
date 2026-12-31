// SPDX-FileCopyrightText: 2026 Eidrien
// SPDX-License-Identifier: MIT

export function ambiguousIcons(entries) {
    const counts = new Map();
    for (const e of entries) counts.set(e.icon, (counts.get(e.icon) ?? 0) + 1);
    return new Set(entries.filter(e => counts.get(e.icon) > 1).map(e => e.id));
}

// Water-fill extra space evenly, allowing short tasks to stop at their natural
// size. The input always describes the title-eligible candidate, never the
// previous frame's suppressed layout. Icon minima may exceed the viewport.
export function candidateWidths(entries, available) {
    const widths = entries.map(e => e.minimum);
    let extra = Math.max(0, available - widths.reduce((a, b) => a + b, 0));
    let pending = entries.map((_, i) => i).filter(i => entries[i].natural > widths[i]);
    while (extra > 0.01 && pending.length) {
        const share = extra / pending.length;
        for (const i of pending) {
            const added = Math.min(share, entries[i].natural - widths[i]);
            widths[i] += added; extra -= added;
        }
        pending = pending.filter(i => entries[i].natural - widths[i] > 0.01);
    }
    return widths;
}

export function suppressedApplications(entries, widths, previous, readable, margin) {
    const result = new Set();
    entries.forEach((e, i) => {
        const restoring = previous.has(e.app) && widths[i] < (e.fullNatural ?? Infinity);
        if (e.title && !readable(e, widths[i] - (restoring ? margin : 0)))
            result.add(e.app);
    });
    return result;
}

export function revealValue(value, page, start, width, upper) {
    let next = value;
    if (width > page) {
        // Keep the current edge if already inside a task wider than the view.
        if (start > value) next = start;
        else if (start + width < value + page) next = start + width - page;
    } else if (start < value) next = start;
    else if (start + width > value + page) next = start + width - page;
    return Math.max(0, Math.min(Math.max(0, upper - page), next));
}

// Keep departures in their old slots while the live subsequence takes its
// new order. Offsets invert only the reorder. Width changes move neighbours
// through normal box allocation, including in a right-anchored panel.
export function transitionSlots(current, targets, rtl) {
    const live = new Set(targets);
    const order = [...targets];
    const origins = new Map();
    const direction = rtl ? -1 : 1;
    let x = 0;
    current.forEach((task, index) => {
        if (!live.has(task)) order.splice(index, 0, task);
        origins.set(task, x + task.translation_x);
        x += direction * task.visualWidth;
    });
    x = 0;
    return order.map(task => {
        const width = task.visualWidth;
        const offset = (origins.get(task) ?? x) - x;
        x += direction * width;
        return {task, width, offset, cut: task.cut, full: task.fullWidth,
            opacity: task.opacity, target: live.has(task) ? task.assignedWidth : 0};
    });
}

// Merge both strips in physical order. Shared buttons divide them into
// runs. In each run the departing and arriving groups meet at one edge.
// A changing order of the shared buttons still needs the normal FLIP path.
export function workspaceSlots(current, targets, rtl, direction) {
    const live = new Set(targets);
    const old = current.filter(t => t.visualWidth > 0);
    const present = new Set(old);
    const common = old.filter(t => live.has(t));
    if (targets.filter(t => present.has(t)).some((t, i) => t !== common[i])) return null;
    const slots = [];
    let i = 0, j = 0;
    const run = (tasks, incoming) => {
        const total = tasks.reduce((sum, t) => sum + (incoming ? t.assignedWidth : t.visualWidth), 0);
        let before = 0;
        return tasks.map(task => {
            const width = incoming ? 0 : task.visualWidth;
            const target = incoming ? task.assignedWidth : 0;
            const size = width || target;
            const start = rtl ? total - before - size : before;
            before += size;
            return {task, width, target, start, total, incoming, direction,
                cut: incoming ? 0 : task.cut ?? 0, full: incoming ? target : task.fullWidth || width,
                opacity: incoming ? 255 : task.opacity, offset: task.translation_x};
        });
    };
    for (const anchor of [...common, null]) {
        const end = anchor ? old.indexOf(anchor, i) : old.length;
        const next = anchor ? targets.indexOf(anchor, j) : targets.length;
        const outgoing = run(old.slice(i, end), false);
        const incoming = run(targets.slice(j, next), true);
        // At the right edge a vacant side has no opposite run to
        // provide travel. Carry its residual shift across interruptions.
        if (rtl ? i === 0 : !anchor) {
            if (direction > 0 && incoming.length) {
                const shift = outgoing.length ? Math.max(0, ...outgoing.map(s => s.offset)) : incoming[0].total;
                for (const slot of incoming) slot.offset = shift;
            } else if (direction < 0 && !incoming.length) {
                for (const slot of outgoing) slot.endOffset = slot.total;
            }
        }
        if ((direction > 0) !== rtl) slots.push(...outgoing, ...incoming);
        else slots.push(...incoming, ...outgoing);
        if (anchor) slots.push({task: anchor, width: anchor.visualWidth, target: anchor.assignedWidth,
            offset: anchor.translation_x, opacity: anchor.opacity, cut: anchor.cut ?? 0, full: anchor.fullWidth});
        i = end + 1;
        j = next + 1;
    }
    // Zero-width departures can still own resources after an interruption.
    for (const task of current)
        if (!present.has(task) && !live.has(task))
            slots.push({task, width: 0, target: 0, offset: 0, opacity: 0});
    return slots;
}

// The cut is the amount of the unscaled button content hidden on the left.
// Round one travelling edge per group, never each constituent width.
export function pushSlice(slot, progress) {
    const {incoming, start, total, direction, target, width, cut} = slot;
    const size = incoming ? target : width;
    const hidden = Math.round(total * (incoming ? 1 - progress : progress));
    const left = incoming ? direction < 0 : direction > 0;
    const distance = left ? start : total - start - size;
    const removed = Math.max(0, Math.min(size, hidden - distance));
    return {size: size - removed, cut: cut + (left ? removed : 0)};
}
