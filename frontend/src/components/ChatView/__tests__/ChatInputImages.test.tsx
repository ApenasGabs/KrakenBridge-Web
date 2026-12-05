import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ChatInput } from '../ChatInput';
import { api } from '../../../services/api';
import type { ChatImageAttachment } from '../../../types';

describe('ChatInput — Preview de miniaturas, remoção individual e validação de tipo/tamanho (Issue #210)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sampleAttachment: ChatImageAttachment = {
    id: 'att-preview-1',
    name: 'mockup-ui.png',
    mimeType: 'image/png',
    size: 2048,
    path: '/workspace/KrakenBridge-Web/data/uploads/c1/mockup-ui.png',
    url: '/api/files/media?path=%2Fworkspace%2FKrakenBridge-Web%2Fdata%2Fuploads%2Fc1%2Fmockup-ui.png'
  };

  it('exibe preview das miniaturas antes do envio e permite remoção individual', () => {
    const onAttachmentsChange = vi.fn();
    const onSubmit = vi.fn();

    render(
      <ChatInput
        prompt=""
        onChange={vi.fn()}
        onSubmit={onSubmit}
        onStop={vi.fn()}
        isLoading={false}
        isOnline={true}
        attachments={[sampleAttachment]}
        onAttachmentsChange={onAttachmentsChange}
      />
    );

    expect(screen.getByTestId('chat-attachments-preview')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'mockup-ui.png' })).toBeInTheDocument();

    // Botão de envio fica habilitado mesmo sem texto quando há imagem anexada
    const sendBtn = screen.getByTestId('chat-send-btn');
    expect(sendBtn).not.toBeDisabled();
    fireEvent.click(sendBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // Remoção individual da miniatura
    fireEvent.click(screen.getByTestId('chat-attachment-remove-btn'));
    expect(onAttachmentsChange).toHaveBeenCalledWith([]);
  });

  it('valida tipo de arquivo não suportado e tamanho acima de 10MB exibindo aviso', async () => {
    const onAttachmentsChange = vi.fn();

    render(
      <ChatInput
        prompt=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isLoading={false}
        isOnline={true}
        attachments={[]}
        onAttachmentsChange={onAttachmentsChange}
      />
    );

    const fileInput = screen.getByTestId('chat-image-file-input') as HTMLInputElement;

    // 1. Tipo inválido (executável não permitido)
    const invalidTypeFile = new File(['MZ'], 'instalador.exe', { type: 'application/x-msdownload' });
    fireEvent.change(fileInput, { target: { files: [invalidTypeFile] } });

    await waitFor(() => {
      expect(screen.getByText(/formato não suportado/i)).toBeInTheDocument();
    });
    expect(onAttachmentsChange).not.toHaveBeenCalled();

    // 2. Imagem com tamanho acima de 10MB
    const oversizedFile = new File(['x'], 'gigante.png', { type: 'image/png' });
    Object.defineProperty(oversizedFile, 'size', { value: 11 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    await waitFor(() => {
      expect(screen.getByText(/excede o limite de 10MB/i)).toBeInTheDocument();
    });
    expect(onAttachmentsChange).not.toHaveBeenCalled();

    // 3. Planilha com tamanho acima de 20MB
    const oversizedSheet = new File(['x'], 'enorme.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    Object.defineProperty(oversizedSheet, 'size', { value: 21 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [oversizedSheet] } });

    await waitFor(() => {
      expect(screen.getByText(/excede o limite de 20MB/i)).toBeInTheDocument();
    });
    expect(onAttachmentsChange).not.toHaveBeenCalled();
  });

  it('permite anexar planilhas (.xlsx) e renderiza chip de arquivo com remoção', async () => {
    const onAttachmentsChange = vi.fn();
    const sheetAttachment: ChatImageAttachment = {
      id: 'att-sheet-1',
      name: 'financeiro-2026.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: 24576,
      path: '/workspace/KrakenBridge-Web/data/uploads/c1/financeiro-2026.xlsx',
      url: '/api/files/attachment?path=%2Fworkspace%2FKrakenBridge-Web%2Fdata%2Fuploads%2Fc1%2Ffinanceiro-2026.xlsx',
      kind: 'file'
    };
    const uploadSpy = vi.spyOn(api, 'uploadChatAttachment').mockResolvedValue(sheetAttachment);

    const { rerender } = render(
      <ChatInput
        prompt=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isLoading={false}
        isOnline={true}
        conversationId="c1"
        attachments={[]}
        onAttachmentsChange={onAttachmentsChange}
      />
    );

    const fileInput = screen.getByTestId('chat-image-file-input') as HTMLInputElement;
    expect(fileInput.accept).toContain('.xlsx');
    expect(fileInput.accept).toContain('.csv');

    const sheetFile = new File(['PK\x03\x04mock'], 'financeiro-2026.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    fireEvent.change(fileInput, { target: { files: [sheetFile] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(sheetFile, 'c1');
      expect(onAttachmentsChange).toHaveBeenCalledWith([sheetAttachment]);
    });

    // Re-renderiza com o anexo na lista para validar o chip de arquivo
    rerender(
      <ChatInput
        prompt=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isLoading={false}
        isOnline={true}
        conversationId="c1"
        attachments={[sheetAttachment]}
        onAttachmentsChange={onAttachmentsChange}
      />
    );

    expect(screen.getByTestId('chat-attachment-file-chip')).toBeInTheDocument();
    expect(screen.getByText('financeiro-2026.xlsx')).toBeInTheDocument();
    expect(screen.getByText(/XLSX/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('chat-attachment-remove-btn'));
    expect(onAttachmentsChange).toHaveBeenLastCalledWith([]);
  });

  it('mantém o botão de anexar arquivo e exibe o botão extra de tirar foto com input de câmera', async () => {
    const onAttachmentsChange = vi.fn();
    const cameraAttachment: ChatImageAttachment = {
      id: 'att-camera-1',
      name: 'foto-camera.jpg',
      mimeType: 'image/jpeg',
      size: 4096,
      path: '/workspace/KrakenBridge-Web/data/uploads/c1/foto-camera.jpg',
      url: '/api/files/media?path=%2Fworkspace%2FKrakenBridge-Web%2Fdata%2Fuploads%2Fc1%2Ffoto-camera.jpg'
    };
    const uploadSpy = vi.spyOn(api, 'uploadChatImage').mockResolvedValue(cameraAttachment);

    render(
      <ChatInput
        prompt=""
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
        isLoading={false}
        isOnline={true}
        conversationId="c1"
        attachments={[]}
        onAttachmentsChange={onAttachmentsChange}
      />
    );

    const attachBtn = screen.getByTestId('chat-attach-image-btn');
    const cameraBtn = screen.getByTestId('chat-camera-capture-btn');
    const cameraInput = screen.getByTestId('chat-camera-file-input') as HTMLInputElement;

    expect(attachBtn).toBeInTheDocument();
    expect(cameraBtn).toBeInTheDocument();
    expect(cameraBtn).toHaveAttribute('aria-label', 'Tirar foto');
    expect(cameraInput).toHaveAttribute('type', 'file');
    expect(cameraInput).toHaveAttribute('accept', 'image/*');
    expect(cameraInput).toHaveAttribute('capture', 'environment');

    const clickSpy = vi.spyOn(cameraInput, 'click');
    fireEvent.click(cameraBtn);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const photoFile = new File(['jpeg-bytes'], 'foto-camera.jpg', { type: 'image/jpeg' });
    fireEvent.change(cameraInput, { target: { files: [photoFile] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(photoFile, 'c1');
      expect(onAttachmentsChange).toHaveBeenCalledWith([cameraAttachment]);
    });
  });
});
