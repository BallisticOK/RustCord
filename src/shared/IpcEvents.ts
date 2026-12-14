/*
 * RustCord, a modification for Discord's desktop app
 * Copyright (c) 2023 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

export const enum IpcEvents {
    INIT_FILE_WATCHERS = "RustCordInitFileWatchers",

    OPEN_QUICKCSS = "RustCordOpenQuickCss",
    GET_QUICK_CSS = "RustCordGetQuickCss",
    SET_QUICK_CSS = "RustCordSetQuickCss",
    QUICK_CSS_UPDATE = "RustCordQuickCssUpdate",

    GET_SETTINGS = "RustCordGetSettings",
    SET_SETTINGS = "RustCordSetSettings",

    GET_THEMES_LIST = "RustCordGetThemesList",
    GET_THEME_DATA = "RustCordGetThemeData",
    SAVE_THEME = "RustCordSaveTheme",
    GET_THEME_SYSTEM_VALUES = "RustCordGetThemeSystemValues",
    THEME_UPDATE = "RustCordThemeUpdate",

    OPEN_EXTERNAL = "RustCordOpenExternal",
    OPEN_THEMES_FOLDER = "RustCordOpenThemesFolder",
    OPEN_SETTINGS_FOLDER = "RustCordOpenSettingsFolder",

    UPDATER_LIST_UPDATES = "RustCordGetUpdates",
    UPDATER_GET_REPO = "RustCordGetRepo",
    UPDATER_FETCH_UPDATE = "RustCordUpdate",
    UPDATER_APPLY_UPDATE = "RustCordBuild",

    OPEN_MONACO_EDITOR = "RustCordOpenMonacoEditor",
    GET_MONACO_THEME = "RustCordGetMonacoTheme",

    GET_PLUGIN_IPC_METHOD_MAP = "RustCordGetPluginIpcMethodMap",

    CSP_IS_DOMAIN_ALLOWED = "RustCordCspIsDomainAllowed",
    CSP_REMOVE_OVERRIDE = "RustCordCspRemoveOverride",
    CSP_REQUEST_ADD_OVERRIDE = "RustCordCspRequestAddOverride",

    GET_RENDERER_CSS = "RustCordGetRendererCss",
    RENDERER_CSS_UPDATE = "RustCordRendererCssUpdate",
    PRELOAD_GET_RENDERER_JS = "RustCordPreloadGetRendererJs",

    SUPPORTS_WINDOWS_MATERIAL = "RustCordSupportsWindowsMaterial",

    CUSTOM_PLUGINS_LIST = "RustCordCustomPluginsList",
    CUSTOM_PLUGINS_OPEN_FOLDER = "RustCordCustomPluginsOpenFolder",
    CUSTOM_PLUGINS_CHANGED = "RustCordCustomPluginsChanged",
    CUSTOM_PLUGINS_FETCH = "RustCordCustomPluginsFetch",

    STORE_INSTALLED = "RustCordStoreInstalled",
    STORE_INSTALL = "RustCordStoreInstall",
    STORE_UNINSTALL = "RustCordStoreUninstall",
}
