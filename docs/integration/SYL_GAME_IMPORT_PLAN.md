# SYL V1 — Importação do jogo-base

## Decisão de integração

O SYL — Space You Land será incorporado primeiro como base jogável do Survival Frontier. A integração dos sistemas do Star Frontier fica para uma etapa posterior, depois que a importação do SYL estiver completa e validada.

Repositório de origem: https://github.com/JaronKBragg7337/SYL-Full-Game

## Escopo desta etapa

1. Importar o projeto SYL V1 de forma integral para esta branch, preservando a estrutura necessária para executar o jogo.
2. Preservar os avisos de copyright e a licença MIT do código de origem.
3. Verificar separadamente a licença e a procedência de cada conjunto de assets e dependências vendorizadas; não presumir que a licença MIT do código cubra todo o conteúdo.
4. Manter os documentos de arquitetura e integração já existentes no Survival Frontier.
5. Executar os comandos de instalação, validação e build definidos pelo próprio projeto e registrar resultados e limitações.
6. Corrigir apenas problemas diretamente causados pela integração, sem reformular a arquitetura antes de haver evidência técnica.

## Fora do escopo

- Não incorporar ainda módulos do Star Frontier ou do Star Frontier Beta.
- Não substituir nem apagar a branch main.
- Não remover documentação, workflows ou configurações próprias do Survival Frontier sem análise e justificativa.
- Não declarar como implementados recursos planejados para SYL V2.
- Não tratar o multiplayer V1 por broadcast do cliente como multiplayer autoritativo ou persistente.

## Critérios para considerar a importação concluída

- Código e estrutura necessários do SYL V1 presentes na branch de integração.
- Licenças e avisos de terceiros preservados e assets sem procedência clara isolados ou excluídos da distribuição.
- Scripts de execução e build identificados e executados quando possível.
- Resultado de validação documentado, incluindo falhas, limitações e compatibilidade mobile ainda não testada.
- Revisão do diff confirmando que arquivos próprios do Survival Frontier foram preservados.

## Próxima etapa

Após a revisão e validação desta importação, abrir uma etapa separada para adaptar e integrar, um sistema por vez, os recursos selecionados do Star Frontier ao jogo-base SYL.
