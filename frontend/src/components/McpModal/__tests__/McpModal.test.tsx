import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { McpModal } from '../McpModal';
import { api } from '../../../services/api';

vi.mock('../../../services/api', () => ({
  api: {
    getMcpServers: vi.fn(),
    toggleMcpServer: vi.fn(),
    getMcpAuthUrl: vi.fn(),
    exchangeMcpCode: vi.fn(),
    addMcpServer: vi.fn(),
    removeMcpServer: vi.fn(),
  }
}));

describe('McpModal — Adicionar servidor MCP por URL (#272)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMcpServers).mockResolvedValue([
      {
        name: 'ai-memory',
        type: 'http',
        status: 'enabled',
        commandOrUrl: 'http://192.168.31.5:49374/mcp',
        authStatus: 'authenticated'
      }
    ]);
  });

  it('deve exibir botão Adicionar URL e permitir cadastrar servidor MCP remoto com token e header', async () => {
    vi.mocked(api.addMcpServer).mockResolvedValue({
      success: true,
      message: 'Servidor MCP "context7" adicionado com sucesso!'
    });

    render(<McpModal isOpen={true} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('ai-memory')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('mcp-add-btn'));
    expect(screen.getByTestId('mcp-add-form')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('mcp-add-name'), { target: { value: 'context7' } });
    fireEvent.change(screen.getByTestId('mcp-add-url'), { target: { value: 'https://mcp.context7.com/mcp' } });
    fireEvent.change(screen.getByTestId('mcp-add-token'), { target: { value: 'ctx_secret_123' } });

    fireEvent.click(screen.getByTestId('mcp-add-header-row'));
    const headerKeyInput = screen.getByPlaceholderText('Header (ex: X-API-Key)');
    const headerValInput = screen.getByPlaceholderText('Valor');
    fireEvent.change(headerKeyInput, { target: { value: 'X-Tenant' } });
    fireEvent.change(headerValInput, { target: { value: 'homelab' } });

    fireEvent.click(screen.getByTestId('mcp-add-submit'));

    await waitFor(() => {
      expect(api.addMcpServer).toHaveBeenCalledWith({
        name: 'context7',
        url: 'https://mcp.context7.com/mcp',
        token: 'ctx_secret_123',
        headers: { 'X-Tenant': 'homelab' }
      });
    });

    expect(await screen.findByTestId('mcp-add-success')).toHaveTextContent('Servidor MCP "context7" adicionado com sucesso!');
  });

  it('deve exibir mensagem de erro quando o backend rejeitar o cadastro', async () => {
    vi.mocked(api.addMcpServer).mockResolvedValue({
      success: false,
      error: 'Já existe um servidor MCP configurado com o nome "ai-memory".'
    });

    render(<McpModal isOpen={true} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('ai-memory')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('mcp-add-btn'));
    fireEvent.change(screen.getByTestId('mcp-add-name'), { target: { value: 'ai-memory' } });
    fireEvent.change(screen.getByTestId('mcp-add-url'), { target: { value: 'https://dup.example.com/mcp' } });
    fireEvent.click(screen.getByTestId('mcp-add-submit'));

    expect(await screen.findByTestId('mcp-add-error')).toHaveTextContent('Já existe um servidor MCP configurado');
  });

  it('deve permitir remover um servidor MCP mediante confirmação inline', async () => {
    vi.mocked(api.removeMcpServer).mockResolvedValue({
      success: true,
      message: 'Servidor MCP "ai-memory" removido com sucesso!'
    });

    render(<McpModal isOpen={true} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('ai-memory')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('mcp-remove-ai-memory'));
    expect(screen.getByTestId('mcp-remove-confirm-ai-memory')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mcp-remove-confirm-ai-memory'));

    await waitFor(() => {
      expect(api.removeMcpServer).toHaveBeenCalledWith('ai-memory');
      expect(api.getMcpServers).toHaveBeenCalledTimes(2);
    });
  });

  it('deve validar header customizado parcialmente preenchido sem enviar ao backend', async () => {
    render(<McpModal isOpen={true} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('ai-memory')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('mcp-add-btn'));
    fireEvent.change(screen.getByTestId('mcp-add-name'), { target: { value: 'parcial' } });
    fireEvent.change(screen.getByTestId('mcp-add-url'), { target: { value: 'https://parcial.example.com/mcp' } });
    fireEvent.click(screen.getByTestId('mcp-add-header-row'));
    fireEvent.change(screen.getByTestId('mcp-add-header-key-0'), { target: { value: 'X-API-Key' } });

    fireEvent.click(screen.getByTestId('mcp-add-submit'));

    expect(await screen.findByTestId('mcp-add-error')).toHaveTextContent(/headers customizados/i);
    expect(api.addMcpServer).not.toHaveBeenCalled();
  });

  it('deve exibir erro na lista quando a remoção falhar', async () => {
    vi.mocked(api.removeMcpServer).mockResolvedValue({
      success: false,
      error: 'Erro HTTP 500'
    });

    render(<McpModal isOpen={true} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('ai-memory')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('mcp-remove-ai-memory'));
    fireEvent.click(screen.getByTestId('mcp-remove-confirm-ai-memory'));

    expect(await screen.findByTestId('mcp-list-error')).toHaveTextContent('Erro HTTP 500');
  });
});
