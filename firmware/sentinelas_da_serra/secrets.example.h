// Copie este arquivo para "secrets.h" (mesma pasta) e preencha.
// O secrets.h NAO vai para o GitHub (.gitignore).
#pragma once

// Supabase > Project Settings > General > Project ID  (so o ID, sem https://)
#define SUPABASE_HOST        "SEU_PROJECT_ID.supabase.co"

// Supabase > Project Settings > API Keys > Publishable key (sb_publishable_...)
#define SUPABASE_PUBLISHABLE "sb_publishable_xxxxxxxxxxxxxxxxxxxxxx"

// Chave dos dispositivos, gerada no SQL Editor:
//   select valor from privado.config where chave = 'device_key';
#define DEVICE_KEY           "cole_aqui_a_device_key"

// VPS que tambem recebe cada leitura (POST http://VPS_HOST:VPS_PORT/dados,
// mesmo formato do firmware original). Apague estas linhas para desativar.
#define VPS_HOST             "IP_DA_VPS"
#define VPS_PORT             4567
#define VPS_PATH             "/dados"
