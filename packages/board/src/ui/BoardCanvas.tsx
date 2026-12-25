import { useBoardStore } from '../store/BoardStoreProvider.js';
import { ArchiveView } from './ArchiveView.js';
import { DetailView } from './DetailView.js';
import { KanbanBoard } from './KanbanBoard.js';
import { SettingsView } from './SettingsView.js';
import { useBoardKeydown } from './useBoardKeydown.js';

export function BoardCanvas() {
  const selectedTaskSlug = useBoardStore(state => state.selectedTaskSlug);
  const archiveViewOpen = useBoardStore(state => state.archiveViewOpen);
  const selectTask = useBoardStore(state => state.selectTask);
  const closeArchive = useBoardStore(state => state.closeArchive);
  const settingsViewOpen = useBoardStore(state => state.settingsViewOpen);
  const closeSettings = useBoardStore(state => state.closeSettings);

  useBoardKeydown(event => {
    if (event.key !== 'Escape') return;
    if (archiveViewOpen) closeArchive();
    else if (settingsViewOpen) closeSettings();
    else selectTask(null);
  });

  return (
    <main className="min-h-[calc(var(--sb-viewport-h,100vh)-var(--sb-header-h))] px-5 py-5">
      {archiveViewOpen ? (
        <ArchiveView />
      ) : settingsViewOpen ? (
        <SettingsView />
      ) : selectedTaskSlug ? (
        <DetailView slug={selectedTaskSlug} />
      ) : (
        <KanbanBoard />
      )}
    </main>
  );
}
