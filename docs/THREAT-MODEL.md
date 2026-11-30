# Modelo de ameaças — Privatum autohospedado

> Estado: **implementado** (versão 0.2.7). O sistema descrito aqui está em uso e **não passou por auditoria externa**.

## 1. Sistema avaliado

Uma instância é um `docker compose` com:

- **relay**: recebe, guarda temporariamente e entrega blobs cifrados; guarda pacotes de chaves públicas; serve o cliente web estático.
- **tor**: C Tor publicando o relay como serviço onion v3. Sem domínio, sem IP público, sem TLS próprio (o endereço onion autentica o servidor).
- **cliente web**: roda no navegador da pessoa (Tor Browser). Faz toda a criptografia localmente.
- **admin**: painel local (`127.0.0.1` e `[::1]`, nunca pelo `.onion`). Fala com o Tor pelo socket de controle e com o relay por uma API interna com token; não tem acesso ao Docker. Guarda o hash argon2id da própria senha. Pode ler e trocar a chave do serviço onion: quem entra no painel controla o endereço da instância.

Protocolo de mensagens: **Olm (Double Ratchet) via vodozemac** (Rust compilado para WASM), auditado pela Least Authority em 2022. Nenhuma criptografia é escrita neste projeto; só a cola entre o WASM e o cliente.

Convite: `<endereço>.onion` + **impressão digital da chave de identidade** de quem convida, transmitidos fora do relay.

## 2. Ativos

| Ativo | Onde vive |
|---|---|
| Conteúdo das mensagens | Só em texto claro no dispositivo de quem envia e de quem recebe |
| Chave de identidade (privada) | Dispositivo, cifrada em repouso por senha local que **nunca** sai do dispositivo |
| Estado do ratchet (chaves de sessão) | Dispositivo |
| Grafo social (quem fala com quem) | Inferível pelo relay |
| Endereço onion e sua chave privada | Volume do contêiner `tor` |
| Identidade real de quem hospeda e de quem usa | Fora do sistema; depende de comportamento |

## 3. Adversários

| ID | Adversário | Capacidade assumida |
|---|---|---|
| A1 | Observador de rede (provedor, Wi-Fi) | Vê tráfego até a entrada do Tor |
| A2 | Operador da instância (quem roda o relay) | Controla o relay, o banco, os logs **e o código do cliente servido** |
| A3 | Quem tem acesso ao servidor (VPS, hospedagem, invasor) | Igual a A2 |
| A4 | Outro usuário da mesma instância | Conta própria, consegue enviar requisições ao relay |
| A5 | Contato malicioso | Recebe as mensagens legitimamente |
| A6 | Acesso físico ou malware no dispositivo | Lê memória e armazenamento local |
| A7 | Cadeia de suprimentos (dependências, imagens, build) | Pode introduzir código malicioso |
| A8 | Adversário global da rede Tor | Correlaciona tráfego de entrada e saída |

## 4. O que se pretende proteger, e contra quem

| Propriedade | Alvo | Contra | **Não** protege contra |
|---|---|---|---|
| Sigilo do conteúdo | E2E com Olm | A1, A2*, A3*, A4 | A5, A6, A2/A3 servindo cliente adulterado (ver L1) |
| Sigilo futuro | Double Ratchet | Roubo posterior da chave de identidade | Roubo do estado atual do ratchet (A6) |
| Autenticidade do contato | Impressão digital no convite, conferida fora do relay | Troca de chave pelo relay (A2, A3) | Convite interceptado e trocado no próprio canal externo |
| IP de quem usa | Tor | A1, A2, A3 | A8; erro de configuração do navegador |
| Localização de quem hospeda | Serviço onion | A1, A4 | A3 (o provedor sabe onde a máquina está); pagamento identificável |
| Integridade das mensagens | AEAD do Olm | A2, A3 (não conseguem forjar) | A2/A3 **descartando ou atrasando** mensagens |

\* Desde que o cliente executado seja o legítimo (L1).

## 5. Limites conhecidos

- **L1 — O operador da instância entrega o código do cliente.** O cliente web é servido pelo próprio relay. Quem controla a instância pode servir JavaScript adulterado que lê as chaves. Isto vale para qualquer E2EE entregue por página web. O build reproduzível ajuda quem quiser conferir que a imagem publicada corresponde ao código, mas não impede um operador de trocar o cliente na própria instância. Por isso: **use a instância de alguém em quem você confia, ou a sua.**
- **L2 — WASM exige o nível "Padrão" do Tor Browser.** O Tor Browser 15 bloqueia WebAssembly nos níveis "Safer" e "Safest" (via NoScript). O vodozemac é WASM. Logo o cliente só funciona no nível "Standard", que expõe mais superfície de ataque do navegador. Não verificado: se uma exceção de NoScript só para o `.onion` da instância funciona e é recomendável.
- **L3 — Metadados.** O relay vê: identificador público de cada caixa, horário de cada envio e busca, tamanho dos blobs (com preenchimento, aproximado), e qual caixa entrega para qual. Ou seja, o grafo social e o ritmo das conversas. Os grupos também podem ser deduzidos: uma pessoa que envia, no mesmo instante, pacotes de tamanho parecido para as mesmas caixas revela que elas formam um grupo, embora o relay não guarde registro de grupos. Tor esconde o IP, não esses padrões.
- **L4 — Primeiro contato depende do canal do convite.** Se o canal externo (mensagem, papel, QR) estiver comprometido, a impressão digital pode ser trocada junto com o endereço.
- **L5 — Dispositivo comprometido.** Malware ou acesso físico com o cliente desbloqueado lê tudo. A senha local só protege em repouso.
- **L6 — Anonimato não é garantido.** Depende de como a pessoa hospeda e usa: VPS pago com cartão, conta de e-mail real, horários de uso e conteúdo das mensagens identificam pessoas. Hospedar em casa atrás do Tor é melhor, mas não é prova de anonimato.
- **L7 — Disponibilidade.** O operador pode descartar, atrasar ou recusar mensagens. O protocolo detecta adulteração, não censura. Quem tem o endereço `.onion` também pode atrapalhar sem ser o operador: travar por um tempo o login de **uma** caixa cujo identificador conhece (o limite de login é por caixa), lotar a fila de 1000 mensagens de alguém ou criar caixas até o limite da instância. Pelo Tor não há IP para bloquear; a defesa do dono é ver as contas no painel, remover as estranhas e, se preciso, trocar o endereço.
- **L8 — Auditoria.** O protocolo (vodozemac) foi auditado em 2022; este projeto (cola WASM, relay, cliente) **não foi auditado**, e não há auditoria prevista. Quem for usar para algo sensível deve fazer ou contratar a própria revisão.
- **L9 — O Tor Browser apaga os dados ao fechar.** Identidade, contatos e histórico só sobrevivem por meio do arquivo de backup exportado manualmente. Restaurar um backup antigo perde o que veio depois dele. Quem obtiver o arquivo pode tentar adivinhar a senha local offline (PBKDF2 com 600.000 iterações): use uma senha longa e guarde o arquivo com cuidado.
- **L10 — iPhone e iPad não funcionam.** O cliente usa a criptografia do navegador (WebCrypto), que só existe em páginas tratadas como seguras. O Tor Browser trata `.onion` como seguro; o motor do Safari (WebKit), obrigatório em todo navegador de iPhone e iPad, inclusive o Onion Browser, não. Nesses aparelhos o app mostra um aviso e não abre. Trocar o WebCrypto por bibliotecas em JavaScript resolveria, mas mudaria a regra de usar só vodozemac e WebCrypto; não está previsto.
- **L11 — Quem cria um grupo controla a lista de membros.** Os membros só aceitam a lista vinda de quem criou o grupo, e um membro comum não consegue alterá-la. Mas o criador envia a lista separadamente para cada pessoa e poderia mostrar listas diferentes a pessoas diferentes: por exemplo, incluir um membro "oculto" na visão de uma pessoa, que passaria a cifrar as mensagens também para ele. Desde a versão 0.2.7, cada mensagem de grupo leva, cifrado, um resumo da lista como o remetente a vê; quem recebe compara com a própria lista e o app avisa quando não bate. A lista anterior a uma mudança só é aceita em mensagens enviadas antes da mudança. Limites: o aviso só aparece quando alguém escreve no grupo; versões anteriores à 0.2.7 não enviam o resumo; e o horário de envio vem do relógio de quem envia.

## 6. Requisitos de segurança

Toda mudança no projeto é conferida contra estes requisitos:

- **R1.** O relay nunca recebe senha. A autenticação é por assinatura de desafio com a chave de identidade.
- **R2.** A chave de um contato só é aceita se bater com a impressão digital do convite. Divergência ou ausência **bloqueia** a conversa.
- **R3.** Falhas de verificação falham fechado: sem chave verificada, sem envio.
- **R4.** O relay não guarda nada que dê poder sobre contas: sem senhas, sem tokens de sessão de longa duração, sem chaves privadas, nem cifradas.
- **R5.** Todo metadado de conteúdo vai dentro do texto cifrado; o relay vê só um envelope com tamanho preenchido.
- **R6.** O envelope do Olm é usado como está, sem reinventar; ordem e duplicação são detectadas pelo ratchet.
- **R7.** Sigilo futuro pelo Double Ratchet (vodozemac).
- **R8.** O relay envia CSP, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Permissions-Policy` e COOP/CORP como cabeçalhos HTTP.
- **R9.** Nenhum segredo em `localStorage`; credenciais de curta duração ficam em memória.
- **R10.** Os parâmetros de derivação da chave local são fixos no cliente, nunca lidos do servidor.

## 7. Requisitos operacionais

- Imagens: usuário sem root, sistema de arquivos somente leitura, sem segredos na imagem, versões fixadas por digest, assinadas (cosign), com SBOM e build reproduzível.
- Tor: C Tor a partir de `deb.torproject.org` com verificação de assinatura, versão fixada. O Arti (Tor em Rust) não é usado: as notas da 2.5.1 ainda marcam partes dos serviços onion como experimentais.
- Chave do serviço onion: volume dedicado, permissão `0700`, dono = usuário do Tor. Perder a chave = perder o endereço (todos os convites quebram). Vazar a chave = outra pessoa pode se passar pela instância. Backup cifrado e fora da máquina.
- Painel: só no endereço local (`127.0.0.1` e `[::1]`); recusa nomes de host que não sejam locais (DNS rebinding), exige cabeçalho próprio em toda alteração (CSRF) e cookie `SameSite=Strict`; senha com hash argon2id e limite de tentativas. O backup da chave sai cifrado do navegador (PBKDF2 + AES-GCM); a restauração confere que a chave privada gera o endereço antes de gravar (falha fechada). Qualquer processo local alcança a porta: a senha é a barreira.
- Registro: aberto a quem tem o endereço `.onion`, até o limite de caixas. O endereço funciona como o convite da instância.
- Logs do relay: sem IP (atrás do Tor, de todo modo é `127.0.0.1`), sem identificadores de caixa por padrão, retenção mínima.

## 8. Em aberto

- Trocar de dispositivo hoje depende do arquivo de backup (L9); não há uso em vários dispositivos ao mesmo tempo.
- Exceção de NoScript por site (L2): funciona? Reduz o risco de forma relevante?
- Falhas públicas conhecidas da libolm, a biblioteca antiga em C que o vodozemac substitui (AES com tabela vulnerável a cache-timing, base64 com vazamento de tempo, assinaturas Ed25519 maleáveis; CVE-2024-45192), não se aplicam ao vodozemac: conferido no código da 0.11.1 em 2026-10-20 (AES por software sem tabelas no WASM, base64 de tempo constante, Ed25519 com `verify_strict`), e a 0.11.2 não mexeu nesses pontos. Reconferir a cada atualização.
