import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('cancelling library deletion leaves the entry and confirming removes it once', async() => {
  let source = await readFile(new URL('../src/screens/LibraryScreen.js', import.meta.url), 'utf8');
  source = source
    .replace(/^import .*;\s*$/gm, '')
    .replace('export const LibraryScreen =', 'const LibraryScreen =');
  let helperSource = await readFile(new URL('../src/utils/confirmDeleteFile.js', import.meta.url), 'utf8');
  helperSource = helperSource
    .replace(/^import .*;\s*$/gm, '')
    .replace('export const confirmDeleteFile =', 'const confirmDeleteFile =');

  const entries = [{ id: 'entry-1', title: 'Prueba', kind: 'video', status: 'done' }];
  const removed = [];
  const notifications = [];
  const dialogs = [];
  const menus = [];
  const widget = (name, props = {}) => ({
    widgetName: name,
    ...props,
    update(next) {
      Object.assign(this, next);
    },
  });
  const makeWidget = (name) => (props = {}) => widget(name, props);
  const mocks = {
    AlertDialog: (props) => {
      const dialog = {
        props,
        opened: false,
        open() {
          this.opened = true;
        },
        cancel() {
          this.props.onCancel?. ();
          this.opened = false;
        },
        confirm() {
          this.props.onConfirm?. ();
          this.opened = false;
        },
      };
      dialogs.push(dialog);
      return dialog;
    },
    Column: makeWidget('Column'),
    Row: makeWidget('Row'),
    Container: makeWidget('Container'),
    Text: makeWidget('Text'),
    Icon: makeWidget('Icon'),
    Input: makeWidget('Input'),
    Menu: (props) => {
      const menu = widget('Menu', props);
      menus.push(menu);
      return menu;
    },
    SnackBar: (props) => ({ show: () => notifications.push(props.message) }),
    clipboard: { copy() {} },
    goTo() {},
    colors: { text: '', textSecondary: '' },
    downloader: {
      get: () => ({ entries }),
      subscribe: () => () => {},
      removeEntry: (id) => removed.push(id),
      convertToMp3() {},
      toggleVault() {},
    },
    formatBytes: () => '',
    formatDuration: () => '',
    screenHeader: () => widget('Header'),
    pill: () => widget('Pill'),
    thumbArt: () => widget('Thumb'),
    emptyState: () => widget('Empty'),
  };
  mocks.confirmDeleteFile = new Function(
    'AlertDialog',
    `${helperSource}\nreturn confirmDeleteFile;`,
  )(mocks.AlertDialog);
  const libraryScreen = new Function(
    ...Object.keys(mocks),
    `${source}\nreturn LibraryScreen;`,
  )(...Object.values(mocks));

  libraryScreen();
  const deleteAction = menus[0].items.find((item) => item.text === 'Eliminar archivo');
  assert.ok(deleteAction);

  deleteAction.onPress();
  assert.equal(dialogs[0].opened, true);
  assert.equal(dialogs[0].props.cancelText, 'Cancelar');
  assert.equal(dialogs[0].props.confirmText, 'Eliminar archivo');
  assert.match(dialogs[0].props.message, /no se puede deshacer/i);
  assert.deepEqual(removed, []);

  dialogs[0].cancel();
  assert.equal(dialogs[0].opened, false);
  assert.deepEqual(removed, []);
  assert.deepEqual(notifications, []);

  deleteAction.onPress();
  dialogs[1].confirm();
  assert.equal(dialogs[1].opened, false);
  assert.deepEqual(removed, ['entry-1']);
  assert.deepEqual(notifications, ['Archivo eliminado de la biblioteca']);
});

test('download and player screens guard file removal with the shared confirmation', async() => {
  const downloads = await readFile(new URL('../src/screens/DownloadsScreen.js', import.meta.url), 'utf8');
  const player = await readFile(new URL('../src/screens/PlayerScreen.js', import.meta.url), 'utf8');
  assert.match(downloads, /confirmDeleteFile\(entry,\s*\(\) => downloader\.removeEntry\(entry\.id\)\)/);
  assert.match(player, /confirmDeleteFile\(current,\s*\(\) => \{\s*downloader\.removeEntry\(current\.id\);\s*goTo\('\/biblioteca'\);/);
});
