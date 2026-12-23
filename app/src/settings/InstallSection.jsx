import InstallCard from '../../../src/components/InstallCard.jsx';

export default function InstallSection({ canInstall, installed, onInstall }) {
  return (
      <InstallCard
        canInstall={canInstall}
        onInstall={onInstall}
        installed={installed}
      />
  );
}
