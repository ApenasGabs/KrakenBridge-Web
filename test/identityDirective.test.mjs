import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const { identityService } = await import('../dist-server/services/identityService.js');

describe('IdentityService Pre-Gate Reviewer Directive (#248)', () => {
  test('buildSystemDirective inclui revisão pré-portão (proposto vs. implementado) e correção autônoma antes do Portão de Aprovação Manual', async () => {
    const directive = await identityService.buildSystemDirective({
      conversationId: 'test-conv-248',
      activeChatMode: 'agent',
      subproject: 'KrakenBridge-Web',
      tags: ['diretrizes'],
    });

    const preGateIdx = directive.indexOf('PRÉ-PORTÃO OBRIGATÓRIO');
    const manualGateIdx = directive.indexOf('PORTÃO DE APROVAÇÃO MANUAL');

    assert.ok(preGateIdx > 0, 'Diretriz deve conter a seção PRÉ-PORTÃO OBRIGATÓRIO');
    assert.ok(manualGateIdx > preGateIdx, 'Pré-portão de revisão deve aparecer imediatamente antes do Portão de Aprovação Manual');
    assert.match(directive, /proposto.*implementado/i, 'Deve exigir confrontar o proposto com o implementado');
    assert.match(directive, /corrigir tudo autonomamente no código/i, 'Deve exigir correção autônoma dos achados do revisor');
    assert.match(directive, /Somente APÓS o revisor aprovar/i, 'Deve condicionar o pedido de autorização à aprovação prévia do revisor');
    assert.match(directive, /gh pr merge <PR_NUMBER> --merge --delete-branch/, 'Deve exigir merge commit (--merge --delete-branch)');
    assert.match(directive, /NUNCA '--squash'/i, 'Deve proibir --squash na diretriz de pós-aprovação');
  });
});
