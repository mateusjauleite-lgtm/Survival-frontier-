# Survival Frontier — Importação da base jogável

## Identidade do projeto

O nome público do jogo será **Survival Frontier**. A interface, tela inicial, título do navegador, metadados, menus, textos, ícones e elementos de marca devem usar exclusivamente essa identidade. Não manter referências visuais ou textuais ao site ou à marca do projeto de origem.

O nome **SYL — Space You Land** será mencionado somente em documentação técnica e avisos de atribuição/licença, quando necessário para registrar a procedência do código. Não será apresentado ao jogador como nome do produto.

## Decisão de integração

O projeto SYL V1 será incorporado primeiro como base jogável do Survival Frontier. Depois da importação completa e validação, os sistemas selecionados do Star Frontier serão adaptados e integrados em etapas separadas.

Repositório de origem: https://github.com/JaronKBragg7337/SYL-Full-Game

## Escopo desta etapa

1. Importar o projeto de origem de forma integral para uma branch de integração, preservando os componentes necessários para executar o jogo.
2. Aplicar a identidade Survival Frontier à experiência apresentada ao jogador: nome, interface, metadados e elementos de marca.
3. Preservar os avisos de copyright e a licença MIT do código de origem nos locais legais/técnicos apropriados; não remover atribuições obrigatórias para esconder a procedência.
4. Verificar separadamente a licença e a procedência de cada conjunto de assets e dependências vendorizadas; a licença MIT do código não será presumida como licença universal dos assets.
5. Manter os documentos de arquitetura, workflows e configurações próprios do Survival Frontier.
6. Executar os comandos de instalação, validação e build definidos pelo projeto e registrar resultados e limitações.
7. Corrigir apenas problemas diretamente causados pela integração, sem reformular a arquitetura antes de haver evidência técnica.

## Fora do escopo

- Não incorporar ainda módulos do Star Frontier ou do Star Frontier Beta.
- Não substituir nem apagar a branch main.
- Não remover avisos legais, documentação ou configurações sem análise e justificativa.
- Não declarar como implementados recursos planejados para versões futuras da origem.
- Não tratar recursos multiplayer experimentais do projeto de origem como multiplayer autoritativo ou persistente sem validação.

## Critérios para considerar a importação concluída

- Código e estrutura necessários para executar a base jogável presentes na branch de integração.
- Marca pública e interface identificadas como Survival Frontier, sem branding residual da origem voltado ao jogador.
- Licenças e avisos de terceiros preservados e assets sem procedência clara isolados ou excluídos da distribuição.
- Scripts de execução e build identificados e executados quando possível.
- Resultado de validação documentado, incluindo falhas, limitações e compatibilidade mobile ainda não testada.
- Revisão do diff confirmando que arquivos próprios do Survival Frontier foram preservados.

## Próxima etapa

Após a revisão e validação desta importação, abrir uma etapa separada para adaptar e integrar, um sistema por vez, os recursos selecionados do Star Frontier ao Survival Frontier.
