import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Adw from 'gi://Adw?version=1';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';
Gio.resources_register(Gio.Resource.load('/usr/share/gnome-shell/org.gnome.Shell.Extensions.src.gresource'));
const {ExtensionPreferences}=await import('resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js');
const root=ARGV[0], dir=Gio.File.new_for_path(root);
const metadata=JSON.parse(new TextDecoder().decode(dir.get_child('metadata.json').load_contents(null)[1]));
Object.assign(metadata,{dir,path:root});
const {default:Preferences}=await import(dir.get_child('prefs.js').get_uri());
const schemaSource=Gio.SettingsSchemaSource.new_from_directory(`${root}/schemas`,Gio.SettingsSchemaSource.get_default(),false);
const old=new Gio.Settings({settings_schema:schemaSource.lookup('org.gnome.shell.extensions.tasks-in-panel',false)});
old.set_boolean('show-window-title',false);old.set_boolean('center-tasks',true);old.set_boolean('hover-raise-window',false);
const app=new Adw.Application({application_id:'local.eidrien.TipPreferencesTest'});
const check=(ok,label)=>{if(!ok)throw Error(label);print(`PASS ${label}`);};
const walk=w=>{const result=[w];for(let c=w.get_first_child();c;c=c.get_next_sibling())result.push(...walk(c));return result;};
app.connect('activate',()=>{try{
 const p=new Preferences(metadata);ExtensionPreferences.lookupByURL=()=>p;
 const window=new Adw.PreferencesWindow({application:app});p.fillPreferencesWindow(window);window.present();
 const s=p.getSettings(),controls=walk(window);const row=title=>controls.find(w=>w.get_title?.()===title);
 check(s.get_boolean('dynamic-task-display')&&s.get_boolean('show-panel-monitor-only'),'adaptive defaults');
 for (const [key, title] of [
  ['show-active-workspace', 'Filter tasks to only active workspaces'],
  ['show-panel-monitor-only', 'Filter tasks to only panel monitor'],
 ]) {
  const filter=row(title);
  check(filter?.active && s.get_boolean(key), `${title} uses the existing default`);
  filter.active=false;check(!s.get_boolean(key), `${title} updates the existing setting`);
  s.set_boolean(key,true);check(filter.active, `${title} reflects the existing setting`);
 }
 const appMenu=row('Open application menu on right-click');
 check(appMenu&&!appMenu.active&&!s.get_boolean('application-menu-on-right-click'),'window menu defaults in Tasks interaction');
 appMenu.active=true;check(s.get_boolean('application-menu-on-right-click'),'application menu preference is bound');
 check(!s.get_boolean('show-window-title')&&s.get_string('container-position')==='center'&&s.get_string('hover-action')==='none','explicit task preferences migrated');
 check(s.get_int('preview-height')===160&&!row('Preview height').visible,'preview height default and hidden for None');
 check(row('Adaptive task display')&&!row('Dynamic task display'),'adaptive terminology');
 check(s.get_int('minimum-title-characters')===3&&row('Minimum visible title characters').visible,'readability default and visibility');
 row('Minimum visible title characters').value=7;check(s.get_int('minimum-title-characters')===7,'readability threshold control binding');
 check(!row('Show window icon').visible&&!row('Hover delay').visible,'contextual rows hidden');
 s.set_boolean('dynamic-task-display',false);check(row('Show window icon').visible,'fixed controls revealed');
 check(!row('Minimum visible title characters').visible,'threshold hidden when manual titles are off');
 s.set_boolean('show-window-title',true);check(row('Minimum visible title characters').visible,'threshold revealed for manual titles');
 s.set_string('hover-action','preview');check(row('Hover delay').visible,'shared preview delay revealed');
 check(row('Preview height').visible,'preview height revealed for Preview');
 s.set_string('hover-action','raise');check(!row('Preview height').visible&&row('Hover delay').visible,'preview height hidden for Raise');
 s.set_string('hover-action','preview');row('Preview height').value=240;check(s.get_int('preview-height')===240,'preview height control updates settings');
 s.set_boolean('container-custom-background',true);check(row('Background color').visible,'custom background revealed');
 check(!row('Global')&&!row('Indicators')&&!row('Undecorated button'),'unrelated sections removed');
 const before=s.get_string('hover-action');p.fillPreferencesWindow(new Adw.PreferencesWindow());check(s.get_string('hover-action')===before,'migration does not overwrite new choices');
 GLib.timeout_add(0,500,()=>{window.close();app.quit();return false;});
}catch(e){logError(e);System.exit(1);}});
app.run([]);
