mod packs;

use std::fs;
use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, AtomicU32, Ordering},
    Mutex,
};

use tauri::{
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Listener, Manager, WebviewUrl, WebviewWindowBuilder, Wry,
};
use tauri_plugin_dialog::{DialogExt, FilePath, MessageDialogKind};

/// The three fixed pet sizes (logical px, square window) offered in the menus.
const SIZES: [(u32, &str); 3] = [
    (160, "小 (160 px)"),
    (220, "中 (220 px)"),
    (300, "大 (300 px)"),
];

/// Default size, must be one of `SIZES`.
const DEFAULT_SIZE: u32 = 220;

/// Rust -> front-end: a menu command was triggered.
const EVENT_COMMAND: &str = "animapet://command";
/// Front-end -> Rust: the pet size changed (keeps the check marks in sync).
const EVENT_SIZE: &str = "animapet://size";
/// Settings changed (from either window); both windows refresh their own view.
const EVENT_SETTINGS: &str = "animapet://settings-changed";
/// The set of installed action packs changed; the front-end re-pulls the registry.
const EVENT_REGISTRY: &str = "animapet://registry-changed";

/// Label of the separate settings window.
const SETTINGS_WINDOW: &str = "settings";
/// Id of the tray icon (needed to swap its menu after a pack import/remove).
const TRAY_ID: &str = "animapet";

/// The stateful menu items whose check marks the event handler has to maintain.
/// Replaced wholesale whenever the menu is rebuilt.
struct MenuState {
    size_items: Vec<CheckMenuItem<Wry>>,
    passthrough_item: CheckMenuItem<Wry>,
}

/// Cross-cutting state shared with the (long-lived) menu handler.
struct PetState {
    /// Current pet size in logical px, mirrored from the front-end.
    size: AtomicU32,
    /// Whether click-through is on.
    passthrough: AtomicBool,
    /// Handles of the live menu's stateful items.
    menu: Mutex<Option<MenuState>>,
}

impl PetState {
    fn new() -> Self {
        Self {
            size: AtomicU32::new(DEFAULT_SIZE),
            passthrough: AtomicBool::new(false),
            menu: Mutex::new(None),
        }
    }
}

/// Build the tray menu (and its stateful items) from the current registry.
fn build_menu(app: &AppHandle) -> tauri::Result<(Menu<Wry>, MenuState)> {
    let state = app.state::<PetState>();
    let size = state.size.load(Ordering::SeqCst);
    let passthrough = state.passthrough.load(Ordering::SeqCst);

    let size_items = SIZES
        .iter()
        .map(|(px, label)| {
            CheckMenuItem::with_id(
                app,
                format!("size:{px}"),
                *label,
                true,
                *px == size,
                None::<&str>,
            )
        })
        .collect::<tauri::Result<Vec<_>>>()?;

    let size_refs = size_items
        .iter()
        .map(|item| item as &dyn IsMenuItem<Wry>)
        .collect::<Vec<_>>();
    let size_menu = Submenu::with_id_and_items(app, "size", "大小", true, &size_refs)?;

    // "切换动作": one item per registry entry.
    let action_items = packs::registry(app)
        .iter()
        .map(|entry| {
            let label = format!("[{}] {}", entry.pack_name, entry.name);
            MenuItem::with_id(app, format!("action:{}", entry.key), label, true, None::<&str>)
        })
        .collect::<tauri::Result<Vec<_>>>()?;

    let action_refs = action_items
        .iter()
        .map(|item| item as &dyn IsMenuItem<Wry>)
        .collect::<Vec<_>>();
    let action_menu = Submenu::with_id_and_items(app, "action", "切换动作", true, &action_refs)?;

    // "动作包": import, then one "remove" per installed pack.
    let import_item = MenuItem::with_id(app, "pack:import", "导入动作包…", true, None::<&str>)?;
    let pack_sep = PredefinedMenuItem::separator(app)?;
    let remove_items = packs::installed(app)
        .iter()
        .map(|m| {
            MenuItem::with_id(
                app,
                format!("pack:remove:{}", m.id),
                format!("移除「{}」", m.name),
                true,
                None::<&str>,
            )
        })
        .collect::<tauri::Result<Vec<_>>>()?;

    let mut pack_refs: Vec<&dyn IsMenuItem<Wry>> = vec![&import_item];
    if !remove_items.is_empty() {
        pack_refs.push(&pack_sep);
        for item in &remove_items {
            pack_refs.push(item);
        }
    }
    let pack_menu = Submenu::with_id_and_items(app, "pack", "动作包", true, &pack_refs)?;

    let passthrough_item = CheckMenuItem::with_id(
        app,
        "passthrough",
        "鼠标穿透（点击不挡住别的窗口）",
        true,
        passthrough,
        None::<&str>,
    )?;
    let settings = MenuItem::with_id(app, "settings", "提醒设置…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 Animapet", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;

    let items: Vec<&dyn IsMenuItem<Wry>> = vec![
        &size_menu,
        &action_menu,
        &pack_menu,
        &sep1,
        &settings,
        &passthrough_item,
        &sep2,
        &quit,
    ];
    let menu = Menu::with_items(app, &items)?;

    Ok((
        menu,
        MenuState {
            size_items,
            passthrough_item,
        },
    ))
}

/// Rebuild the tray menu from the current registry and swap it in.
fn rebuild_menu(app: &AppHandle) -> Result<(), String> {
    let (menu, state) = build_menu(app).map_err(|e| e.to_string())?;
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    *app.state::<PetState>().menu.lock().unwrap() = Some(state);
    Ok(())
}

/// Create the menu-bar icon and wire up all menu commands.
fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let (menu, state) = build_menu(app)?;
    *app.state::<PetState>().menu.lock().unwrap() = Some(state);

    // Keep the size check marks in sync with the front-end (e.g. after a
    // restart, or when the in-window context menu changes the size).
    let handle = app.clone();
    app.listen(EVENT_SIZE, move |event| {
        let Ok(px) = serde_json::from_str::<u32>(event.payload()) else {
            return;
        };
        let state = handle.state::<PetState>();
        state.size.store(px, Ordering::SeqCst);
        let want = format!("size:{px}");
        if let Some(menu) = state.menu.lock().unwrap().as_ref() {
            for item in &menu.size_items {
                let _ = item.set_checked(item.id().as_ref() == want.as_str());
            }
        }
    });

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .tooltip("Animapet")
        .on_menu_event(|app, event| handle_menu(app, event.id().as_ref()));

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;

    Ok(())
}

/// Dispatch a tray menu command by its item id.
fn handle_menu(app: &AppHandle, id: &str) {
    if let Some(px) = id.strip_prefix("size:") {
        let state = app.state::<PetState>();
        if let Ok(px) = px.parse::<u32>() {
            state.size.store(px, Ordering::SeqCst);
        }
        if let Some(menu) = state.menu.lock().unwrap().as_ref() {
            for item in &menu.size_items {
                let _ = item.set_checked(item.id().as_ref() == id);
            }
        }
        let _ = app.emit(
            EVENT_COMMAND,
            serde_json::json!({ "type": "size", "value": px }),
        );
        return;
    }

    if let Some(key) = id.strip_prefix("action:") {
        let _ = app.emit(
            EVENT_COMMAND,
            serde_json::json!({ "type": "action", "value": key }),
        );
        return;
    }

    if let Some(pack_id) = id.strip_prefix("pack:remove:") {
        match packs::remove(app, pack_id) {
            Ok(()) => {
                let _ = rebuild_menu(app);
                let _ = app.emit(EVENT_REGISTRY, ());
            }
            Err(e) => notify(app, &format!("移除失败：{e}"), MessageDialogKind::Error),
        }
        return;
    }

    match id {
        "pack:import" => prompt_import(app),
        "settings" => open_settings_window(app),
        "passthrough" => {
            let state = app.state::<PetState>();
            let on = !state.passthrough.fetch_xor(true, Ordering::SeqCst);
            if let Some(menu) = state.menu.lock().unwrap().as_ref() {
                let _ = menu.passthrough_item.set_checked(on);
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_ignore_cursor_events(on);
            }
            let _ = app.emit(
                EVENT_COMMAND,
                serde_json::json!({ "type": "passthrough", "value": on }),
            );
        }
        "quit" => app.exit(0),
        _ => {}
    }
}

/// Where the reminder settings JSON lives (shared by both windows).
fn settings_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let _ = fs::create_dir_all(&dir);
    dir.join("settings.json")
}

/// Read the settings JSON (empty object when nothing has been saved yet).
#[tauri::command]
fn get_settings(app: AppHandle) -> String {
    fs::read_to_string(settings_path(&app)).unwrap_or_else(|_| "{}".into())
}

/// Persist the settings JSON and notify both windows so they can refresh.
#[tauri::command]
fn set_settings(app: AppHandle, json: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| e.to_string())?;
    fs::write(settings_path(&app), json).map_err(|e| e.to_string())?;
    let _ = app.emit(EVENT_SETTINGS, ());
    Ok(())
}

/// The full playable registry (every imported pack).
#[tauri::command]
fn get_registry(app: AppHandle) -> Vec<packs::Entry> {
    packs::registry(&app)
}

/// Raw bytes of one clip inside an imported pack, read over IPC.
#[tauri::command]
fn read_action_asset(
    app: AppHandle,
    pack_id: String,
    file: String,
) -> Result<tauri::ipc::Response, String> {
    let bytes = packs::read_asset(&app, &pack_id, &file)?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Remove an installed pack, then refresh the menu and the front-end.
#[tauri::command]
fn remove_pack(app: AppHandle, id: String) -> Result<(), String> {
    packs::remove(&app, &id)?;
    rebuild_menu(&app)?;
    let _ = app.emit(EVENT_REGISTRY, ());
    Ok(())
}

/// Show the settings window, creating it on first use.
fn open_settings_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_WINDOW) {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(
        app,
        SETTINGS_WINDOW,
        WebviewUrl::App("settings.html".into()),
    )
    .title("Animapet 提醒设置")
    .inner_size(360.0, 520.0)
    .resizable(false)
    .center()
    .build();
}

/// Non-blocking message box (safe to call from the main thread).
fn notify(app: &AppHandle, text: &str, kind: MessageDialogKind) {
    app.dialog()
        .message(text)
        .title("Animapet")
        .kind(kind)
        .show(|_| {});
}

fn file_path_to_path(fp: &FilePath) -> Option<PathBuf> {
    match fp {
        FilePath::Path(p) => Some(p.clone()),
        FilePath::Url(u) => u.to_file_path().ok(),
    }
}

/// Ask for a `.zip` action pack and install it. Non-blocking: the dialog runs
/// on the event loop and the install happens in the completion callback.
fn prompt_import(app: &AppHandle) {
    let handle = app.clone();
    app.dialog()
        .file()
        .add_filter("Animapet 动作包", &["zip"])
        .set_title("导入动作包")
        .pick_file(move |picked| {
            let Some(fp) = picked else {
                return; // user cancelled
            };
            let Some(path) = file_path_to_path(&fp) else {
                notify(&handle, "无法读取所选文件", MessageDialogKind::Error);
                return;
            };
            match packs::import(&handle, &path) {
                Ok(m) => {
                    let _ = rebuild_menu(&handle);
                    let _ = handle.emit(EVENT_REGISTRY, ());
                    notify(
                        &handle,
                        &format!("已导入动作包「{}」", m.name),
                        MessageDialogKind::Info,
                    );
                }
                Err(e) => notify(&handle, &format!("导入失败：{e}"), MessageDialogKind::Error),
            }
        });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_settings,
            set_settings,
            get_registry,
            read_action_asset,
            remove_pack
        ])
        .setup(|app| {
            // macOS: run as an accessory app so the pet has no Dock icon / menu bar.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            app.manage(PetState::new());

            let handle = app.handle().clone();
            setup_tray(&handle)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
