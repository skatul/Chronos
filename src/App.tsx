import { useState } from 'react';
import { TopBar, NavSection } from './components/TopBar';
import { ReplayWorkbench } from './components/ReplayWorkbench';
import { ArchitectureDocsView } from './components/ArchitectureDocsView';
import { LanguageGuideView } from './components/LanguageGuideView';
import { ClientLibrariesView } from './components/ClientLibrariesView';
import { PlaybooksView } from './components/PlaybooksView';
import { REPO_ARTIFACTS } from './data/repoArtifacts';
import { buildTarArchive, triggerFileDownload } from './utils/tarBuilder';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('replay');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const handleExportRepo = () => {
    const tarBytes = buildTarArchive(
      REPO_ARTIFACTS.map((a) => ({ path: a.path, content: a.content })),
      'chronos-ledger-enterprise',
    );
    triggerFileDownload(
      'chronos-ledger-enterprise.tar',
      tarBytes,
      'application/x-tar',
    );
    setExportNotice(
      `Exported chronos-ledger-enterprise.tar (${REPO_ARTIFACTS.length} files, ${(tarBytes.byteLength / 1024).toFixed(1)} KB)`,
    );
    setTimeout(() => setExportNotice(null), 5000);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B101B] text-[#F1F5F9]">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onExportRepo={handleExportRepo}
      />

      {exportNotice && (
        <div className="bg-blue-950/60 border-b border-blue-800/70 px-6 py-2 text-xs font-mono text-blue-100 text-center tabular-nums">
          {exportNotice}
        </div>
      )}

      <main className="flex-1 pb-12">
        {activeSection === 'replay' && <ReplayWorkbench />}
        {activeSection === 'architecture' && <ArchitectureDocsView />}
        {activeSection === 'language' && <LanguageGuideView />}
        {activeSection === 'clients' && <ClientLibrariesView />}
        {activeSection === 'playbooks' && <PlaybooksView />}
      </main>
    </div>
  );
}
