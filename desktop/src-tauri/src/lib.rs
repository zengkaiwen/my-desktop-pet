use std::fs;
use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};

use tauri::{
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Listener, Manager, WebviewUrl, WebviewWindowBuilder, Wry,
};

/// The three fixed pet sizes (logical px, square window) offered in the menus.
const SIZES: [(u32, &str); 3] = [
    (160, "小 (160 px)"),
    (220, "中 (220 px)"),
    (300, "大 (300 px)"),
];

/// Default size, must be one of `SIZES`.
const DEFAULT_SIZE: u32 = 220;

/// Action clips offered under the "切换动作" submenu.
/// All three are seamless loops: picking one makes the pet stay on it.
const ACTIONS: [(&str, &str); 3] = [
    ("idle_day_nest", "窝里玩球"),
    ("roll", "露肚皮"),
    ("meal", "吃东西"),
];

/// Rust -> front-end: a menu command was triggered.
const EVENT_COMMAND: &str = "animapet://command";
/// Front-end -> Rust: the pet size changed (keeps the check marks in sync).
const EVENT_SIZE: &str = "animapet://size";
/// Settings changed (from either window); both windows refresh their own view.
const EVENT_SETTINGS: &str = "animapet://settings-changed";

/// Label of the separate settings window.
const SETTINGS_WINDOW: &str = "settings";

/// The menu plus the check items whose state the event handler has to maintain.
struct PetMenu {
    menu: Menu<Wry>,
    size_items: Vec<CheckMenuItem<Wry>>,
    passthrough_item: CheckMenuItem<Wry>,
}

/// Build the menu-bar (tray) menu together with its stateful check items.
fn build_menu(app: &AppHandle) -> tauri::Result<PetMenu> {
    let size_items = SIZES
        .iter()
        .map(|(px, label)| {
            CheckMenuItem::with_id(
                app,
                format!("size:{px}"),
                *label,
                true,
                *px == DEFAULT_SIZE,
                None::<&str>,
            )
        })
        .collect::<tauri::Result<Vec<_>>>()?;

    let size_refs = size_items
        .iter()
        .map(|item| item as &dyn IsMenuItem<Wry>)
        .collect::<Vec<_>>();
    let size_menu = Submenu::with_id_and_items(app, "size", "大小", true, &size_refs)?;

    let action_items = ACTIONS
        .iter()
        .map(|(key, label)| {
            MenuItem::with_id(app, format!("action:{key}"), *label, true, None::<&str>)
        })
        .collect::<tauri::Result<Vec<_>>>()?;

    let action_refs = action_items
        .iter()
        .map(|item| item as &dyn IsMenuItem<Wry>)
        .collect::<Vec<_>>();
    let action_menu = Submenu::with_id_and_items(app, "action", "切换动作", true, &action_refs)?;

    let passthrough = CheckMenuItem::with_id(
        app,
        "passthrough",
        "鼠标穿透（点击不挡住别的窗口）",
        true,
        false,
        None::<&str>,
    )?;
    let settings = MenuItem::with_id(app, "settings", "提醒设置…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 Animapet", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;

    let items: Vec<&dyn IsMenuItem<Wry>> = vec![
        &size_menu,
        &action_menu,
        &sep1,
        &settings,
        &passthrough,
        &sep2,
        &quit,
    ];
    let menu = Menu::with_items(app, &items)?;

    Ok(PetMenu {
        menu,
        size_items,
        passthrough_item: passthrough,
    })
}

/// Create the menu-bar icon and wire up all menu commands.
fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let PetMenu {
        menu,
        size_items,
        passthrough_item,
    } = build_menu(app)?;

    // Keep the size check marks in sync with the front-end (e.g. after a
    // restart, or when the in-window context menu changes the size).
    let reflect_items = size_items.clone();
    app.listen(EVENT_SIZE, move |event| {
        let Ok(px) = serde_json::from_str::<u32>(event.payload()) else {
            return;
        };
        let want = format!("size:{px}");
        for item in &reflect_items {
            let _ = item.set_checked(item.id().as_ref() == want.as_str());
        }
    });

    let passthrough_flag = Arc::new(AtomicBool::new(false));

    let mut builder = TrayIconBuilder::with_id("animapet")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .tooltip("Animapet")
        .on_menu_event(move |app, event| {
            let id = event.id().as_ref();

            if let Some(px) = id.strip_prefix("size:") {
                for item in &size_items {
                    let _ = item.set_checked(item.id().as_ref() == id);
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

            match id {
                "settings" => open_settings_window(app),
                "passthrough" => {
                    let on = !passthrough_flag.fetch_xor(true, Ordering::SeqCst);
                    let _ = passthrough_item.set_checked(on);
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
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;

    Ok(())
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_settings, set_settings])
        .setup(|app| {
            // macOS: run as an accessory app so the pet has no Dock icon / menu bar.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let handle = app.handle().clone();
            setup_tray(&handle)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
