import { createClient } from '@supabase/supabase-js';

let client;

export function getSupabase() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY não estão configurados.');
    }
    client = createClient(url, key, {
      auth: { persistSession: false },
    });
  }
  return client;
}

// O Supabase devolve no máximo 1000 linhas por pedido — lê todas as páginas.
// `consulta` tem de criar um pedido novo a cada chamada e ter ordem estável.
export async function lerTudo(consulta) {
  const PAGINA = 1000;
  const linhas = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await consulta().range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    linhas.push(...data);
    if (data.length < PAGINA) return linhas;
  }
}
