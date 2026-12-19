import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const cards = await readFile(new URL('../../src/ui/mediaCards.js', import.meta.url), 'utf8');

test('search input stays with the hero and the body changes from centered to results layout', () => {
  const heroStart = source.indexOf('heroHost.update({\n    children:');
  const hero = source.slice(heroStart, source.indexOf('const runMusica', heroStart));
  assert.match(source, /const brandTitle = Text\(\{ text: 'Video Touch'/);
  assert.match(source, /const brandSubtitle = Text\(\{\s*text: 'Descarga música y vídeos para verlos sin conexión\.'/);
  assert.match(hero, /children: \[\s*brandTitle,\s*brandSubtitle,\s*urlField/);
  assert.match(
    source,
    /const compactHero = mode === 'buscar' && \(hasSearched \|\| searchItems\.length > 0 \|\| Boolean\(playlist\)\);\s*brandTitle\.update\(\{ visible: !compactHero \}\);\s*brandSubtitle\.update\(\{ visible: !compactHero \}\);/,
  );
  assert.match(source, /const bodyArea = Column\([\s\S]*?justifyContent: 'center'[\s\S]*?children: \[heroArea, scrollContent\]/);
  assert.match(source, /const scrollContent = Column\([\s\S]*?overflow: 'auto'[\s\S]*?children: \[[\s\S]*?searchHost/);
  assert.match(
    source,
    /bodyArea\.update\(\{ justifyContent: hasContent \? 'flex-start' : 'center', paddingBottom: hasContent \? 0 : 96 \}\)/,
  );
  assert.match(source, /children: \[tabsHost, bodyArea\]/);
  assert.doesNotMatch(source, /position: 'sticky'/);
});

test('the hero belongs to Buscar and hides its input in Música', () => {
  assert.match(source, /heroHost\.update\(\{ visible: mode === 'buscar' \}\)/);
  assert.match(source, /urlField\.update\(\{ visible: mode !== 'musica' \}\)/);
});

test('all search history opens in an accessible modal with repeat and clear actions', () => {
  assert.match(source, /const historyModal = Modal\([\s\S]*?content: historyListHost,[\s\S]*?closeOnEsc: true,[\s\S]*?showCloseButton: true/);
  assert.match(source, /history\.map\(\(query\) =>[\s\S]*?rerunHistorySearch\(query, true\)/);
  assert.match(source, /clearHistoryButton = Button\([\s\S]*?clearSearchHistory/);
});

test('the YouTube tab is gone and the search offers source tabs below the field', () => {
  assert.doesNotMatch(source, /\{ id: 'youtube', label: 'YouTube' \}/);
  assert.match(
    source,
    /const SOURCE_TABS = \[[\s\S]*?'Listas'[\s\S]*?'Canales'[\s\S]*?'Google'[\s\S]*?\];/,
  );
  assert.doesNotMatch(source, /label: 'TikTok'|label: 'Facebook'|label: 'Instagram'/);
  assert.match(source, /urlField,\s*sourceTabsHost,/);
  assert.match(
    source,
    /downloader\.searchSource\(submitted\.query, source === 'channels' \? 'channels' : 'playlists'\)/,
  );
  assert.match(source, /const site = SITE_SEARCH\[source\][\s\S]*?void openSiteSearch\(site\(text\)\)/);
});
test('a channel opens inside the app with its videos', () => {
  assert.match(cards, /\.channel\(item\.url\)/);
  assert.match(source, /channelCard\(item, \{ onOpenVideo: openVideo, onDownload: downloadEntry, onBatch: downloadEntries \}\)/);
  assert.match(source, /import \{ channelCard, playlistCard, openEntriesDrawer \} from '\.\.\/ui\/mediaCards\.js'/);
});

test('the drawer selects on long press and downloads a batch with one format', () => {
  assert.match(cards, /const longPressProps =/);
  assert.match(cards, /onBatchRef\?\. \(picked\)/);
  assert.match(source, /onChoose: \(chosen\) =>/);
  assert.match(source, /openFormatSheet\(info, \{ zIndex: 10002, overlayZIndex: 10001 \}\)/);
});

test('recent searches are one floating button that opens the full-history modal', () => {
  assert.doesNotMatch(source, /historyAccordion|Accordion\(/);
  assert.match(
    source,
    /const historyFab = FloatingActionButton\([\s\S]*?icon: 'search',[\s\S]*?onPress: \(\) => historyModal\.open\(\)/,
  );
  assert.match(source, /historyFab\.update\(\{ visible: showHistory \}\)/);
  assert.match(source, /children: \[tabsHost, bodyArea\][\s\S]*?historyFab,/);
  assert.match(source, /'aria-label': `Buscar de nuevo: \$\{query\}`/);
  assert.match(
    source,
    /const rerunHistorySearch = \(query, closeModal = false\) =>[\s\S]*?urlField\.setValue\?\.\s*\(restored\.query\);[\s\S]*?void runSearch\(restored\.query\)/,
  );
});
