// Texto explicativo de cada aba: o que ela mostra e como ler.
// Conteudo fixo de interface (nao vem da API). Os numeros citados seguem
// as regras do sistema: indice de Angstrom, 1 leitura a cada 5 min,
// fechamento de madrugada e sinais especiais do firmware.

export const GUIAS = {
  'visao-geral': {
    titulo: 'O que você vê nesta aba',
    resumo: 'Como está a serra agora: as medidas da última leitura, o risco de incêndio e se a estação está funcionando direito.',
    itens: [
      {
        titulo: 'Indicadores',
        texto: 'Temperatura e umidade da última leitura. O selo mostra quanto mudaram na última hora. A sensação térmica é o calor que o corpo sente, somando o efeito da temperatura e da umidade (aparece a partir de 27 °C).',
      },
      {
        titulo: 'Risco de incêndio',
        texto: 'Calculado pelo índice de Angström, a partir da temperatura e da umidade. São 5 níveis: Baixo (índice 4,0 ou mais), Moderado, Alto, Muito alto e Crítico (abaixo de 2,0). Quanto menor o índice, mais fácil um foco virar incêndio.',
      },
      {
        titulo: 'Últimas 24 horas',
        texto: 'Cada barra é a média de uma hora, e a cor é o nível de risco daquela hora. A barra listrada é a hora que ainda está em andamento. Passe o mouse ou toque numa barra para ver os detalhes, ou use "Ver como tabela".',
      },
      {
        titulo: 'Status da estação',
        texto: '"No ar" quando a estação mandou leitura há pouco. A barra mostra quantas das 288 leituras esperadas em 24 h chegaram (uma a cada 5 minutos) e o Wi-Fi mostra a força do sinal.',
      },
    ],
    fonte: 'Fonte: ESP32 com sensor DHT22, uma leitura a cada 5 minutos.',
  },

  estacoes: {
    titulo: 'Como ler a aba Estações',
    resumo: 'Todos os ESP32 lado a lado, para comparar a serra em pontos diferentes e ver rápido qual estação precisa de atenção.',
    itens: [
      {
        titulo: 'Ordem dos cartões',
        texto: 'As estações no ar vêm primeiro e, entre elas, a de maior risco de incêndio fica no topo. As que pararam de mandar leitura aparecem no fim, marcadas como "Fora do ar".',
      },
      {
        titulo: 'O que cada cartão mostra',
        texto: 'Temperatura, umidade e nível de risco da última leitura válida daquela estação, e há quanto tempo ela deu sinal. O nome vem do final do endereço MAC do ESP32 (por exemplo, Sentinela 454C).',
      },
      {
        titulo: 'Abrir uma estação',
        texto: 'O botão "Abrir painel desta estação" leva para a visão geral dela. Todas as outras abas (mapa de calor, energia, diário e arquivo) passam a mostrar a estação escolhida. A escolha fica no endereço da página, então dá para compartilhar o link.',
      },
      {
        titulo: 'Adicionar uma estação',
        texto: 'Grave o mesmo firmware em outro ESP32 e configure o Wi-Fi pelo portal ESP32-Setup. Não precisa cadastrar nada: a estação aparece aqui sozinha na primeira leitura.',
      },
    ],
    fonte: 'Fonte: lista de estações da API, atualizada junto com o resumo.',
  },

  mapa: {
    titulo: 'Como ler o mapa de calor',
    resumo: 'Cada linha é um dia e cada quadrado é uma hora. Serve para enxergar padrões: em que horários e em que dias o risco costuma subir.',
    itens: [
      {
        titulo: 'Métrica e período',
        texto: 'Escolha o que pintar (risco, temperatura ou umidade) e quantos dias ver (7, 14 ou 30). O destaque roxo acima da grade leva direto à hora mais marcante do período (por exemplo, a de maior risco).',
      },
      {
        titulo: 'Cores',
        texto: 'No risco, cada cor é um nível (veja a legenda embaixo). Na temperatura e na umidade, quanto mais escuro o tom, maior o valor; a legenda mostra a faixa de cada tom.',
      },
      {
        titulo: 'Quadrados especiais',
        texto: 'Cinza claro: hora sem nenhuma leitura (estação desligada ou sem Wi-Fi). Listrado: hora com menos de 6 leituras, então a média é menos confiável. Contorno vazio: horas que ainda não chegaram.',
      },
      {
        titulo: 'Detalhes',
        texto: 'Passe o mouse ou toque num quadrado para ver médias, mínimas e máximas daquela hora. No teclado, as setas percorrem a grade. "Ver como tabela" lista todas as horas.',
      },
    ],
    fonte: 'Fonte: média das leituras de cada hora, no horário de Brasília.',
  },

  energia: {
    titulo: 'Quanto a estação gasta',
    resumo: 'O consumo de eletricidade da estação e quanto isso pesa na conta de luz. Hoje é uma estimativa feita a partir do hardware.',
    itens: [
      {
        titulo: 'Potência',
        texto: 'Soma a corrente média de cada peça (ESP32 com Wi-Fi, chip USB e LED da placa, sensor DHT22) a 5 V e a perda da fonte USB. O resultado é a potência puxada da tomada.',
      },
      {
        titulo: 'Consumo',
        texto: 'Potência × horas no ar. As horas vêm das próprias leituras: cada leitura recebida prova 5 minutos de estação ligada. Dias com a estação desligada gastam menos.',
      },
      {
        titulo: 'Custo',
        texto: 'Energia em kWh × tarifa. Digite a tarifa da sua conta de luz (R$ por kWh, com impostos); ela fica salva neste navegador. A projeção do mês usa a média dos dias já fechados.',
      },
      {
        titulo: 'Estimado ou medido',
        texto: 'O selo no canto do cartão diz a origem do número. Com um medidor de corrente (ex.: INA219) ligado ao ESP32, o painel passa a usar o consumo medido de cada dia.',
      },
    ],
    fonte: 'Fonte: perfil elétrico do ESP32 DevKit V1 + DHT22 e contagem de leituras.',
  },

  diario: {
    titulo: 'O que entra no diário',
    resumo: 'Os acontecimentos da própria estação: quando ela se conectou numa rede, quando o sensor falhou e quando reiniciou.',
    itens: [
      {
        titulo: 'Rede',
        texto: 'A estação foi ligada numa rede Wi-Fi em que nunca tinha funcionado antes (por exemplo, quando é levada para outro lugar). Aparece com o nome da rede.',
      },
      {
        titulo: 'Sensor',
        texto: 'Uma leitura do DHT22 falhou e não veio temperatura nem umidade. Falhas isoladas são normais; muitas seguidas indicam mau contato na fiação ou sensor com defeito.',
      },
      {
        titulo: 'Reinício',
        texto: 'O sensor falhou 12 vezes seguidas e a estação reiniciou sozinha para tentar se recuperar.',
      },
      {
        titulo: 'Travou',
        texto: 'O programa da estação parou de responder e o watchdog (um vigia interno do chip) reiniciou tudo automaticamente.',
      },
    ],
    fonte: 'Fonte: sinais especiais enviados pelo firmware do ESP32.',
  },

  arquivo: {
    titulo: 'Como funciona o arquivo',
    resumo: 'Todo dia, de madrugada, o dia anterior é fechado: vira um resumo, um PDF e uma planilha, e as leituras de 5 em 5 minutos são apagadas para liberar espaço.',
    itens: [
      {
        titulo: 'Nível que predominou',
        texto: 'O nível de risco que durou mais horas no dia (cada hora vale pela média do índice). Em empate, fica o mais grave.',
      },
      {
        titulo: 'Barra de 24 h',
        texto: 'As horas do dia divididas por nível de risco, na ordem do mais baixo ao mais alto. A parte cinza são horas sem leitura.',
      },
      {
        titulo: 'PDF e Excel',
        texto: 'O PDF traz o resumo e os gráficos do dia. O Excel traz todas as leituras de 5 minutos, para quem quiser fazer as próprias contas.',
      },
      {
        titulo: '"Salvando…"',
        texto: 'O dia já foi resumido, mas os arquivos ainda estão sendo gerados. Eles aparecem sozinhos na próxima atualização.',
      },
    ],
    fonte: 'Os arquivos ficam guardados no GitHub do projeto, no ramo "arquivo".',
  },
};
