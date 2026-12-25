import InstallCard from '../../../src/components/InstallCard.jsx';

export default function InstallSection({ canInstall, installed, onInstall }) {
  return (
    <>
      <h2 className="dc-sr-only">Dayclear auf dem Startbildschirm installieren</h2>
      <InstallCard
        canInstall={canInstall}
        onInstall={onInstall}
        installed={installed}
      />
    </>
  );
}
