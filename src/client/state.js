// 画面要素と通信状態を保持します。
const foldersElement = document.getElementById('folders');
const unassignedElement = document.getElementById('unassigned');
const createForm = document.getElementById('create-folder');
const folderName = document.getElementById('folder-name');
const showCreateFolderButton = document.getElementById('show-create-folder');
const toggleUnassignedButton = document.getElementById('toggle-unassigned');
const status = document.getElementById('status');
const statusContainer = document.getElementById('status-container');
const errorDetailsButton = document.getElementById('error-details');
const sidebarDialog = document.getElementById('sidebar-dialog');
const dialogTitle = document.getElementById('dialog-title');
const dialogMessage = document.getElementById('dialog-message');
const dialogContent = document.getElementById('dialog-content');
const dialogActions = document.getElementById('dialog-actions');
const refreshButton = document.getElementById('refresh');
const contextMenu = document.getElementById('context-menu');
const actionPanel = document.getElementById('action-panel');
const palettePanel = document.getElementById('palette-panel');
const contextMenuTitle = document.getElementById('context-menu-title');
const paletteTitle = document.getElementById('palette-title');
const showColorPaletteButton = document.getElementById('show-color-palette');
const sheetActions = document.getElementById('sheet-actions');
const folderActions = document.getElementById('folder-actions');
const sheetActionsAfterColor = document.getElementById(
  'sheet-actions-after-color',
);
const menuDeleteButton = document.getElementById('menu-delete');
const menuFolderDeleteButton = document.getElementById('menu-folder-delete');
const menuFolderAddSheetButton = document.getElementById(
  'menu-folder-add-sheet',
);
const menuFolderRenameButton = document.getElementById('menu-folder-rename');
const menuDuplicateButton = document.getElementById('menu-duplicate');
const menuCopyToButton = document.getElementById('menu-copy-to');
const menuRenameButton = document.getElementById('menu-rename');
const menuProtectButton = document.getElementById('menu-protect');
const menuHideButton = document.getElementById('menu-hide');
const backToMenuButton = document.getElementById('back-to-menu');
const colorGrid = document.getElementById('color-grid');
const customColor = document.getElementById('custom-color');
const resetColor = document.getElementById('reset-color');
const collapsedFolders = new Set();
const refreshIntervalMs = 15000;
const paletteColors = [
  '#000000',
  '#434343',
  '#666666',
  '#999999',
  '#b7b7b7',
  '#cccccc',
  '#d9d9d9',
  '#ffffff',
  '#ea9999',
  '#f9cb9c',
  '#ffe599',
  '#b6d7a8',
  '#a2c4c9',
  '#a4c2f4',
  '#b4a7d6',
  '#d5a6bd',
  '#e06666',
  '#f6b26b',
  '#ffd966',
  '#93c47d',
  '#76a5af',
  '#6d9eeb',
  '#8e7cc3',
  '#c27ba0',
  '#cc0000',
  '#e69138',
  '#f1c232',
  '#6aa84f',
  '#45818e',
  '#3c78d8',
  '#674ea7',
  '#a64d79',
  '#990000',
  '#b45f06',
  '#bf9000',
  '#38761d',
  '#134f5c',
  '#1155cc',
  '#351c75',
  '#741b47',
];
let busy = false;
let refreshInFlight = false;
let operationVersion = 0;
let pendingRemoteState;
let menuTarget;
let menuAnchor;

let currentState;
