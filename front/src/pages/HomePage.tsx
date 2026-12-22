import { HealthStatus } from '../HealthStatus';
import { Page } from './Page';

export function HomePage() {
  return (
    <Page title="Accueil">
      <HealthStatus />
    </Page>
  );
}
