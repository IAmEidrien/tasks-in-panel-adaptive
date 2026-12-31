# Validation

## Automated checks

```sh
make check
make pack
```

CI checks JavaScript syntax, strict GSettings schemas, window-filter/group/display
policy, safe container styling, installable ZIP contents and promotion policy.
Packaging compiles schemas in a temporary directory. These checks run on each
push to `testing` and `main`; they do not launch GNOME Shell.

## Native compatibility

The Adaptive update was exercised on these actual runtimes with real GTK window
clients and virtual pointer/keyboard input:

| GNOME Shell | Environment | Coverage |
| --- | --- | --- |
| 46.0 | Nested Wayland and Xorg | Task and preview interaction suite |
| 47 | Source/API review | Inferred from the tested neighboring runtime families |
| 48.7 | Nested Wayland | Task and preview interaction suite |
| 49 | Source/API review | Inferred from the tested neighboring runtime families |
| 50.1 | Headless Wayland, two virtual monitors | Interaction suite and monitor filtering |
| 51.0 | Headless Wayland | Interaction suite, native key controllers and menu teardown |

The suite checks three real windows from two applications, dynamic display,
maximum and natural widths, stable actors across settings changes, delayed hover,
pointer transfer into previews, activation and close buttons, grouped thumbnails,
workspace filtering, container scrolling with previews open, temporary Raise and
stack restoration, None, native application menus, keyboard activation, Escape
from panel navigation, scoped styling and placement, minimized placeholders,
disable with an open preview, and re-enable.

GTK/libadwaita preferences were also opened on GNOME 46 and 51. Tests verify
contextual row visibility, defaults, one-time explicit task-settings import,
removed preference sections and preservation of new choices.

GNOME 47/49 were **not launched**. Their AppMenu and BoxPointer interfaces were
reviewed against GNOME's tagged sources; compatibility is inferred rather than a
separate live pass. Full mixed-DPI hardware, third-party themes/panel organizers
and long-running daily sessions remain desktop testing work. Native acceptance
runs use scale 1; screenshots were inspected for ordinary and grouped previews.

The disposable runtimes omit system services such as logind, GDM and calendar
providers, so their logs contain expected fixture warnings. A GNOME 50/51 dash
redisplay exception also occurred while test clients were closing; its stack
was entirely in Shell's dash/deferred-work code. No TIP-A-origin exception or
disposed-actor access was observed in the accepted runs.

## Upstream maintenance regression checks

The creation-order and middle-click update was additionally exercised on GNOME
46 and 51. The real-input suite checks the default middle-click setting, stable
ordering through focus/settings changes and reconstruction after re-enable,
and middle-click closing of one represented window while another remains open.
The existing preview/menu/filter/disable checks run alongside these regressions.

## Visual polish regression checks

GNOME 46 and 51 additionally exercise long preview titles, compact card bounds,
3:2 close-button allocations, wider icon-only task targets and removal of the
outer container's panel-button styling. Actual Adwaita light (with 125% text)
and dark stylesheets were loaded and screenshots inspected; task hover tint is
checked against the computed theme color, including native panel selectors.
Preview titles are checked against the resolved task font weight and both
normal/bold overrides. Live thumbnail rounded clipping is checked on both shader
backends (Shell on 46, Clutter on 51), with additional full runs on GNOME 48
and GNOME 50 (two monitors). Preview activation, close controls, keyboard navigation
and lifecycle checks continue to run alongside these checks.

Preview-height controls are checked for visibility in Preview versus Raise/None,
settings binding and the 160-pixel default. Live tests exercise both range limits
(80/320), grouped layouts and monitor bounds after resizing. The close target
is checked for a usable allocation and approximately 3:2 proportions; its dimensions
now follow the theme font (2.1em × 1.5em before borders).

The thumbnail inset is verified at 8 logical pixels on the sides and bottom,
with a reduced 2-pixel top inset and a 12-pixel
rounded mask and aspect-preserving allocation. A generic popup-button theme
stress rule checks that the close target retains its outline and background.

## Overview ordering

The ordering reader samples computed overview rows without opening the overview,
then keeps that snapshot stable outside it. Missing/replaced private layout APIs
fall back to creation order. Pure regressions cover missing views, sticky-window
deduplication, workspace/monitor grouping and newly appended windows.
Native checks compare task order against actual overview slots, then change focus
to verify that the snapshot remains stable. V-Shell tests cycle its stable, MRU
and position sort modes using V-Shell 51.3 (`6f22b98`) on GNOME 46 and 51.
Stock GNOME 51 is also checked. Grouped application slots remain fixed when
focus changes the representative window.

## Reproduce native tests

Use a disposable session or container with the matching Shell/GJS/St/Clutter,
GTK4, libadwaita, `glib-compile-schemas`, D-Bus and Xvfb installed. The harness
creates separate data/config/cache/runtime directories and a private D-Bus bus;
it does not use an existing desktop session's settings.

```sh
python3 tests/native/run.py --version 46 --output /tmp/tip-a-46
python3 tests/native/run.py --version 46 --xorg --output /tmp/tip-a-46-xorg
python3 tests/native/run.py --version 50 --multi-monitor --output /tmp/tip-a-50
python3 tests/native/run.py --version 46 --vshell /path/to/vertical-workspaces --output /tmp/tip-a-vshell
```

Each output directory must be new. The version argument selects compositor flags;
it does not install or simulate that GNOME version. Versions 50+ use headless
virtual monitors. Software rendering, disabled Shell animations and disabled hot
corners make virtual input deterministic. Closing animations were additionally
exercised in GNOME 46 runs with animations enabled.

The result JSON records the actual Shell version and each accepted check; logs
and screenshots remain outside the checkout. Review failures before accepting a
candidate, and apply `do-not-merge` to pause promotion if desktop issues arise.

For preferences, compile schemas first and run the test with an in-memory settings
backend in a private display/session:

```sh
glib-compile-schemas --strict schemas
GSETTINGS_BACKEND=memory GTK_A11Y=none dbus-run-session -- \
  xvfb-run -a gjs -m tests/native/prefs.js "$PWD"
```

The preferences runner requires the installed GNOME Extensions preferences
resource and Shell typelibs/library search paths appropriate to the distribution.


## Fill-space layout and compact preview spacing

The optional container fill uses a removable allocation constraint on its panel
section. Centered widgets retain GNOME's work-area-adjusted position; the opposite
section retains its requested space. No panel style, clock placement or allocation
method is replaced. Task buttons do not expand with the container.

Native tests cover an empty filled container, the centered clock boundary,
empty-center layout, presentation stability, all three placements, toggling off,
and removal of an active constraint on disable. Preview checks retain rounded
thumbnails and side/bottom insets while using a tighter top inset and a smaller,
font-relative close target. Screenshots are inspected outside the repository.

The fill/compact-preview candidate passed native GNOME 46.0 (77 checks) and
GNOME 51.0 (75 checks). Empty-container and active-constraint cleanup checks
were additionally included in the final GNOME 46 run. This update did not repeat
the historical 47–50, V-Shell or multi-monitor runs described above.


## Adaptive empty-container behavior

Filling now defaults to on; GSettings still honors explicit saved choices.
The native probe checks that empty containers remain visible/mapped and allocated
with zero opacity, no reactive/hover surface, and no scroll-input inspection.
Displayed tasks restore interaction; minimized windows remain in the normal task
eligibility policy. Empty actors use the redundant accessibility role.
Right placement now has explicit centered-clock boundary, width-stability and
empty-workspace/return checks, alongside the existing left-side checks.

This update passed GNOME 46.0 (85 checks) and GNOME 51.0 (85 checks).

## Task overflow and per-icon Adaptive titles

The task viewport, title policy and measurement implementation are described in
[TASK-LAYOUT.md](TASK-LAYOUT.md). README feature descriptions remain human-owned;
[MAINTAINER-HANDOFF.md](MAINTAINER-HANDOFF.md) lists their outdated claims.

Pure regressions cover shared-icon eligibility (including cross-application and
fallback collisions), candidate width distribution, application-wide suppression,
the restoration margin, complete-short-title restoration, and minimal/clamped
focus reveal including oversized buttons. Filtering/grouping and overview-order
tests continue to run separately. These tests do not establish native allocation
behavior.

Native runs use real GTK clients from three applications, including two different
applications with the same displayed icon. The crowding suite grows from three
to thirteen windows. A real neighboring panel actor adds allocation pressure while
testing left/center/right placement, with filling both enabled and disabled. The
suite checks usable icon targets, clipping, native fades, complete short titles,
application-independent suppression, full accessible names, stable repeated
refreshes, proportional fonts, combining marks/emoji graphemes, ellipsis exclusion,
and icon-theme notification handling. Readability is checked against actual
allocated Clutter text areas, not only against a measurement fixture. This caught
both omitted child margins and fractional-font rounding in pre-allocation queries.

Real virtual pointer/keyboard input covers vertical wheel switching, horizontal
wheel and continuous scrolling, Shift+wheel, Alt+Tab, ordinary and rapid focus
changes, overview activation, and preview-scroll isolation. Refresh/reorder
preserves manual scrolling; window closure clamps the adjustment. Grouped focus,
focused/workspace filtering, no-overflow propagation, disable/re-enable, and
cleanup of added references/callbacks are checked. The existing interaction suite
continues exercising task clicks, hover/preview transfers, context menus,
keyboard actions, monitor filtering, closing/minimized windows and teardown.

Accepted native coverage for this update:

| Shell | Disposable environment | Coverage |
| --- | --- | --- |
| 46.0 | Nested Wayland, 1024×768, UI scale 1 | 85 interaction checks; 61 crowding checks |
| 46.0 | Nested Wayland, 1920×1200, UI scale 2 | 61 crowding checks |
| 50.1 | Headless Wayland, UI scale 1 | 61 crowding checks |
| 51.0 | Headless Wayland, two 1024×768 monitors, UI scale 1 | 87 interaction checks; 61 crowding checks |

The GNOME 46 GTK/libadwaita preferences runner additionally passes 17 checks,
including the Adaptive label, preserved key/defaults, threshold binding and
contextual visibility. The threshold hides in manual mode with window titles off.

Reproduce the new suite alongside the existing one:

```sh
python3 tests/native/run.py --version 46 --suite window-menu --output /tmp/tip-window-menu-46
python3 tests/native/run.py --version 46 --suite crowding --output /tmp/tip-crowding
python3 tests/native/run.py --version 46 --suite crowding --scale 2 --output /tmp/tip-crowding-2x
python3 tests/native/run.py --version 51 --suite crowding --multi-monitor --output /tmp/tip-crowding-51
```

These are real Shell/St/Pango allocations using llvmpipe software rendering,
disabled Shell animations, and isolated settings. The scale fixture sets Shell's
ThemeContext scale and Clutter font DPI; it does not establish mixed-DPI hardware
or client-application HiDPI behavior. State-based waits allow compositor/input
completion rather than assuming a fixed rendering latency. Screenshots and logs
remain outside the repository. Final screenshot review includes native text
allocation/readability and ordinary/grouped geometry.

This update does not repeat native GNOME 47–49, Xorg, V-Shell, third-party theme,
or external accessibility-tool testing. The historical results above remain
historical coverage. Icon-theme notification and resolution are exercised;
pixel-identical artwork in different files is intentionally not compared.
Long daily sessions, unusual panel organizers, hardware touchpads and live
mixed-DPI monitor changes remain desktop validation work. Promotion retains the
existing current-head CI gates, seven-day quiet period and `do-not-merge` pause;
this update is published only to `testing`.


## Preferences page icons

The Container and Tasks pages prefer `focus-top-bar-symbolic` and
`view-dual-symbolic` from GTK's active icon theme. `preferenceIcons.js` registers
one extension-local icon search directory per path, using private fallback names
in `icons/hicolor`. The two original 16-unit SVGs use `currentColor`, so GTK's
symbolic pipeline supplies foreground colors. The ZIP includes the theme index
and both scalable assets; no resource compiler or new runtime dependency is needed.
Each realized preferences window listens for icon-theme changes and disconnects
on unrealize. Reopening resynchronizes the choice without duplicate registration.

Native GTK4/libadwaita tests in the GNOME 46 container use an extracted ZIP,
Adwaita, controlled native icon themes forcing each lookup path, light/dark
schemes and GDK_SCALE 1/2. They check live changes, symbolic lookup, reopening,
listener cleanup, actual GTK scale factors and rendered PNGs. PNG foreground
colors were verified as dark in light mode and white in dark mode. Existing
preferences regressions also pass. No missing-icon warnings occurred; expected
container D-Bus/EGL fixture messages remain. Papirus is not installed, so a
Papirus-specific native pass is not claimed. This presentation change does not
require a new full Shell/window-management regression run.

To reproduce after extracting the package and creating an output directory:

```sh
GSETTINGS_BACKEND=memory GTK_A11Y=none GDK_SCALE=1 dbus-run-session -- \
  xvfb-run -a gjs -m tests/native/preferenceIcons.js /path/to/extracted /tmp/tip-icons
GSETTINGS_BACKEND=memory GTK_A11Y=none GDK_SCALE=2 dbus-run-session -- \
  xvfb-run -a gjs -m tests/native/preferenceIcons.js /path/to/extracted /tmp/tip-icons
```

README feature descriptions, settings, release numbering and promotion controls
are unchanged. The original fallback assets are MIT-licensed as recorded in
LICENSING.md.

## Displayed task integration

Shell consumers can call `watchDisplayedWindows(callback)` on the enabled
extension instance. Each snapshot lists the exact primary activation targets
after filtering and grouping. Focused-only buttons open an application menu
and therefore report no direct window target. Panel mapping and clipping do not
change membership. The first delivery is synchronous. Call the returned
unsubscribe function on teardown and discard snapshots on extension state
changes. An empty list is a valid snapshot. Consumers that need to know whether
workspace filtering is enabled can observe the existing `show-active-workspace`
setting separately, since changing it can leave the activation targets the
same. The native probe checks initial delivery, copy isolation and grouping.

`watchRestorableWindows(callback)` uses the same synchronous subscription
contract. With workspace filtering enabled it also projects the primary
targets of other workspaces from live membership, stacking and the same
monitor, focus and grouping rules. A pinned window can affect every group
but needs a current button to qualify. The callback receives `null` on bar
destruction. Discard that subscription and discover the current provider
again after Shell finishes changing extension order.

The interaction suite passed on nested Wayland with GNOME Shell 46.0 and
two virtual Wayland monitors with 50.1. It checks concurrent snapshots,
menu-only mode and bar teardown. The 50.1 run also logged a Shell dash
icon sizing exception. Integration tests with Desktop Cube Adaptive
exercised workspace changes, subscription replacement and a simulated
resume notification. Physical suspend and long idle periods remain untested.

The GTK preferences probe checks that **Filter tasks to only active workspaces**
and **Filter tasks to only panel monitor** retain the defaults and two-way
bindings of `show-active-workspace` and `show-panel-monitor-only`.
It passed all 25 checks on the GNOME Shell 46.0 and 50.1 test images.

## Task window menu

Secondary click and Down use GNOME's window-menu manager for the task's
represented window. The anchor is the task button's transformed rectangle.
The Tasks → Interaction preference **Open application menu on right-click**
restores the application menu for both inputs. Compile the schemas after
updating a Git-managed installation.

```sh
python3 tests/native/run.py --version 46 --suite interactions --output /tmp/tip-interactions
python3 tests/native/run.py --version 50 --suite window-menu --multi-monitor --output /tmp/tip-window-menu
```

The menu probe uses real pointer and keyboard events to check the exact
`Meta.Window`, menu type and anchor, including minimized and grouped tasks.
It checks Overview, the preference, primary and middle clicks, and menu
cleanup on disable. The D2D-A launcher integration probe also runs TIP-A
with Desktop Cube Adaptive, Window Wheel Bridge and Fly-Pie and checks the
replacement's window target.

The window-menu suite passed 22 checks on GNOME Shell 46.0 in nested Wayland
and 50.1 in headless Wayland with two virtual monitors. The GTK preferences
probe passed 19 checks on each image, including the new setting's default and
binding. The broader interaction suite's existing layout assertions varied
between disposable sessions.

### Panel menu switching

Task application menus join GNOME's panel menu manager only while **Open
application menu on right-click** is enabled. Changing the preference updates
existing tasks immediately. Turning it off closes any active task application
menu in the panel manager. In focused-only mode, primary click can still open
the application menu with its own popup manager for grab and dismissal handling.

The `window-menu` suite uses virtual pointer input to move between the calendar
and tasks in both directions. It checks both preference states, switching the
preference while a menu is open, focused-only primary click and Escape, and
menu registration across task creation, removal and extension re-enable.

The original calendar-to-task hover bypass was reproduced on GNOME Shell 46.0
in nested Wayland and 50.1 in headless Wayland with two virtual monitors. After
the fix, the `window-menu` suite passed 42 checks on each. One GNOME 50.1 run
failed the existing Overview window-menu assertion before a repeat passed.
The broader `interactions` suite passed 90 checks on 46.0 and 92 on 50.1.

A supplemental probe with Window Wheel Bridge (`6c00704`) and Fly-Pie v32 on
46.0 and v33 on 50.1 checked that right-click and Down open the wheel for the
represented window. It also verified the application-menu preference and the
fallback to the native window menu when Fly-Pie is disabled.

### Task motion

Run the motion probe inside a disposable GNOME test image with a private bus.
For the integrated case, add `--vshell`, `--dock` and repeat `--peer` for
additional built extension directories, each containing its own metadata and
resources. The runner copies them into the disposable profile and compiles
their schemas. Use only trusted extensions.

```sh
python3 tests/native/run.py --suite motion --version 46 --scale 1 --output /tmp/tip-motion-46
python3 tests/native/run.py --suite motion --version 50 --scale 2 --output /tmp/tip-motion-50
```

The probe starts with animations disabled. In the test session only,
`global.force_animations` removes Shell's software-rendering inhibition. The
probe then switches the desktop animation setting and changes St's slowdown
factor. A factor of five must produce an 875 ms timeline. The probe captures
grouped, expanding, expanded and contracting frames. It reverses an injected
ordering snapshot, switches workspaces with a sticky task, alternates width
limits 24 times and compares settled allocations with the policy targets.
The separate interactions suite exercises actual Overview snapshots.

The motion probe also checks activation snapshots, outgoing input state,
window menus, bulk closure and disable during the final exit. With D2D-A it
checks both the peer's displayed set during workspace changes and the running
launcher for a minimized and restored single-window application. The result
includes stage after-paint intervals in milliseconds during width changes.
These are whole-session observations, including software rendering, client
activity and scheduling gaps. They cannot isolate extension CPU time.

#### Wayland observations

The nested Shell 46.0 and headless Shell 50.1 sessions used llvmpipe. Scale 1
and 2 refer to the St theme scale and matching Clutter font DPI. The tests used
GTK clients and virtual input. The full integration profile loaded V-Shell
(`30dcf52`), Dash to Dock Adaptive (`2b9fb37`), Desktop Cube Adaptive
(`a615180`), Window Wheel Core (`6c00704`) and Fly-Pie (v32 on 46, revision
`28ea7f4` on 50), with default menu handling.

The 61-check crowding suite passed at 1× on 46.0 and 2× on 50.1, including
real Pango readability, panel placements, fill, overflow, focus reveal,
wheel input, retention of manual scrolling on reorder and grouped previews.
The first 46 run caught an unwanted reveal on a pure reorder. Membership
changes and order notifications now use separate conditions. The 90-check
interactions suite passed on 46.0. The two-monitor 50.1 interactions run passed
92 checks after waiting for the queued Overview layout. The 42-check window-menu suite passed
on 50.1. A two-monitor 50.1 motion run checked departure to the other monitor
and reuse of the original button when the filter changed.

These sessions had no hardware acceleration, physical monitor hotplug or
long-duration memory profiling. The retention checks count live buttons and
check destruction and callback state. They do not establish heap stability.
Logs included missing system services and trash support, Mutter client
configuration warnings on 46, an invalid zero slowdown factor during integrated
46 startup and a recurring `firstIcon.icon` exception in Shell 50's own
`dash.js`. No task extension exception or disposed task access appeared in
the accepted runs. Several concurrent runs exceeded fixed fixture delays. The
probe now waits for specific state changes with bounds. A virtual pointer
initially landed on Activities and opened Overview on integrated 50.1. The
motion fixture resets hot corners after peer initialization and moves through
the interior of the monitor before targeting the panel.

Motion runs passed in all eight configurations below. The table gives median
and 95th-percentile stage paint intervals in milliseconds. Coverage grew
during the runs, including checks for changing animation policy mid-transition,
monitor filtering and middle-click during a hover preview. The latter ran on
46.0 standalone at 1×, integrated at 2× and on both integrated 50.1 runs.

| Shell | St scale | Standalone median / p95 | Integrated median / p95 |
| --- | --- | --- | --- |
| 46.0 | 1× | 160.9 / 803.6 | 100.5 / 232.3 |
| 46.0 | 2× | 53.1 / 156.1 | 79.7 / 173.3 |
| 50.1 | 1× | 45.1 / 224.5 | 20.3 / 37.1 |
| 50.1 | 2× | 70.4 / 177.7 | 34.8 / 69.4 |

Several sessions shared two CPUs. The integrated 50.1 measurements ran
sequentially. The long stalls in the concurrent sessions limit visual
assessment at normal speed. No matched pre-change performance baseline was
collected, so these numbers cannot establish a regression or a speedup.

### Desktop and Overview activation

Run `python3 tests/native/run.py --suite activation --version 46 --output /tmp/tip-activation`
in a disposable nested Wayland session. For headless Shell 50, use `--version 50`.
Use `--scale 2` for doubled St scale and font DPI. Add `--vshell`, `--dock` and
`--peer` with built V-Shell, Dash to Dock Adaptive and Desktop Cube Adaptive
directories to check the peer launcher and workspace preview.

A regression probe on the preceding implementation (bbf4f17, Shell 46.0)
temporarily raised B over A by hovering, restored minimized C via a keyboard
action, then moved the pointer away from B. C initially had focus and was
uppermost. Hover cleanup then lost that combined condition. The probe checks
both focus and Mutter stacking order among overlapping clients.

Individual task activation uses Mutter's workspace-aware activation followed
by a native raise. Shell's Main.activateWindow also hides Overview. Calling
the underlying operations directly preserves the Overview grab. While Shell
owns keyboard input, the active workspace's first non-minimized normal MRU
window supplies logical selection if no eligible client has focus. This does
not send keystrokes through the grab. Focused-only application menu buttons
remain outside individual task activation.

On llvmpipe Wayland the activation suite passed on nested 46.0
(1×, 65 checks) and headless 50.1 (2×, 66 checks including an extra hover readiness check) with V-Shell f7845e6, DC-A 95a2233 and D2D-A
2b9fb37. Both the dock launcher and cube workspace preview returned after
restoration. Both Shell versions reported null client focus on at least one
Overview sample, then returned focus to the selected client on exit. The
fullscreen checks invoked the button action directly because the panel may
be hidden. Standalone 46.0 also passed at 2×. The separate desktop interaction
runs passed 93 checks on 46.0 and 95 on dual-monitor 50.1 at 1×, including
grouping, filters, menu-only mode, hover actions, keyboard and middle click.
A 50.1 shutdown exposed a peer reconnect after panel disposal. TIP-A now
disables on Shell shutdown to release subscriptions and menus before the
panel goes away. The fixture still emits missing-service warnings and the
stock 50.1 dash icon exception described above.

### Directional workspace motion

Use the `motion` and `crowding` commands above. The additional `navigation`
suite uses the same runner. For example, in a disposable image with Shell 50:

```sh
python3 tests/native/run.py --version 50 --suite navigation --output /tmp/tip-navigation
```

For the integrated run, add `--vshell` and `--dock` plus one `--peer` for
Desktop Cube Adaptive and another for Adaptive Workspace Order. The runner
disables extension version validation in the disposable profile. Adaptive
Workspace Order f9a2131 declares Shell 46, so the 50.1 run is exploratory.

The motion probe captures the initial, forward and reversed allocations and
checks the intermediate boundary, input flags, window snapshots, pinned actor
identity and final widths. It covers nonadjacent navigation, a mid-push
reversal, switching with filtering disabled, activation through the task bar,
minimize and restore during travel, empty workspaces and disabled animations.
It passed on llvmpipe Wayland 46.0 and 50.1 standalone at 1× and with V-Shell
f7845e6, DC-A 95a2233 and D2D-A 2b9fb37 at 2×.

The integrated navigation probe passed 33 checks on each Shell version at
1×. It verified that reindexing the active workspace, including automatic
reordering by Adaptive Workspace Order, did not start a push. It paused
automatic ordering before checking fixed neighbours, adding and removing a
workspace, a virtual Ctrl+Alt+arrow shortcut and a virtual wheel event over
the dock. It emitted DC-A's pressure barrier signal in Overview drag mode.
That exercises the real handler but leaves physical pressure and gesture
recognition untested. Physical mixed-DPI monitors, hardware frame pacing and
sustained desktop use remain outside these software-rendered tests.

The standalone 46.0 navigation run also enabled dynamic workspaces and
observed Shell remove and append workspaces as the last client moved.
Crowding passed 65 checks on each of 46.0 (1×) and 50.1 (2×). The suite
started with 13 windows, requested closure and launched a GTK client during
a push, verified cleanup and checked overflow after interrupting the return.
The launch request occurred during travel. Client mapping time varies.

A preliminary 50.1 run with all four peers during rapid reversal logged
`record is undefined` in Shell's workspaceAnimation.js. That run also sampled
the reversal boundary before an asynchronous screenshot completed. The
probe now samples at the start of the reverse motion. Two four-peer repeats
completed without that exception. The Shell warning remains a reason to test sustained rapid reversal
on a physical desktop with the full stack.

After re-enabling the extension, Shell can dispose the panel from C before
the shutdown callback runs. This exposed a second path for DC-A to attempt
a subscription to a disposed bar. TIP-A now drops the bar reference on
actor destruction before subscribers receive their teardown notifications.
The final 50.1 four-peer motion run at 2× passed 73 checks without disposal
errors. The stock dash icon exception still appeared. The 58 after-paint
intervals sampled during rapid changes had a median of 30.7 ms and a 95th
percentile of 82.9 ms. Software rendering and the small sample preclude
drawing conclusions about hardware performance or regressions.
