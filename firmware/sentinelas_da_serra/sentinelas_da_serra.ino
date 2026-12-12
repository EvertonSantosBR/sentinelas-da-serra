/*
  SENTINELAS DA SERRA - estacao de temperatura e umidade para risco de incendio
  Arquivo: sentinelas_da_serra.ino

  PLACA: ESP32 DevKit V1 (WROOM-32, chip ESP32-D0WD-V3, USB CP2102)
         Arduino IDE: "ESP32 Dev Module" (pacote esp32 by Espressif 3.x)

  LIGACAO DO SENSOR DHT22:
    VCC  (pino 1) -> 3V3
    DATA (pino 2) -> D4 / GPIO4
    pino 3        -> nao conectar
    GND  (pino 4) -> GND
    Resistor de pull-up de 4,7 kOhm entre DATA e VCC
    (modulos de 3 pinos ja possuem o resistor embutido)

  DESTINO DOS DADOS (cada leitura vai para os dois lados):
    A) VPS (como no firmware original): POST http://VPS_HOST:VPS_PORT/dados
       com {"device_id","temperatura","umidade"[,"ssid"]}. So e ativado se
       VPS_HOST estiver definido no secrets.h. Falha na VPS nao bloqueia B.
    B) Banco (HTTPS, certificado verificado):
       1) API propria: POST https://API_HOST/api/telemetry (backend Express no Render)
       2) Reserva, se a API nao responder: funcao public.registrar_leitura no Supabase
       Os dois caminhos exigem a DEVICE_KEY, conferida dentro do banco.
    URL, chave publica, DEVICE_KEY e endereco da VPS ficam em secrets.h (fora do GitHub).

  SINAIS ESPECIAIS (convertidos em eventos pelo banco):
    555.555 -> primeira ativacao nesta rede Wi-Fi (envia tambem o SSID)
    666     -> reiniciou pelo watchdog de hardware (loop travou)
    777     -> 12 falhas seguidas do DHT22, vai reiniciar
    999     -> uma leitura do DHT22 falhou

  BOTAO BOOT (GPIO0): segure 3 s para apagar a rede Wi-Fi gravada.
  WATCHDOG (TWDT): reinicia o chip se o loop() ficar 10 min sem responder.

  LEITURA DO DHT22: feita pelo proprio firmware (sem a biblioteca da Adafruit).
    Cada espera tem limite de tempo em microssegundos, entao um sensor com
    defeito ou mal ligado vira so uma falha (999) em poucos milissegundos.
    A biblioteca esperava com as interrupcoes desligadas por tempo demais, e um
    sensor defeituoso fazia o chip reiniciar sem parar (Interrupt WDT).

  Bibliotecas: WiFiManager (tzapu). WiFi/HTTPClient/Preferences vem no core.
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WiFiManager.h>
#include <HTTPClient.h>
#include <driver/gpio.h>
#include <esp_task_wdt.h>
#include <esp_system.h>
#include <Preferences.h>
#include <time.h>

#include "secrets.h"   // SUPABASE_HOST, SUPABASE_PUBLISHABLE, DEVICE_KEY
#include "root_ca.h"   // ROOT_CA_SUPABASE (serve tambem para a API no Render)

// API propria (backend Express no Render). Pode ser trocada no secrets.h.
#ifndef API_HOST
#define API_HOST "sentinelas-da-serra-api.onrender.com"
#endif

// VPS (servidor REST do firmware original). Defina VPS_HOST no secrets.h.
#ifdef VPS_HOST
#ifndef VPS_PORT
#define VPS_PORT 4567
#endif
#ifndef VPS_PATH
#define VPS_PATH "/dados"
#endif
#endif

// ===================== PORTAL DE CONFIGURACAO =====================
const char* AP_CONFIG_SSID     = "ESP32-Setup";   // mesmo nome do roteiro
const char* AP_CONFIG_PASSWORD = "12345678";
// Portal aberto por 8 min e tentativa na rede gravada de 20 s: cabe folgado
// no watchdog de 10 min (o setup inteiro roda sem alimentar o watchdog).
const unsigned long PORTAL_TIMEOUT_S  = 480;
const unsigned long CONEXAO_TIMEOUT_S = 20;

#define RESET_BUTTON_PIN 0   // GPIO0 - botao BOOT do ESP32 DevKit V1

// ===================== SENSOR DHT22 =====================
#define DHTPIN   4
const uint32_t      DHT_ESPERA_MAX_US    = 120;   // nenhum pulso valido do DHT22 passa de ~85 us
const unsigned long DHT_INTERVALO_MIN_MS = 2200;  // o DHT22 precisa de 2 s entre leituras
unsigned long ultimaLeituraDHT = 0;
bool dhtJaLido = false;
portMUX_TYPE dhtMux = portMUX_INITIALIZER_UNLOCKED;

// ===================== TEMPOS =====================
const unsigned long INTERVALO_ENVIO_MS     = 300000;  // 5 min entre leituras
const unsigned long INTERVALO_RECONEXAO_MS = 15000;   // tenta reconectar a cada 15 s
const unsigned long LIMITE_OFFLINE_MS      = 900000;  // 15 min sem Wi-Fi -> reinicia
const uint32_t      WDT_TIMEOUT_S          = 600;     // watchdog de 10 min
const int           LIMITE_FALHAS_DHT      = 12;

unsigned long ultimoEnvio = 0;
unsigned long ultimaTentativaReconexao = 0;
unsigned long inicioQuedaWiFi = 0;
int falhasConsecutivasDHT = 0;

// ===================== NVS (primeira ativacao por rede) =====================
Preferences preferencias;
const char* NVS_NAMESPACE  = "sistema";
const char* NVS_CHAVE_SSID = "ssidAtivado";
bool primeiraAtivacaoNesteAP = false;
bool falta555Vps   = false;   // o 555.555 so e confirmado quando os dois
bool falta555Banco = false;   // destinos (VPS e banco) tiverem recebido
String ssidAtual = "";

WiFiManager wifiManager;
esp_reset_reason_t motivoUltimoReset;

// Resultado do envio para cada destino (VPS e banco).
struct Envio {
  bool vps;
  bool banco;
};

// ------------------------------------------------------------------
void logMotivoReset() {
  motivoUltimoReset = esp_reset_reason();
  const char* descricao;
  switch (motivoUltimoReset) {
    case ESP_RST_POWERON:   descricao = "Ligacao normal (power-on)"; break;
    case ESP_RST_EXT:       descricao = "Reset externo (pino EN)"; break;
    case ESP_RST_SW:        descricao = "Reset por software (ESP.restart())"; break;
    case ESP_RST_PANIC:     descricao = "Panico/excecao no firmware"; break;
    case ESP_RST_INT_WDT:   descricao = "Watchdog de interrupcoes"; break;
    case ESP_RST_TASK_WDT:  descricao = "WATCHDOG DE HARDWARE (TWDT) - o loop() travou!"; break;
    case ESP_RST_WDT:       descricao = "Outro watchdog do sistema"; break;
    case ESP_RST_DEEPSLEEP: descricao = "Retorno de deep sleep"; break;
    case ESP_RST_BROWNOUT:  descricao = "Brownout (queda de tensao)"; break;
    default:                descricao = "Motivo desconhecido"; break;
  }
  Serial.printf("Motivo do ultimo reset: %s (codigo %d)\n", descricao, motivoUltimoReset);
}

void verificarPrimeiraAtivacaoNesteAP() {
  ssidAtual = WiFi.SSID();
  preferencias.begin(NVS_NAMESPACE, true);
  String ssidGravado = preferencias.getString(NVS_CHAVE_SSID, "");
  preferencias.end();

  primeiraAtivacaoNesteAP = (ssidGravado != ssidAtual);
  falta555Banco = primeiraAtivacaoNesteAP;
#ifdef VPS_HOST
  falta555Vps = primeiraAtivacaoNesteAP;
#endif
  if (ssidGravado.length() == 0) {
    Serial.println("Nenhum SSID na NVS: primeiro boot deste dispositivo.");
  } else if (primeiraAtivacaoNesteAP) {
    Serial.printf("SSID mudou (\"%s\" -> \"%s\"): ativacao inedita nesta rede.\n",
                  ssidGravado.c_str(), ssidAtual.c_str());
  } else {
    Serial.printf("Rede \"%s\" ja conhecida.\n", ssidAtual.c_str());
  }
}

void confirmarPrimeiraAtivacaoNesteAP() {
  preferencias.begin(NVS_NAMESPACE, false);
  preferencias.putString(NVS_CHAVE_SSID, ssidAtual);
  preferencias.end();
  primeiraAtivacaoNesteAP = false;
  Serial.printf("SSID \"%s\" gravado na NVS.\n", ssidAtual.c_str());
}

void configurarWatchdog() {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  esp_task_wdt_config_t wdtConfig = {
    .timeout_ms = WDT_TIMEOUT_S * 1000UL,
    .idle_core_mask = 0,
    .trigger_panic = true
  };
  if (esp_task_wdt_reconfigure(&wdtConfig) == ESP_ERR_INVALID_STATE) {
    esp_task_wdt_init(&wdtConfig);
  }
#else
  esp_task_wdt_init(WDT_TIMEOUT_S, true);
#endif
  esp_task_wdt_add(NULL);
  Serial.printf("Watchdog ativo: reset apos %lu s sem resposta.\n", (unsigned long)WDT_TIMEOUT_S);
}

void configurarWiFi() {
  wifiManager.setConfigPortalTimeout(PORTAL_TIMEOUT_S);
  wifiManager.setConnectTimeout(CONEXAO_TIMEOUT_S);
  wifiManager.setTitle("Sentinelas da Serra");
  Serial.println("Conectando ao Wi-Fi gravado...");
  if (!wifiManager.autoConnect(AP_CONFIG_SSID, AP_CONFIG_PASSWORD)) {
    Serial.println("Sem conexao no tempo limite. Reiniciando...");
    delay(1000);
    ESP.restart();
  }
  Serial.print("Wi-Fi conectado. IP: ");
  Serial.println(WiFi.localIP());
}

// Hora certa (NTP): o TLS pode checar a validade do certificado.
void sincronizarRelogio() {
  configTime(-3 * 3600, 0, "pool.ntp.org", "time.google.com");
  Serial.print("Sincronizando relogio");
  time_t agora = 0;
  for (int i = 0; i < 20 && agora < 1700000000; i++) {
    delay(500);
    Serial.print(".");
    time(&agora);
  }
  Serial.println(agora >= 1700000000 ? " ok" : " sem resposta (seguindo assim mesmo)");
}

void verificarBotaoReset() {
  if (digitalRead(RESET_BUTTON_PIN) == LOW) {
    unsigned long inicio = millis();
    while (digitalRead(RESET_BUTTON_PIN) == LOW) {
      if (millis() - inicio > 3000) {
        Serial.println("BOOT segurado 3 s: apagando Wi-Fi gravado...");
        wifiManager.resetSettings();
        delay(500);
        ESP.restart();
      }
      delay(50);
    }
  }
}

String escaparJson(const String &texto) {
  String saida;
  saida.reserve(texto.length() + 8);
  for (size_t i = 0; i < texto.length(); i++) {
    char c = texto[i];
    if (c == '\\')      saida += "\\\\";
    else if (c == '"')  saida += "\\\"";
    else if (c == '\n') saida += "\\n";
    else if (c == '\r') saida += "\\r";
    else if (c == '\t') saida += "\\t";
    else if ((uint8_t)c < 0x20) continue;
    else                saida += c;
  }
  return saida;
}

// POST JSON por HTTPS com certificado verificado. Devolve o codigo HTTP
// (ou negativo em erro de conexao/tempo).
int postarJson(const String &url, const String &payload, uint16_t timeoutMs, bool comApikey) {
  WiFiClientSecure cliente;
  cliente.setCACert(ROOT_CA_SUPABASE);
  cliente.setTimeout(timeoutMs / 1000);

  HTTPClient http;
  if (!http.begin(cliente, url)) {
    Serial.println("Falha ao iniciar HTTPS.");
    return -1;
  }
  http.setConnectTimeout(timeoutMs);
  http.setTimeout(timeoutMs);
  http.addHeader("Content-Type", "application/json");
  if (comApikey) http.addHeader("apikey", SUPABASE_PUBLISHABLE);

  int codigo = http.POST(payload);
  if (codigo > 0) {
    Serial.printf("  HTTP %d %s\n", codigo, http.getString().c_str());
  } else {
    Serial.printf("  Erro HTTPS: %s\n", http.errorToString(codigo).c_str());
  }
  http.end();
  return codigo;
}

// VPS: mesmo POST do firmware original (HTTP simples, JSON sem chave).
// Devolve true com resposta 2xx. Sem VPS_HOST no secrets.h, nao envia.
bool enviarVps(const String &mac, const String &t, const String &u, const String &ssidJson) {
#ifdef VPS_HOST
  String payload = "{\"device_id\":\"" + mac + "\",";
  payload += "\"temperatura\":" + t + ",";
  payload += "\"umidade\":" + u;
  if (ssidJson.length()) payload += ",\"ssid\":" + ssidJson;
  payload += "}";

  String url = String("http://") + VPS_HOST + ":" + String(VPS_PORT) + VPS_PATH;
  Serial.println("-> VPS " + url);

  WiFiClient cliente;
  HTTPClient http;
  if (!http.begin(cliente, url)) {
    Serial.println("  Falha ao iniciar HTTP para a VPS.");
    return false;
  }
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  http.addHeader("Content-Type", "application/json");

  int codigo = http.POST(payload);
  if (codigo > 0) {
    Serial.printf("  HTTP %d %s\n", codigo, http.getString().c_str());
  } else {
    Serial.printf("  Erro HTTP: %s\n", http.errorToString(codigo).c_str());
  }
  http.end();
  return codigo >= 200 && codigo < 300;
#else
  return true;  // VPS desativada: nada a enviar
#endif
}

// Banco: caminho principal e a API propria (POST /api/telemetry,
// backend Express). Se a API nao responder (fora do ar, acordando,
// erro 5xx), grava direto na funcao registrar_leitura do Supabase
// para nao perder a leitura. Recusa da API (4xx: chave ou faixa
// invalida) nao tenta de novo.
bool enviarBanco(const String &mac, const String &t, const String &u, const String &ssidJson) {
  String rssi = String(WiFi.RSSI());
  String api = "{\"device_id\":\"" + mac + "\",\"chave\":\"" DEVICE_KEY "\"";
  api += ",\"temperatura\":" + t + ",\"umidade\":" + u + ",\"rssi\":" + rssi;
  if (ssidJson.length()) api += ",\"ssid\":" + ssidJson;
  api += "}";

  Serial.println("-> API " API_HOST);
  int codigo = postarJson(String("https://") + API_HOST + "/api/telemetry", api, 8000, false);
  if (codigo >= 200 && codigo < 300) return true;
  if (codigo >= 400 && codigo < 500) return false;

  String rpc = "{\"p_device_id\":\"" + mac + "\",\"p_chave\":\"" DEVICE_KEY "\"";
  rpc += ",\"p_temperatura\":" + t + ",\"p_umidade\":" + u + ",\"p_rssi\":" + rssi;
  if (ssidJson.length()) rpc += ",\"p_ssid\":" + ssidJson;
  rpc += "}";

  Serial.println("-> reserva: Supabase " SUPABASE_HOST);
  codigo = postarJson(String("https://") + SUPABASE_HOST + "/rest/v1/rpc/registrar_leitura", rpc, 10000, true);
  return codigo >= 200 && codigo < 300;
}

// Envia uma leitura (ou sinal) para a VPS e para o banco. Um destino
// fora do ar nao impede o outro de receber.
Envio enviarDados(float temp, float umid, int casasDecimais, const String &ssidParaEnviar = "",
                  bool paraVps = true, bool paraBanco = true) {
  Envio r = { !paraVps, !paraBanco };
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Sem Wi-Fi. Envio cancelado.");
    return r;
  }

  String mac = WiFi.macAddress();
  String t = String(temp, casasDecimais);
  String u = String(umid, casasDecimais);
  String ssidJson = ssidParaEnviar.length() ? "\"" + escaparJson(ssidParaEnviar) + "\"" : "";

  Serial.printf("Enviando: Temp=%s | Umid=%s | MAC=%s\n", t.c_str(), u.c_str(), mac.c_str());

  if (paraVps)   r.vps   = enviarVps(mac, t, u, ssidJson);
  if (paraBanco) r.banco = enviarBanco(mac, t, u, ssidJson);
  return r;
}

void enviarLeitura(float temp, float umid) {
  enviarDados(temp, umid, 1);
}

// 555.555 vai para cada destino ate ser aceito; o SSID so e gravado
// na NVS quando a VPS e o banco tiverem confirmado.
void enviarSinalPrimeiraAtivacaoNesteAP() {
  Serial.printf("Primeira ativacao na rede \"%s\": enviando 555.555...\n", ssidAtual.c_str());
  Envio r = enviarDados(555.555, 555.555, 3, ssidAtual, falta555Vps, falta555Banco);
  if (r.vps)   falta555Vps = false;
  if (r.banco) falta555Banco = false;
  if (!falta555Vps && !falta555Banco) {
    confirmarPrimeiraAtivacaoNesteAP();
  } else {
    Serial.printf("Faltou confirmar 555.555 em:%s%s. Nova tentativa no proximo ciclo.\n",
                  falta555Vps ? " VPS" : "", falta555Banco ? " banco" : "");
  }
}

// Espera o pino DATA sair do nivel indicado.
// Devolve quanto tempo ficou nele (us) ou -1 se passar do limite.
static int32_t esperarSairDoNivel(int nivel, uint32_t limiteUs) {
  uint32_t inicio = micros();
  while (gpio_get_level((gpio_num_t)DHTPIN) == nivel) {
    if (micros() - inicio > limiteUs) return -1;
  }
  return (int32_t)(micros() - inicio);
}

// Le o DHT22. Pior caso: ~10 ms com interrupcoes desligadas (o limite do chip e 300 ms).
bool lerDHT22(float &temperatura, float &umidade) {
  if (dhtJaLido) {
    unsigned long passou = millis() - ultimaLeituraDHT;
    if (passou < DHT_INTERVALO_MIN_MS) delay(DHT_INTERVALO_MIN_MS - passou);
  }
  dhtJaLido = true;

  // Sinal de inicio: linha em nivel baixo por 1,1 ms, depois solta.
  pinMode(DHTPIN, OUTPUT);
  digitalWrite(DHTPIN, LOW);
  delayMicroseconds(1100);
  pinMode(DHTPIN, INPUT_PULLUP);

  uint8_t dados[5] = {0, 0, 0, 0, 0};
  bool respondeu = true;
  portENTER_CRITICAL(&dhtMux);
  // Resposta do sensor: puxa para baixo (~80 us) e depois para cima (~80 us).
  if (esperarSairDoNivel(HIGH, DHT_ESPERA_MAX_US) < 0 ||
      esperarSairDoNivel(LOW,  DHT_ESPERA_MAX_US) < 0 ||
      esperarSairDoNivel(HIGH, DHT_ESPERA_MAX_US) < 0) {
    respondeu = false;
  }
  // 40 bits: ~50 us em baixo + ~27 us (bit 0) ou ~70 us (bit 1) em alto.
  for (int i = 0; respondeu && i < 40; i++) {
    if (esperarSairDoNivel(LOW, DHT_ESPERA_MAX_US) < 0) { respondeu = false; break; }
    int32_t alto = esperarSairDoNivel(HIGH, DHT_ESPERA_MAX_US);
    if (alto < 0) { respondeu = false; break; }
    dados[i / 8] <<= 1;
    if (alto > 45) dados[i / 8] |= 1;
  }
  portEXIT_CRITICAL(&dhtMux);
  ultimaLeituraDHT = millis();

  if (!respondeu) return false;
  if (((dados[0] + dados[1] + dados[2] + dados[3]) & 0xFF) != dados[4]) return false;

  float u = ((dados[0] << 8) | dados[1]) * 0.1f;
  float t = (((dados[2] & 0x7F) << 8) | dados[3]) * 0.1f;
  if (dados[2] & 0x80) t = -t;
  if (u <= 0.0f || u > 100.0f || t < -40.0f || t > 80.0f) return false;

  temperatura = t;
  umidade = u;
  return true;
}

void processarLeituraEEmitir() {
  float temperatura = 0, umidade = 0;

  if (!lerDHT22(temperatura, umidade)) {
    falhasConsecutivasDHT++;
    Serial.printf("Falha no DHT22 (GPIO%d): %d de %d\n", DHTPIN, falhasConsecutivasDHT, LIMITE_FALHAS_DHT);
    if (falhasConsecutivasDHT >= LIMITE_FALHAS_DHT) {
      Serial.println("Limite atingido. Enviando 777 e reiniciando...");
      enviarLeitura(777.0, 777.0);
      delay(1000);
      ESP.restart();
    } else {
      enviarLeitura(999.0, 999.0);
    }
  } else {
    falhasConsecutivasDHT = 0;
    enviarLeitura(temperatura, umidade);
  }
}

void setup() {
  Serial.begin(115200);
  delay(1500);
  Serial.println();
  Serial.println("=== SENTINELAS DA SERRA ===");
  logMotivoReset();
  Serial.printf("Placa: %s | DHT22 no GPIO%d | Botao no GPIO%d\n",
                ESP.getChipModel(), DHTPIN, RESET_BUTTON_PIN);

  pinMode(RESET_BUTTON_PIN, INPUT_PULLUP);
  configurarWatchdog();

  pinMode(DHTPIN, INPUT_PULLUP);
  delay(2000);
  float testeTemp = 0, testeUmid = 0;
  if (!lerDHT22(testeTemp, testeUmid)) {
    Serial.println("AVISO: primeira leitura do DHT22 falhou. Verifique a fiacao e o resistor de 4,7 kOhm.");
  } else {
    Serial.printf("DHT22 respondeu: %.1f C\n", testeTemp);
  }

  configurarWiFi();
  sincronizarRelogio();
  verificarPrimeiraAtivacaoNesteAP();

  if (primeiraAtivacaoNesteAP) {
    enviarSinalPrimeiraAtivacaoNesteAP();
  }
  if (motivoUltimoReset == ESP_RST_TASK_WDT) {
    Serial.println("Boot apos watchdog: enviando 666...");
    enviarLeitura(666.0, 666.0);
  }

  ultimoEnvio = millis() - INTERVALO_ENVIO_MS; // primeira leitura ja
}

void loop() {
  esp_task_wdt_reset();
  verificarBotaoReset();

  unsigned long agora = millis();

  if (WiFi.status() != WL_CONNECTED) {
    if (inicioQuedaWiFi == 0) {
      inicioQuedaWiFi = agora;
      ultimaTentativaReconexao = agora - INTERVALO_RECONEXAO_MS;
      Serial.println("Wi-Fi caiu.");
    }
    if (agora - inicioQuedaWiFi >= LIMITE_OFFLINE_MS) {
      Serial.println("15 min sem Wi-Fi. Reiniciando...");
      delay(500);
      ESP.restart();
    }
    if (agora - ultimaTentativaReconexao >= INTERVALO_RECONEXAO_MS) {
      ultimaTentativaReconexao = agora;
      Serial.println("Tentando reconectar...");
      WiFi.reconnect();
    }
    delay(100);
    return;
  }

  if (inicioQuedaWiFi != 0) {
    inicioQuedaWiFi = 0;
    Serial.print("Wi-Fi de volta. IP: ");
    Serial.println(WiFi.localIP());
  }

  if (agora - ultimoEnvio >= INTERVALO_ENVIO_MS) {
    ultimoEnvio = agora;
    if (primeiraAtivacaoNesteAP) {
      enviarSinalPrimeiraAtivacaoNesteAP();
    }
    processarLeituraEEmitir();
  }
}
