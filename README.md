# Sentinelas da Serra

Estações ESP32 + DHT22 que medem temperatura e umidade a cada 5 minutos e mostram,
num painel público e responsivo, o **risco de incêndio** calculado pelo Índice de Angström.

```
ESP32 + DHT22 ──HTTPS──▶ Supabase (Postgres + Realtime) ──▶ GitHub Pages (site + painel)
```

## Estrutura

| Pasta / arquivo | O que é |
|---|---|
| `index.html` | Página de apresentação, com o risco atual |
| `painel.html` | Painel de controle (risco, medidas, histórico, eventos) |
| `painel.html?demo` | Mesmo painel com dados simulados, para demonstração |
| `assets/` | Estilos, gráficos e lógica (`risco.js` tem o cálculo) |
| `supabase/schema.sql` | Tabelas, função de gravação e regras de segurança |
| `firmware/sentinelas_da_serra/` | Código do ESP32 (Arduino IDE) |

## Banco (Supabase)

1. Rode `supabase/schema.sql` no **SQL Editor** do projeto.
2. Gere a chave dos dispositivos (fica no schema `privado`, fora da API):
   ```sql
   insert into privado.config (chave, valor)
   values ('device_key', encode(extensions.gen_random_bytes(24), 'hex'))
   on conflict (chave) do nothing;
   select valor from privado.config where chave = 'device_key';
   ```
3. Segurança: o painel usa a *publishable key* e só consegue **ler**. Gravar só é possível
   pela função `registrar_leitura`, que confere a `device_key`.

Para dar nome e local a uma estação (aparece no painel):
```sql
update dispositivos set nome = 'Mirante do Pico', localidade = 'Serra da Mantiqueira'
where device_id = 'B8:BB:11:5A:45:4C';
```

## Firmware (ESP32 DevKit V1)

1. Arduino IDE 2 + pacote **esp32 by Espressif 3.x**, placa **ESP32 Dev Module**.
2. Bibliotecas: *WiFiManager* (tzapu), *DHT sensor library* e *Adafruit Unified Sensor* (Adafruit).
3. Copie `secrets.example.h` para `secrets.h` e preencha (o `secrets.h` não vai para o GitHub).
4. DHT22: VCC→3V3, DATA→GPIO4, GND→GND, resistor de 4,7 kΩ entre DATA e VCC.
5. Grave, conecte o celular na rede **ESP32-Setup** (senha `12345678`) e escolha o Wi-Fi 2,4 GHz.

Sinais especiais que viram eventos no painel: `555.555` primeira ativação na rede,
`666` reinício por watchdog, `777` 12 falhas do sensor, `999` uma leitura falhou.

> **Certificados:** `root_ca.h` confia na GlobalSign Root CA (válida até 28/01/2028) e na
> ISRG Root X1 (até 2035). Antes de 2028, atualize o arquivo com a raiz que o Supabase estiver usando.

## Risco de incêndio

`I = U/20 + (27 − T)/10` — Baixo ≥ 4,0 · Moderado 3,0–4,0 · Alto 2,5–3,0 · Muito alto 2,0–2,5 · Crítico < 2,0.
É um indicador da condição do ar; não substitui os alertas oficiais da Defesa Civil e do INPE.
