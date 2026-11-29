import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BackupDeployTab } from '../BackupDeployTab';
import { api } from '../../../services/api';

vi.mock('../../../services/api', () => ({
  api: {
    startBackupGithubDeviceFlow: vi.fn(),
    pollBackupGithubDevice: vi.fn(),
    saveBackupGithubToken: vi.fn(),
    logoutBackupGithub: vi.fn(),
    startBackupVercelDeviceFlow: vi.fn(),
    pollBackupVercelDevice: vi.fn(),
    saveBackupVercelToken: vi.fn(),
    logoutBackupVercel: vi.fn(),
    provisionBackupDeploy: vi.fn()
  }
}));

describe('BackupDeployTab (Issue #235)', () => {
  const onRefreshStatus = vi.fn();
  const onMessage = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve exibir status pendente quando nenhuma conta backup estiver conectada e permitir salvar tokens', async () => {
    vi.mocked(api.saveBackupGithubToken).mockResolvedValue({
      success: true,
      username: 'gabs-backup-gh'
    });
    vi.mocked(api.saveBackupVercelToken).mockResolvedValue({
      success: true,
      username: 'gabs-backup-vc'
    });

    render(
      <BackupDeployTab
        backupStatus={{
          github: { authenticated: false },
          vercel: { authenticated: false },
          ready: false,
          deployedProjects: []
        }}
        onRefreshStatus={onRefreshStatus}
        onMessage={onMessage}
      />
    );

    expect(screen.getByText('Configuração Pendente')).toBeInTheDocument();

    const ghInput = screen.getByTestId('backup-gh-token-input');
    fireEvent.change(ghInput, { target: { value: 'ghp_backup_123' } });
    fireEvent.click(screen.getByTestId('backup-gh-token-save-btn'));

    await waitFor(() => {
      expect(api.saveBackupGithubToken).toHaveBeenCalledWith('ghp_backup_123');
      expect(onRefreshStatus).toHaveBeenCalled();
    });

    const vcInput = screen.getByTestId('backup-vc-token-input');
    fireEvent.change(vcInput, { target: { value: 'vc_backup_456' } });
    fireEvent.click(screen.getByTestId('backup-vc-token-save-btn'));

    await waitFor(() => {
      expect(api.saveBackupVercelToken).toHaveBeenCalledWith('vc_backup_456');
    });
  });

  it('deve permitir provisionar um repositório via fork e deploy na Vercel Backup quando ambas as contas estiverem conectadas', async () => {
    vi.mocked(api.provisionBackupDeploy).mockResolvedValue({
      success: true,
      sourceRepo: 'ApenasGabs/compras-em-dois-estoque',
      forkRepo: 'gabs-backup/compras-em-dois-estoque',
      forkUrl: 'https://github.com/gabs-backup/compras-em-dois-estoque',
      branch: 'main',
      vercelProjectId: 'prj_123',
      vercelProjectName: 'compras-em-dois-estoque',
      vercelOrgId: 'team_123',
      productionUrl: 'https://compras-em-dois-estoque.vercel.app',
      workflowInstalled: true,
      primaryVercelRemoved: false,
      envVarsCopied: 3,
      steps: [
        {
          step: 'fork_ensured',
          status: 'success',
          detail: 'Fork criado com sucesso.'
        }
      ]
    });

    render(
      <BackupDeployTab
        backupStatus={{
          github: { authenticated: true, username: 'gabs-backup' },
          vercel: { authenticated: true, username: 'gabs-backup-vc' },
          ready: true,
          deployedProjects: []
        }}
        onRefreshStatus={onRefreshStatus}
        onMessage={onMessage}
      />
    );

    expect(screen.getByText('Pronta para Deploy')).toBeInTheDocument();

    const repoInput = screen.getByTestId('backup-provision-repo-input');
    fireEvent.change(repoInput, { target: { value: 'ApenasGabs/compras-em-dois-estoque' } });

    const submitBtn = screen.getByTestId('backup-provision-submit-btn');
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.provisionBackupDeploy).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceRepo: 'ApenasGabs/compras-em-dois-estoque',
          installSyncWorkflow: true,
          copyEnvFromPrimaryVercel: true,
          removePrimaryVercelProject: false
        })
      );
      expect(
        screen.getByText(/Provisionamento Concluído: gabs-backup\/compras-em-dois-estoque/i)
      ).toBeInTheDocument();
    });
  });

  it('deve iniciar o Device Flow do GitHub Backup e exibir o userCode sem reiniciar o timer em re-renders (Issue #237)', async () => {
    vi.mocked(api.startBackupGithubDeviceFlow).mockResolvedValue({
      success: true,
      userCode: 'GHBK-2026',
      verificationUri: 'https://github.com/login/device',
      interval: 5
    });

    const { rerender } = render(
      <BackupDeployTab
        backupStatus={{
          github: { authenticated: false },
          vercel: { authenticated: true, username: 'gabs-backup-vc' },
          ready: false,
          deployedProjects: []
        }}
        onRefreshStatus={() => onRefreshStatus()}
        onMessage={(m) => onMessage(m)}
      />
    );

    fireEvent.click(screen.getByTestId('backup-gh-device-btn'));

    await waitFor(() => {
      expect(api.startBackupGithubDeviceFlow).toHaveBeenCalledTimes(1);
      expect(screen.getByText('GHBK-2026')).toBeInTheDocument();
    });

    // Simula re-render do pai (AuthModal) passando novas closures inline
    rerender(
      <BackupDeployTab
        backupStatus={{
          github: { authenticated: false },
          vercel: { authenticated: true, username: 'gabs-backup-vc' },
          ready: false,
          deployedProjects: []
        }}
        onRefreshStatus={() => onRefreshStatus()}
        onMessage={(m) => onMessage(m)}
      />
    );

    expect(screen.getByText('GHBK-2026')).toBeInTheDocument();
  });
});
