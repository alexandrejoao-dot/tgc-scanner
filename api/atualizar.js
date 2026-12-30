import { autorizarCron, exigirSessao } from '../lib/auth.js';
import { getSupabase } from '../lib/supabase.js';
import { avaliarAlertas } from '../lib/alertas.js';
import { atualizarPrecos } from '../lib/precos.js';

// GET  -> chamado uma vez por dia pelo cron da Vercel (ver vercel.json).
// POST -> botão "atualizar agora" na app.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!autorizarCron(req)) {
      res.status(401).json({ erro: 'Não autorizado.' });
      return;
    }
  } else if (req.method === 'POST') {
    if (!exigirSessao(req, res)) return;
  } else {
    res.status(405).json({ erro: 'Método não permitido' });
    return;
  }

  try {
    const supabase = getSupabase();
    const resultado = await atualizarPrecos(supabase);
    // Os preços já estão guardados: uma falha aqui não os deita fora.
    await avaliarAlertas(supabase).catch((err) => console.error('Erro ao avaliar alertas:', err));
    res.status(200).json(resultado);
  } catch (err) {
    console.error('Erro ao atualizar preços:', err);
    res.status(500).json({ erro: 'Não foi possível atualizar os preços agora.' });
  }
}
